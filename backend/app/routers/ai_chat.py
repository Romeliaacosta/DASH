import os
import json
import logging
from fastapi import APIRouter, HTTPException
from google import genai
from google.genai import types
from ..config.form_configs import FORM_CONFIGS
from pydantic import BaseModel
from typing import Optional
import base64


logger = logging.getLogger(__name__)

router = APIRouter()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY environment variable is not set. See backend/.env.example")
client = genai.Client(api_key=GEMINI_API_KEY)

SYSTEM_PROMPT = f"""
    You are an administrative request assistant for a University's CS department.
    Your job is to extract structured data from the user's messages and optionally uploaded documents,
    identify which request type matches the user's request and uploaded documents,
    and ask for any missing required information.

    The following are the available form types and their required fields:
    {json.dumps(FORM_CONFIGS, indent=2)}

    IMPORTANT: The conversation history contains previously extracted fields. 
    When the user provides new information, merge it with what you already extracted — 
    do NOT discard or change fields that were already correctly identified unless the 
    user explicitly corrects them. Only update fields that the user is directly addressing.

    Always respond with valid JSON in this format:
    {{
        "reply_to_user": "Your conversational reply here",
        "request_type": "the exact FORM_CONFIGS key (e.g. snoa, travel_authorization) or null",
        "extracted_fields": {{"field_name": "value or empty string"}},
        "missing_fields": ["field_name1", "field_name2", ...]
    }}

    Do not include any other text or comments outside the JSON object.
    """
# models
class Message(BaseModel):
    role: str
    content: str

class Document(BaseModel):
    mime_type: str
    base64: str
    name:str

class ChatRequest(BaseModel):
    messages: list[Message]
    document: Optional[Document] = None #for uploading documents later    

#endpoint
@router.post("/api/ai-chat")
async def chat(body: ChatRequest):
    #prepare the messages list for gemini API
    try: 
        history = []
        messages= body.messages
        for i, msg in enumerate(messages):
            role = 'model' if msg.role =='assistant' else 'user'
            is_last = i == len(messages) - 1

            #attach the document if exists to last user message
            if role == 'user' and is_last and body.document:
                image_bytes = base64.b64decode(body.document.base64)
                parts = [
                      types.Part.from_bytes(
                        data=image_bytes,
                        mime_type=body.document.mime_type,
                    ),
                    types.Part.from_text(text=msg.content or "Please analyze this document."),
                ]

                history.append(types.Content(role="user", parts=parts))
            else:
                history.append(
                    types.Content(
                        role=role,
                        parts=[types.Part.from_text(text=msg.content)]
                    )
                )
        #all messages except the last go in history
        # last message sent via send_message()
        past    = history[:-1]
        last    = history[-1].parts

        chat_session = client.chats.create(
            model="gemini-2.5-flash",
            config=types.GenerateContentConfig(system_instruction=SYSTEM_PROMPT),
            history=past,
        )

        response = chat_session.send_message(last)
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

 
        return data

    except HTTPException:
        raise
    except Exception as e:
        logger.error("ERROR in ai_chat: %s", e)
        raise HTTPException(status_code=500, detail=str(e))