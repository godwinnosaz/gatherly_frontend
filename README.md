# Gatherly Frontend

Editable React, TypeScript, and Vite foundation for Gatherly. The recovered compiled
reference under `Downloads/gatherly_frontend` is kept separate and unchanged.

## Development

1. Copy `.env.example` to `.env.local`. The default integration target is the
   deployed API at `https://apiv.gatherly.com.ng/api`. Use `VITE_API_BASE_URL` to
   configure another approved API target only when needed. This value is public
   client configuration; do not put credentials or private API keys in Vite
   environment variables.
2. Install dependencies with `npm install`.
3. Start the frontend with `npm run dev`.

When developing against the deployed API, open the Vite app at
`http://localhost:5173`. The deployed API allows this origin; `127.0.0.1:5173`
is not currently in its production CORS allowlist.

The API client falls back to the deployed Gatherly API when the environment variable
is absent. Verify local backend source and test the corresponding deployed endpoint
before adding each feature API call. Do not silently substitute mocked responses
or a local backend when the online API is unavailable.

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
