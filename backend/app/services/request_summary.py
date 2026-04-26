import os
import logging
import requests
from app.config.form_configs import FORM_CONFIGS
 
logger = logging.getLogger(__name__)

OPEN_SUMMARY_API_KEY = os.getenv("OPEN_SUMMARY_API_KEY")
if not OPEN_SUMMARY_API_KEY:
    logger.warning("OPEN_SUMMARY_API_KEY environment variable is not set. See backend/.env.example. Request summaries will be disabled.")
_SUMMARY_MODEL = "google/gemini-2.0-flash-001"
_OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

_EXCLUDED_FIELDS = {
    "supporting_documents",
    "supporting_documents_preloaded",
    "request_id",
    "request_type",
    "requester",
    "assignee",
    "status",
    "status_message",
    "submitted_at",
    "updated_at",
    "dueDate",
    "field_comments",
    "summary",
}

#build sumary from form config data 
def _build_prompt(request_type: str, form_data: dict) -> str:
    config = FORM_CONFIGS.get(request_type, {})
    label_map = {
        field["name"]: field["label"]
        for field in config.get("fields", [])
    }
    request_label = config.get("label", request_type.replace("_", " ").title())
 
    #build readable keys and values from form data
    field_lines = []
    for key, value in form_data.items():
        if key in _EXCLUDED_FIELDS:
            continue
        if value is None or value == "" or value == []:
            continue
        label = label_map.get(key, key.replace("_", " ").title())
        field_lines.append(f"- {label}: {value}")
 
    fields_text = "\n".join(field_lines) if field_lines else "No details provided."
 
    return (
        f"Summarize this {request_label} request in 20 words or fewer for a department administrator. "
        f"Be specific — mention key details like amounts, destinations, or purpose. "
        f"Write a single plain sentence with no labels or bullet points.\n\n"
        f"Request details:\n{fields_text}"
    )

#generate summary for request
def generate_request_summary(request_type: str, form_data: dict) -> str | None:
    if not OPEN_SUMMARY_API_KEY:
        return None
    try:
        prompt = _build_prompt(request_type, form_data)
        response = requests.post(
            _OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {OPEN_SUMMARY_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": _SUMMARY_MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 60,
                "temperature": 0.3,
            },
            timeout=15,
        )
        response.raise_for_status()
        summary = response.json()["choices"][0]["message"]["content"].strip()
        if summary:
            logger.info("Generated summary for %s request: %s", request_type, summary)
        return summary or None
    except Exception as e:
        # Summary generation is best-effort, never block request submission
        logger.warning("Summary generation failed for request type '%s': %s", request_type, e)
        return None
