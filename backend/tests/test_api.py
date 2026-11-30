"""End-to-end API tests, including the realtime receipt flow between two
users over WebSockets. Run: `pytest -q` from backend/."""
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["AUTO_SEED"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def login(client, phone: str, name: str | None = None) -> tuple[str, dict]:
    assert client.post("/api/auth/request-otp", json={"phone": phone}).json()["dev_code"] == "123456"
    res = client.post("/api/auth/verify-otp", json={"phone": phone, "code": "123456"}).json()
    token = res["token"]
    if name:
        user = client.patch("/api/users/me", json={"display_name": name}, headers=auth(token)).json()
        return token, user
    return token, res["user"]


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def receive_until(ws, event_type: str, limit: int = 10) -> dict:
    for _ in range(limit):
        event = ws.receive_json()
        if event["type"] == event_type:
            return event
    raise AssertionError(f"no {event_type} event")


def test_onboarding_and_session(client):
    assert client.post("/api/auth/verify-otp", json={"phone": "+15551112222", "code": "000000"}).status_code == 400
    res = client.post("/api/auth/verify-otp", json={"phone": "+1 555 111 2222", "code": "123456"}).json()
    assert res["is_new_user"] is True and res["user"]["phone"] == "+15551112222"
    token = res["token"]
    me = client.patch("/api/users/me", json={"display_name": "Test User", "username": "tester.01"}, headers=auth(token))
    assert me.status_code == 200 and me.json()["username"] == "tester.01"
    # Logging in again is not "new" anymore.
    again = client.post("/api/auth/verify-otp", json={"phone": "+15551112222", "code": "123456"}).json()
    assert again["is_new_user"] is False
    client.post("/api/auth/logout", headers=auth(token))
    assert client.get("/api/users/me", headers=auth(token)).status_code == 401


def test_direct_messaging_with_receipts_over_websocket(client):
    alice_t, alice = login(client, "+15550000101", "Alice")
    bob_t, bob = login(client, "+15550000102", "Bob")

    added = client.post("/api/contacts", json={"phone": "+15550000102"}, headers=auth(alice_t))
    assert added.status_code == 201 and added.json()["is_contact"]

    conv = client.post("/api/conversations/direct", json={"user_id": bob["id"]}, headers=auth(alice_t)).json()
    # Same pair -> same conversation (direct_key is unique).
    assert client.post("/api/conversations/direct", json={"user_id": alice["id"]}, headers=auth(bob_t)).json()["id"] == conv["id"]

    with client.websocket_connect(f"/ws?token={alice_t}") as a_ws, client.websocket_connect(f"/ws?token={bob_t}") as b_ws:
        assert receive_until(a_ws, "presence")["user_id"] == bob["id"]  # Bob came online

        sent = client.post(
            f"/api/conversations/{conv['id']}/messages",
            json={"body": "hello bob", "client_id": "c-1"},
            headers=auth(alice_t),
        ).json()
        assert sent["status"] == "sent"

        # Idempotent retry returns the same row.
        retry = client.post(f"/api/conversations/{conv['id']}/messages",
                            json={"body": "hello bob", "client_id": "c-1"}, headers=auth(alice_t)).json()
        assert retry["id"] == sent["id"]

        incoming = receive_until(b_ws, "message.new")["message"]
        assert incoming["body"] == "hello bob" and incoming["status"] is None

        # Typing indicator relays to the other member.
        b_ws.send_json({"type": "typing", "conversation_id": conv["id"], "is_typing": True})
        assert receive_until(a_ws, "typing")["user_id"] == bob["id"]

        # Bob's client acks -> Alice sees "delivered".
        b_ws.send_json({"type": "delivered", "message_ids": [incoming["id"]]})
        status = receive_until(a_ws, "message.status")
        assert status["updates"] == [{"id": sent["id"], "status": "delivered"}]

        # Bob's unread badge, then he opens the chat -> "read".
        bob_list = client.get("/api/conversations", headers=auth(bob_t)).json()
        assert bob_list[0]["unread_count"] == 1
        client.post(f"/api/conversations/{conv['id']}/read", json={"message_id": incoming["id"]}, headers=auth(bob_t))
        assert receive_until(a_ws, "message.status")["updates"][0]["status"] == "read"
        assert client.get("/api/conversations", headers=auth(bob_t)).json()[0]["unread_count"] == 0

        # Reactions and quoted replies.
        client.put(f"/api/messages/{sent['id']}/reaction", json={"emoji": "❤️"}, headers=auth(bob_t))
        assert receive_until(a_ws, "message.reactions")["reactions"] == [{"user_id": bob["id"], "emoji": "❤️"}]
        reply = client.post(f"/api/conversations/{conv['id']}/messages",
                            json={"body": "hi!", "reply_to_id": sent["id"]}, headers=auth(bob_t)).json()
        assert reply["reply_to"]["body"] == "hello bob"

        # Only the sender can delete for everyone.
        assert client.delete(f"/api/messages/{sent['id']}", headers=auth(bob_t)).status_code == 403
        assert client.delete(f"/api/messages/{sent['id']}", headers=auth(alice_t)).status_code == 204
        assert receive_until(b_ws, "message.deleted")["message_id"] == sent["id"]

    history = client.get(f"/api/conversations/{conv['id']}/messages", headers=auth(alice_t)).json()
    assert [m["deleted"] for m in history["messages"]] == [True, False]


def test_group_admin_controls(client):
    owner_t, owner = login(client, "+15550000201", "Owner")
    m1_t, m1 = login(client, "+15550000202", "Member One")
    _, m2 = login(client, "+15550000203", "Member Two")

    group = client.post("/api/conversations/group", json={"title": "Team", "member_ids": [m1["id"]]},
                        headers=auth(owner_t)).json()
    assert group["my_role"] == "admin" and len(group["members"]) == 2

    # Non-admins can't add or remove.
    assert client.post(f"/api/conversations/{group['id']}/members", json={"user_ids": [m2["id"]]},
                       headers=auth(m1_t)).status_code == 403
    added = client.post(f"/api/conversations/{group['id']}/members", json={"user_ids": [m2["id"]]},
                        headers=auth(owner_t)).json()
    assert len(added["members"]) == 3

    client.post(f"/api/conversations/{group['id']}/messages", json={"body": "hi team"}, headers=auth(owner_t))
    assert client.get(f"/api/conversations/{group['id']}", headers=auth(m1_t)).json()["unread_count"] == 1

    assert client.delete(f"/api/conversations/{group['id']}/members/{m2['id']}",
                         headers=auth(owner_t)).status_code == 204
    # Owner leaves -> the remaining longest-standing member becomes admin.
    client.delete(f"/api/conversations/{group['id']}/members/{owner['id']}", headers=auth(owner_t))
    after = client.get(f"/api/conversations/{group['id']}", headers=auth(m1_t)).json()
    assert after["my_role"] == "admin" and len(after["members"]) == 1
    assert client.get(f"/api/conversations/{group['id']}", headers=auth(owner_t)).status_code == 404

    events = [m["meta"]["event"] for m in
              client.get(f"/api/conversations/{group['id']}/messages", headers=auth(m1_t)).json()["messages"]
              if m["kind"] == "system"]
    assert events == ["group_created", "member_added", "member_removed", "member_left"]


def test_disappearing_messages_and_search(client):
    t, _ = login(client, "+15550000301", "Solo")
    me = client.get("/api/users/me", headers=auth(t)).json()
    note = client.post("/api/conversations/direct", json={"user_id": me["id"]}, headers=auth(t)).json()
    assert note["is_note_to_self"]
    client.patch(f"/api/conversations/{note['id']}", json={"disappearing_seconds": 30}, headers=auth(t))
    msg = client.post(f"/api/conversations/{note['id']}/messages", json={"body": "secret pineapple"},
                      headers=auth(t)).json()
    assert msg["expires_at"] is not None
    hits = client.get("/api/search", params={"q": "pineapple"}, headers=auth(t)).json()
    assert hits["messages"][0]["message"]["id"] == msg["id"]


def test_attachment_upload(client):
    t, _ = login(client, "+15550000401", "Uploader")
    me = client.get("/api/users/me", headers=auth(t)).json()
    note = client.post("/api/conversations/direct", json={"user_id": me["id"]}, headers=auth(t)).json()
    up = client.post("/api/attachments", files={"file": ("a.txt", b"hello", "text/plain")}, headers=auth(t)).json()
    msg = client.post(f"/api/conversations/{note['id']}/messages", json={"attachment_ids": [up["id"]]},
                      headers=auth(t)).json()
    assert msg["attachments"][0]["file_name"] == "a.txt"
    assert client.get(msg["attachments"][0]["url"]).content == b"hello"
