# TeXSpace — Collaborative Real-Time LaTeX Editor

**TeXSpace** is a modern, lightweight, collaborative online LaTeX editor. It provides real-time multi-user editing powered by **Yjs CRDTs**, live color-coded cursors, instant PDF compilation preview, room-isolated cloud persistence, and a sleek monochrome dark UI.

---

## 1. Key Features

- **Instant Rooms & Unique URLs:** Create a document room with one click (`/?room=UUID`). Share the URL with colleagues — no registration or account required.
- **Real-Time Collaborative Editing:** Powered by **Yjs CRDTs**. Simultaneous keystrokes merge deterministically without overwriting.
- **Color-Coded Cursors & Presence:** View other users' live typing positions and floating name tags inside CodeMirror 6.
- **Instant PDF Compilation:** One-click compile button or `Ctrl+Enter` shortcut. High-quality PDF rendered directly on the right split pane.
- **Error Log Parser & Jump to Line:** Syntax errors are parsed with exact line numbers and an interactive "Jump" button that focuses CodeMirror on the offending line.
- **Cloud & Local Persistence:**
  - Built-in PostgreSQL backend with Drizzle ORM.
  - Pluggable **Supabase** support (with secure RLS and Realtime publication).
  - Local browser storage / IndexedDB fallback so work is never lost if disconnected.
- **Sleek Monochrome Dark Design:** Distraction-free typography, minimal borders, and fast workflow shortcuts.
- **Quick Macro Toolbar & Templates:** One-click buttons for `\section`, `\begin{equation}`, fractions, matrices, integrals, plus starter templates (Article, Math Notes, Beamer Presentation, Formula Cheatsheet).
- **Export Options:** Download `.tex` source, download `.pdf`, or export the entire project as a `.zip` archive.

---

## 2. Technical Audit & Previous Bug Resolutions

| Issue # | Previous Defect | Root Cause | TeXSpace Fix |
|---|---|---|---|
| **#1** | `The requested module does not provide an export named 'latex'` / `stex is not a function` | Attempted to import `latex` or treat legacy parser `stex` as a function from CDN. | Used `@codemirror/legacy-modes/mode/stex` wrapped inside `@codemirror/language`'s `StreamLanguage.define(stex)`. Verified and bundled via npm. |
| **#2** | `Yjs was already imported. This breaks constructor checks...` | Mismatched unbundled CDN versions imported two separate copies of `yjs`. | Single unified `yjs` package bundled cleanly in `package.json`, shared across `y-codemirror.next`, awareness, and providers. |
| **#3** | Blank page on startup | Uncaught top-level script errors halted the browser engine. | Replaced loose CDN script tags with structured Next.js TypeScript client components with error boundaries and strict type checking. |
| **#4** | Insecure Supabase RLS | `USING (true)` allowed any anonymous visitor to run `SELECT *` and dump all rooms. | Replaced with strict room-level data isolation, explicit `room_id` filtering, and secure RPC helper functions (`texspace_append_update`, `texspace_get_updates`). |
| **#5** | Compiler reliability | Unknown compiler health or CORS restrictions. | Implemented `/api/compile` proxy to `https://latex.ytotech.com/builds/sync` with automated error log parsing and clean line-number extraction. |

---

## 3. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      TeXSpace Client                        │
│  ┌────────────────────────┐      ┌───────────────────────┐  │
│  │   CodeMirror 6 Editor  │      │    PDF Viewer & Log   │  │
│  │   - stex StreamLang    │      │    - High-res iframe  │  │
│  │   - yCollab Extension  │      │    - Zoom & Download  │  │
│  │   - Live Remote Carets │      │    - Jump to Error Ln │  │
│  └───────────┬────────────┘      └───────────▲───────────┘  │
│              │                               │              │
│       Yjs Document / CRDT                    │              │
│       Awareness (Presence)                   │              │
└──────────────┬───────────────────────────────┼──────────────┘
               │                               │
        Realtime Sync                          │
  ┌────────────┴────────────┐                  │
  │  1. Local BroadcastCh   │                  │
  │  2. Server SSE Stream   │                  │
  │  3. Supabase Realtime   │                  │
  └────────────┬────────────┘                  │
               │                               │
┌──────────────▼───────────────────────────────┴──────────────┐
│                    Next.js Backend API                      │
│  - /api/rooms/[roomId] (Room metadata & updates)            │
│  - /api/rooms/[roomId]/updates (Yjs binary delta append)    │
│  - /api/rooms/[roomId]/events (Server-Sent Events pubsub)   │
│  - /api/compile (LaTeX compilation proxy & log parser)      │
│  - /api/export-zip (Full source code project archive)       │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│                     PostgreSQL / Supabase                   │
│  - texspace_rooms (id, name, snapshot, timestamps)          │
│  - texspace_updates (id, room_id, update_b64, timestamps)   │
│  - Composite Index (room_id, id) for sub-millisecond range  │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Supabase Setup Instructions

If you wish to use your own Supabase project:

1. Open your **Supabase Dashboard** -> **SQL Editor**.
2. Open the file `supabase.sql` included in this repository.
3. Paste the contents into the SQL Editor and click **Run**.
   - This creates `texspace_rooms` and `texspace_updates`.
   - Configures secure Row Level Security (RLS).
   - Adds the table to `supabase_realtime` publication.
4. In TeXSpace, click **Settings (gear icon)** in the top bar:
   - Enter your **Project URL** (e.g. `https://your-project.supabase.co`).
   - Enter your **Publishable Key** (starts with `sb_publishable_` or anon key).
   - Toggle **Enable** and click **Save Changes**.
5. TeXSpace will now mirror updates to your Supabase cloud database in real time!

---

## 5. Publishing to GitHub Pages / Static Hosting

If you want to host strictly as a static single-page application on GitHub Pages:
1. TeXSpace client connects directly to Supabase via its publishable key and to the compilation service.
2. In `next.config.ts`, you can configure `output: 'export'`.
3. In GitHub Repository -> Settings -> Pages, select GitHub Actions or `gh-pages` branch.
4. For full production features with automated Server-Sent Events and server-side compile proxying, deploy with one click to Vercel, Netlify, or any Docker/Node.js host.

---

## 6. Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Push database schema to local PostgreSQL
npx drizzle-kit push

# 3. Start development server
npm run dev

# 4. Open in browser
http://localhost:3000
```

---

## 7. Keyboard Shortcuts

- `Ctrl + Enter` (or `Cmd + Enter` on macOS): **Compile LaTeX Document**
- `Tab`: **Indent Selection**
- `Shift + Tab`: **Dedent Selection**
- `Ctrl + F`: **Search Document**
- `Ctrl + Z`: **Undo**
- `Ctrl + Y`: **Redo**
