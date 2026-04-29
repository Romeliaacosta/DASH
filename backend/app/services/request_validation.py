"""
This file uses an LLM to validate the form data after hitting submit.
Runs after the rule-bsed checks in formValidators.js

Returns warnings- should not block submission.
The user then must acknowledge warnings before proceeding.
Warnings are stored in Firestore for future reference.
"""

import os
import logging
import base64
import requests as http_requests
from app.config.form_configs import FORM_CONFIGS
from app.firebase import get_firestore_client
 
logger = logging.getLogger(__name__)
 
OPEN_SUMMARY_API_KEY = os.getenv("OPEN_SUMMARY_API_KEY")
_VALIDATION_MODEL    = "gemini-2.5-flash"
_OPENROUTER_URL      = "https://openrouter.ai/api/v1/chat/completions"
_CHECK_INSTRUCTIONS = {
    "travel_authorization": (
            "Check that:\n"
            "- The travel justification clearly relates to an academic or research purpose and is descriptive.\n"
            "- The estimated cost seems reasonable for the destination and trip duration.\n"
            "- The flight selection mentions a plausible airline and flight number.\n"
            "- If documents are present, check they are relevant to the travel request.\n"
        ),
        "reimbursement_travel": (
            "Check that:\n"
            "- Any receipt or invoice dates fall within the linked TA travel window (start–end dates).\n"
            "- The receipt amounts match the claimed reimbursement amount.\n"
            "- The expense description matches what is shown on the receipts.\n"
            "- If no documents are present, note that receipts are required but do not block.\n"
        ),
        "reimbursement_other": (
            "Check that:\n"
            "- The expense type matches what is shown on the uploaded receipts.\n"
            "- The receipt amounts match the claimed total amount.\n"
            "- The justification clearly explains why this expense is necessary.\n"
        ),
        "appointment": (
            "Check that:\n"
            "- The justification explains the role and why the student is being appointed.\n"
            "- The salary rate and total cost are consistent with the appointment dates "
            "(e.g. rate × expected hours ≈ total cost).\n"
            "- The student email domain matches a UTEP address.\n"
            "- If documents are present, check they are relevant appointment forms.\n"
        ),
        "snoa": (
            "Check that:\n"
            "- The justification clearly explains the award purpose.\n"
            "- The award amount seems reasonable for a student notice of award.\n"
            "- The student email domain matches a UTEP address.\n"
            "- If a tuition statement is uploaded, check the amount is consistent with the award.\n"
        ),
        "stipend": (
            "Check that:\n"
            "- The justification clearly explains why a stipend is being issued.\n"
            "- The stipend amount seems reasonable for the stated purpose.\n"
            "- The student email domain matches a UTEP address.\n"
            "- If a memo is uploaded, check it supports the stipend request.\n"
        ),
        "transfer": (
            "Check that:\n"
            "- The justification clearly explains why a fund transfer is necessary.\n"
            "- The justification does not contradict the transfer amount.\n"
            "- If documents are present, check they support the transfer request.\n"
        ),
        "purchase_order": (
            "Check that:\n"
            "- The justification explains why these items are needed.\n"
            "- The preferred supplier seems appropriate for the items listed.\n"
            "- If vendor quotes are uploaded, check the quoted prices match the line items.\n"
        ),
        "voucher": (
            "Check that:\n"
            "- The justification clearly explains the payment purpose.\n"
            "- If an invoice is uploaded, the invoice amount matches the total amount field.\n"
            "- The payment type (vendor vs interdepartmental) is consistent with the justification.\n"
        )
}


###Prompt Builders

def _fmt_fields(fields: dict, form_type: str) -> str:
    """Build a readable field list from the submitted values."""
    config   = FORM_CONFIGS.get(form_type, {})
    label_map = {f["name"]: f["label"] for f in config.get("fields", [])}
    lines = []
    for key, val in fields.items():
        if val is None or val == "" or val == []:
            continue
        label = label_map.get(key, key.replace("_", " ").title())
        lines.append(f"- {label}: {val}")
    return "\n".join(lines) or "No fields provided."

def _build_prompt(form_type: str, fields: dict, ta_data: dict | None, has_docs: bool) -> str:
    """
    Build a validation prompt for the given form type.
    ta_data is only set for reimbursement_travel (the linked TA document).
    """
    field_text = _fmt_fields(fields, form_type)
    config     = FORM_CONFIGS.get(form_type, {})
    form_label = config.get("label", form_type.replace("_", " ").title())
 
    doc_instruction = (
        "Uploaded documents are included as images/PDFs. Cross-check them against the fields."
        if has_docs else
        "No documents were uploaded. Only validate field coherence — do not flag missing documents."
    )
 
    # TA context block for travel reimbursements
    ta_block = ""
    if ta_data:
        ta_block = (
            f"\nLinked Travel Authorization data:\n"
            f"- Destination: {ta_data.get('destination', 'N/A')}\n"
            f"- Travel Start Date: {ta_data.get('travel_start_date', 'N/A')}\n"
            f"- Travel End Date: {ta_data.get('travel_end_date', 'N/A')}\n"
            f"- Estimated Cost: {ta_data.get('total_amount', 'N/A')}\n"
        )
 
    # Per-form check instructions
    check_instructions = _CHECK_INSTRUCTIONS.get(form_type, "Check for any obvious inconsistencies between the fields.\n")
 
    return (
        f"You are validating a {form_label} request submitted to a university CS department "
        f"administrative system before it is sent for review.\n\n"
        f"{doc_instruction}\n\n"
        f"Submitted fields:\n{field_text}\n"
        f"{ta_block}\n"
        f"{check_instructions}\n"
        f"Return ONLY a JSON array of warnings. Each warning must have:\n"
        f"  - \"field\": the field name this warning relates to (use the exact field name from the form, "
        f"or \"supporting_documents\" for document issues, or \"general\" for overall issues)\n"
        f"  - \"issue\": a short, plain-English description of the problem (1-2 sentences max)\n\n"
        f"Rules:\n"
        f"- Return an empty array [] if everything looks consistent.\n"
        f"- Do NOT flag missing required fields — those are handled elsewhere.\n"
        f"- Do NOT invent problems. Only flag clear, specific inconsistencies.\n"
        f"- Do NOT include any explanation, preamble, or markdown — return raw JSON only.\n\n"
        f"Example output:\n"
        f'[{{"field": "total_amount", "issue": "Receipt shows $320.00 but the claimed amount is $450.00."}}]\n'
    )

###Document handling
def _encode_documents(documents: list[dict]) -> list[dict]:
    """
    Convert incoming document dicts for gemini api
    Each doc has: { name, media_type, data (base64 string) }
    Supports image and pdf
    """
    blocks = []
    for doc in documents:
        media_type = doc.get("media_type", "")
        b64_data   = doc.get("data", "")
        if not b64_data:
            continue
        if media_type.startswith("image/"):
            blocks.append({
                "type": "image_url",
                "image_url": {"url": f"data:{media_type};base64,{b64_data}"},
            })
        elif media_type == "application/pdf":
            #Gemini via OpenRouter accepts PDFs as base64 image_url with pdf mime
            blocks.append({
                "type": "image_url",
                "image_url": {"url": f"data:application/pdf;base64,{b64_data}"},
            })
    return blocks

###TA Lookup for Travel Reimbursement
def _fetch_ta_data(ta_id: str) -> dict | None:
    if not ta_id:
        return None
    try:
        db  = get_firestore_client()
        doc = db.collection("requests").document(ta_id).get()
        if doc.exists:
            data = doc.to_dict() or {}
            if data.get("request_type") == "travel_authorization":
                return data
    except Exception as e:
        logger.warning("Failed to fetch TA document '%s': %s", ta_id, e)
    return None
 

def validate_request(form_type: str, fields: dict, documents: list[dict]) -> list[dict]:
    """
    Run LLM validation for a request before submission.
    """
    if not OPEN_SUMMARY_API_KEY:
        logger.warning("OPEN_SUMMARY_API_KEY not set — skipping LLM validation.")
        return []
 
    try:
        # fetch linked TA for travel reimbursements
        ta_data = None
        if form_type == "reimbursement_travel":
            ta_id   = fields.get("travel_authorization_reference")
            ta_data = _fetch_ta_data(ta_id)
 
        has_docs       = bool(documents)
        prompt         = _build_prompt(form_type, fields, ta_data, has_docs)
        doc_blocks     = _encode_documents(documents)
 
        # build message content (text prompt first, then document blocks)
        content = [{"type": "text", "text": prompt}] + doc_blocks
 
        response = http_requests.post(
            _OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {OPEN_SUMMARY_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model":       _VALIDATION_MODEL,
                "messages":    [{"role": "user", "content": content}],
                "max_tokens":  400,
                "temperature": 0.1,  # low temp for deterministic structured output
            },
            timeout=20,
        )
        response.raise_for_status()
 
        raw = response.json()["choices"][0]["message"]["content"].strip()
 
        # strip markdown fences if the model wraps in ```json ... ```
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
            raw = raw.strip()
 
        import json
        warnings = json.loads(raw)
 
        if not isinstance(warnings, list):
            logger.warning("LLM returned non-list validation response: %s", raw)
            return []
 
        # clean up and keep only fields and issues 
        return [
            w for w in warnings
            if isinstance(w, dict) and "field" in w and "issue" in w
        ]
 
    except Exception as e:
        # validation is best-effort — never block submission on LLM failure
        logger.warning("LLM validation failed for form type '%s': %s", form_type, e)
        return []