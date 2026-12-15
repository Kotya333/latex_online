# TeXSpace — Collaborative Real-Time LaTeX Editor

**TeXSpace** is a collaborative online LaTeX editor: sign in with a username + password, open a project room (by link or short room code), and edit together in real time — with **colored cursors and usernames** of collaborators, live document sync (Yjs CRDT), and **per-user PDF compilation** (the PDF is built only for the person who presses **Compile**).

---

## 1. What's new in v2

| Area | What changed |
|---|---|
| **Accounts** | Username + password registration and login. Passwords hashed with bcrypt, sessions stored server-side (only SHA-256 of the cookie token in DB), httpOnly cookie `texspace_session`. No email confirmation needed. |
| **Real-time cursors + names** | Awareness (cursor position, username, color) is broadcast through **Supabase Realtime Broadcast** — collaborators see each other's colored carets with a name tag, and live text edits (Yjs deltas) propagate instantly. |
| **XeLaTeX by default** | The compiler engine is now **XeLaTeX** (like `latexmk -xelatex`): full Unicode, Cyrillic text and system fonts work out of the box. Switchable per user in the PDF panel (XeLaTeX / pdfLaTeX / LuaLaTeX), the choice is remembered in the browser. |
| **Project files** | Each room has its own file space (Files button in the header): upload images, `.bib`, `.sty` or extra `.tex` files (drag & drop supported, 2 MB per file, 30 files / 8 MB per room). They are shared with everyone in the room and injected into every compilation automatically — reference them as `\includegraphics{logo.png}`. Files are stored Base64 in `texspace_files` and included in the ZIP export. |
| **Per-user compilation** | Pressing **Compile** (or `Ctrl+Enter`) builds a PDF **only for you**. The response is `Cache-Control: no-store`, the PDF object lives in your browser (blob URL) and is never shared with other room members. The auto-compile on open was removed (it burned compiler quota). Other users only see a small spinner on your avatar while you compile. |
| **Smart project entry** | Every room has a short human-friendly **code** (e.g. `k7m2p9qx`). You can: log in and pick a project on the dashboard, paste a code, or open `/ ?room=<code>` link (auto-joins; if the room doesn't exist, offers to create it with that exact code). URL input and `?room=` fragments are normalized automatically. |
| **Dashboard** | "Your projects" — cards with name, members count, owner, last activity. Create project / join by code / sign out. |
| **Security** | All data APIs require a session + room membership. RLS is enabled in Postgres with deny-by-default (no `anon` access to tables). |
| **Transport resilience** | Primary realtime: Supabase Realtime Broadcast. Fallback: HTTP polling every 2.5 s (works even without Supabase creds) + SSE presence relay on single-process hosts. |

---

## 2. Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                         TeXSpace Client                          │
│  AuthScreen → Dashboard → TeXSpaceApp (room)                     │
│  ┌──────────────────────────┐   ┌─────────────────────────────┐  │
│  │ CodeMirror 6 + stex      │   │ PDF Viewer (local to you)   │  │
│  │ yCollab (cursors+names)  │   │ Compile Log + Jump to line  │  │
│  └────────────┬─────────────┘   └──────────────▲──────────────┘  │
│               │ Yjs Doc / Awareness             │ blob URL       │
└───────────────┼─────────────────────────────────┼────────────────┘
                │                                 │
   ┌────────────▼─────────────┐        ┌──────────┴───────────┐
   │ Supabase Realtime        │        │ /api/compile         │
   │ Broadcast: yjs-update,   │        │ (ytotech → latexonl. │
   │ awareness (cursors)      │        │  fallback on quota)  │
   └──────────────────────────┘        └──────────────────────┘
                │ fallback
   ┌────────────▼────────────────────────────────────────────────┐
   │ Next.js API (Vercel) — session cookie auth + membership      │
   │ /api/auth/{register,login,logout,me}                         │
   │ /api/rooms            (list / create)                        │
   │ /api/rooms/join       (preview / join by code)               │
   │ /api/rooms/[id]       (room + members + update log; PATCH)   │
   │ /api/rooms/[id]/updates   (append Yjs delta; ?since=)        │
   │ /api/rooms/[id]/poll      (since → new deltas + latestId)    │
   │ /api/rooms/[id]/meta      (light poll: name + members)       │
   │ /api/rooms/[id]/events    (SSE, single-process hosts only)   │
   │ /api/rooms/[id]/presence  (SSE cursor relay fallback)        │
   │ /api/export-zip?room=     (zip of .tex + README)             │
   └──────────────┬───────────────────────────────────────────────┘
                  │
   ┌──────────────▼───────────────────────────────────────────────┐
   │ PostgreSQL (Supabase)                                         │
   │  texspace_users(id, username, password_hash, color)           │
   │  texspace_sessions(token_hash, user_id, expires_at)           │
   │  texspace_rooms(id /* short code */, name, snapshot, owner_id)│
   │  texspace_members(room_id, user_id, role)                     │
   │  texspace_updates(id, room_id, update_b64, client_id)         │
   └───────────────────────────────────────────────────────────────┘
```

---

## 3. Setup / Deployment (Vercel + Supabase)

1. **Database schema** — Supabase Dashboard → **SQL Editor** → paste the entire `supabase.sql` → **Run**.
   - The script creates all tables and is **idempotent**.
   - If you already have the old v1 schema (`uuid` ids), the script **migrates it in place** (converts `id`/`room_id` to `varchar(64)`, drops the old permissive policies, removes the old `security definer` RPCs). Old rooms are kept.
2. **Environment variables** — in Vercel: *Project → Settings → Environment Variables*:

   | Variable | Where to find it |
   |---|---|
   | `DATABASE_URL` | Supabase Dashboard → **Connect** → *Session pooler* (recommended for Vercel) or *Direct connection*: `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres` |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon / publishable key |

   After adding env vars, **redeploy** (Vercel → Deployments → ⋯ → Redeploy). The `NEXT_PUBLIC_*` vars are inlined at build time; without them the app still works (text sync falls back to polling), but live cursors require them.
3. Push to the GitHub repo connected to Vercel — it builds automatically (`next build`).

### Local development

```bash
npm install
cp .env.example .env.local   # fill DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
# Either run supabase.sql in your Supabase SQL Editor, or push the Drizzle schema:
npx drizzle-kit push
npm run dev                  # http://localhost:3000
```

---

## 4. How collaboration works

- **Text sync**: Yjs CRDT (`Y.Text("codemirror")`). Local edits are persisted to `texspace_updates` and broadcast over Supabase Realtime (`yjs-update`); remote deltas are applied without echo. HTTP polling (`/poll?since=`) guarantees delivery even if Realtime is unavailable or you are offline-then-online.
- **Cursors & names**: Yjs *awareness* (`y-protocols/awareness`) is encoded with `encodeAwarenessUpdate` and broadcast as `awareness` events. `y-codemirror.next` renders each remote selection/karat colored with `user.color` and tagged with `user.name`. State is periodically re-announced (every 4 s) so late joiners see everyone; when a tab closes, its cursor disappears immediately.
- **Membership**: the first user to open a link creates the room and becomes `owner`; anyone who opens the link (or types the code) and is signed in joins as `editor`. Members are listed in the Share modal.
- **Compilation is local**: nothing about PDFs is written to the DB or broadcast. Only the "compiling…" flag is shown on your avatar to others.

---

## 5. Keyboard shortcuts

- `Ctrl + Enter` (or `Cmd + Enter`): compile the document (for you)
- `Ctrl + F`: search · `Tab / Shift+Tab`: indent · `Ctrl+Z / Ctrl+Y`: undo/redo
- Click the room code chip in the header to copy it; *Share* opens link + members.

---

## 6. API summary

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /api/auth/register` | — | `{username, password}` → creates account + session cookie |
| `POST /api/auth/login` | — | `{username, password}` → session cookie |
| `POST /api/auth/logout` | cookie | destroys session |
| `GET /api/auth/me` | cookie | current user |
| `PATCH /api/auth/me` | cookie | `{color}` — cursor color |
| `GET /api/rooms` | cookie | my projects |
| `POST /api/rooms` | cookie | `{name?, code?}` → create room |
| `GET /api/rooms/join?code=` | cookie | preview room + membership |
| `POST /api/rooms/join` | cookie | `{code}` → join room |
| `GET /api/rooms/[id]` | member | room + members + full update log |
| `PATCH /api/rooms/[id]` | member | `{name?, snapshot?}` |
| `GET /api/rooms/[id]/updates?since=` | member | update log |
| `POST /api/rooms/[id]/updates` | member | append Yjs delta |
| `GET /api/rooms/[id]/poll?since=` | member | new deltas + latestId + roomName |
| `GET /api/rooms/[id]/meta` | member | name + members (light poll) |
| `POST /api/rooms/[id]/presence` | cookie | cursor relay for SSE fallback |
| `GET /api/rooms/[id]/events` | member | SSE stream (single-process hosts) |
| `POST /api/compile` | — | `{code}` → PDF bytes or `{log, issues}` |
| `GET /api/export-zip?room=` | member | ZIP with `.tex` + README |
| `GET /api/health` | — | DB ping |

---

## 7. Notes & limits

- Sessions last 90 days per device; passwords are bcrypt(10).
- Update log is append-only (no compaction yet) — for large long-lived documents consider periodic snapshot + prune.
- `POST /api/compile` accepts `{ code, compiler }` where `compiler` is `xelatex` (default), `pdflatex` or `lualatex` (unknown values fall back to xelatex). It depends on the public LaTeX compile services (ytotech, with latexonline.cc fallback on quota); if both are down you get a parsed error log.
- Note for XeLaTeX: `\usepackage[utf8]{inputenc}` is harmless on modern TeX Live, but for Cyrillic/font work prefer `\usepackage{fontspec}` (or `polyglossia`) — no `inputenc`/`fontenc` needed.
- Supabase Realtime Broadcast works on the free plan; no table publication is required.
