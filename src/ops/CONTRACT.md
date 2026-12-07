# Ops Plane Boundary Contract (`src/ops`)

All Moderator and Admin UI code, routing (`src/utils/opsRoutes.js`), and Ops API helpers (`src/ops/api/opsApi.js`) belong strictly to the Ops plane (`dist/ops`, `:8443` / `:5174`).

## Isolation Rules
1. Files under `src/public/*`, `src/shared/*`, `src/App.jsx`, `src/main.jsx`, `RoleLandingPage.jsx`, `AttackerConsole.jsx`, and `DefenderConsole.jsx` MUST NEVER import anything from `src/ops/*`, `opsApi.js`, or `opsRoutes.js`.
2. Ops-exclusive API prefixes (`/api/admin*`, `/api/moderators*`, `/api/moderator*`, `/api/reports*`) may only appear inside `src/ops/*` or `src/components/console/{ModeratorConsole,AdminConsole}.jsx`.
3. `src/shared/*` holds plane-agnostic primitives (`client.js`, `formatters.js`, UI primitives) and must never import either `/public/` or `/ops/`.
4. Every build must pass `npm run check:bundles` (`ZERO_LEAKS_OK`) and `oxlint` (`0 warnings, 0 errors`).
