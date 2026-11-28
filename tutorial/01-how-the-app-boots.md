# 1 — How the app boots

> Files in this chapter: `index.html`, `src/main.tsx`, `vite.config.ts`,
> `package.json`

Before any feature, you need to know what happens between "I typed the URL" and
"a page appeared". It is a surprisingly short chain.

---

## 1.1 The one HTML file

A React app is a **single-page application** (SPA). There is exactly one HTML
file for the entire site, and JavaScript swaps the contents as you navigate.

`frontend/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#0a1746" />
    <meta
      name="description"
      content="TuitionBD — post your tuition requirement, collect competitive bids from verified tutors across Sylhet, and accept the best match in real time."
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@700;800&display=swap"
      rel="stylesheet"
    />
    <title>TuitionBD — Find Your Perfect Tutor in Hours</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Only two lines in `<body>` matter:

```html
<div id="root"></div>
```

An **empty box**. React will fill this. Right now, if JavaScript failed to load,
the user would see a blank white page — that is normal for an SPA.

```html
<script type="module" src="/src/main.tsx"></script>
```

"Run this JavaScript file." `type="module"` means it is a modern ES module, so
it can use `import`/`export`.

### Wait — browsers can't run `.tsx`

Correct. They cannot. That is what **Vite** is for.

---

## 1.2 Vite — the dev server and the bundler

`package.json`:

```json
{
  "name": "frontend",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "lint": "oxlint",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^19.2.8",
    "react-dom": "^19.2.8",
    "react-router-dom": "^7.18.4"
  },
  "devDependencies": {
    "@types/node": "^24.13.3",
    "@types/react": "^19.2.18",
    "@types/react-dom": "^19.2.7",
    "@vitejs/plugin-react": "^6.1.1",
    "oxlint": "^1.81.0",
    "typescript": "~6.0.2",
    "vite": "^8.3.0"
  }
}
```

Three commands you will actually use:

| Command | What it does |
|---|---|
| `npm run dev` | Starts a local server (usually `http://localhost:5173`). Edits appear in the browser instantly. |
| `npm run build` | Type-checks (`tsc -b`), then produces a `dist/` folder of plain HTML/CSS/JS ready to deploy. |
| `npm run lint` | Runs oxlint, a fast code checker. |

Notice how **small** `dependencies` is: React, React DOM, React Router. Three
packages. There is no form library, no state library, no data-fetching library —
your app writes those itself, and chapters 5–7 show exactly how.

**Dependencies vs devDependencies.** `dependencies` ship to the user's browser.
`devDependencies` only run on your machine or in the build (TypeScript, Vite,
the linter, the `@types/*` packages). Keeping them separate keeps the shipped
bundle small.

### What Vite actually does to your code

Your `.tsx` file says:

```tsx
<div id="root">Hello</div>
```

That is **JSX** — HTML-looking syntax inside JavaScript. The browser has no idea
what it is. Vite (via `@vitejs/plugin-react`) rewrites it into a plain function
call, roughly:

```js
React.createElement('div', { id: 'root' }, 'Hello')
```

So **JSX is not HTML**. It is a shorthand for function calls that build a
description of a UI. This is why a few things are spelled differently:

| HTML | JSX | Why |
|---|---|---|
| `class="card"` | `className="card"` | `class` is a reserved word in JavaScript |
| `for="email"` | `htmlFor="email"` | same reason |
| `onclick="..."` | `onClick={fn}` | it takes a real function, not a string |
| `<br>` | `<br />` | every tag must close |
| `style="color: red"` | `style={{ color: 'red' }}` | it takes a JS object |

You can see all of these in your code. From `Login.tsx`:

```tsx
<label key={option.id} className="login__role" htmlFor={`login-${option.id}`}>
```

and from `FilterPanel.tsx`:

```tsx
<span
  className="fopt__dot"
  style={{ background: curriculum.color }}
  aria-hidden="true"
/>
```

Those **double braces** in `style={{ ... }}` are not special syntax. The outer
`{` means "JavaScript starts here", and the inner `{` is an ordinary object
literal.

---

## 1.3 The `@` import alias

`vite.config.ts`:

```ts
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // "@/shared/types" instead of "../../../../shared/types"
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
```

`'@'` is configured to mean `src/`. So anywhere in the app:

```ts
import { useAuth } from '@/shared/auth/AuthProvider'
```

means `src/shared/auth/AuthProvider`. Without it, `TutorBidCard.tsx` (which sits
four folders deep) would have to write `../../../shared/auth/AuthProvider` and
every file move would break it. This is purely a convenience, but you will see
it on nearly every import line in the app.

---

## 1.4 `main.tsx` — React starts here

`src/main.tsx` — the whole file:

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from '@/shared/auth/AuthProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
```

Eight lines, and they decide the shape of the whole application. Read it from
the inside out.

### `createRoot(document.getElementById('root')!)`

`document.getElementById('root')` is plain browser JavaScript — it finds that
empty `<div id="root">` from `index.html`.

`createRoot(...)` is React's modern entry point. It says "this DOM element is
now managed by React; I will decide what goes inside it from here on".

The `!` at the end is **TypeScript**, not JavaScript. `getElementById` is typed
as possibly returning `null` (the element might not exist). `!` is the
*non-null assertion operator*: "I promise this is not null." It is safe here
because you control `index.html` and you know the div is there.

### `.render(...)`

Takes a JSX tree and paints it inside that root. Called **once**, at startup.
From then on, React updates the page itself whenever state changes.

### The wrapper sandwich

Each wrapper gives everything inside it a capability. Order matters: the outer
ones are available to the inner ones, never the other way round.

```
<StrictMode>            ← dev-only safety checks
  <BrowserRouter>       ← makes URLs work; everything inside can route
    <AuthProvider>      ← makes "who is signed in" available everywhere
      <App />           ← picks which page to show
```

**`StrictMode`** renders nothing visible. In development only, it deliberately
runs some code **twice** — your components and your `useEffect` setup/cleanup —
to shake out bugs caused by code that isn't safe to run twice. In the production
build it does nothing at all.

> This double-run matters. It is the reason several files in this app guard
> against doing work twice. For example `GoogleButton.tsx` loads Google's script
> through a single shared promise, and `AuthProvider.tsx` uses a `cancelled`
> flag. Chapters 4 and 5 go through both.

**`BrowserRouter`** comes from `react-router-dom`. It watches the browser's
address bar and gives every component inside it the ability to read the current
URL and navigate without a full page reload. Chapter 3.

**`AuthProvider`** is written by you, in `src/shared/auth/AuthProvider.tsx`. It
holds the signed-in user and makes it readable from any component via
`useAuth()`. It sits **outside** `App` so that every route, including the login
page, can reach it. Chapter 5.

**`<App />`** is your own component. The capital letter is required — see
below.

### `import './index.css'`

Importing CSS from JavaScript looks strange. Vite understands it: at build time
it pulls the file into the bundle. Every component in this app does the same
with its own stylesheet:

```tsx
import './GoogleButton.css'
import './TuitionCard.css'
```

That is why each component folder has a matching `.css` file — the styles travel
with the component that uses them.

---

## 1.5 What a component *is*

A React component is **a function that returns JSX**. That is the entire
definition. From `src/shared/components/EmptyState/EmptyState.tsx`:

```tsx
import { Link } from 'react-router-dom'
import './EmptyState.css'

interface Props {
  title: string
  body: string
  actionLabel?: string
  actionTo?: string
}

/** Shown wherever a list can legitimately come back with nothing in it. */
export default function EmptyState({ title, body, actionLabel, actionTo }: Props) {
  return (
    <div className="empty">
      <h2 className="empty__title">{title}</h2>
      <p className="empty__body">{body}</p>
      {actionLabel && actionTo && (
        <Link className="btn btn--primary empty__action" to={actionTo}>
          {actionLabel}
        </Link>
      )}
    </div>
  )
}
```

A function named `EmptyState` that returns some JSX. Used elsewhere as a tag:

```tsx
<EmptyState
  title="No bids yet"
  body="Tutors usually start bidding within an hour."
/>
```

**The capital letter is a rule, not a style.** In JSX, a lowercase tag
(`<div>`, `<span>`) means a real HTML element. A Capitalised tag
(`<EmptyState>`, `<Link>`) means "call this component function". Rename it to
`emptyState` and React will look for an HTML element called `emptyState`, find
nothing, and render nothing.

### `export default` vs `export`

```ts
export default function EmptyState(...)      // the file's one main thing
export function useAuth(): AuthValue { ... } // a named extra
```

- **Default export**: imported with any name you like, no braces —
  `import EmptyState from '...'`
- **Named export**: imported with the exact name, in braces —
  `import { useAuth } from '...'`

In this codebase the convention is: **pages and components use default exports,
helpers and hooks use named exports.** `AuthProvider.tsx` is the exception — it
exports two named things (`AuthProvider` and `useAuth`) because neither is "the
main one".

---

## 1.6 The full boot sequence, in order

1. Browser requests the site, gets `index.html`.
2. Browser sees `<script src="/src/main.tsx">` and fetches the JS bundle.
3. `main.tsx` runs. `createRoot` claims the `<div id="root">`.
4. `.render()` builds the tree: `StrictMode → BrowserRouter → AuthProvider → App`.
5. `AuthProvider` immediately reads `localStorage` for a saved token and user,
   so the first paint already knows whether someone is signed in (chapter 5).
6. `App` looks at the current URL and picks a route (chapter 3).
7. That route's component is **lazily** loaded — a separate JS file is fetched
   just for that page — while `<Suspense>` shows a placeholder.
8. The page renders. Its `useEffect`s fire and start fetching data from your
   FastAPI backend (chapters 6–7).

---

## New words from this chapter

| Term | Meaning |
|---|---|
| **SPA** | Single-page application. One HTML file; JS replaces the content as you navigate. |
| **JSX** | HTML-like syntax compiled into `React.createElement` calls. Not HTML. |
| **Vite** | The build tool. Dev server + compiler + bundler. |
| **Bundle** | The compiled JS file(s) the browser downloads. |
| **Component** | A function returning JSX. Named with a Capital letter. |
| **`createRoot`** | React DOM's entry point; claims a DOM node. |
| **`.render()`** | Paints a JSX tree into the root. Called once. |
| **`StrictMode`** | Dev-only wrapper that double-runs code to expose unsafe effects. |
| **Provider** | A wrapper component that makes a value available to everything inside it. |
| **Non-null assertion (`!`)** | TypeScript: "trust me, this isn't null." |
| **Default export / named export** | One main thing per file vs. several named things. |

Next: [2 — React fundamentals](02-react-fundamentals.md)
