import os
import anthropic
import json
from fastAPI import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional
from ..config.form_configs import FORM_CONFIGS  

router = APIRouter()
client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))


class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[Message]
    document: Optional[Document] = None #for uploading documents later

    SYSTEM_PROMPT = f"""
    You are an administrative request assistant for a University's CS department.
    Your job is to extract structured data from the user's messages and optionally uploaded documents,
    identify which request type matches the user's request and uploaded documents,
    and ask for any missing required information.

    The following are the available form types and their required fields:
    {json.dumps(FORM_CONFIGS, indent=2)}

    Always respond with valid JSON in this format::
    {{
        "reply_to_user": "Your conversational reply here",
        "request_type": "Travel Authorization" or "Purchase Order" or Null,
        "extracted_fields": {{"field_name": "value or empty string}},
        "missing_fields": ["field_name1", "field_name2", ...]
    }}

    Do not include any other text or comments outside the JSON object.
    """

@router.post("/api/ai-chat")
async def chat(body: ChatRequest):
    #prepare the messages list for Claude API
    messages = []

    for i, msg in enumerate(body.messages):
        #if this is the last message and a document was attached, add it 
        if msg.role == "user" and i == len(body.messages) - 1 and body.document:
            messages.append( {
                "role": "user",
                "content": [
                    {
                        "type": "image", 
                        "source": {
                            "type": "base64",
                            "media_type": body.document.mimeType,
                            "data": body.document.base64,
                        }
                    },
                    {
                        "type": "text", 
                        "text": msg.content or "Please analyze this document."
                    }
                ]

            })
        else: 
            messages.append({
                "role": msg.role,
                "content": msg.content   
            })
    
    response = client.messages.create(
        model = "claude-sonnet-3-5-sonnet-20260319",
        max_tokens = 1024,
        system = SYSTEM_PROMPT,
        messages = messages,
    )

    #parse the response
    raw = response.content[0].text
    data = json.loads(raw)
    return data


