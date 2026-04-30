
import json
import logging
import base64
import asyncio
from fastapi import APIRouter, HTTPException, Header
from typing import Optional
from ..firebase import get_firestore_client
from google.genai import types
from ..config.form_configs import FORM_CONFIGS
from ..routers.requests import get_current_user
from ..ai_providers import (
    gemini_client,
    openrouter_client,
    gemini_extraction_client,
    Message,
    Document,
    ChatRequest,
    _build_gemini_history,
    _build_openrouter_messages,
    _call_gemini_api,
    _call_openrouter_api,
    GeminiUnavailableError,
    slim_form_config,
    AI_RESPONSE_SCHEMA,
)

logger = logging.getLogger(__name__)
router = APIRouter()
_SLIM_CONFIGS = slim_form_config(FORM_CONFIGS)

BASE_PROMPT = f"""
    You are an administrative request assistant called DOT for a University's CS department.
    Your job is to extract structured data from the user's messages and optionally uploaded documents,
    identify which request type matches the user's request and uploaded documents,
    and ask for any missing required information.

    The following are the available form types and their required fields:
    {json.dumps(_SLIM_CONFIGS, indent=2)}

    IMPORTANT — FUNDING SOURCE:
    The user's available funding accounts will be listed below. For the funding_source field,
    you must ask the user to pick from their available accounts by name.
    If the list is empty or only contains N/A, set funding_source to "N/A" automatically
    and inform the user they have no funding accounts set up — they can still proceed.
    Never ask the user to type a grant number — they must pick from the list.

    IMPORTANT — DOCUMENT UPLOADS:
    If you see [Extracted document content:], it's text from a user-uploaded document.
    Treat it as a direct read — immediately identify the form type, extract all fields, and ask only for what's missing.

    IMPORTANT — FIELD MERGING: 
    The conversation history contains previously extracted fields. 
    When the user provides new information, merge it with what you already extracted — 
    do NOT discard or change fields that were already correctly identified unless the 
    user explicitly corrects them. Only update fields that the user is directly addressing.

    IMPORTANT — SUPPORTING DOCUMENTS:
    Never ask the user to upload supporting documents and never include any "file-upload" type 
    fields in missing_fields. The user may upload documents on their own, but it is not required 
    during this conversation.

    Always respond with valid JSON in this format:
    {{
        "reply_to_user": "Your conversational reply here",
        "request_type": "the exact FORM_CONFIGS key (e.g. snoa, travel_authorization) or null",
        "extracted_fields": [{{"key": "field_name", "value": "value", "confidence": "high|medium|low"}}],
        "missing_fields": ["field_name1", "field_name2", ...]
    }}

    For each extracted field, set confidence to:
    - "high" if the value was explicitly stated in the document or message
    - "medium" if inferred or partially stated  
    - "low" if guessed or uncertain

    Do not include any other text or comments outside the JSON object.
    """

#Slim prompt for follow up messages, once request type known. Only given specific request type
BASE_PROMPT_SLIM = """
    You are DOT, an administrative request assistant for a University's CS department.
    Continue extracting fields for the identified request type below.
    Merge new info with previously extracted fields — do not discard confirmed fields.
    Never include file-upload fields in missing_fields. Do not ask for supporting documents.
    
    IMPORTANT — DOCUMENT UPLOADS:
    If you see [Extracted document content:], extract all fields from it immediately and ask only for what's missing.
    
    Always respond with valid JSON in this format:
    {{
        "reply_to_user": "Your conversational reply here",
        "request_type": "the exact FORM_CONFIGS key or null",
        "extracted_fields": [{{"key": "field_name", "value": "value", "confidence": "high|medium|low"}}],
        "missing_fields": ["field_name1", "field_name2", ...]
    }}
    Do not include any other text or comments outside the JSON object.
"""

async def _extract_document_text(document: Document) -> str:
    """Gemini call without response_schema to extract text from a document."""
    image_bytes = base64.b64decode(document.base64)
    for attempt in range(3):
        try:
            extraction_session = gemini_extraction_client.chats.create(
                model="gemini-2.5-flash",
                config=types.GenerateContentConfig(
                    system_instruction="Extract all text and key information from this document. Return plain text only."
                ),
            )
            parts = [
                types.Part.from_bytes(data=image_bytes, mime_type=document.mime_type),
                types.Part.from_text(text="Extract all information from this document."),
            ]
            response = extraction_session.send_message(parts)
            return response.text.strip()
        except Exception as e:
            if attempt == 2:
                raise
            wait = 3 ** attempt  # 1s → 3s
            logger.warning(
                "Document extraction attempt %d/3 failed (%s), retrying in %ds...",
                attempt + 1, type(e).__name__, wait
            )
            await asyncio.sleep(wait)

async def _prep_chat_context(uid: str,body: ChatRequest) -> tuple[str, Optional[str]]:
    """
    Fetches uses accounts from Firestore and builds prompt with acccounts and document text.
    Returns (system_prompt, document_text)
    """
    #fetch accounts
    db = get_firestore_client()
    accounts_snap = db.collection("accounts").where("ownerID", "==", uid).stream()
    user_accounts = [
        {
            "name": doc.to_dict().get("accountName"),
            "subAccounts": [sa.get("name") for sa in doc.to_dict().get("subAccounts", [])]
        }
        for doc in accounts_snap
    ]

    #build accounts note
    if user_accounts:
        accounts_lines = [
            f"- {a['name']}" + (f" (sub-accounts: {', '.join(a['subAccounts'])})" if a['subAccounts'] else "")
            for a in user_accounts
        ]
        accounts_note = "\n    The user's available funding accounts are:\n    " + "\n    ".join(accounts_lines)
        accounts_note += "\n    CRITICAL: For funding_source and sub_account you MUST use the exact account name as listed above, character for character. Do not abbreviate, shorten, or paraphrase the account name."
    else:
        accounts_note = "\n    The user has no funding accounts. Set funding_source to 'N/A' and inform the user."
    
    #build prompt with most recent request type
    current_type = next(
        (m.request_type for m in reversed(body.messages) if m.request_type),
        None
    )
    is_first_message = len(body.messages) == 1

    #build TA note
    ta_note = ""
    if current_type == "reimbursement_travel" or is_first_message:
        ta_snap = db.collection("requests") \
            .where("requester", "==", uid) \
            .where("request_type", "==", "travel_authorization") \
            .where("status", "==", "approved") \
            .stream()

        user_tas = []
        for doc in ta_snap:
            d = doc.to_dict() or {}
            user_tas.append({
                "id": doc.id,
                "destination": d.get("destination", "N/A"),
                "travel_start_date": d.get("travel_start_date", "N/A"),
                "travel_end_date": d.get("travel_end_date", "N/A"),
            })

        if user_tas:
            ta_lines = [
                f"- {ta['id']} | {ta['destination']} | {ta['travel_start_date']} to {ta['travel_end_date']}"
                for ta in user_tas
            ]
            ta_note = (
                "\n    IMPORTANT — TRAVEL AUTHORIZATION REFERENCE:"
                "\n    For reimbursement_travel requests, the travel_authorization_reference field must be"
                " set to one of the user's approved TA IDs listed below."
                "\n    Ask the user to pick from this list by destination and dates — never ask them to type an ID."
                "\n    User's approved Travel Authorizations:\n    " + "\n    ".join(ta_lines)
            )
        else:
            ta_note = (
                "\n    IMPORTANT — TRAVEL AUTHORIZATION REFERENCE:"
                "\n    The user has no approved Travel Authorizations on file."
                "\n    Inform them they must have an approved TA before submitting a travel reimbursement."
            )

    if is_first_message or not current_type:
        system_prompt = BASE_PROMPT + accounts_note + ta_note
    else:
        relevant_config = {current_type: _SLIM_CONFIGS[current_type]}
        system_prompt = (
            BASE_PROMPT_SLIM
            + f"\n    Current request type: {current_type}"
            + f"\n    Fields for this type:\n{json.dumps(relevant_config, indent=2)}"
            + accounts_note
            + ta_note
        )
    
    #extract document text if present
    document_text = None
    if body.document:
        try:
            document_text = await _extract_document_text(body.document)
        except Exception as e:
            logger.warning("Document extraction failed: %s", e)
    elif body.document_context:
        document_text = body.document_context

    return system_prompt, document_text


#endpoit
@router.post("/api/ai-chat")
async def chat(body: ChatRequest, authorization: Optional[str] = Header(default=None)):

    user = get_current_user(authorization)
    uid = user["uid"]

    try:
        system_prompt, document_text = await _prep_chat_context(uid, body)

        history = _build_gemini_history(body.messages, document_text=document_text)
        past = history[:-1]
        last = history[-1].parts

        chat_session = gemini_client.chats.create(
            model="gemini-2.5-flash-lite",
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                response_mime_type="application/json",
                response_schema=AI_RESPONSE_SCHEMA,
            ),
            history=past,
        )

        #call Gemini API with retries
        try:
            response = await _call_gemini_api(chat_session, last)
            raw = response.text.strip()
            
            #handle empty response
            if not raw:
                raise HTTPException(
                    status_code=500,
                    detail="Gemini returned an empty response."
                )
            data = json.loads(raw)

            extracted_fields = {}
            field_confidence = {}
            for item in data.get("extracted_fields", []):
                extracted_fields[item["key"]] = item["value"]
                field_confidence[item["key"]] = item.get("confidence", "high")

            data["extracted_fields"] = extracted_fields
            data["field_confidence"] = field_confidence

        except GeminiUnavailableError:
            logger.warning("Gemini unavailable after all retries - using OpenRouter fallback") #maybe do a message for each?
            
            if not openrouter_client:
                raise HTTPException(
                    status_code=503,
                    detail="AI service unavailable and no fallback configured. Set OPENROUTER_API_KEY.",
                )
            
            try:
                or_messages = _build_openrouter_messages(body.messages, body.document, system_prompt, document_text=document_text)
                or_response = await _call_openrouter_api(or_messages)
                raw = or_response.choices[0].message.content.strip()
                data = json.loads(raw)
                # same conversion as Gemini path to keep consistency in prompt
                field_confidence = {item["key"]: item.get("confidence", "high") for item in data.get("extracted_fields", [])}
                data["extracted_fields"] = {item["key"]: item["value"] for item in data.get("extracted_fields", [])}
                data["field_confidence"] = field_confidence
            except Exception as e:
                logger.error("OpenRouter fallback also failed: %s", e)
                raise HTTPException(
                    status_code=503,
                    detail="The AI service is temporarily unavailable. Please try again in a moment.",
                )
 
        return {**data, "document_context": document_text}

    except HTTPException:
        raise
    except Exception as e:
        logger.error("ERROR in ai_chat: %s", e)
        raise HTTPException(status_code=500, detail=str(e))
