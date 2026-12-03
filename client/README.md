# Munim AI — client

React + Vite frontend for Munim AI. Plain JavaScript, Tailwind CSS v4, React Router, Axios,
Lucide icons.

## Run

```bash
npm install
copy .env.example .env
npm run dev
```

Vite serves the app on http://localhost:5173. The backend must be running on port 5000 for the
dashboard to report **Backend Connected**.

## Environment

| Variable            | Default                            | Used by                 |
| ------------------- | ---------------------------------- | ----------------------- |
| `VITE_API_BASE_URL` | `http://localhost:5000/api/v1`     | `src/lib/api.js`        |

## Structure

```text
src/
├── components/
│   ├── dashboard/     Dashboard-only blocks (connection panel, balances, transactions)
│   ├── layout/        AppShell, Sidebar, MobileNav, PageHeader
│   └── ui/            Reusable primitives (Button, Panel, StatusDisc, LedgerTable, Drawer…)
├── constants/         Navigation items and integration flags
├── context/           ConnectionProvider — one health result for the whole app
├── hooks/             useConnectionHealth — the only network call in this build
├── lib/               api (Axios), currency (₹ formatting), date, connection labels
├── pages/             Dashboard, Contacts, Voice Logs, Pending Actions, Settings
├── App.jsx            Routes
└── index.css          Tailwind import + design tokens
```

## Design tokens

Defined once in `src/index.css` under `@theme`: `paper`, `paper-soft`, `ink`, `ink-muted`,
`rule`, `disc`, `scarlet`, `scarlet-soft`, plus the display/sans/mono font stacks. Use the
Tailwind utilities generated from them (`bg-paper`, `text-ink/45`, `border-rule`, …) instead of
hard-coded colours.
