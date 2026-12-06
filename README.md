# Observer Platform — Frontend

The Next.js frontend and its development JSON fixtures are in `next-frontend/`. The small `lib/` folder contains the shared formatting, report rendering and font files needed by this app. The Express backend, database models and external service implementations are not included.

## Run locally

Use Node.js 20.9 or newer and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3001/login.html for customer sign-in or http://127.0.0.1:3001/employee-login.html for employee sign-in. Employee roles come from the saved account.

Development uses the separate JSON files in `next-frontend/integration/json/`. Training controls are hidden by default. Message delivery and device commands use local simulation only. PDF, Excel and print assets are included.

`npm run build`, `npm start` and `npm run lint` delegate to the Next.js workspace. Development JSON mode is disabled in production; production integration requires a separately configured backend. Existing legacy demo components still have TypeScript errors, so a production build is not yet verified.

Local environment files, dependencies, build output and browser artifacts are excluded from Git. Historical migration notes are retained in `next-frontend/docs/` and `next-frontend/README.md`; this file describes the frontend-only repository layout.
