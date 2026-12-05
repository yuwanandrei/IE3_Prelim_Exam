# Digital Library Desk

Single-page **React 19 + Vite + TypeScript** Digital Library Management app. No login / user accounts. All API access uses `fetch` via `src/api.ts`.

- **Frontend:** one screen — Header + live pills + collapsible **API Contract** modal, **Add Book** (modal), **Search & Filter**, **Book Shelf** table (status badge + Borrow/Return/Edit/Delete), inline **Edit modal**, **non-blocking toasts**.
- **Backend:** 7-endpoint REST API; JSON persistence; HTTP only; CORS. Two backends share one contract; pick via `.env`.

---

## Requirements

- **Node.js ≥ 18** (tested on Node 24) and **npm**.
- Browsers/Playwright for e2e (installed below).

## Install

```bash
cd my-app
npm install
npx playwright install chromium   # for e2e scoring test
```

## Environment (`.env`)

Copy `.env.example` → `.env`. Secrets are **not** required.

```ini
# Frontend API base. Vite exposes VITE_* to the browser. RESTART dev after editing.
VITE_API_URL=http://localhost:3001/api     # DEFAULT: json-server mock on :3001
# point at the real backend instead:
# VITE_API_URL=http://localhost:8000/api   # live API on :8000 (http only)

# Backend (server-side; read by server/server.cjs)
PORT=8000
```

- **`.env` switching:** change `VITE_API_URL` to your live API base; app calls `${VITE_API_URL}/...`. A swapped-in partial API still degrades gracefully (`404/405` → *"Endpoint not implemented yet"* toast; `400 {error}` → toast message).
- **`.env.test`** (`VITE_API_URL=http://localhost:8000/api`) is used by `vite --mode test` for the Playwright scoring run.
- `.env`, `.env.*` are gitignored except `.env.example`.

## Backends

### Ports

| Service | URL | Notes |
|---|---|---|
| **json-server (stock mock)** | `http://localhost:3001/api` | **DEFAULT** `VITE_API_URL`. |
| **live API (real backend, not json-server)** | `http://localhost:8000/api` | appended-7 contract; **HTTP only**. |

### Stock json-server mock (:3001, default)

```bash
npm run server:json
# json-server --watch server/db.json --port 3001 --routes server/routes.json
```

`server/routes.json` rewrites `/api/* → /$1`, so `GET /api/books` → json-server `/books`. **Caveat:** stock json-server serves raw CRUD; it does **not** enforce the appended-7 validation, `borrow`/`return`, `/search`, `201/204`, or `{error}` shapes. For full contract correctness use the real backend.

### Real backend (:8000, not json-server, http only)

```bash
npm run server
# node server/server.cjs  →  http://localhost:8000/api/books
```

- Plain `express`, `express.json()`, CORS `*`, no auth. `PORT` from `.env` (default `8000`).
- **Persistence:** `server/db.json` (read on each request; written back on mutation). Survives restarts. Seeded with 6 books.
- `dotenv` loads `.env` (server-side).

### Run together

```bash
npm run dev        # frontend → http://localhost:5173
npm run server     # real backend → :8000      (or npm run server:json → :3001)
```

---

## API Contract

Base `/api`. **Book:** `{ id, title, author, genre, isBorrowed, borrowerName }` (`id` server int; `isBorrowed=false`, `borrowerName=null` on create; genre passthrough). **Error:** `{ "error": string }` (400 & 404). `404/405` → UI *"Endpoint not implemented yet"*; `400 {error}` → UI toast message. **Genres (UI):** Fiction, Non-Fiction, Sci-Fi, Tech, History (+ `All` in search). No auth. _(Also rendered in the in-app **API Contract** modal.)_

| # | Method | Path | Request | Responses |
|---|--------|------|---------|-----------|
| 1 | `GET` | `/api/books` | — | `200 Book[]` |
| 2 | `POST` | `/api/books` | `{title,author,genre}` | `201 Book`; `400 {error}` title/author missing/empty |
| 3 | `GET` | `/api/books/search?query=&genre=` | query: optional case-insensitive substring on title OR author; genre: optional exact; empty/`"All"` ignore | `200 Book[]` |
| 4 | `PATCH` | `/api/books/{id}/borrow` | `{borrowerName}` | `200 Book` (`isBorrowed=true`,name); `400 {error}` already borrowed / name missing; `404 {error}` |
| 5 | `PATCH` | `/api/books/{id}/return` | — | `200 Book` (`isBorrowed=false`,`borrowerName=null`); `404 {error}` |
| 6 | `PUT` | `/api/books/{id}` | `{title,author,genre}` | `200 Book`; `400 {error}` title/author; `404 {error}` |
| 7 | `DELETE` | `/api/books/{id}` | — | `204` empty; `400 {error}` if borrowed; `404 {error}` |

Validation: `title`/`author` required non-empty (trim); whitespace-only = missing; `borrowerName` required non-empty; unknown/non-numeric id → `404`; PUT edits only title/author/genre. `DELETE` of a borrowed book → `400`.

## Frontend behavior

- `src/api.ts`: `API_BASE=import.meta.env.VITE_API_URL ?? http://localhost:3001/api`; `ApiError{kind:'not-implemented'|'bad-request'|'network'|'unknown'}`; safe JSON; `204`→void; 7 typed fns.
- Pills computed from full list: **Total / Available / Borrowed**. Status `Available` | `Borrowed by {name}`. **Borrow** → name prompt → PATCH. **Return** → PATCH. **Edit** modal → PUT. **Delete** → DELETE (+confirm). Reload after each mutation; re-run active search. No login.
- **Toasts:** non-blocking `role=status`/`aria-live`; auto-dismiss; `404/405`→*Endpoint not implemented yet*; `400`→`{error}`; network error toast. **API Contract** modal lists all 7 + request/response like Swagger.

## Scripts

| script | does |
|---|---|
| `npm run dev` | Vite dev server (`:5173`) |
| `npm run build` | `tsc -b && vite build` → static **`dist/`** |
| `npm run preview` | preview production build |
| `npm run lint` | ESLint |
| `npm run server` | real backend `:8000` (not json-server, http) |
| `npm run server:json` | stock json-server `:3001` (default mock) |
| `npm run test:e2e` | Playwright scoring test |

Built output `dist/` is a **static folder** (`index.html`); serve it with any static server; `VITE_API_URL` is baked at build time (rebuild after `.env` change).

## Testing — Playwright backend-correctness score

```bash
npm run test:e2e        # playwright test
```

`tests/backend-correctness.spec.ts` + `playwright.config.ts`. Auto-starts backend `:8000` + frontend (`vite --mode test`, `.env.test`). **UI-driven** (add/borrow/return/edit/delete/search via the page) + **backend truth via `page.request`**. Resets `server/db.json` to seed first. Each assertion is recorded; produces a **score**:

```
=== BACKEND CORRECTNESS SCORE: N/M = PCT% ===
PASS/FAIL per check
```

- Output: `test-results/backend-score.json` (`{score,passed,total,checks}`) + `test.info().annotations` + console.
- Currently **23/23 = 100%**. `npm run lint` + `npm run build` clean.

## Structure

```
my-app/
├─ src/
│  ├─ App.tsx        # single page (all sections + modals + toasts)
│  ├─ App.css        # styles
│  ├─ api.ts         # fetch layer + types + ApiError + API_BASE(.env)
│  └─ index.css      # base + dark mode
├─ server/
│  ├─ server.cjs     # real backend :8000 (not json-server, http)  [appended-7]
│  ├─ db.json        # JSON persistence + seed
│  └─ routes.json    # json-server /api/* → /$1 rewrite (stock :3001)
├─ tests/backend-correctness.spec.ts
├─ playwright.config.ts
├─ .env / .env.example / .env.test
└─ dist/             # build output (static)
```

## Notes / gotchas

- **`.env` + Vite:** `VITE_API_URL` read at start; restart `npm run dev`. Browser never reads `.env` directly.
- **json-server ≠ full contract** (see above); real backend `:8000` is the correctness reference.
- One **Apply per slice**; verify with `lint` + `build` + `test:e2e`. Plan: `C:\Users\ninal\.config\opencode\skills\plan-fix\runs\20261204-2232-digital-library.md`.
