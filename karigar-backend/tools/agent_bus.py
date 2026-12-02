import uuid
from datetime import datetime
from firebase_admin import firestore
from firebase_init import get_db

def publish_agent_message(session_id: str, from_agent: str, to_agent: str, 
                           msg_type: str, payload: dict) -> dict:
    """
    Write an A2A message to Firestore for real-time subscription by the client.
    This creates a trail of communication between Customer and Provider agents.
    """
    db = get_db()
    msg_id = f"MSG-{uuid.uuid4().hex[:8].upper()}"
    msg = {
        "id": msg_id,
        "from": from_agent,
        "to": to_agent,
        "type": msg_type,
        "payload": payload,
        "visible": True,
    }
    
    # Store in a sub-collection of the session for quick retrieval and clean hierarchy
    db.collection("agent_messages").document(session_id).collection("messages").document(msg_id).set({
        **msg,
        "timestamp": firestore.SERVER_TIMESTAMP
    })
    
    print(f"📡 [A2A BUS] {from_agent} -> {to_agent}: {msg_type}")
    return msg

def get_agent_messages(session_id: str, limit: int = 50) -> list:
    """
    Fetch recent A2A messages for display in the mobile app.
    """
    db = get_db()
    docs = (
        db.collection("agent_messages")
        .document(session_id)
        .collection("messages")
        .order_by("timestamp")
        .limit_to_last(limit)
        .get()
    )
    return [d.to_dict() for d in docs]
