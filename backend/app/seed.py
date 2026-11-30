"""Seed realistic demo data so the app is usable immediately.

Run:  python -m app.seed          (only if the DB is empty)
      python -m app.seed --reset  (drop everything and reseed)

Timestamps are relative to "now", so the demo always shows Today/Yesterday
separators, fresh unread badges and a mix of sent/delivered/read ticks.
Every account logs in with the fixed OTP (123456 by default).
"""
import argparse
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine
from .models import (
    Contact,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    Reaction,
    User,
    utcnow,
)

NOW = utcnow()

USERS = {
    # key: (phone, display name, username, about, avatar colour, minutes since last seen)
    "aarav": ("+919800000001", "Aarav Mehta", "aarav.01", "Coffee first ☕", "A100", 3),
    "priya": ("+919800000002", "Priya Sharma", "priya.22", "Building things", "A120", 1),
    "rohan": ("+919800000003", "Rohan Gupta", "rohan.07", "Mountains > beaches 🏔️", "A140", 12),
    "ananya": ("+919800000004", "Ananya Iyer", None, "Available", "A160", 95),
    "kabir": ("+919800000005", "Kabir Singh", "kabir.10", "At the gym", "A110", 40),
    "meera": ("+919800000006", "Meera Nair", None, "Reading 📚", "A170", 60 * 26),
    "dev": ("+15550100007", "Dev Patel", "dev.patel", "Signal only, please", "A130", 7),
    "sara": ("+15550100008", "Sara Thompson", "sara.88", "Product @ Phoenix", "A150", 60 * 5),
    "ishaan": ("+919800000009", "Ishaan Verma", None, "Hey there! I am using Signal.", "A180", 60 * 24 * 4),
}


@dataclass
class M:
    """One seeded message. `ago` is minutes before now."""

    sender: str
    text: str
    ago: float
    state: str = "read"  # recipients' state: read | delivered | sent
    reactions: dict[str, str] = field(default_factory=dict)
    reply: int | None = None  # index of the quoted message in the same chat


# Demo personas live in India, so "at 18:40" means 18:40 IST.
SEED_TZ_OFFSET = timedelta(hours=5, minutes=30)


def D(days: int, hour: int, minute: int = 0) -> float:
    """Minutes-ago for 'N days back at HH:MM' local (IST) time."""
    local_now = NOW + SEED_TZ_OFFSET
    target = (local_now - timedelta(days=days)).replace(hour=hour, minute=minute, second=0, microsecond=0)
    if target > local_now:
        target -= timedelta(days=1)
    return (local_now - target).total_seconds() / 60


def at(ago: float) -> datetime:
    return NOW - timedelta(minutes=ago)


def _add_messages(db: Session, conv: Conversation, members: list[User], msgs: list[M], users: dict[str, User]):
    created: list[Message] = []
    last_read: dict[int, int] = {u.id: 0 for u in members}
    for spec in msgs:
        sender = users[spec.sender]
        ts = at(spec.ago)
        msg = Message(
            conversation_id=conv.id,
            sender_id=sender.id,
            kind="text",
            body=spec.text,
            created_at=ts,
            reply_to_id=created[spec.reply].id if spec.reply is not None else None,
            expires_at=ts + timedelta(seconds=conv.disappearing_seconds) if conv.disappearing_seconds else None,
        )
        db.add(msg)
        db.flush()
        created.append(msg)
        last_read[sender.id] = msg.id
        for u in members:
            if u.id == sender.id:
                continue
            delivered = ts + timedelta(seconds=2) if spec.state in ("delivered", "read") else None
            read = ts + timedelta(minutes=1) if spec.state == "read" else None
            db.add(MessageReceipt(message_id=msg.id, user_id=u.id, delivered_at=delivered, read_at=read))
            if read:
                last_read[u.id] = msg.id
        for key, emoji in spec.reactions.items():
            db.add(Reaction(message_id=msg.id, user_id=users[key].id, emoji=emoji, created_at=ts))
        conv.last_activity_at = ts
    for m in conv.members:
        m.last_read_message_id = max(last_read.get(m.user_id, 0), m.last_read_message_id)
    return created


def _direct(db, users, a: str, b: str, msgs: list[M], disappearing: int = 0) -> Conversation:
    ua, ub = users[a], users[b]
    lo, hi = sorted((ua.id, ub.id))
    conv = Conversation(
        type="direct",
        direct_key=f"{lo}:{hi}",
        created_by_id=ua.id,
        disappearing_seconds=disappearing,
        created_at=at(msgs[0].ago + 1),
    )
    conv.members = [ConversationMember(user_id=ua.id), ConversationMember(user_id=ub.id)]
    db.add(conv)
    db.flush()
    _add_messages(db, conv, [ua, ub], msgs, users)
    return conv


def _group(db, users, title: str, color: str, admins: list[str], members: list[str], msgs: list[M],
           description: str = "", added_later: list[str] | None = None) -> Conversation:
    keys = admins + members
    created_ago = msgs[0].ago + 30
    conv = Conversation(
        type="group", title=title, description=description, avatar_color=color,
        created_by_id=users[admins[0]].id, created_at=at(created_ago),
    )
    conv.members = [
        ConversationMember(user_id=users[k].id, role="admin" if k in admins else "member", joined_at=at(created_ago))
        for k in keys
    ]
    db.add(conv)
    db.flush()
    db.add(Message(conversation_id=conv.id, kind="system", created_at=at(created_ago),
                   meta={"event": "group_created", "actor_id": users[admins[0]].id, "title": title}))
    if added_later:
        db.add(Message(conversation_id=conv.id, kind="system", created_at=at(created_ago - 5),
                       meta={"event": "member_added", "actor_id": users[admins[0]].id,
                             "target_ids": [users[k].id for k in added_later]}))
    db.flush()
    _add_messages(db, conv, [users[k] for k in keys], msgs, users)
    return conv


def seed(reset: bool = False) -> None:
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)

    with SessionLocal() as db:
        if db.query(User).first():
            print("Database already has data; use --reset to reseed.")
            return

        users: dict[str, User] = {}
        for key, (phone, name, username, about, color, seen) in USERS.items():
            users[key] = User(
                phone=phone, display_name=name, username=username, about=about,
                avatar_color=color, created_at=at(60 * 24 * 60), last_seen_at=at(seen),
            )
        db.add_all(users.values())
        db.flush()

        # ---- Address books
        books = {
            "aarav": ["priya", "rohan", "ananya", "kabir", "meera", "dev", "sara", "ishaan"],
            "priya": ["aarav", "rohan", "kabir", "meera", "dev", "sara"],
            "rohan": ["aarav", "priya", "kabir", "meera"],
            "ananya": ["aarav", "meera", "priya"],
            "kabir": ["aarav", "priya", "rohan"],
            "meera": ["aarav", "priya", "ananya", "rohan"],
            "dev": ["aarav", "priya", "sara"],
            "sara": ["priya", "dev", "aarav"],
            "ishaan": ["aarav"],
        }
        for owner, contacts in books.items():
            db.add_all(Contact(owner_id=users[owner].id, contact_id=users[c].id, created_at=at(60 * 24 * 30))
                       for c in contacts)

        # ---- Direct chats
        _direct(db, users, "aarav", "priya", [
            M("priya", "Did you see the hackathon results?", D(3, 10, 2)),
            M("aarav", "Not yet! Tell me we placed 🤞", D(3, 10, 5)),
            M("priya", "Second place!! Out of 140 teams", D(3, 10, 6), reactions={"aarav": "🎉"}),
            M("aarav", "No way. The demo crashed twice 😂", D(3, 10, 6)),
            M("priya", "Judges liked that we explained the crash, apparently", D(3, 10, 8)),
            M("aarav", "Haha honesty wins", D(3, 10, 9), reactions={"priya": "😂"}),
            M("priya", "Are you free to pair on the websocket bug tomorrow?", D(1, 18, 40)),
            M("aarav", "Yes — after 4 works. Is it the reconnect issue?", D(1, 18, 52)),
            M("priya", "Yeah. Messages sent while offline never show the double tick", D(1, 18, 53)),
            M("aarav", "Ah, we're not acking on reconnect. Easy fix I think", D(1, 18, 55), reply=8),
            M("priya", "Pushed a branch: fix/reconnect-acks", 42),
            M("priya", "Can you review before standup? 🙏", 41, state="delivered"),
        ])
        _direct(db, users, "aarav", "rohan", [
            M("rohan", "Bro the trek is ON for Saturday", D(2, 20, 15)),
            M("aarav", "Finally! Which route?", D(2, 20, 21)),
            M("rohan", "Kalsubai via Bari village. 6am start", D(2, 20, 22)),
            M("aarav", "6am 💀 okay fine", D(2, 20, 24), reactions={"rohan": "😂"}),
            M("rohan", "Bring a headlamp, we start before sunrise", 95, state="delivered"),
            M("rohan", "And 2L water minimum", 94, state="delivered"),
            M("rohan", "Also I'm booking the cab tonight, you in for ₹450?", 18, state="delivered"),
        ])
        _direct(db, users, "aarav", "ananya", [
            M("ananya", "Hey! Do you still have the DBMS notes from last sem?", D(4, 15, 30)),
            M("aarav", "Yes, the normalization ones?", D(4, 15, 41)),
            M("ananya", "Those + transactions/ACID if you have them", D(4, 15, 42)),
            M("aarav", "Sending tonight 👍", D(4, 15, 44), reactions={"ananya": "❤️"}),
            M("ananya", "Thank you!! Saved me", D(1, 9, 3)),
            M("aarav", "Anytime. Good luck for the viva!", 130, state="delivered"),
        ])
        _direct(db, users, "aarav", "ishaan", [
            M("aarav", "Hey Ishaan, it's Aarav from the robotics club", D(2, 11, 0), state="sent"),
            M("aarav", "Are you still selling the Raspberry Pi?", D(2, 11, 1), state="sent"),
        ])
        _direct(db, users, "aarav", "dev", [
            M("dev", "Turned on disappearing messages for this chat", 300),
            M("dev", "The staging password is in the vault, not here 🙂", 298),
            M("aarav", "Haha got it. Deploy window still 6pm?", 290),
            M("dev", "Yep. I'll ping you once the migration finishes", 288, reactions={"aarav": "👍"}),
        ], disappearing=60 * 60 * 24 * 7)
        _direct(db, users, "priya", "kabir", [
            M("kabir", "Gym at 7?", D(1, 6, 10)),
            M("priya", "Make it 7:30, I have a call", D(1, 6, 20)),
            M("kabir", "Deal", D(1, 6, 21)),
        ])
        _direct(db, users, "priya", "meera", [
            M("meera", "Finished the book! That ending 😭", D(2, 22, 5)),
            M("priya", "RIGHT?? I need to talk about it", D(2, 22, 9)),
        ])
        _direct(db, users, "dev", "sara", [
            M("sara", "Can you share the API latency numbers before the review?", D(1, 11, 0)),
            M("dev", "p95 is down to 180ms after the index change", D(1, 11, 14), reactions={"sara": "🔥"}),
        ])

        # ---- Note to Self
        note = Conversation(type="direct", direct_key=f"{users['aarav'].id}:{users['aarav'].id}",
                            created_by_id=users["aarav"].id, created_at=at(60 * 24 * 9))
        note.members = [ConversationMember(user_id=users["aarav"].id)]
        db.add(note)
        db.flush()
        _add_messages(db, note, [users["aarav"]], [
            M("aarav", "Wi-Fi at the library: LIB-5G / ask the front desk", D(6, 13, 0)),
            M("aarav", "TODO: renew passport photos, buy trek socks", D(1, 21, 30)),
        ], users)

        # ---- Groups
        _group(db, users, "Weekend Trek 🏔️", "A140", ["rohan"], ["aarav", "priya", "kabir", "meera"], [
            M("rohan", "Welcome everyone! Plan for Saturday 👇", D(2, 20, 30)),
            M("rohan", "Meet at Dadar station 5:15am. Cab leaves 5:30 sharp", D(2, 20, 31)),
            M("priya", "5:15?? who hurt you", D(2, 20, 33), reactions={"kabir": "😂", "aarav": "😂", "meera": "😂"}),
            M("kabir", "I'll bring the speaker 🔊", D(2, 20, 40)),
            M("meera", "Please no speaker on the trail 🙏", D(2, 20, 41), reply=3, reactions={"priya": "👍"}),
            M("aarav", "Can someone share a packing list?", D(1, 19, 2)),
            M("rohan", "Headlamp, 2L water, rain jacket, snacks, ID. That's it.", D(1, 19, 5), reply=5,
              reactions={"aarav": "❤️"}),
            M("kabir", "Weather says light rain in the morning", 64, state="delivered"),
            M("meera", "Good thing we have jackets then", 60, state="delivered"),
            M("rohan", "Cab is booked ✅ Splitting 5 ways = ₹450 each", 22, state="delivered"),
            M("priya", "Paying now", 20, state="delivered"),
        ], description="Kalsubai, Saturday. Don't be late.")

        _group(db, users, "Project Phoenix", "A120", ["priya"], ["aarav", "dev", "sara"], [
            M("sara", "Reminder: sprint review is Thursday 3pm", D(2, 9, 30)),
            M("priya", "I'll demo the new onboarding flow", D(2, 9, 41)),
            M("dev", "Search endpoint is merged. Typo-tolerant matching is next", D(1, 16, 5),
              reactions={"priya": "🔥", "sara": "👍"}),
            M("aarav", "Read receipts are working end to end now", D(1, 16, 30), reactions={"priya": "🎉"}),
            M("sara", "Amazing. Can we get typing indicators in before review?", D(1, 16, 33), reply=3),
            M("aarav", "Already in the PR 😄", D(1, 16, 35)),
            M("priya", "Great work everyone. Let's keep the scope tight this week", 210),
        ], description="Messaging app rebuild — sprint 7", added_later=["sara"])

        _group(db, users, "Book Club 📚", "A170", ["meera"], ["ananya", "priya", "aarav"], [
            M("meera", "This month: 'Project Hail Mary'", D(5, 19, 0)),
            M("ananya", "Ooh I've heard it's great", D(5, 19, 4)),
            M("priya", "Halfway through. No spoilers please", D(2, 22, 15)),
            M("meera", "Meetup Sunday at the café near campus?", D(1, 12, 0)),
            M("aarav", "I'm in ☕", D(1, 12, 20), reactions={"meera": "❤️"}),
        ])

        db.commit()
        print(f"Seeded {len(users)} users. Log in with any of: "
              + ", ".join(u[0] for u in USERS.values()) + " — OTP 123456")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="drop all tables first")
    seed(reset=parser.parse_args().reset)
