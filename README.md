# Signal Clone — Secure Messaging Platform
# Signal Clone

A full-stack recreation of Signal Desktop: phone-number sign-in, a live conversation list, one-on-one and group chats that update in real time over WebSockets, and the small details that make a messenger feel trustworthy: the sending, sent, delivered and read ticks, typing indicators, presence, reactions, replies, edits and disappearing messages.

**Live demo:** https://signal-clone-seven-gilt.vercel.app
**API docs:** https://signal-clone-f7mr.onrender.com/docs
**Repository:** https://github.com/Saaswati/Signal-clone

Sign in with any seeded number below and the code **`123456`**. The API runs on Render's free plan and sleeps after 15 minutes without traffic, so the first request after a pause can take up to a minute.

| Account | Phone | Good for |
| --- | --- | --- |
| Aarav Mehta | +91 98000 00001 | The main account: unread chats, groups, Note to Self |
| Priya Sharma | +91 98000 00002 | Open next to Aarav to watch messages arrive live |
| Rohan Gupta | +91 98000 00003 | Admin of "Weekend Trek 🏔️" |
| Dev Patel | +1 555 010 0007 | A chat with disappearing messages switched on |

To see the real-time part, open the app in two windows (one incognito), sign in as Aarav in one and Priya in the other, and open their chat. Typing dots, delivery ticks, read ticks and reactions all move between the two windows without a refresh.

---

## What it does

**Messaging.** One-on-one and group chats with live delivery, timestamps and Signal's four message states (sending → sent → delivered → read). Reply to a message, react with an emoji, edit your own message for 24 hours, forward it to other chats, or delete it for yourself or for everyone. Photos and files can be attached by picker, paste or drag and drop.

**Conversations.** The list is sorted by activity, with pinned chats first, unread badges, a last-message preview, drafts ("Draft: …") and an unread-only filter. Search covers chats, contacts and message text. New contacts are found by exact phone number or username, never by browsing a directory.

**Groups.** Create a group, add or remove people, promote or demote admins. Admin rules are enforced by the server, and every change posts a system message ("Priya added Rohan.").

**Presence and privacy.** Online status and last-seen come from live socket connections. Turning off read receipts or typing indicators in Settings is enforced on the server, exactly as Signal does it.

**Disappearing messages.** A per-chat timer from 30 seconds to 4 weeks. Expired messages are deleted from the database, not just hidden.

**The rest of Signal Desktop.** Calls and Stories tabs, Settings (theme, chat colour, zoom, notifications, privacy, emoji skin tone, chat-history export, a QR code for your username), dark mode, keyboard shortcuts and a phone layout with a bottom tab bar and long-press menus.

---

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | Next.js 16 (App Router) + TypeScript, React 19 | Required by the brief; the app runs as a client-side single-page app |
| State | Zustand | WebSocket handlers live outside React and need to update state directly; components subscribe to small slices so one typing event doesn't re-render the whole list |
| Styling | CSS Modules + CSS variables | Styles stay scoped per feature, and one token file drives both light and dark themes |
| Backend | FastAPI (Python 3.12) | Required by the brief; typed models, native WebSockets, and the generated `/docs` double as the API reference |
| ORM | SQLAlchemy 2.0 | Typed models and a swappable connection string |
| Database | SQLite (WAL mode, foreign keys on) | Required by the brief; the schema would move to Postgres unchanged |
| Real-time | WebSockets, one per browser tab | The server pushes events; the client sends typing and delivery acknowledgements back |
| Tests | pytest + FastAPI `TestClient` | Including a two-user WebSocket flow for receipts |

---

## Running it locally

You need Python 3.11+ and Node 20+.

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload      # http://localhost:8000
```

An empty database is filled with demo data on first start. To reset it, run `python -m app.seed --reset`.

### Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local         # points at http://localhost:8000
npm run dev                        # http://localhost:3000
```

### Tests

```bash
cd backend && pytest
```

---

## Architecture

```
┌──────────────────────────────┐          ┌──────────────────────────────────┐
│  Next.js (browser)           │          │  FastAPI                         │
│                              │  HTTPS   │                                  │
│  components/   screens       │ ───────▶ │  routers/    HTTP + WebSocket    │
│  store/        state         │   JSON   │  services/   the rules           │
│  lib/api.ts    sends         │          │  models.py   the schema          │
│  lib/socket.ts listens  ◀────┼───────── │  realtime    who is connected    │
│                              │   WSS    │                                  │
└──────────────────────────────┘          └────────────────┬─────────────────┘
                                                           │
                                                 SQLite (signal.db)
```

Three rules shape the whole codebase.

**The server decides everything that counts.** Whether a message shows two ticks or two filled ticks, whether you're allowed to remove someone from a group, whether anyone sees that you read their message: all of it is worked out on the server from what's in the database. The browser only displays it.

**Services change data; routers announce it, after the commit.** A service such as `services/messages.py` saves the message and returns a list of events ("tell these users this happened") instead of sending them itself. The router sends those events only after the database commit succeeds, so no one is ever told about a message that was rolled back. It also means the services can be tested without any sockets.

**One place per concern on the frontend.** `lib/api.ts` is the only file that calls the REST API. `lib/socket.ts` is the only file that holds the WebSocket. The stores in `store/` are the only holders of state, and both the API responses and the socket events flow into them through the same functions, so a message looks the same whichever way it arrived.

---

## Database schema

```
users ──1:N── auth_sessions                   (only a hash of each token is stored)
  ├──1:N── contacts                           (your personal address book)
  ├──1:N── conversation_members ──N:1── conversations
  │                                             └──1:N── messages ──1:N── message_receipts
  │                                                         ├──1:N── reactions
  │                                                         ├──1:N── attachments
  │                                                         └──1:N── hidden_messages
  └──── sends messages, receives receipts, hides messages
```

Ten tables. Each person's view of a chat (muted, pinned, archived, how far they've read) lives on `conversation_members`, not on the chat itself, because those are personal.

### Decisions worth defending

**Direct chats and groups are one table.** Messages, members, unread counts and ordering work the same for both, so there is one code path instead of two. A `direct_key` column (`"lowerId:higherId"`, unique) guarantees there is only ever one chat between two people, and Note to Self falls out of the same rule as `"myId:myId"` with a single member.

**Receipts are stored per recipient, and the tick is calculated.** Each recipient gets a `message_receipts` row with `delivered_at` and `read_at`. The status the sender sees is computed from those rows: "read" in a group means read by everyone. Storing a single status column on the message would go stale the moment someone joins or leaves.

**Sending is safe to retry.** The browser gives every message a random `client_id`, and the database enforces `UNIQUE(sender_id, client_id)`. If the network drops and the send is retried, the server returns the original message instead of creating a duplicate.

**Two kinds of delete, two mechanisms.** "Delete for everyone" sets `deleted_at` and keeps the row, so the chat shows "This message was deleted." "Delete for me" adds a row to `hidden_messages`, which hides it from that one person's history, previews, unread counts, search and export, while everyone else still sees it.

**Disappearing messages are really deleted.** Each message gets an `expires_at` when it's sent, a small background task removes expired rows every five seconds, and clients are told to drop them. Hiding them in the UI alone would defeat the purpose.

**System messages are data, not sentences.** "Priya added Rohan" is stored as `{"event": "member_added", "actor_id": 2, "target_ids": [3]}`, so each person sees it in their own words ("You added Rohan", "Priya added you").

---

## API overview

The full interactive reference is at `/docs`. Every endpoint except sign-in and `/api/health` needs an `Authorization: Bearer <token>` header.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/request-otp`, `/api/auth/verify-otp` | Mocked sign-in; creates the account on first verification |
| `POST` | `/api/auth/logout` | Revokes the session on the server |
| `GET` `PATCH` | `/api/users/me` | Profile and privacy settings |
| `GET` | `/api/users/lookup?phone=` or `?username=` | Exact-match discovery only, to prevent account enumeration |
| `GET` `POST` `DELETE` | `/api/contacts` | Your contacts |
| `GET` | `/api/conversations` | The chat list with unread counts and last messages, built in a fixed number of queries |
| `POST` | `/api/conversations/direct`, `/api/conversations/group` | Start a chat or create a group |
| `PATCH` | `/api/conversations/{id}`, `/api/conversations/{id}/me` | Group details and timer; your own mute, pin and archive |
| `POST` `PATCH` `DELETE` | `/api/conversations/{id}/members` | Add, promote, demote, remove or leave (admin rules enforced) |
| `GET` `POST` | `/api/conversations/{id}/messages` | Page through history, send a message |
| `POST` | `/api/conversations/{id}/read` | Marks messages read and sends read receipts |
| `PATCH` `DELETE` | `/api/messages/{id}` | Edit (24 hours), delete for everyone or for me |
| `POST` | `/api/messages/{id}/forward` | Copy a message into other chats |
| `PUT` `DELETE` | `/api/messages/{id}/reaction` | React or remove a reaction |
| `POST` | `/api/attachments` | Upload a file before sending it |
| `GET` | `/api/search?q=` | Chats, contacts and messages |
| `GET` | `/api/users/me/export` | Your chat history as JSON |
| `WS` | `/ws?token=` | The real-time channel |

Someone who isn't in a conversation gets **404**, not 403, so the API never confirms that a private chat exists.

### A message, end to end

1. The composer shows the bubble immediately with a dashed "sending" circle and calls `POST /messages` with a fresh `client_id`.
2. The server saves the message and one receipt row per recipient in a single transaction, then replies. The bubble turns into one tick: **sent**.
3. After the commit, the server pushes `message.new` to everyone in the chat.
4. Each recipient's browser answers over its socket with `delivered`. The server stamps `delivered_at` and pushes the new status to the sender: two ticks, **delivered**.
5. When a recipient actually has the chat open, their browser calls `POST /read`. The server stamps `read_at` and the sender's ticks fill in: **read**. If that recipient has read receipts turned off, this last step never reaches the sender.

If a browser is offline when this happens, it reloads the chat list and the open chat when it reconnects. The database is the source of truth; the socket only says "something changed".

---

## Real-time events

| Event | When |
| --- | --- |
| `message.new` | A message was sent to a chat you're in |
| `message.status` | One of your messages was delivered or read |
| `message.edited`, `message.deleted`, `message.expired`, `message.hidden` | A message changed or disappeared |
| `message.reactions` | Someone reacted |
| `typing` | Someone started or stopped typing |
| `presence` | Someone came online or went offline |
| `conversation.changed`, `conversation.removed` | Group details, members or timer changed |

The browser sends `typing`, `delivered` and a heartbeat `ping`. It reconnects on its own if the connection drops.

---

## Seeded data

Nine people, nine one-on-one chats (including Note to Self) and three groups ("Weekend Trek 🏔️", "Project Phoenix" and "Book Club 📚"), with timestamps spread over the past week, some unread messages, replies, reactions and a chat with disappearing messages switched on. The app opens to a lived-in state instead of an empty screen. The database fills itself on first start; `python -m app.seed --reset` rebuilds it.

---

## What's mocked

**Sign-in.** No SMS is sent; the code is always `123456`. A new number creates an account on first sign-in and goes through profile setup.

**Encryption.** There is no Signal Protocol here. Messages are stored in plain text, and the safety number is generated mock data. Recreating the cryptography wasn't the point of the exercise; recreating the experience was.

**Features outside the brief.** Voice and video calls, posting stories, voice messages, linked devices, group links, blocking, chat folders, and Select and Pin in the message menu are visible, as they are in Signal, but show a "not allowed" cursor instead of doing anything. The screens around them (the Calls tab, the New Call picker, the Stories tab and its privacy settings) do work.

**One server process.** Live connections are kept in memory, which is right for a single server. Running several would need a shared message bus such as Redis behind the same interface.

**Some smaller differences from Signal.** "Delivered" means the recipient's browser acknowledged the message over its socket, the web equivalent of reaching a device. Disappearing timers start when a message is sent rather than when it's read. Removed group members lose access to the group's history.

---

## Deployment

**Backend → Render** (Docker). Create a web service from this repo with root directory `backend`; Render builds the included `Dockerfile`. Set `AUTO_SEED=true` and `CORS_ORIGIN_REGEX=https://.*\.vercel\.app`. Free instances have no permanent disk, so the database and uploads reset whenever the service restarts, and the demo data is reseeded automatically. Attaching a disk and pointing `DATABASE_URL` and `UPLOAD_DIR` at it makes data permanent with no code changes.

**Frontend → Vercel.** Import the repo, set the root directory to `frontend`, and set `NEXT_PUBLIC_API_URL` to the backend's URL. The WebSocket address is derived from it (`https://` becomes `wss://`).

---

## Keyboard shortcuts

`Ctrl/⌘+Alt+N` new chat · `Ctrl/⌘+Alt+G` new group · `Ctrl/⌘+F` search · `↑` edit your last message · `Alt+↑/↓` previous or next chat · `Ctrl/⌘+U` attach a file · `Ctrl/⌘+,` settings · `Esc` cancel a reply or edit. The full list is under `Ctrl/⌘+/`.  Signal uses `Ctrl+N`, but browsers keep that for a new window, so this clone adds `Alt`.