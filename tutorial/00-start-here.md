# TuitionBD Frontend — A React Tutorial Built From Your Own Code

This is not a generic React course. Every line of code in here is copied out of
`frontend/src`. You learn React by reading the app you already own.

## Who this is written for

Someone who has **never written React**, but who wants to understand — line by
line — how their own application actually works, and to be able to change it.

No prior React, no prior TypeScript. Plain JavaScript familiarity helps (what a
function is, what an object is, what `const` means), but everything else is
explained as it comes up.

## How to read this

Read in order. Each chapter assumes the one before it. Every chapter follows the
same shape:

1. **What the feature does** — in plain English, from the user's point of view.
2. **The flow** — which file hands what to which file, in order.
3. **The code** — pasted in full, so you never have to open another file.
4. **Why this way** — what React technique is used and why it fits here.
5. **New words** — any term, hook or method introduced, defined.

## The chapters

| # | File | What you learn |
|---|------|----------------|
| 1 | [01-how-the-app-boots.md](01-how-the-app-boots.md) | `index.html` → `main.tsx` → `App.tsx`. What Vite, JSX and a component actually are. |
| 2 | [02-react-fundamentals.md](02-react-fundamentals.md) | Components, props, state, re-rendering, hooks, and the TypeScript you'll meet. |
| 3 | [03-routing.md](03-routing.md) | How URLs become screens. `Routes`, `Outlet`, `lazy`, `Suspense`, route params. |
| 4 | [04-google-login.md](04-google-login.md) | **The headline feature.** Google's script → ID token → your API → session. End to end. |
| 5 | [05-auth-context-and-guards.md](05-auth-context-and-guards.md) | `AuthProvider`, React Context, and how a page is protected. |
| 6 | [06-the-api-client.md](06-the-api-client.md) | `api()` — one function every request in the app goes through. |
| 7 | [07-data-fetching-hooks.md](07-data-fetching-hooks.md) | `useAsync`, `useDebounced`, `usePoll` — your homemade query library. |
| 8 | [08-find-tuitions-board.md](08-find-tuitions-board.md) | Filters, debounced search, optimistic bookmarking, lists and keys. |
| 9 | [09-placing-a-bid.md](09-placing-a-bid.md) | A **controlled** form, modal over a page, POST and redirect. |
| 10 | [10-post-a-tuition.md](10-post-a-tuition.md) | An **uncontrolled** form, `FormData`, a four-step wizard, `useRef`. |
| 11 | [11-reviewing-bids.md](11-reviewing-bids.md) | Accept / shortlist / decline, and starting a chat thread. |
| 12 | [12-my-bids.md](12-my-bids.md) | Tabs, keeping state in the URL, optimistic delete. |
| 13 | [13-messaging.md](13-messaging.md) | Polling, optimistic send with rollback, auto-scroll, nested components. |
| 14 | [14-notifications.md](14-notifications.md) | A second Context, badges, polling only while the tab is visible. |
| 15 | [15-adapt-layer-and-shared-ui.md](15-adapt-layer-and-shared-ui.md) | Wire types vs view types, and the reusable components. |
| 16 | [16-glossary.md](16-glossary.md) | Every term, hook and method used in this app, defined in one place. |

## The 30-second picture

```
         ┌──────────────────────────────────────────────┐
         │  Browser                                     │
         │                                              │
         │   index.html                                 │
         │      └── main.tsx       (starts React)       │
         │            ├── BrowserRouter   (URLs)        │
         │            ├── AuthProvider    (who you are) │
         │            └── App.tsx         (which page)  │
         │                   └── TutorLayout            │
         │                        ├── TopBar            │
         │                        ├── <Outlet/> ← page  │
         │                        └── BottomNav         │
         └──────────────────┬───────────────────────────┘
                            │ every request goes through
                            │ src/shared/api/client.ts
                            ▼
              FastAPI backend (Python)  +  Postgres
```

Two roles share one app: **guardians** post tuitions, **tutors** bid on them.
Everything under `src/guardian/` is guardian-only, everything under `src/tutor/`
is tutor-only, and `src/shared/` is used by both.

Start with [chapter 1](01-how-the-app-boots.md).
