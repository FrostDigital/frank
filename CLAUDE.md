# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Frank is a headless CMS built with Next.js 13 (App Router), TypeScript, MongoDB, and Chakra UI. It provides a management portal plus three REST APIs (Management, Space, Content) with auto-generated OpenAPI docs.

## Development Commands

```bash
npm run dev          # Start development server on http://localhost:3000
npm run build        # Production build (also the fastest full type-check of the project)
npm start            # Start production server
npm run lint         # next lint
```

There is no test framework or test suite in this repo. Verify changes with `npm run build` (type errors fail the build) and by running the app.

Formatting: Prettier via `.prettierrc` — 4-space indent, no semicolons, double quotes, `printWidth: 180`, `trailingComma: es5`. Match this style in edits.

### CLI Tool (User Management)
Located in `cli/`. Requires its own `.env` file with `MONGO_URL`.

```bash
cd cli
npx ts-node frank.ts user-create <email> <name> <role> [--password <pw>] [--username <name>]   # role: admin | user
npx ts-node frank.ts user-set-password <email> <password> [--username <name>]
```

### Versioning
`src/version.ts` exports `APP_VERSION` (shown in portal Settings). Bump it and add an entry to `CHANGELOG.md` when releasing.

## Environment Configuration

`.env` in project root. See `README.md` for the full table with descriptions. Required groups:

- Core: `NODE_ENV`, `MONGO_URL`, `PUBLIC_URL`
- Auth: `JWT_SIGNINGKEY`, `JWT_LOGIN_EXPIRES_IN` (e.g. "1h"), `JWT_AUTHTOKEN_EXPIRES_IN` (e.g. "24h")
- Email (SMTP): `EMAIL_SERVER_HOST`, `EMAIL_SERVER_PORT`, `EMAIL_SERVER_USER`, `EMAIL_SERVER_PASSWORD`, `EMAIL_FROM`, `EMAIL_DEFAULT_LANGUAGE` (default "en")
- AI: `OPENAI_APIKEY`, `OPENAI_MODEL`
- Storage (S3-compatible): `S3_ACCESSKEYID`, `S3_SECRETACCESSKEY`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_PREFIX`, `S3_ACL`, `S3_LOCATIONTEMPLATE` (`{path}` placeholder)
- Branding/theme: `BRANDING_FRANK`, `THEME_BLUE_*` / `THEME_GREEN_*` / `THEME_RED_*` (50–900), `THEME_HORIZONTAL_LOGO`, `THEME_VERTICAL_LOGO`
- Behavior: `FOLDER_DELETE_MODE` — `DETACH` (default), `CASCADE`, or `PROMPT`
- Auth: `AUTH_PASSWORD_LOGIN=true` enables username/e-mail + password sign in (default off = e-mail code only)

Server env values that the browser needs are exposed via `GET /api/runtime-config` and read client-side through `getRuntimeConfig()` in `src/lib/runtimeConfig.ts` (cached). Add new client-visible config there rather than using `NEXT_PUBLIC_*`.

## Architecture

### Three APIs, two locations

| API | Path on disk | URL prefix | Auth |
|-----|--------------|------------|------|
| Management (users, spaces) | `src/app/api/user`, `src/app/api/space` | `/api/...` | User JWT |
| Space (content mgmt for a space) | `src/app/api/space/[spaceid]/...` | `/api/space/{spaceid}/...` | User JWT + space role |
| Content (published delivery) | `src/app/content/[spaceid]/...` | `/content/{spaceid}/...` | Optional access key |

Note the Content delivery API is **not** under `src/app/api` — it lives at `src/app/content/`.

Space-scoped resources under `src/app/api/space/[spaceid]/`: `content/`, `contenttype/`, `asset/` (incl. image processing via Sharp), `folder/`, `user/` (space users + API keys), `accesskey/`, `webhook/`, `ai/`, `link/`, `trash/`. Also `src/app/api/theme/` and `src/app/api/runtime-config/`.

### Route file convention

Each endpoint directory contains:
- `route.ts` — only re-exports: `export { GET } from "./get"`
- `get.ts` / `post.ts` / `put.ts` / `delete.ts` — one handler each. Each file defines its Zod request/response schemas, exports the inferred TS types (e.g. `GetContentResponse`) and a `GET_DOC`/`POST_DOC` etc. constant of type `generateRouteInfoParams`.
- `doc.ts` — aggregates the method docs: `export const SPACE_CONTENT_DOC = [GET_DOC, POST_DOC]`

**When adding a new endpoint**, you must also import its `*_DOC` array in `src/lib/docs.ts` and add it to the relevant generator (management / space / content) — docs are registered by hand, not auto-discovered. If the route introduces a new path parameter name, add it to `paramsEmumSchema` in `docs.ts`.

Docs UI: `/docs/management`, `/docs/space/[spaceid]`, `/docs/content/[spaceid]` (each with an `api.json` route).

### API utilities (`src/lib/apiUtils.ts`)

Handlers are written as nested callbacks:

```ts
withUser(req, "any" | "admin", user =>
  withSpaceRole(user, spaceId, "any" | "owner", role =>
    withRequestBody(req, Schema, body => ... returnJSON(data, ResponseSchema))))
```

- `withContentAccess(req, spaceId, cb)` — for the Content API (validates access keys, incl. draft access)
- `returnJSON(data, schema)` validates the response against Zod before sending
- Errors: `returnError()`, `returnNotFound()`, `returnConflict()`, `returnInvalidData()`; error codes in `src/lib/constants.ts`

### Database layer

- `src/models/*.ts` — Zod schemas = MongoDB document shapes (note: content type model file is `contentype.ts`)
- `src/lib/db.ts` — `DatabaseCollection<T>` wrapper; use the pre-built `collections.*` (user, space, spaceUser, contentType, content, contentData, folder, history, trash, aiTask, accessKey, webhook, webhookEvent, asset, assetFolder, migration). Methods: `findOne`, `getById`, `create`, `findMany`, `updateOne`, `updateMany`, `deleteMany`, `aggregate`, `collection()` (raw driver access)
- Collection names: `dbCollection` enum in `src/lib/constants.ts`
- `src/lib/mongodb.ts` — client singleton

**Migrations**: `src/migration/migration.ts` runs `Migration1..N` sequentially, skipping versions already recorded in the `migration` collection. It is triggered on login (`src/app/api/user/verify/route.ts`), not at startup. To add one: create `src/migration/migrations/migration_N.ts` that does its work and then `collections.migration.create({ version: N, date: new Date() })`, and register it in `migration.ts`.

**Content listing** (`src/app/api/space/[spaceid]/content/get.ts`) returns ALL non-`new` content items without pagination; filtering, search (300 ms debounce) and virtualized rendering (`react-window`) happen client-side. Reintroduce server-side pagination if content sets grow very large.

### Authentication flow

Two sign-in methods; per-user `authMethod` (`otp` default | `password`) on the User model.

- **OTP (default)**: `POST /api/user/login` emails a code → `POST /api/user/verify` exchanges token+code for a JWT auth token (also runs DB migrations). If password login is enabled and the user is a `password` user, `/login` silently sends no email (same response as unknown email).
- **Password** (only when `AUTH_PASSWORD_LOGIN=true`, else endpoint returns 404 and everyone is treated as OTP): `POST /api/user/login/password` with `{ login, password }` where `login` is username or e-mail (lowercased). Hash = Node `crypto.scrypt` in `src/lib/password.ts`; stored as `passwordHash` on the user document but **kept out of `UserSchema`** — strip with `toPublicUser()` before returning users (`returnJSON` validates but does not strip unknown keys). Passwords are admin-set only (user admin UI, `PUT/POST /api/user`, or CLI `user-set-password`); min 8 chars; no self-service reset or lockout. `username` is optional, unique, lowercased (`UsernameSchema`), unique sparse index from migration 8. Shared helpers in `src/lib/userAuth.ts`. The login page reads `PASSWORD_LOGIN_ENABLED` from runtime config to pick the default form.
3. JWT sent on subsequent calls; `src/lib/jwt.ts`
4. Space permissions via `SpaceUser` (role `owner`/`editor`); global role `admin`/`user` on `User` — global admins bypass space-role checks (treated as `owner`)
5. Content API: optional access keys (`accesskey/`) gate public/draft content

### Scheduled jobs

`src/app/schedule/oneminute/route.ts` (publish/depublish scheduled content) and `src/app/schedule/fiveminute/route.ts` (retry failing webhook events, purge stale `new` content). The Dockerfile installs cron entries that `curl` these on `localhost:3000`. There is no in-process scheduler — outside Docker these must be hit externally.

### Frontend

- **UI**: Chakra UI v2 (custom theme colors from `THEME_*` env, served via `/api/theme`), icons from `react-feather`, drag-and-drop via `@dnd-kit`
- **State**: Zustand `src/stores/appStore.ts` (current user/space, UI language, etc.)
- **Data fetching**: `src/networking/ApiClient.ts` (wraps `FetchClient`, attaches JWT) + react-query hooks in `src/networking/hooks/*.ts` (`useContent`, `useContentItem`, `useSpaces`, …). Hooks import response types directly from the route files (e.g. `GetContentResponse` from `@/app/api/space/[spaceid]/content/get`), so server and client share one type — keep exporting those types from `get.ts`/`post.ts`.
- **Routing** (`src/app/(portal)/`): `login/`, `portal/(main)/` (spaces, users), `portal/(space)/spaces/[spaceid]/` with `content/`, `contenttype/`, `asset/`, `settings/`
- **Components** (`src/components/`): `ContentEditor/`, `FieldEditors/` (one per field type), `FieldValidators/`, `AI/`, `ImageEditor/`
- **UI i18n**: portal strings live in `src/languages/en.ts` and `sv.ts`; use `const { t } = usePhrases()` from `src/lib/lang.tsx` (`t("key", arg1, arg2)` with `%1`/`%2` placeholders; unknown keys fall back to the key). Add new strings to both language files. This is separate from *content* languages (`SpaceLanguageEnum` in `src/models/space.ts`).
- **Emails**: React Email templates in `src/emails/`, sent through `src/lib/mail.tsx`
- **Modules**: optional per-space features declared in `src/lib/spaceModules.tsx` (currently `translation`); content owned by a module is flagged `managedByModule`

### Content model

1. **Content Type** — schema with fields (`src/models/contentype.ts`, `field.ts`, `datatype.ts`)
2. **Content** — metadata: status, dates, folder, references
3. **Content Data** — field values, one document per language; history kept in `contentdatahistory`
4. Field types: String, Number, Boolean, Asset, AssetArray, Reference, ReferenceArray, Object, ObjectArray, Block, Table

Lifecycle: `new` (unsaved, auto-purged after a day) → `draft` → `published`; scheduled publish/depublish handled by the one-minute job. Deleted content goes to `trash` and can be restored.

## Key Domain Concepts

- **Space**: isolated workspace with its own content types, content, assets, users, access keys, webhooks, links, modules
- **Folder** / **Asset Folder**: hierarchical organization for content and assets respectively
- **Access Key**: token for Content API access (can be granted draft access)
- **Space User**: user with role in a space (owner/editor); users with `type: "key"` are API keys (`src/models/user.ts`)
- **Webhook**: HTTP callbacks on content events; failed deliveries are retried by the five-minute job
- **Link**: custom side-menu items (external URL or embedded)

## Path Alias

`@/*` → `src/*` (`tsconfig.json`; also configured for `ts-node` in the CLI).

## Docker / CI

- `Dockerfile`: Node 16 + libvips (Sharp), installs the cron entries above, `npm run build`, runs cron + `npm start`
- `Jenkinsfile`: builds and pushes the Docker image to ECR on `develop` and `main` branches (tag `branch-timestamp-sha`, optional semver tag on `main`)
