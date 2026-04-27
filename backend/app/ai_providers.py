import os
import logging
import asyncio
import base64
from google import genai
from openai import OpenAI
from google.genai import types, errors
from pydantic import BaseModel
from typing import Optional


logger = logging.getLogger(__name__)

_FIELD_KEYS_FOR_AI = {"name", "type", "required", "options"}


AI_RESPONSE_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "reply_to_user": types.Schema(type=types.Type.STRING),
        "request_type":  types.Schema(type=types.Type.STRING, nullable=True),
        "extracted_fields": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "key":   types.Schema(type=types.Type.STRING),
                    "value": types.Schema(type=types.Type.STRING),
                    "confidence": types.Schema(type=types.Type.STRING),  # "high", "medium", "low"
                },
                required=["key", "value"],
            ),
        ),
        "missing_fields": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(type=types.Type.STRING),
        ),
    },
    required=["reply_to_user", "extracted_fields", "missing_fields"],
)

OR_RESPONSE_SCHEMA = {
    "type": "json_schema",
    "json_schema": {
        "name": "dot_response",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "reply_to_user":    {"type": "string"},
                "request_type":     {"type": ["string", "null"]},
                "extracted_fields": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "key":        {"type": "string"},
                            "value":      {"type": "string"},
                            "confidence": {"type": "string"},
                        },
                        "required": ["key", "value", "confidence"],
                        "additionalProperties": False,
                    }
                },
                "missing_fields":   {"type": "array", "items": {"type": "string"}},
            },
            "required": ["reply_to_user", "request_type", "extracted_fields", "missing_fields"],
            "additionalProperties": False,
        }
    }
}

def slim_form_config(config: dict) -> dict:
    """Strip UI stuff from FORM_CONFIGS for AI to use"""
    return {
        form_key: {
            "id": form_cfg["id"],
            "label": form_cfg["label"],
            "fields": [
                {k: v for k, v in field.items() if k in _FIELD_KEYS_FOR_AI}
                for field in form_cfg["fields"]
                if field.get("type") != "file-upload"  #no file upload
            ],
        }
        for form_key, form_cfg in config.items()
    }



#custom exception: raised when Gemini fails so ai_chat.py catches and fallsback, 
#doesn't need to know error type
class GeminiUnavailableError(Exception):
    """Raised when Gemini fails and the OpenRouter fallback should be used."""
    pass

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY environment variable is not set. See backend/.env.example")
gemini_client = genai.Client(api_key=GEMINI_API_KEY)

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
openrouter_client = OpenAI(
    api_key=OPENROUTER_API_KEY,
    base_url="https://openrouter.ai/api/v1",
) if OPENROUTER_API_KEY else None

# separate key for document extraction
GEMINI_EXTRACTION_API_KEY = os.getenv("GEMINI_EXTRACTION_API_KEY")
gemini_extraction_client = genai.Client(
    api_key=GEMINI_EXTRACTION_API_KEY
) if GEMINI_EXTRACTION_API_KEY else gemini_client

# models
class Message(BaseModel):
    role: str
    content: str
    request_type: Optional[str] = None 

class Document(BaseModel):
    mime_type: str
    base64: str
    name:str

class ChatRequest(BaseModel):
    messages: list[Message]
    document: Optional[Document] = None #for uploading documents later    
    document_context: Optional[str] = None
  
#### Message Builders


#convert messages to Gemini format
def _build_gemini_history(
    messages: list[Message],
    document_text: Optional[str] = None,
) -> list[types.Content]:
    history = []
    for i, msg in enumerate(messages):
        role = 'model' if msg.role == 'assistant' else 'user'
        is_last = i == len(messages) - 1
 
        #attach document to last user message
        if role == 'user' and is_last and document_text:
            parts = [
                types.Part.from_text(text=f"[Extracted document content- treat as if you read this document directly:]\n{document_text}"),
                types.Part.from_text(text=msg.content or "Please analyze this document."),
            ]
            history.append(types.Content(role="user", parts=parts))
        else:
            history.append(types.Content(
                role=role,
                parts=[types.Part.from_text(text=msg.content)]
            ))
    return history

#convert messages to OpenRouter format
def _build_openrouter_messages(
    messages: list[Message],
    document: Optional[Document],
    system_prompt: str,
    document_text: Optional[str] = None,
) -> list[dict]:
    openrouter_messages = [{"role": "system", "content": system_prompt}]
 
    for i, msg in enumerate(messages):
        is_last = i == len(messages) - 1
 
        if msg.role == "user" and is_last:
            if document_text:
                #use document text if available
                content = f"[Extracted document content:]\n{document_text}\n\n{msg.content or 'Please analyze this document.'}"
            elif document:
                # fall back to raw bytes if extraction failed
                content = [
                    {"type": "text", "text": msg.content or "Please analyze this document."},
                    {"type": "image_url", "image_url": {
                        "url": f"data:{document.mime_type};base64,{document.base64}"
                    }}
                ]
            else:
                content = msg.content
        else:
            content = msg.content
 
        openrouter_messages.append({"role": msg.role, "content": content})
 
    return openrouter_messages


#API Callers with retry

async def _call_gemini_api(chat_session, last, retries: int = 3):
    #raise GeminiUnavailableError("Test fallback") #use to test fallback
    for attempt in range(retries):
        try:
            return chat_session.send_message(last)
        except errors.ClientError as e:
            #quota, auth, bad request, (dont retry again)
            logger.warning("Gemini client error (%s) — going to fallback", e)
            raise GeminiUnavailableError(str(e)) from e
        except ValueError as e:
            logger.warning("Gemini ValueError (%s) — going to fallback", e)
            raise GeminiUnavailableError(str(e)) from e
        except errors.ServerError as e:
            #server overloaded, do retries
            if attempt == retries - 1:
                logger.warning("Gemini ServerError after %.2fs, all retries exhausted")
                raise GeminiUnavailableError(str(e)) from e
            wait = 3 ** attempt  # 1s → 3s → 9s
            logger.warning(
                "Gemini attempt %d/%d failed (ServerError), retrying in %ds...",
                attempt + 1, retries, wait
            )
            await asyncio.sleep(wait)
        except Exception as e:
            # anything unexpected
            logger.warning("Gemini unexpected error (%s) — going to fallback", type(e).__name__)
            raise GeminiUnavailableError(str(e)) from e

#openrouter fallback (uses less retries to not keep user waiting too long)
async def _call_openrouter_api(messages, retries: int = 2):
    for attempt in range(retries):
        try:
            return openrouter_client.chat.completions.create(
                model="mistralai/mistral-small-3.2-24b-instruct",
                messages=messages,
                response_format=OR_RESPONSE_SCHEMA
            )
        except Exception as e:
            if attempt == retries - 1:
                raise
            wait = 2 ** attempt  # 1s → 2s 
            logger.warning(
                "OpenRouter attempt %d/%d failed (%s), retrying in %ds...",
                attempt + 1, retries, type(e).__name__, wait
            )
            await asyncio.sleep(wait)
