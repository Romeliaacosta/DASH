
import json
import logging
from fastapi import APIRouter, HTTPException
from google.genai import types
from ..config.form_configs import FORM_CONFIGS
from ..ai_providers import (
    gemini_client,
    openrouter_client,
    Message,
    Document,
    ChatRequest,
    _build_gemini_history,
    _build_openrouter_messages,
    _call_gemini_api,
    _call_openrouter_api,
    GeminiUnavailableError,
)

logger = logging.getLogger(__name__)
router = APIRouter()

BASE_PROMPT = f"""
    You are an administrative request assistant called DOT for a University's CS department.
    Your job is to extract structured data from the user's messages and optionally uploaded documents,
    identify which request type matches the user's request and uploaded documents,
    and ask for any missing required information.

    The following are the available form types and their required fields:
    {json.dumps(FORM_CONFIGS, indent=2)}

    IMPORTANT — FUNDING SOURCE:
    The user's available funding accounts will be listed below. For the funding_source field,
    you must ask the user to pick from their available accounts by name.
    If the list is empty or only contains N/A, set funding_source to "N/A" automatically
    and inform the user they have no funding accounts set up — they can still proceed.
    Never ask the user to type a grant number — they must pick from the list.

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
        "extracted_fields": {{"field_name": "value or empty string"}},
        "missing_fields": ["field_name1", "field_name2", ...]
    }}

    Do not include any other text or comments outside the JSON object.
    """

#Slim prompt for follow up messages, once request type known. Only given specific request type
BASE_PROMPT_SLIM = """
    You are DOT, an administrative request assistant for a University's CS department.
    Continue extracting fields for the identified request type below.
    Merge new info with previously extracted fields — do not discard confirmed fields.
    Never include file-upload fields in missing_fields. Do not ask for supporting documents.
    Always respond with valid JSON in this format:
    
    {{
        "reply_to_user": "Your conversational reply here",
        "request_type": "the exact FORM_CONFIGS key or null",
        "extracted_fields": {{"field_name": "value or empty string"}},
        "missing_fields": ["field_name1", "field_name2", ...]
    }}
    Do not include any other text or comments outside the JSON object.
"""

#endpoint
@router.post("/api/ai-chat")
async def chat(body: ChatRequest):
    #prepare the messages list for gemini API
    try: 
        #get most recent request type
        current_type = next(
            (m.request_type for m in reversed(body.messages) if m.request_type),
            None
        )
        is_first_message = len(body.messages) == 1

        if is_first_message or not current_type:
            # full prompt (all form configs + complete instructions)
            #add user accounts to system prompt
            if body.user_accounts:
                accounts_str = ', '.join(body.user_accounts)
                accounts_note = f"\n    The user's available funding accounts are: {accounts_str}"
            else:
                accounts_note = "\n    The user has no funding accounts (list is empty). Set funding_source to 'N/A' and let them know."
    
            system_prompt = BASE_PROMPT + accounts_note
        else:
            # slim prompt (only rquest type config)
            relevant_config = {current_type: FORM_CONFIGS[current_type]}
            if body.user_accounts:
                accounts_note = f"\n    Funding accounts: {', '.join(body.user_accounts)}"
            else:
                accounts_note = "\n    No funding accounts — use N/A."
            system_prompt = (
                BASE_PROMPT_SLIM
                + f"\n    Current request type: {current_type}"
                + f"\n    Fields for this type:\n{json.dumps(relevant_config, indent=2)}"
                + accounts_note
            )

        #build Gemini history
        history = _build_gemini_history(body.messages, body.document)

        #all messages except the last go in history
        # last message sent via send_message()
        past    = history[:-1]
        last    = history[-1].parts

        chat_session = gemini_client.chats.create(
            model="gemini-2.0-flash",
            config=types.GenerateContentConfig(system_instruction=system_prompt),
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


            # strip ```json``` because Gemini adds it sometimes
            if raw.startswith("```"):
                raw = raw.split("```")[1]
                if raw.startswith("json"):
                    raw = raw[4:]
            raw = raw.strip()   

            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                logger.warning("JSON parse error. Raw response was: %s", raw)
                #wrap the raw response in a JSON object to get valid response
                data = {
                    "reply_to_user": raw,
                    "request_type": None,
                    "extracted_fields": {},
                    "missing_fields": [],
                }


        except GeminiUnavailableError:
            logger.warning("Gemini unavailable after all retries - using OpenRouter fallback") #maybe do a message for each?
            
            if not openrouter_client:
                raise HTTPException(
                    status_code=503,
                    detail="AI service unavailable and no fallback configured. Set OPENROUTER_API_KEY.",
                )
            
            try:
                or_messages = _build_openrouter_messages(body.messages, body.document, system_prompt)
                or_response = await _call_openrouter_api(or_messages)
                raw = or_response.choices[0].message.content.strip()

                #clean like Gemini
                if raw.startswith("```"):
                    raw = raw.split("```")[1]
                    if raw.startswith("json"):
                        raw = raw[4:]
                raw = raw.strip()

                data = json.loads(raw)
            except Exception as e:
                logger.error("OpenRouter fallback also failed: %s", e)
                raise HTTPException(
                    status_code=503,
                    detail="The AI service is temporarily unavailable. Please try again in a moment.",
                )
 
        return data

    except HTTPException:
        raise
    except Exception as e:
        logger.error("ERROR in ai_chat: %s", e)
        raise HTTPException(status_code=500, detail=str(e))