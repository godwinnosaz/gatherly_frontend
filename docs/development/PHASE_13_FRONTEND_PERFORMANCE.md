# Phase 13 — Frontend Route Code Splitting

**Date:** 20 November 2026  
**Status:** Implemented and validated

## Objective

Reduce the initial JavaScript payload without changing Gatherly's feature behavior, backend API contracts, authentication boundaries, permissions, or brand system.

## Changes

- Moved route-level lazy component declarations into `src/app/lazy-pages.tsx`.
- Converted public, tenant, and platform feature pages to dynamic imports.
- Added a shared React Suspense fallback with an accessible loading status.
- Added a small `.route-loading` style using existing design tokens.
- Updated the public-route test to wait for the lazy-loaded landing page.
- Kept authentication routes, tenant/platform guards, layouts, and route paths unchanged.

## Build comparison

| Metric | Before | After |
|---|---:|---:|
| Main JavaScript bundle (minified) | 900.38 kB | 429.41 kB |
| Main JavaScript bundle (gzip) | 250.45 kB | 137.48 kB |

The main minified bundle decreased by approximately **52.3%** and its gzip size decreased by approximately **45.1%**. Feature pages now emit separate route chunks. The previous Vite warning for a main chunk larger than 500 kB no longer appears.

## Validation

- `npm test`: **passed — 35 files, 184 tests**
- `npm run typecheck`: passed
- `npm run lint`: 0 errors; the same 3 pre-existing Fast Refresh warnings remain in `AuthProviders.tsx` and `ThemeProvider.tsx`
- `npm run build`: passed; no oversized-main-chunk warning

## Safety and scope

- No PHP backend files or API contracts were changed.
- No database connection, migration, seed, or write was performed.
- No production endpoint, payment, SMS, or email dispatch was invoked.
- No production deployment was performed.
- Existing Gatherly logo, palette, and light/dark theme tokens were retained.

## Remaining frontend release checks

- Manual visual review across desktop and mobile breakpoints.
- Verify real authenticated tenant and platform workflows against an authorized non-production API environment.
- Review lazy-loaded route behavior under slow network and failed chunk loading.
