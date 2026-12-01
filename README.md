# Signal Clone — Secure Messaging Platform

A functional clone of the Signal messenger: phone-number onboarding, a conversation list, one-on-one and group chats with **real-time delivery over WebSockets**, the sent / delivered / read tick experience, typing indicators, presence, reactions, quoted replies, attachments, disappearing messages, dark mode and a responsive layout.

| | |
|---|---|
| **Live demo** | **https://signal-clone-seven-gilt.vercel.app** |
| **API** | https://signal-clone-f7mr.onrender.com · interactive docs at [/docs](https://signal-clone-f7mr.onrender.com/docs) |
| **Note** | The API runs on Render's free plan and sleeps after 15 min idle, so the first request can take ~50 s. Demo data reloads automatically on restart |
| **Demo login** | any seeded number below, OTP **`123456`** |

| Demo account | Phone | Good for |
|---|---|---|
| Aarav Mehta | +91 98000 00001 | Main account: unread chats, groups, Note to Self |
| Priya Sharma | +91 98000 00002 | Open next to Aarav to see real-time messaging |
| Rohan Gupta | +91 98000 00003 | Admin of "Weekend Trek 🏔️" |
| Kabir Singh | +91 98000 00005 | Group member |
| Dev Patel | +1 555 010 0007 | Chat with disappearing messages on |

> **Try real time:** open the app in two browser windows (one normal, one incognito). Log in as Aarav in one and Priya in the other, then open their chat. You'll see typing dots, live delivery, the ticks turning from one circle to two, then filled when read, and reactions syncing instantly.

---

## Contents
1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Running locally](#running-locally)
4. [Architecture](#architecture)
5. [Database schema](#database-schema)
6. [API overview](#api-overview)
7. [Real-time protocol](#real-time-protocol)
8. [Key design decisions](#key-design-decisions)
9. [Assumptions & limitations](#assumptions--limitations)
10. [Deployment](#deployment)
11. [Project structure](#project-structure)

---

## Features

### Core (must have)
| Requirement | Implementation |
|---|---|
| **Register with phone, mocked OTP** | Welcome → phone number (country picker) → 6-digit code (fixed `123456`, auto-submit, paste support) → profile |
| **Display name & avatar** | First/last name, photo upload or a colour from Signal's avatar palette; editable later in Settings → Profile |
| **Login / logout / session persistence** | Bearer token in `localStorage`, server-side `auth_sessions` table (only a SHA-256 hash is stored). Refresh keeps you signed in; logout revokes the session on the server |
| **Conversation list sorted by activity** | Pinned chats first, then `last_activity_at` desc; updates live as messages arrive |
| **Search chats & contacts** | Debounced server search grouped like Signal: **Chats / Contacts / Messages**, with match highlighting; clicking a message hit scrolls to it and flashes it |
| **Add a new contact** | New chat → *Find by phone number* / *Find by username* → profile card → *Add to contacts* / *Message*. Also from group member menus and chat settings |
| **Unread indicators & last-message preview** | Blue count badge, bold timestamp, 2-line preview with sender name (groups) and tick status (own messages); total unread on the nav rail and in the tab title |
| **Online / last-seen** | Real presence from live socket connections; green dot on avatars, "Online" / "Last seen 5m ago" in the header |
| **Real-time 1:1 messaging** | REST to send, WebSocket fan-out to receive; optimistic UI |
| **Timestamps** | Signal-style relative times ("Now", "5m", "10:42 AM", "Mon"), date separators (Today / Yesterday / weekday) |
| **Receipts & status: sending → sent → delivered → read** | Dashed circle → one check-circle → two outlined → two filled. *Delivered* is acknowledged by the recipient's client over the socket; *read* comes from opening the chat |
| **Typing indicators** | Animated three-dot bubble in the chat, "typing…" in the list preview; throttled and auto-expiring |
| **Persistence** | Everything (users, sessions, contacts, conversations, members, messages, receipts, reactions, attachments) is stored in SQLite |
| **Groups: create, send, view members** | Two-step creation (pick members → name, colour, timer); sender names coloured per person, avatars beside clusters |
| **Add / remove members (admin controls)** | Admin-only add/remove/promote/demote, enforced server-side. Members can leave; the group always keeps an admin. Each change posts a system message ("Priya added Rohan.") |

### Signal experience
- Three-column desktop layout: **nav rail** (Chats / Calls / Stories, Settings at the bottom) → **list** → **chat pane**.
- Message **bubble clustering** with tight inner corners, metadata collapsed onto the last bubble of a cluster, **jumbo emoji** for emoji-only messages, linkified URLs.
- **"N Unread messages"** divider; the chat opens there. **Conversation hero** at the top of every chat.
- **Chat settings panel** (click the header): disappearing timer, mute, pin, safety number (mocked), contacts, members, leave group.
- **Message actions exactly like Signal Desktop.** Hovering a message shows `⋯`, reply and heart-with-plus. The heart opens the reaction bar (❤️ 👍 👎 😂 😮 😢 plus `⋯` for the full emoji panel). The `⋯` menu holds **Forward** (pick one or more chats; attachments are copied), **Edit** (your own messages, within 24 h; everyone sees the new text live, marked *Edited*; `↑` in an empty composer edits your last message), Select *(coming soon)*, **Copy text**, Pin *(coming soon)*, **Info** and **Delete** (*Delete for me* or *Delete for everyone*). The same menu opens on right-click, or on **long-press** on touch screens.
- **Reply bar** above the composer, like Signal's: full-width, tinted with your chat colour, with a round ✕. **Drafts** show in the chat list as *Draft: …*, or *Draft: (quote)* when only a reply is pending.
- **Calls tab:** *New Call* contact picker with voice/video buttons, working search, *Filter by missed* (empty state + *Clear filter*), *Clear call history*. Calling itself is a placeholder.
- **Stories tab:** *My Story* row, the + menu (*Photo or video* / *Text story*), working search, and the **Story privacy** dialog (viewer count from your real contacts, View receipts toggle, a working *Turn off stories*). Posting stories is a placeholder.
- **New chat** panel and chat-list `⋯` menu match Signal: *View Archive*, *Add chat folder*, and a *Notification profile* submenu that links to Settings.
- **Signal-style tooltips** on every icon button (mouse only; never shown on touch screens).
- **Toasts** for confirmations and incoming messages (click to open); optional desktop notifications and sound.
- **Settings, matched to Signal Desktop screenshots** (colours sampled pixel-for-pixel, spacing measured from 2× captures): Account, Donate, General, Appearance, Chats, Calls, Notifications, Privacy, Data usage, Backups. These work: theme, **chat (bubble) colour**, **zoom level**, spell check, **keep muted chats archived** (stored on the server), **convert typed emoticons** (`:-)` → 🙂), **emoji skin tone** (applies to the reaction bar and emoji panel), **export chat history** (a JSON download from the server), import contacts (re-sync), a **QR code** of your username (scanning it opens your profile), notification on/off and content, reaction notifications, push and in-chat sounds, badge count rules, **read receipts and typing indicators (server-enforced)**, default disappearing timer for new groups, turning Stories off (hides the tab), mic/camera permission prompts and *Delete data*.

### Placeholders ("Coming soon")
Voice/video calls, Stories, Linked devices, group links, blocking. End-to-end encryption is **simulated**: the UI shows the lock notices and a mock safety number, but messages are stored in plain text.

### Bonus features (all implemented)
| Bonus | Notes |
|---|---|
| Attachments | Images (inline preview + lightbox) and files (download card). Attach with the paperclip, paste, or drag & drop. 10 MB limit |
| Reactions | Signal's 6 default emoji plus a full categorised emoji panel; one reaction per user per message (DB-enforced), live sync |
| Edit, forward, delete for me | Edit within 24 h (live to everyone, "Edited" label); forward to several chats at once; "Delete for me" hides a message only for you (`hidden_messages` table) |
| Reply / quote | Quote block in the bubble; clicking it scrolls to the original |
| Disappearing messages (functional) | Per-chat timer (30s to 4 weeks). A background worker purges expired rows every 5s and notifies clients, which also hide expired messages locally |
| Dark mode | System / Light / Dark, no flash on load (theme applied before paint) |
| Responsive | Phones (tested at 360–430 px), tablets and desktop. One column at a time with a bottom tab bar; long-press for message actions; menus and dialogs become bottom sheets; 40 px+ tap targets; the composer stays above the on-screen keyboard; safe-area insets for notches |
| Keyboard shortcuts | See Help → Keyboard shortcuts (`Ctrl/⌘ + /`) |

**Keyboard shortcuts:** `Ctrl/⌘+Alt+N` new chat · `Ctrl/⌘+Alt+G` new group · `Ctrl/⌘+F` search in the current tab (Chats, Calls or Stories) · `↑` edit your last message · `Alt+↑/↓` previous/next chat · `Ctrl/⌘+Alt+D` chat details · `Ctrl/⌘+Alt+M` mute · `Ctrl/⌘+U` attach · `Ctrl/⌘+,` settings · `Esc` cancel reply or edit / close panel. (Signal Desktop uses `Ctrl+N`, but browsers reserve it, so creation shortcuts add `Alt`.)

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **Next.js 16 (App Router) + TypeScript**, React 19 | Required stack; the app is a client-side SPA served statically |
| State | **Zustand** | Small stores (`auth`, `chat`, `ui`, `prefs`) that WebSocket handlers can update outside React without prop drilling or context re-render storms |
| Styling | **CSS Modules** + CSS custom properties | Scoped styles per feature area; one design-token file drives light/dark themes |
| Backend | **FastAPI** + **SQLAlchemy 2.0** + Pydantic v2 | Typed request/response models, automatic OpenAPI docs at `/docs`, native WebSockets |
| Database | **SQLite** (WAL mode, foreign keys on) | Required; schema is designed to port to Postgres unchanged |
| Real-time | **WebSockets** (one socket per tab) | Bidirectional: the server pushes events, the client sends typing and delivery acks |
| Tests | **pytest** + FastAPI `TestClient` | Includes a two-user WebSocket receipt flow |

---

## Running locally

**Prerequisites:** Python 3.11+ and Node 20+.

```bash
# 1) Backend  →  http://localhost:8000  (API docs at /docs)
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app.seed --reset        # optional: the server auto-seeds an empty DB on startup
uvicorn app.main:app --reload --port 8000

# 2) Frontend  →  http://localhost:3000
cd frontend
cp .env.example .env.local        # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev
```

Run the backend tests with `cd backend && pytest -q`.

### Environment variables
| Variable | Where | Default | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | frontend | `http://localhost:8000` | Backend base URL (the WebSocket URL is derived from it) |
| `DATABASE_URL` | backend | `sqlite:///backend/signal.db` | SQLAlchemy URL |
| `CORS_ORIGINS` | backend | `http://localhost:3000,...` | Comma-separated allowed origins |
| `CORS_ORIGIN_REGEX` | backend | — | e.g. `https://.*\.vercel\.app` for preview deploys |
| `FIXED_OTP` | backend | `123456` | Mocked verification code |
| `AUTO_SEED` | backend | `true` | Seed demo data when the DB is empty |
| `UPLOAD_DIR` | backend | `backend/uploads` | Attachment storage |

---

## Architecture

```
┌──────────────────────── Browser (Next.js SPA) ────────────────────────┐
│  components/  (layout · sidebar · chat · details · settings · modals) │
│        │ read state / call actions                                    │
│  store/ (Zustand): auth · chat · ui · prefs                           │
│        ▲                        ▲                                     │
│        │ REST (lib/api.ts)      │ events (hooks/useRealtime.ts)       │
└────────┼────────────────────────┼─────────────────────────────────────┘
         │ HTTPS  JSON            │ WSS  /ws?token=…
┌────────▼────────────────────────┴───────── FastAPI ───────────────────┐
│ routers/   auth · users · contacts · conversations · messages ·       │
│            search · ws                (HTTP + WebSocket endpoints)    │
│ services/  messages · conversations   (business rules, return events) │
│            realtime (ConnectionManager: user_id → set[WebSocket])     │
│            serializers · security · storage                           │
│ models.py  SQLAlchemy ORM  ──────────────►  SQLite (WAL)              │
│ background: disappearing-message sweeper (every 5s)                   │
└───────────────────────────────────────────────────────────────────────┘
```

**Request flow when sending a message**

1. The composer calls `chat.sendMessage()`, which inserts an **optimistic** bubble (temporary negative id, random `client_id`, status `sending`).
2. `POST /api/conversations/{id}/messages` stores the message and creates one `message_receipts` row per recipient, all in **one transaction**. A retry with the same `client_id` returns the same row, so the send is **idempotent**.
3. The service returns the events to emit. The router schedules them as a `BackgroundTask`, so they go out **after the commit and after the HTTP response**. Clients never hear about data that was rolled back.
4. The sender's bubble is reconciled by `client_id`, whichever arrives first: the HTTP response or the socket echo. It never duplicates.
5. The recipient's client gets `message.new` and immediately sends `{"type":"delivered"}`. The server stamps `delivered_at`, recomputes the status and pushes `message.status: delivered` to the sender.
6. When the recipient has the chat open and visible, the client calls `POST /read`. The server advances the member's read pointer, stamps `read_at` and pushes `message.status: read`.

**Layering rules:** routers handle HTTP concerns (auth dependency, status codes, scheduling events). Services hold the domain logic and never touch sockets directly; they *return* events. Serializers are the single place where ORM objects become API shapes, so REST responses and WebSocket payloads are always identical.

---

## Database schema

```mermaid
erDiagram
    users ||--o{ auth_sessions : "logs in on"
    users ||--o{ contacts : "owns"
    users ||--o{ contacts : "is saved as"
    users ||--o{ conversation_members : "belongs to"
    conversations ||--o{ conversation_members : "has"
    conversations ||--o{ messages : "contains"
    users ||--o{ messages : "sends"
    messages ||--o{ message_receipts : "per recipient"
    users ||--o{ message_receipts : "receives"
    messages ||--o{ reactions : "has"
    messages ||--o{ attachments : "carries"
    messages ||--o{ hidden_messages : "deleted for me"
    users ||--o{ hidden_messages : "hides"
    messages |o--o{ messages : "reply_to"
```

| Table | Key columns | Constraints & notes |
|---|---|---|
| **users** | `phone` (unique, E.164), `username` (unique, nullable), `display_name`, `about`, `avatar_color`, `avatar_url`, `read_receipts_enabled`, `typing_indicators_enabled`, `keep_muted_archived`, `last_seen_at` | Settings the server must act on live here; purely cosmetic preferences stay on the device |
| **auth_sessions** | `user_id` → users, `token_hash` (unique), `expires_at` | One row per device login; the raw token is never stored |
| **contacts** | `owner_id` → users, `contact_id` → users, `nickname` | `UNIQUE(owner_id, contact_id)`, `CHECK(owner_id <> contact_id)`. Directed edge, like a personal address book |
| **conversations** | `type` (`direct`/`group`), `title`, `description`, `avatar_color`, `direct_key` (unique), `disappearing_seconds`, `last_activity_at` (indexed) | `direct_key = "<lo_id>:<hi_id>"` guarantees **one** 1:1 chat per pair. Note to Self is `"<id>:<id>"` with one member |
| **conversation_members** | `conversation_id`, `user_id`, `role` (`admin`/`member`), `last_read_message_id`, `is_muted`, `is_pinned`, `is_archived` | `UNIQUE(conversation_id, user_id)`, `CHECK(role IN …)`. Per-user chat state lives here, not on the conversation |
| **messages** | `conversation_id`, `sender_id` (null for system), `client_id`, `kind` (`text`/`system`), `body`, `meta` (JSON), `reply_to_id` (self-FK), `expires_at` (indexed), `deleted_at`, `edited_at`, `is_forwarded` | `UNIQUE(sender_id, client_id)` for idempotent sends; composite index `(conversation_id, id)` serves pagination |
| **message_receipts** | PK(`message_id`, `user_id`), `delivered_at`, `read_at` | One row per recipient; sender status is **derived** from these |
| **hidden_messages** | PK(`user_id`, `message_id`), `hidden_at` | "Delete for me". Excluded from that user's history, previews, unread counts, search and export |
| **reactions** | `message_id`, `user_id`, `emoji` | `UNIQUE(message_id, user_id)`: one reaction per person, as in Signal |
| **attachments** | `uploader_id`, `message_id` (nullable until sent), `file_name`, `mime_type`, `size_bytes`, `storage_name` (unique random) | Upload-then-attach, so a large upload never blocks the send |

All foreign keys declare `ON DELETE` behaviour: CASCADE for owned rows, SET NULL for authorship.

**Why these choices**
- **One table for direct and group chats.** Members, messages, unread counts and list ordering work the same for both, so there's no duplicated logic. `type` and the nullable `direct_key` capture the difference.
- **Read pointer plus receipts.** `last_read_message_id` makes unread counts a single grouped query (`id > pointer AND sender ≠ me`). Receipt rows give per-recipient delivery state for the ticks, which matters in groups: *read* means read by **everyone**.
- **Status is derived, never stored.** Storing "status" on the message would go stale as members change. `compute_statuses()` aggregates receipts with one `GROUP BY`.
- **System messages are structured** (`meta = {"event": "member_added", "actor_id": 1, "target_ids": [4]}`), so each viewer can render "**You** added Meera" or "Priya added **you**".
- **Soft delete for "delete for everyone"** (`deleted_at`) keeps the "This message was deleted" tombstone, while disappearing messages are **hard-deleted**, which is the point of the feature.
- **No N+1 queries:** the conversation list is built with a fixed number of queries (members, unread counts, last messages, statuses) regardless of how many chats a user has.

---

## API overview

Interactive docs: **`/docs`** (Swagger) and **`/redoc`**. Every endpoint except `request-otp`, `verify-otp` and `health` requires `Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/request-otp` | `{phone}` → pretend to send an SMS; returns `dev_code` |
| POST | `/api/auth/verify-otp` | `{phone, code}` → `{token, user, is_new_user}` (creates the account on first login) |
| POST | `/api/auth/logout` | Revoke the current session |
| GET / PATCH | `/api/users/me` | Profile & privacy settings (`display_name`, `about`, `username`, `avatar_color`, `read_receipts_enabled`, …) |
| POST | `/api/users/me/avatar` | Upload a profile photo (multipart) |
| GET | `/api/users/lookup?phone=` / `?username=` | Exact-match discovery (no fuzzy directory search, to avoid enumeration) |
| GET / POST | `/api/contacts` | List / add a contact by phone or username |
| DELETE | `/api/contacts/{user_id}` | Remove a contact |
| GET | `/api/conversations` | Conversation list with unread counts, last message and members |
| POST | `/api/conversations/direct` | `{user_id}` → get-or-create a 1:1 chat (yourself = Note to Self) |
| POST | `/api/conversations/group` | `{title, member_ids, description?, avatar_color?}` |
| GET / PATCH | `/api/conversations/{id}` | Details / update title, description, colour (admins) and disappearing timer (any member) |
| PATCH | `/api/conversations/{id}/me` | My chat settings: `is_muted`, `is_pinned`, `is_archived` |
| POST | `/api/conversations/{id}/members` | Add members (admin) |
| DELETE | `/api/conversations/{id}/members/{user_id}` | Remove a member (admin) or leave (self) |
| PATCH | `/api/conversations/{id}/members/{user_id}` | `{role}`: promote/demote (admin) |
| GET | `/api/conversations/{id}/messages?before=&limit=` | Keyset pagination, newest page first |
| POST | `/api/conversations/{id}/messages` | `{body, client_id, reply_to_id?, attachment_ids?}` |
| POST | `/api/conversations/{id}/read` | `{message_id}`: advance the read pointer, emit read receipts |
| PUT / DELETE | `/api/messages/{id}/reaction` | Set (`{emoji}`) / remove my reaction |
| PATCH | `/api/messages/{id}` | `{body}`: edit your own message (within 24 h) |
| POST | `/api/messages/{id}/forward` | `{conversation_ids}`: send a copy to each chat (attachments are copied) |
| DELETE | `/api/messages/{id}?scope=everyone\|me` | `everyone` (default, sender only) tombstones it; `me` hides it just for you |
| GET | `/api/users/me/export` | Settings → Chats → Export: JSON of all your chats (no disappearing messages) |
| POST | `/api/attachments` | Upload a file → `{id, url, …}` to reference when sending |
| GET | `/api/search?q=` | `{conversations, contacts, messages}` |
| WS | `/ws?token=` | Real-time channel (below) |

Errors use standard status codes with `{"detail": "..."}`. Non-members get **404** rather than 403, so the API doesn't reveal that a conversation exists.

---

## Real-time protocol

**Server → client**

| Event | Payload | Sent to |
|---|---|---|
| `message.new` | `{message}` | All members (sender's copy carries `status` and `client_id`) |
| `message.status` | `{conversation_id, updates:[{id,status}]}` | The sender only |
| `message.reactions` | `{conversation_id, message_id, reactions}` | All members |
| `message.deleted` / `message.expired` | ids | All members |
| `message.edited` | `{conversation_id, message_id, body, edited_at}` | All members |
| `message.hidden` | `{conversation_id, message_ids}` | Only you (your other tabs/devices) |
| `conversation.changed` / `conversation.removed` | `{conversation_id}` | Affected members (the client re-fetches the conversation) |
| `conversation.read` | `{conversation_id, message_id}` | The reader's other tabs/devices (keeps badges in sync) |
| `typing` | `{conversation_id, user_id, is_typing}` | Other members |
| `presence` | `{user_id, is_online, last_seen_at}` | Users sharing a chat, or who saved you as a contact |
| `user.updated` | `{user}` | Same audience as presence |

**Client → server:** `typing` (throttled to one event every 3s, auto-stops after 3.5s idle), `delivered` (acks for received messages) and `ping` (heartbeat every 25s).

The client reconnects with exponential backoff (1s up to 15s). On every reconnect it **re-fetches the conversation list and the open chat**, and the server marks everything that arrived while it was offline as delivered. Missed events are therefore never lost: the database is the source of truth, and the socket is only a notification channel.

---

## Key design decisions

- **Send over REST, receive over WebSocket.** Sending is a write that needs a status code, validation errors and safe retries; HTTP gives all three. The socket stays a pure notification channel, which keeps the protocol small and makes reconnects trivial.
- **Optimistic UI with idempotency.** The bubble appears instantly. `client_id` plus a unique constraint makes retries safe ("Not sent. Click to retry" on failure).
- **Events after commit.** Services return `(user_ids, event)` tuples instead of broadcasting, so routers emit only after a successful commit. This also makes the services easy to test.
- **Privacy is enforced server-side, as in Signal.** With read receipts off, your read pointer still advances (so your badges clear), but senders never get `read`, and you stop seeing others' read receipts. With typing indicators off, the server drops your typing events.
- **Zustand over Context.** WebSocket handlers run outside React and need to mutate state directly (`useChat.getState().ingestMessage(...)`). Components subscribe to narrow slices, so a typing event in one chat doesn't re-render the whole list.
- **Statuses only move forward** (`sending < sent < delivered < read`), so a late "delivered" event can't overwrite "read".
- **Timestamps** are stored as naive UTC and serialized with a trailing `Z`; the browser formats them in local time.

---

## Assumptions & limitations

- **Encryption is simulated.** There is no Signal Protocol or key exchange. Messages are stored in plain text, and the safety number is deterministic mock data. The UI says so wherever it shows a lock.
- **OTP is fixed** (`123456`); no SMS is sent. Any new number creates an account on first verification and goes through profile setup.
- **Single server process.** Live connections are kept in memory (`ConnectionManager`). Horizontal scaling would need a shared pub/sub (e.g. Redis) behind the same `send_to_users` interface. Run uvicorn with one worker.
- **"Delivered"** means the recipient's client acknowledged the message over its socket (the web equivalent of "reached a device").
- **Group "read"** status is shown when *all* current recipients have read the message, like Signal.
- **Disappearing timers start when a message is sent** (Signal starts the recipient's timer when they read it). Changing the timer applies to new messages only.
- **Removed members lose access** to the group and its history in this clone.
- **User discovery is exact-match only.** You find people by their full phone number or username, not by browsing a directory, to prevent account enumeration (Signal works the same way). Search covers your chats and contacts.
- **Uploads go to local disk.** On hosts with ephemeral storage (Render free tier) they are wiped on redeploy, along with the SQLite file. `AUTO_SEED` restores the demo data automatically. Attach a persistent disk (or use S3) for durability.
- Calls, stories, linked devices, group links and blocking are "Coming soon" placeholders, as the brief allows. The Calls and Stories tabs are built out (pickers, search, filters, privacy dialog) so only the actual call or story is missing. *Select* and *Pin* in the message menu, chat folders and notification profiles are placeholders too.
- **Schema upgrades:** on startup the backend adds new columns to an existing SQLite file (a small forward-only migration), so an older local database keeps working.
- The welcome-screen logo is an image file supplied for this demo (`frontend/public/signal-logo.png`). All UI icons are hand-drawn SVG paths that match the shape, size and stroke of Signal Desktop's. Inter is self-hosted via `@fontsource-variable/inter` (no Google Fonts dependency).

---

## Deployment

**Backend → Render** (or Railway / Fly; a `Dockerfile` is included)
1. New → Blueprint → point at this repo (`render.yaml` is preconfigured), or create a Python web service with root `backend/`, build `pip install -r requirements.txt` and start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
2. Set `CORS_ORIGINS=https://<your-app>.vercel.app` (or keep the `CORS_ORIGIN_REGEX` from the blueprint).
3. Optionally add a persistent disk and set `DATABASE_URL=sqlite:////var/data/signal.db` and `UPLOAD_DIR=/var/data/uploads`.

**Frontend → Vercel**
1. Import the repo and set **Root Directory = `frontend`**.
2. Add the env var `NEXT_PUBLIC_API_URL=https://<your-api>.onrender.com`, then deploy.

WebSockets work on Render out of the box (`wss://` is derived from the `https://` API URL).

---

## Project structure

```
backend/
  app/
    main.py              FastAPI app, CORS, routers, static uploads, expiry worker
    config.py            env-driven settings
    database.py          engine (SQLite pragmas), session dependency
    models.py            ORM schema (9 tables)
    schemas.py           Pydantic request/response contract
    seed.py              demo users, chats, groups, receipts, reactions
    routers/             auth · users · contacts · conversations · messages · search · ws
    services/            messages · conversations · realtime · serializers · security · storage
  tests/test_api.py      end-to-end tests incl. a two-user WebSocket flow
frontend/
  src/
    app/                 layout (theme bootstrap) + page (auth gate)
    store/               auth · chat · ui · prefs  (Zustand)
    hooks/               useRealtime · useKeyboardShortcuts · useNow · useMediaQuery
    lib/                 api client · socket · types · formatting · message text · notify
    components/
      layout/            AppShell, NavRail, ThemeController, Splash
      sidebar/           ChatList, ConversationRow, SearchResults, NewChatPanel, NewGroupPanel
      chat/              ChatPane, ChatHeader, MessageList, MessageBubble, Composer, ReactionPicker, MessageStatus
      details/           ConversationDetails (members & admin controls)
      settings/          Settings nav + sections
      modals/            ModalHost (find user, add members, safety number, info, shortcuts, lightbox…)
      common/            Avatar, Icon, Modal, Toaster, controls
    styles/globals.css   design tokens (light/dark), base styles
```
