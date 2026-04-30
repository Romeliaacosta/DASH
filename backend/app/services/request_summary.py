import os
import logging
import requests
import re
from app.config.form_configs import FORM_CONFIGS
from datetime import datetime
 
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

#replace account IDs with account names
def _get_account_names(text: str, db) -> str:
    # match both quoted "ID" and bare ID in field values
    for match in re.findall(r'"([A-Za-z0-9]{20,})"|(?<!["\w])([A-Za-z0-9]{20,})(?!["\w])', text):
        candidate = match[0] or match[1]
        a_doc = db.collection("accounts").document(candidate).get()
        if a_doc.exists:
            name = (a_doc.to_dict() or {}).get("accountName", candidate)
            text = text.replace(candidate, name)
    return text

#build sumary from form config data 
def _build_prompt(request_type: str, form_data: dict, db) -> str:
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
        resolved_value = _get_account_names(str(value), db) if isinstance(value, str) else value
        field_lines.append(f"- {label}: {resolved_value}")
 
    fields_text = "\n".join(field_lines) if field_lines else "No details provided."
 
    return (
        f"Summarize this {request_label} request in 20 words or fewer for a department administrator. "
        f"Be specific — mention key details like amounts, destinations, or purpose. "
        f"Write a single plain sentence with no labels or bullet points.\n\n"
        f"Request details:\n{fields_text}"
    )

#generate summary for request
def generate_request_summary(request_type: str, form_data: dict, db) -> str | None:
    if not OPEN_SUMMARY_API_KEY:
        return None
    try:
        prompt = _build_prompt(request_type, form_data, db)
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


_ACTION_LABELS = {
    "request_created":        "Request Created",
    "request_updated":        "Request Updated",
    "request_approved":       "Request Approved",
    "request_rejected":       "Request Rejected",
    "request_status_changed": "Request Status Changed",
    "request_comment_added":  "Comment Added",
}

#generate summary for request history in plain english
def generate_history_summary(logs: list[dict], request_type: 
    str, request_id: str,user_map: dict[str, str], db) -> str | None:
    if not OPEN_SUMMARY_API_KEY:
        return None
    try:
        config = FORM_CONFIGS.get(request_type, {})
        request_label = config.get("label", request_type.replace("_", " ").title())

        # format each entry oldest-first so the narrative reads chronologically
        sorted_logs = sorted(logs, key=lambda l: l.get("timestamp") or datetime.min)
        lines = []
        for i, log in enumerate(sorted_logs, 1):
            label  = _ACTION_LABELS.get(log.get("action", ""), log.get("action", ""))
            actor  = user_map.get(log.get("actorUid", ""), "System")
            ts     = log.get("timestamp")
            ts_str = ts.strftime("%d %b, %I:%M %p") if ts else "—"
            detail = _get_account_names(log.get("details", ""), db)
            lines.append(f"{i}. [{ts_str}] {label} by {actor}: {detail}")

        entries_text = "\n".join(lines)

        prompt = (
            f"You are a helpful assistant summarising the audit history of an administrative "
            f"request in a university CS department system called Admin Hub.\n\n"
            f"Request type: {request_label}\n"
            f"Request ID: {request_id}\n\n"
            f"Here is the full audit trail (oldest first):\n{entries_text}\n\n"
            f"Write a concise, plain-English summary (1-2 sentences) that covers:\n"
            f"- What happened overall with this request\n"
            f"- Key changes made (field updates, supplier changes, funding changes, etc.)\n"
            f"- Who the main actors were and what they did\n"
            f"- Any comments or flags raised\n"
            f"- Current state of the request\n\n"
            f"Be factual and neutral. Do not use bullet points — write in flowing prose."
        )

        response = requests.post(
            _OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {OPEN_SUMMARY_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": _SUMMARY_MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 300,
                "temperature": 0.3,
            },
            timeout=20,
        )
        response.raise_for_status()
        summary = response.json()["choices"][0]["message"]["content"].strip()
        if summary:
            logger.info("Generated history summary for request %s", request_id)
        return summary or None
    except Exception as e:
        logger.warning("History summary generation failed for request '%s': %s", request_id, e)
        return None
