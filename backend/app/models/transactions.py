from datetime import datetime, timezone
from app.firebase import get_firestore_client


def create_transaction(
    request_id: str,
    request_type: str,
    account_id: str,
    account_name: str,
    sub_account_id: str,
    sub_account_name: str,
    amount: float,
    tx_type: str,
    performed_by: str,
    description: str = "",
):
    """
    Write a transaction record to the transactions Firestore collection.

    Args:
        request_id: The request that triggered this transaction (e.g. "PO5")
        request_type: e.g. "purchase_order"
        account_id: Firestore doc ID of the account
        account_name: Denormalized account name for display
        sub_account_id: Sub-account ID within the account
        sub_account_name: Denormalized sub-account name for display
        amount: The debit/credit amount (always positive)
        tx_type: "debit" or "credit"
        performed_by: UID of the user who approved the request
        description: Optional description

    Returns:
        The Firestore document ID of the new transaction
    """
    db = get_firestore_client()

    tx_data = {
        "request_id": request_id,
        "request_type": request_type,
        "account_id": account_id,
        "account_name": account_name,
        "sub_account_id": sub_account_id,
        "sub_account_name": sub_account_name,
        "amount": amount,
        "type": tx_type,
        "performed_by": performed_by,
        "description": description,
        "timestamp": datetime.now(timezone.utc),
    }

    doc_ref = db.collection("transactions").document()
    doc_ref.set(tx_data)
    return doc_ref.id
