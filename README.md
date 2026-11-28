<div align="center">

# TuitionBD

### A better way to find the right tutor in Bangladesh.

Bring families and tutors together through tuition posts, competitive bids, and direct conversations.

[![Open the live app](https://img.shields.io/badge/Live_App-Visit_TuitionBD-183b36?style=for-the-badge&logo=vercel&logoColor=white)](https://tution-mediabd.vercel.app/)
![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)

</div>

---

## About

**TuitionBD** is a two-sided tuition marketplace for guardians and tutors. Guardians describe the lessons they need, tutors discover suitable opportunities and send bids, and both sides can make a choice with profile details and messaging in one place.

This repository contains the **web frontend**. It is a single-page React application deployed on Vercel and connected to a separate API service.

## What you can do

| For guardians and parents | For tutors and teachers |
| --- | --- |
| Post a tuition with student, subject, schedule, location, and budget details | Browse open tuitions and filter by area, curriculum, schedule, and budget |
| Review tutor profiles and compare bids | Send a bid with a proposed rate and message |
| Accept, shortlist, or decline bids | Track pending, accepted, and declined bids |
| Keep track of active posts and hired tutors | Create a teaching profile and manage profile details |
| Message tutors and rate completed arrangements | Message guardians and follow updates |

Both roles use Google sign-in. Shared notifications, responsive navigation, and conversation screens keep the main workflow together.

## How it fits together

```mermaid
flowchart LR
    Person[Guardian or tutor] --> Web[TuitionBD web app<br/>React + TypeScript + Vite]
    Web -->|HTTPS API requests| API[TuitionBD API<br/>FastAPI]
    API --> Data[(PostgreSQL)]
    Web -->|Google sign-in| Google[Google Identity Services]
```

The frontend code is organized by role, with shared authentication, API, and interface code:

```text
src/
├── guardian/       # Guardian pages and layout
├── tutor/          # Tutor pages and layout
└── shared/         # Landing page, auth, API, messaging, and UI

tutorial/           # A chapter-by-chapter guide to the frontend
```

## Run it locally

### Requirements

- Node.js with npm
- A reachable TuitionBD API
- A Google OAuth client ID configured for your local origin

### Install and start

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). Edit `.env.local` with the API address and Google client ID for your environment:

```dotenv
VITE_API_URL=https://tutionmedia-backend.fastapicloud.dev
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

`VITE_API_URL` must point to a backend that permits requests from your frontend origin. Vite embeds `VITE_` values into the browser bundle at build time, so update them before building or deploying. Treat them as public configuration; **never put private keys or server secrets in a `VITE_` variable.**

## Useful commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create the production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run Oxlint |

## Deployment

The project is configured for Vercel. Import the repository into Vercel, set `VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID` in the project’s environment variables, and deploy. The Vercel rewrite configuration serves the React app for client-side routes such as `/tutor/bids` and `/guardian/post`.

Because Vite bakes environment values into the production bundle, redeploy after changing either variable.

## Learn the codebase

The [`tutorial/`](tutorial/index.html) handbook walks through the app using its own source code. It covers the startup flow, routing, Google login, API client, tuition boards, bids, messaging, notifications, and shared UI. Begin with [chapter 00](tutorial/00-start-here.md).

## Project links

- **Live app:** [tution-mediabd.vercel.app](https://tution-mediabd.vercel.app/)
- **Frontend guide:** [tutorial handbook](tutorial/index.html)
- **API example:** `https://tutionmedia-backend.fastapicloud.dev` (see `.env.example`)

<div align="center">

Made to make finding a good tutor feel a little easier. 🇧🇩

</div>
