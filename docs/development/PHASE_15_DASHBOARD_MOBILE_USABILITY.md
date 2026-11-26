# Phase 15 — Dashboard and Mobile Usability

**Date:** 20 November 2026  
**Status:** Implemented and automated checks passed

## Objective

Refine dashboard date filtering, accessibility, and narrow-screen layout without changing API contracts, tenant scoping, role permissions, or dashboard data semantics.

## Changes

- Dashboard date inputs now expose `aria-invalid` when the selected range is invalid.
- Both date inputs reference the visible validation message through `aria-describedby`.
- The validation message explains that the start date must be on or before the end date.
- Invalid ranges continue to suppress membership report requests.
- Date controls use full available width on mobile and form a two-column layout where space permits, stacking on very narrow screens.
- Added visible keyboard focus treatment for dashboard date and branch filters using existing theme focus tokens.
- Improved wrapping for long branch, department, and event labels to prevent narrow cards from overflowing.

## Automated validation

- `npm test`: **passed — 36 test files, 188 tests**
- `npm run typecheck`: passed
- `npm run lint`: 0 errors; 3 existing Fast Refresh warnings remain in `AuthProviders.tsx` and `ThemeProvider.tsx`
- `npm run build`: passed
- Main JavaScript bundle remains 430.01 kB minified / 137.63 kB gzip.

## Safety and scope

- No backend/API changes.
- No changes to role permissions, tenant or branch scoping, or finance visibility.
- No database migrations or writes.
- No production endpoints, payment calls, or communications dispatch.
- Original Gatherly brand palette and theme tokens retained.
- No commit or deployment performed.

## Manual QA still required

- Authenticated desktop/mobile dashboard review using authorized non-production accounts.
- Visual review of real API data and least-privilege roles.
- Confirm browser-specific date picker behavior on Android/iOS.
