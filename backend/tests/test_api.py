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


def test_edit_forward_and_delete_scopes(client):
    a_t, alice = login(client, "+15550000401", "Ava")
    b_t, bob = login(client, "+15550000402", "Ben")
    _, cara = login(client, "+15550000403", "Cara")
    ab = client.post("/api/conversations/direct", json={"user_id": bob["id"]}, headers=auth(a_t)).json()
    ac = client.post("/api/conversations/direct", json={"user_id": cara["id"]}, headers=auth(a_t)).json()
    msg = client.post(f"/api/conversations/{ab['id']}/messages", json={"body": "helo"}, headers=auth(a_t)).json()

    with client.websocket_connect(f"/ws?token={b_t}") as b_ws:
        # Edit: only the sender, and the other side hears about it live.
        assert client.patch(f"/api/messages/{msg['id']}", json={"body": "hi"}, headers=auth(b_t)).status_code == 403
        edited = client.patch(f"/api/messages/{msg['id']}", json={"body": "hello"}, headers=auth(a_t)).json()
        assert edited["body"] == "hello" and edited["edited_at"]
        event = receive_until(b_ws, "message.edited")
        assert event["message_id"] == msg["id"] and event["body"] == "hello"

    # Forward a copy into another chat.
    fwd = client.post(f"/api/messages/{msg['id']}/forward", json={"conversation_ids": [ac["id"]]}, headers=auth(a_t))
    assert fwd.status_code == 201
    copy = fwd.json()[0]
    assert copy["conversation_id"] == ac["id"] and copy["body"] == "hello" and copy["is_forwarded"] is True
    # Can't forward into a chat you're not in.
    other = client.post("/api/conversations/direct", json={"user_id": cara["id"]}, headers=auth(b_t)).json()
    assert client.post(f"/api/messages/{msg['id']}/forward", json={"conversation_ids": [other["id"]]}, headers=auth(a_t)).status_code == 404

    # Delete for me: gone for Bob only.
    assert client.delete(f"/api/messages/{msg['id']}?scope=me", headers=auth(b_t)).status_code == 204
    bob_msgs = client.get(f"/api/conversations/{ab['id']}/messages", headers=auth(b_t)).json()["messages"]
    assert all(m["id"] != msg["id"] for m in bob_msgs)
    alice_msgs = client.get(f"/api/conversations/{ab['id']}/messages", headers=auth(a_t)).json()["messages"]
    assert any(m["id"] == msg["id"] and not m["deleted"] for m in alice_msgs)

    # Delete for everyone: sender only, leaves a tombstone.
    assert client.delete(f"/api/messages/{msg['id']}", headers=auth(b_t)).status_code == 403
    assert client.delete(f"/api/messages/{msg['id']}?scope=everyone", headers=auth(a_t)).status_code == 204
    alice_msgs = client.get(f"/api/conversations/{ab['id']}/messages", headers=auth(a_t)).json()["messages"]
    assert any(m["id"] == msg["id"] and m["deleted"] and m["body"] == "" for m in alice_msgs)


def test_export_chat_history(client):
    a_t, _ = login(client, "+15550000501", "Exporter")
    me_conv = client.post("/api/conversations/direct", json={"user_id": client.get("/api/users/me", headers=auth(a_t)).json()["id"]}, headers=auth(a_t)).json()
    client.post(f"/api/conversations/{me_conv['id']}/messages", json={"body": "remember milk"}, headers=auth(a_t))
    res = client.get("/api/users/me/export", headers=auth(a_t))
    assert res.status_code == 200 and "attachment" in res.headers["content-disposition"]
    data = res.json()
    note = next(c for c in data["conversations"] if c["type"] == "note_to_self")
    assert note["messages"][0]["body"] == "remember milk" and note["messages"][0]["from"] == "me"


def test_keep_muted_chats_archived(client):
    a_t, _ = login(client, "+15550000601", "Muter")
    b_t, bob = login(client, "+15550000602", "Talker")
    _, me = login(client, "+15550000601")
    conv = client.post("/api/conversations/direct", json={"user_id": me["id"]}, headers=auth(b_t)).json()
    client.patch(f"/api/conversations/{conv['id']}/me", json={"is_muted": True, "is_archived": True}, headers=auth(a_t))
    assert client.patch("/api/users/me", json={"keep_muted_archived": True}, headers=auth(a_t)).json()["keep_muted_archived"]
    client.post(f"/api/conversations/{conv['id']}/messages", json={"body": "ping"}, headers=auth(b_t))
    assert client.get(f"/api/conversations/{conv['id']}", headers=auth(a_t)).json()["is_archived"] is True
    # Turned off: a new message brings the chat back, like Signal's default.
    client.patch("/api/users/me", json={"keep_muted_archived": False}, headers=auth(a_t))
    client.post(f"/api/conversations/{conv['id']}/messages", json={"body": "ping 2"}, headers=auth(b_t))
    assert client.get(f"/api/conversations/{conv['id']}", headers=auth(a_t)).json()["is_archived"] is False


def test_header_menu_mute_unread_and_delete_chat(client):
    a_t, _ = login(client, "+15550000701", "Menu User")
    b_t, _ = login(client, "+15550000702", "Other User")
    _, me = login(client, "+15550000701")
    conv = client.post("/api/conversations/direct", json={"user_id": me["id"]}, headers=auth(b_t)).json()
    cid = conv["id"]
    url = f"/api/conversations/{cid}"
    msg = client.post(f"{url}/messages", json={"body": "one"}, headers=auth(b_t)).json()

    # Timed mute: reported with its end time; a past time is refused.
    r = client.patch(f"{url}/me", json={"is_muted": True, "muted_until": "2999-01-01T00:00:00Z"}, headers=auth(a_t)).json()
    assert r["is_muted"] is True and r["muted_until"].startswith("2999-01-01")
    bad = client.patch(f"{url}/me", json={"is_muted": True, "muted_until": "2000-01-01T00:00:00Z"}, headers=auth(a_t))
    assert bad.status_code == 422
    # "Always" clears the end time; Unmute clears both.
    r = client.patch(f"{url}/me", json={"is_muted": True}, headers=auth(a_t)).json()
    assert r["is_muted"] is True and r["muted_until"] is None
    assert client.patch(f"{url}/me", json={"is_muted": False}, headers=auth(a_t)).json()["is_muted"] is False

    # Mark as unread survives until the chat is read again.
    client.post(f"{url}/read", json={"message_id": msg["id"]}, headers=auth(a_t))
    r = client.patch(f"{url}/me", json={"marked_unread": True}, headers=auth(a_t)).json()
    assert r["marked_unread"] is True and r["unread_count"] == 0
    client.post(f"{url}/read", json={"message_id": msg["id"]}, headers=auth(a_t))
    assert client.get(url, headers=auth(a_t)).json()["marked_unread"] is False

    # Delete chat: history gone for me only, chat leaves my list until a new message.
    assert client.delete(f"{url}/messages", headers=auth(a_t)).status_code == 204
    assert cid not in [c["id"] for c in client.get("/api/conversations", headers=auth(a_t)).json()]
    assert client.get(f"{url}/messages", headers=auth(a_t)).json()["messages"] == []
    assert len(client.get(f"{url}/messages", headers=auth(b_t)).json()["messages"]) == 1
    client.post(f"{url}/messages", json={"body": "two"}, headers=auth(b_t))
    assert cid in [c["id"] for c in client.get("/api/conversations", headers=auth(a_t)).json()]
    assert [m["body"] for m in client.get(f"{url}/messages", headers=auth(a_t)).json()["messages"]] == ["two"]


def test_block_and_unblock_direct_chat(client):
    a_t, _ = login(client, "+15550000801", "Blocker")
    b_t, _ = login(client, "+15550000802", "Blocked One")
    _, me = login(client, "+15550000801")
    _, them = login(client, "+15550000802")
    conv = client.post("/api/conversations/direct", json={"user_id": me["id"]}, headers=auth(b_t)).json()
    url = f"/api/conversations/{conv['id']}"
    client.post(f"{url}/messages", json={"body": "before"}, headers=auth(b_t))

    assert client.put(f"/api/users/{them['id']}/block", headers=auth(a_t)).status_code == 204
    assert client.get(url, headers=auth(a_t)).json()["is_blocked"] is True
    # I can't message someone I blocked...
    assert client.post(f"{url}/messages", json={"body": "hi"}, headers=auth(a_t)).status_code == 403
    # ...and what they send is stored but hidden from me, and stays "sent" for them.
    sent = client.post(f"{url}/messages", json={"body": "while blocked"}, headers=auth(b_t)).json()
    assert sent["status"] == "sent"
    assert [m["body"] for m in client.get(f"{url}/messages", headers=auth(a_t)).json()["messages"]] == ["before"]

    assert client.delete(f"/api/users/{them['id']}/block", headers=auth(a_t)).status_code == 204
    assert client.get(url, headers=auth(a_t)).json()["is_blocked"] is False
    assert client.post(f"{url}/messages", json={"body": "hi again"}, headers=auth(a_t)).status_code in (200, 201)


def test_nickname_note_and_notification_settings(client):
    a_t, _ = login(client, "+15550000901", "Note Taker")
    b_t, _ = login(client, "+15550000902", "Noted Person")
    _, me = login(client, "+15550000901")
    _, them = login(client, "+15550000902")
    conv = client.post("/api/conversations/direct", json={"user_id": them["id"]}, headers=auth(a_t)).json()

    saved = client.post(
        "/api/contacts", json={"phone": them["phone"], "nickname": "Notey", "note": "met at the trek"}, headers=auth(a_t)
    ).json()
    assert saved["nickname"] == "Notey" and saved["note"] == "met at the trek"
    peer = client.get(f"/api/conversations/{conv['id']}", headers=auth(a_t)).json()["peer"]
    assert peer["note"] == "met at the trek"
    # Clearing the note leaves the nickname alone.
    assert client.post("/api/contacts", json={"phone": them["phone"], "note": ""}, headers=auth(a_t)).json()["nickname"] == "Notey"

    r = client.patch(
        f"/api/conversations/{conv['id']}/me", json={"while_muted": "calls", "unread_reminders": True}, headers=auth(a_t)
    ).json()
    assert r["while_muted"] == "calls" and r["unread_reminders"] is True
    bad = client.patch(f"/api/conversations/{conv['id']}/me", json={"while_muted": "everything"}, headers=auth(a_t))
    assert bad.status_code == 422


def test_per_chat_color(client):
    a_t, _ = login(client, "+15550000951", "Colour Fan")
    b_t, them = login(client, "+15550000952", "Other")
    conv = client.post("/api/conversations/direct", json={"user_id": them["id"]}, headers=auth(a_t)).json()
    url = f"/api/conversations/{conv['id']}/me"
    assert client.patch(url, json={"chat_color": "crimson"}, headers=auth(a_t)).json()["chat_color"] == "crimson"
    assert client.patch(url, json={"chat_color": "#12abEF"}, headers=auth(a_t)).json()["chat_color"] == "#12abEF"
    assert client.patch(url, json={"chat_color": "red; x"}, headers=auth(a_t)).status_code == 422
    assert client.patch(url, json={"chat_color": ""}, headers=auth(a_t)).json()["chat_color"] is None
    # The other member's view is unaffected.
    assert client.get(f"/api/conversations/{conv['id']}", headers=auth(b_t)).json()["chat_color"] is None


def test_pin_messages(client):
    a_t, _ = login(client, "+15550000961", "Pinner")
    b_t, them = login(client, "+15550000962", "Pin Friend")
    conv = client.post("/api/conversations/direct", json={"user_id": them["id"]}, headers=auth(a_t)).json()
    url = f"/api/conversations/{conv['id']}"
    ids = [client.post(f"{url}/messages", json={"body": f"m{i}"}, headers=auth(a_t)).json()["id"] for i in range(4)]

    assert client.put(f"/api/messages/{ids[0]}/pin", headers=auth(a_t)).status_code == 204
    # Both members see it, and a system line was posted.
    assert [m["id"] for m in client.get(url, headers=auth(b_t)).json()["pinned_messages"]] == [ids[0]]
    sys_msgs = [m for m in client.get(f"{url}/messages", headers=auth(b_t)).json()["messages"] if m["kind"] == "system"]
    assert sys_msgs[-1]["meta"]["event"] == "message_pinned" and sys_msgs[-1]["meta"]["message_id"] == ids[0]

    # A fourth pin drops the oldest; newest first.
    for i in ids[1:]:
        client.put(f"/api/messages/{i}/pin", headers=auth(b_t))
    assert [m["id"] for m in client.get(url, headers=auth(a_t)).json()["pinned_messages"]] == [ids[3], ids[2], ids[1]]

    assert client.delete(f"/api/messages/{ids[3]}/pin", headers=auth(a_t)).status_code == 204
    assert [m["id"] for m in client.get(url, headers=auth(a_t)).json()["pinned_messages"]] == [ids[2], ids[1]]
