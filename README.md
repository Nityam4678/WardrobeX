# WardrobeX

Wardrobe Digitizer & Shop Your Closet is an AI-powered wardrobe and outfit planning platform. This repository is organized as an npm-workspaces monorepo with a React + TypeScript frontend and an Express + TypeScript API.

## Phase 1: Project foundation

The foundation includes independent frontend and backend applications, shared development/build/lint/format commands, strict TypeScript configuration, a responsive application layout, MongoDB startup connection, environment-variable templates, and an API health endpoint. Product modules and third-party integrations are intentionally not implemented in this phase.

The frontend is organized under `frontend/src` (`components`, `pages`, `layouts`, `hooks`, `services`, `store`, `types`, `utils`); the API follows the same separation under `backend/src` (`config`, `controllers`, `routes`, `models`, `middleware`, `services`, `utils`, `validators`, `types`).

## Requirements

- Node.js 22.18 or newer
- npm 10 or newer
- A running MongoDB instance, either local or reachable through `MONGODB_URI`.

## Local development

1. Install dependencies from the repository root:

   ```sh
   npm install
   ```

2. Copy `frontend/.env.example` to `frontend/.env.local`.
3. Copy `backend/.env.example` to `backend/.env`. The default MongoDB URL expects a local MongoDB server on port `27017`; change `MONGODB_URI` if your database is elsewhere.
4. Start both applications:

   ```sh
   npm run dev
   ```

The frontend is served at `http://localhost:5173`; the API listens at `http://localhost:4000`. Verify the API with `GET http://localhost:4000/api/health`.

## Build and checks

```sh
npm run build
npm run lint
npm test
npm run format:check
```

## Environment variables

| Variable            | Application | Purpose                                                                        |
| ------------------- | ----------- | ------------------------------------------------------------------------------ |
| `VITE_API_BASE_URL` | Frontend    | API base URL exposed to the browser.                                           |
| `NODE_ENV`          | Backend     | Runtime mode.                                                                  |
| `PORT`              | Backend     | API listening port.                                                            |
| `CLIENT_ORIGIN`     | Backend     | Allowed frontend origin for CORS.                                              |
| `MONGODB_URI`       | Backend     | Mongoose connection string; defaults to `mongodb://127.0.0.1:27017/wardrobex`. |

The API waits for MongoDB before listening and exits with an explicit error if it cannot connect. The health endpoint reports the active database connection state. Add secrets for external integrations only when those integrations are implemented. Never commit real secrets; local `.env` files are ignored by Git.
