import os
import google.generativeai as genai
import json
from fastapi import APIRouter, HTTPException
from ..config.form_configs import FORM_CONFIGS
from pydantic import BaseModel
from typing import Optional
import base64


router = APIRouter()
genai.configure(api_key=os.getenv("AIzaSyAhpP3AQn-lTEXgf9vI4TUdzkSdaBs_C88"))
gemmini = genai.GenerativeModel("gemini-2.5-flash")

SYSTEM_PROMPT = f"""
    You are an administrative request assistant for a University's CS department.
    Your job is to extract structured data from the user's messages and optionally uploaded documents,
    identify which request type matches the user's request and uploaded documents,
    and ask for any missing required information.

    The following are the available form types and their required fields:
    {json.dumps(FORM_CONFIGS, indent=2)}

    Always respond with valid JSON in this format:
    {{
        "reply_to_user": "Your conversational reply here",
        "request_type": "Travel Authorization" or "Purchase Order" or Null,
        "extracted_fields": {{"field_name": "value or empty string}},
        "missing_fields": ["field_name1", "field_name2", ...]
    }}

    Do not include any other text or comments outside the JSON object.
    """

class Message(BaseModel):
    role: str
    content: str

class Document(BaseModel):
    mimeType: str
    base64: str
    name:str

class ChatRequest(BaseModel):
    messages: list[Message]
    document: Optional[Document] = None #for uploading documents later    

@router.post("/api/ai-chat")
async def chat(body: ChatRequest):
    #prepare the messages list for gemini API
    try: 
        history = []
        for i, msg in enumerate(body.messages):
            role = 'model' if msg.role =='assistant' else 'user'
            is_last = i == len(body.messages) - 1

            #attach the document if exists to last user message
            if role == 'user' and is_last and body.document:
                image_bytes = base64.b64decode(body.document.base64)
                parts = [
                    {"mimeType": body.document.mimeType, "data": image_bytes},
                    msg.content or "Please analyze this document.",
                ]

                history.append({"role":"user", "parts": parts})
            else:
                history.append({"role": role, "parts": [msg.content]})
            
        last = history[-1]["parts"]
        past = history[:-1]

        chat_session = gemini.start_chat(history = past)
        response = chat_session.send_message({SYSTEM_PROMPT: last})
        raw = response.text.strip()


        data = json.loads(raw)
        return data


    except json.JSONDecodeError:
        raise HTTPException(
            status_code=500, 
            detail= "AI returned an unexpected JSON format.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
