# Gatherly Frontend

Editable React, TypeScript, and Vite foundation for Gatherly. The recovered compiled
reference under `Downloads/gatherly_frontend` is kept separate and unchanged.

## Development

1. Copy `.env.example` to `.env.local` when setting up a fresh workspace. The default
   development and production API target is the deployed Gatherly API at
   `https://apiv.gatherly.com.ng/api`.
2. Install dependencies with `npm install`.
3. Start the frontend with `npm run dev` and open `http://localhost:5173`.

The standard development server now connects to the deployed API. The explicit
`npm run dev:online` command is also available for the online Vite mode. To use a
local backend for isolated development, set `VITE_API_BASE_URL` in
`.env.development.local` to `http://127.0.0.1:8766/api` before starting Vite.
Do not commit local environment files or put credentials/private API keys in Vite
client environment variables.

The API client centralizes the API base URL for all feature modules. Do not add
feature-specific API origins or silently substitute mocked responses or a local
backend when the online API is unavailable. Verify the matching deployed endpoint
contract before enabling each feature workflow.

## Authentication foundation

Tenant and platform authentication use separate in-memory token stores and separate
route guards. The access token is not persisted: reloading the page clears the
client-side authentication state and returns protected routes to sign-in. This is
intentional until the backend provides a production session and refresh-token
contract. The frontend does not implement refresh-token requests.

The API client adds a bearer token only when a request explicitly declares its
tenant or platform scope. A 401 clears only the matching authentication context.
The branch header is optional and is never treated as proof of authorization.

Theme preference is stored in localStorage; it contains no authentication data.

## Checks

- `npm run typecheck`
- `npm test`
- `npm run build`
