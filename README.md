# WardrobeX

Wardrobe Digitizer & Shop Your Closet is an AI-powered wardrobe and outfit planning platform. This repository is organized as an npm-workspaces monorepo with a React + TypeScript frontend and an Express + TypeScript API.

## Phase 1: Project foundation

The foundation includes independent frontend and backend applications, shared development/build/lint/format commands, strict TypeScript configuration, a responsive application layout, MongoDB startup connection, environment-variable templates, and an API health endpoint.

The frontend is organized under `frontend/src` (`components`, `pages`, `layouts`, `hooks`, `services`, `store`, `types`, `utils`); the API follows the same separation under `backend/src` (`config`, `controllers`, `routes`, `models`, `middleware`, `services`, `utils`, `validators`, `types`).

## Phase 2: Authentication and user management

The application supports registration, login, logout, session refresh, protected profile access, profile-name updates, and password reset. Passwords are hashed with bcrypt; access JWTs are short-lived and held only in browser memory. Rotating refresh JWTs are stored in HTTP-only, same-site cookies, while only a SHA-256 hash of the current refresh token is stored for each user. Session-version checks revoke access tokens immediately on logout or password reset. Each account currently has one active refresh session, so signing in on another device replaces the previous session.

Password reset requires SMTP configuration. Without it, the forgot-password endpoint responds with `503` and the UI presents the configuration error instead of implying that an email was sent. Configure all SMTP settings in `backend/.env` to enable password reset links.

## Phase 3: Digital wardrobe

The protected wardrobe workspace lets signed-in users upload, search, filter, sort, view, edit, and remove clothing items. Wardrobe results are paginated and scoped to the authenticated account, with collection-wide item and category statistics. Clothing images are uploaded to Cloudinary; the optimized delivery image and original Cloudinary URL are stored with each item.

Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `backend/.env` to enable image uploads. They are optional for API startup; image analysis and Cloudinary asset cleanup return explicit service errors until all three values are configured. Uploads accept JPEG, PNG, WebP, or AVIF images up to 8 MB.

## Phase 4: AI clothing recognition

The wardrobe upload flow analyzes clothing before saving: the original is stored in Cloudinary, remove.bg returns a transparent PNG, the processed image is stored in Cloudinary, and Gemini Vision extracts structured attributes. Results are validated with Zod, cached per user and image hash to avoid repeated processing, and shown as editable suggestions before the user saves. Fabric is always presented as a visual estimate; the model can return `null` when it is not visually distinguishable.

Configure `REMOVEBG_API_KEY` and `GEMINI_API_KEY` alongside the Cloudinary credentials. `GEMINI_MODEL` defaults to `gemini-2.5-flash`. Provider keys stay on the backend. The API rate-limits image analysis and reports missing provider configuration instead of falling back to fabricated recognition results.

## Phase 5: Outfit recommendations

The outfit engine assembles combinations deterministically from the signed-in user's tops, bottoms, footwear, layers, and accessories. It filters explicit occasion and season mismatches, scores formality, weather, color harmony, preferences, and recorded wear frequency, and avoids recent duplicate combinations. Users can mark a recommendation as worn; that history informs future ranking. Color harmony explanations and occasion/weather suitability are rule-based. Gemini is used only for styling tips and cannot select or change outfit pieces. If `GEMINI_API_KEY` is not configured, the response labels its tips as rule-based instead.

`POST /api/outfits/generate` accepts an occasion, Celsius temperature, rain probability and humidity percentages, weather condition, and optional color/style/formality/favorite-item preferences. It returns up to five recommendations, including selected wardrobe item snapshots and 0–100 compatibility scores. `GET /api/outfits/recommendations` reads the authenticated user's recent recommendation history.

## Phase 6: Interactive outfit builder

The protected outfit studio lets users drag pieces into top, bottom, outerwear, footwear, and accessories slots, or use touch-friendly add controls on mobile. Pieces can be removed or replaced; a live compatibility score responds to outfit coverage, color harmony, and formality consistency. Saved looks can be named, reopened, edited, and deleted. Every saved outfit is scoped to its owner, and the API verifies wardrobe-item ownership and slot/category compatibility.

Custom outfits use `POST /api/outfits` and `GET /api/outfits` for creation and listing, plus `GET /api/outfits/:id`, `PUT /api/outfits/:id`, and `DELETE /api/outfits/:id` for saved-look management. These routes coexist with the recommendation endpoints under `/api/outfits/generate` and `/api/outfits/recommendations`.

## Phase 7: Weather-aware outfit recommendations

The outfit brief includes a live weather dashboard backed by OpenWeatherMap. Users can search for a city or explicitly request browser location permission; location is never accessed automatically. The dashboard shows current conditions and a daily forecast, and users can apply current or future-day weather to the recommendation form. Recommendations favor layers in cold weather, breathable recorded fabrics in hot weather, and avoid explicitly recorded rain-sensitive fabrics in rainy conditions.

Set `OPENWEATHERMAP_API_KEY` in `backend/.env` to enable live weather. It is optional for startup; if the provider is unavailable, the dashboard explains the issue and the existing manual temperature, rain, humidity, and condition inputs remain usable.

`GET /api/weather/current?city={city}` and `GET /api/weather/forecast?city={city}` provide current conditions and a five-day daily forecast. Both endpoints also accept `lat` and `lon` together for a browser-approved location, and require authentication.

## Phase 8: Missing-piece matcher and Shop Your Closet

The protected shopping workspace analyzes selected wardrobe pieces, identifies outfit slots that are missing, and recommends compatible colors and styles deterministically. If a suitable category is already in the user's wardrobe, the app points them back to those pieces before suggesting a purchase. Product listings are fetched only from the Amazon India Creators API; the application does not create sample products, prices, availability, or purchase links.

Configure `AMAZON_CREATORS_CLIENT_ID`, `AMAZON_CREATORS_CLIENT_SECRET`, and `AMAZON_CREATORS_PARTNER_TAG` in `backend/.env` to enable live catalog search. Amazon requires a reviewed and finally accepted Associates account, and its current Creators API onboarding states that an account needs at least 10 qualifying sales in the preceding 30 days. See [Amazon India Creators API onboarding](https://affiliate-program.amazon.in/creatorsapi/docs/en-us/onboarding/register-for-creators-api) and [SearchItems documentation](https://affiliate-program.amazon.in/creatorsapi/docs/en-us/api-reference/operations/search-items). The EU token region is the default for India credentials. The partner tag and credentials remain server-side. Without configuration, outfit-gap analysis still works and the API/UI explicitly report that live products are unavailable.

Amazon catalog results are retained only for up to 23 hours and then excluded from the history endpoint and removed by MongoDB TTL cleanup. Product images are loaded from Amazon's image URLs and are never copied into WardrobeX storage. Product links are taken directly from the API response. The page shows Amazon's required [disclosure](https://affiliate-program.amazon.in/help/node/topic/GPXFHVYZMTGPUMPE), “As an Amazon Associate I earn from qualifying purchases.”

`POST /api/shopping/missing-items` accepts one or more owned `itemIds`, plus optional `brand`, `minPrice`, and `maxPrice` filters in INR. It returns missing slots, closet alternatives, and (when configured) verified live Amazon listings. `GET /api/shopping/recommendations` returns the authenticated user's unexpired shopping-match history. Shopping data is stored separately from clothing inventory and never creates wardrobe items.

## Phase 9: Outfit history and wardrobe analytics

The protected wardrobe insights dashboard summarizes the signed-in user's collection, saved looks, favorites, recorded outfit wears, category and color distribution, and wardrobe utilization. Utilization is the percentage of current wardrobe pieces worn at least once; wear counts are separate repeatable events and remain associated with the outfit snapshot and date even if the outfit is later edited. The dashboard also surfaces the most-used, least-used, and forgotten items (never worn or not worn for 90 days), plus recent occasions.

Generated recommendations and saved custom outfits can be favorited. Both workflows can record repeat wears with a selected past date and occasion. The API stores these in a separate `OutfitWearEvent` collection; legacy generated-outfit wear dates are included in analytics without double-counting once the corresponding event has been recorded. All history, favorites, usage, and breakdowns are scoped to the authenticated user.

`GET /api/analytics/overview`, `GET /api/analytics/wardrobe`, and `GET /api/analytics/usage` provide dashboard metrics, breakdowns, and wear history. `POST /api/outfits/recommendations/:id/worn` records a generated outfit wear; `POST /api/outfits/:id/worn` records a saved custom outfit wear and requires an occasion. Both accept an optional ISO-8601 past `wornAt`. `PATCH /api/outfits/recommendations/:id/favorite` and `PATCH /api/outfits/:id/favorite` accept `{ "favorite": true }` or `{ "favorite": false }`.

## Phase 10: Testing, optimization, and production deployment

The project uses Vitest for frontend and backend unit/integration tests and Supertest for Express HTTP coverage. The production journey test registers and logs in an account, uploads a multipart clothing image through mocked recognition services, saves wardrobe pieces, checks pagination, generates and saves an outfit, records repeat wear analytics, and obtains catalog-backed shopping recommendations with the external catalog mocked. Provider-specific tests mock Cloudinary, background removal, Gemini, OpenWeatherMap, and Amazon so CI does not require credentials or make paid calls. Authentication, user isolation, upload validation, responsive component states, recommendation scoring, API headers, CSRF origin checks, and error responses are also covered.

Run all checks locally with `npm ci`, `npm run lint`, `npm test`, `npm run build`, `npm run format:check`, and `npm audit --omit=dev`. A GitHub Actions workflow runs lint, tests, build, and the production dependency audit on pushes to `main` and pull requests. The current API test suite requires a reachable MongoDB instance (`MONGODB_URI`); AI/image/catalog providers are mocked in tests.

#### Phase 10 validation results

| Validation                  | Result                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Vitest suite                | 26 test files passed; 64 tests passed                                                                                      |
| Backend and frontend build  | Passed                                                                                                                     |
| Backend and frontend ESLint | Passed                                                                                                                     |
| Standalone runtime plan     | 5 of 5 assertions passed, including frontend HTTP 200 and MongoDB-backed API health                                        |
| Production dependency audit | 0 vulnerabilities                                                                                                          |
| Responsive browser check    | Mobile navigation opens and closes; no horizontal overflow at 320, 375, 768, or 1280 CSS pixels                            |
| API user journey            | Registration through shopping recommendations passed with AI, image storage, styling, and product catalog providers mocked |

Real provider credentials and production hosting were not available during local validation, so live Cloudinary/remove.bg/Gemini/OpenWeatherMap/Amazon calls and deployed Vercel/Render behavior still require verification after deployment.

The frontend uses route-level lazy loading for analytics, a 30-second TanStack Query stale window, and immutable caching for built Vercel assets. Cloudinary delivery URLs request automatic format/quality with a 1600-pixel maximum dimension. Private API responses use `Cache-Control: private, no-store`; this prevents shared caches from exposing account data. MongoDB indexes support owner-scoped collection, category, season, occasion, outfit, and wear-history lookups. Express adds Helmet security headers, gzip/Brotli response compression, bounded JSON/multipart payloads, per-feature rate limits, trusted-origin checks for cookie-backed session changes, request IDs, structured error/slow-request logs, and a database-aware readiness endpoint.

### API reference and architecture

- The complete machine-readable REST contract is [docs/openapi.yaml](./docs/openapi.yaml).
- The two-layer architecture and component relationship diagrams are in [architecture-diagram.md](./.github/modernize/assessment/engines/facts/architecture-diagram.md).
- The API readiness endpoint returns `200` only when MongoDB is connected; Render uses it as the deployment health check. Every response includes an `X-Request-ID` for log correlation.

### Production deployment

1. **MongoDB Atlas:** create a production cluster and a least-privilege database user. Configure its network access for the API host's outbound IPs where stable, or the narrowest available egress range; do not use a public `0.0.0.0/0` rule as a permanent setup. Copy the TLS-enabled Atlas connection string into Render as `MONGODB_URI`.
2. **Render API:** connect the repository and use the root [render.yaml](./render.yaml) Blueprint. Set `CLIENT_ORIGIN` to the exact Vercel frontend origin, and configure Cloudinary, remove.bg, and Gemini credentials for image recognition. Configure SMTP to enable password reset. OpenWeatherMap and Amazon Creators credentials are optional. Render generates independent JWT secrets. The service listens on Render's injected `PORT`; its `/api/health` check fails when Atlas is unavailable.
3. **Vercel frontend:** create a project from this repository with `frontend` as the Root Directory. The frontend [vercel.json](./frontend/vercel.json) installs from the monorepo lockfile, builds the frontend workspace, applies SPA routing, and adds static security/cache headers. Set `VITE_API_BASE_URL` to the HTTPS API URL ending in `/api` (for example `https://api.wardrobex.example/api`).
4. **Use same-site custom domains for authentication cookies.** Assign the frontend and API hostnames under the same registrable domain (for example `app.wardrobex.example` and `api.wardrobex.example`). Keep `REFRESH_COOKIE_SAME_SITE=strict`, `NODE_ENV=production`, and `TRUST_PROXY_HOPS=1`. This avoids third-party-cookie blocking while retaining secure cross-origin requests. Set `CLIENT_ORIGIN` to the exact HTTPS frontend origin; the API CORS policy and cookie origin guard both rely on it.
5. **Verify release:** check `GET https://api.wardrobex.example/api/health`, confirm the response reports `"database":"connected"`, load the Vercel frontend, and complete registration, login/refresh, image recognition, wardrobe save, outfit generation/build, wear history, and shopping flows. Configure each vendor key in the deployment platform's secret store, never in the frontend or source control.

Render logs contain structured request IDs, response status/latency for errors and slow requests, and sanitized internal-error names. Use those logs with the platform's alerting/retention integrations; API error responses intentionally omit stack traces and provider details. Do not log access tokens, refresh cookies, request bodies, uploaded image data, or provider credentials.

### Authentication endpoints

| Method   | Path                                        | Purpose                                                                                                         |
| -------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/register`                        | Create an account and start a session.                                                                          |
| `POST`   | `/api/auth/login`                           | Authenticate and start a session.                                                                               |
| `POST`   | `/api/auth/refresh`                         | Rotate the refresh cookie and issue a new access token.                                                         |
| `POST`   | `/api/auth/logout`                          | Revoke the current refresh token and clear its cookie.                                                          |
| `GET`    | `/api/auth/me`                              | Return the authenticated user's profile.                                                                        |
| `POST`   | `/api/auth/forgot-password`                 | Request a reset link (SMTP required).                                                                           |
| `POST`   | `/api/auth/reset-password`                  | Set a new password with a one-time reset token.                                                                 |
| `GET`    | `/api/users/profile`                        | Read the authenticated user's profile.                                                                          |
| `PUT`    | `/api/users/profile`                        | Update the authenticated user's name.                                                                           |
| `POST`   | `/api/wardrobe/upload`                      | Save corrected clothing attributes using an `analysisId` returned by the AI endpoint.                           |
| `GET`    | `/api/wardrobe`                             | List owned items with `page`, `limit`, `search`, `category`, `color`, `season`, `occasion`, and `sort` filters. |
| `GET`    | `/api/wardrobe/:id`                         | Read one owned clothing item.                                                                                   |
| `PUT`    | `/api/wardrobe/:id`                         | Update item details; replace images using the AI upload flow.                                                   |
| `DELETE` | `/api/wardrobe/:id`                         | Remove an owned item and its Cloudinary image.                                                                  |
| `POST`   | `/api/ai/analyze-clothing`                  | Upload an image for transparent-background processing and structured AI attribute suggestions.                  |
| `POST`   | `/api/outfits/generate`                     | Generate up to five scored, weather- and occasion-aware outfit recommendations from the owned wardrobe.         |
| `GET`    | `/api/outfits/recommendations`              | Read recent outfit recommendations for the authenticated user.                                                  |
| `POST`   | `/api/outfits/recommendations/:id/worn`     | Mark an owned recommendation as worn to inform future wear-frequency ranking.                                   |
| `PATCH`  | `/api/outfits/recommendations/:id/favorite` | Add or remove an owned recommendation from favorites.                                                           |
| `POST`   | `/api/outfits/:id/worn`                     | Record a wear of an owned saved outfit with a date and occasion.                                                |
| `PATCH`  | `/api/outfits/:id/favorite`                 | Add or remove an owned saved outfit from favorites.                                                             |
| `POST`   | `/api/outfits`                              | Save a custom outfit after validating owner-scoped item references and slot categories.                         |
| `GET`    | `/api/outfits`                              | List the authenticated user's saved custom outfits.                                                             |
| `GET`    | `/api/outfits/:id`                          | Read one owned custom outfit.                                                                                   |
| `PUT`    | `/api/outfits/:id`                          | Update an owned custom outfit and recalculate its compatibility score.                                          |
| `DELETE` | `/api/outfits/:id`                          | Delete an owned custom outfit.                                                                                  |
| `GET`    | `/api/weather/current`                      | Read current conditions for a city or a permission-approved coordinate pair.                                    |
| `GET`    | `/api/weather/forecast`                     | Read a daily forecast for a city or a permission-approved coordinate pair.                                      |
| `POST`   | `/api/shopping/missing-items`               | Analyze an owned outfit, identify missing slots, and search eligible live catalog listings.                     |
| `GET`    | `/api/shopping/recommendations`             | Read recent, unexpired shopping matches for the authenticated user.                                             |
| `GET`    | `/api/analytics/overview`                   | Return user-scoped wardrobe, saved outfit, favorite, wear, and utilization metrics.                             |
| `GET`    | `/api/analytics/wardrobe`                   | Return user-scoped category and color distributions plus utilization.                                           |
| `GET`    | `/api/analytics/usage`                      | Return most-/least-used and forgotten pieces with recent wear history.                                          |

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

| Variable                        | Application | Purpose                                                                              |
| ------------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| `VITE_API_BASE_URL`             | Frontend    | API base URL exposed to the browser.                                                 |
| `NODE_ENV`                      | Backend     | Runtime mode.                                                                        |
| `PORT`                          | Backend     | API listening port.                                                                  |
| `CLIENT_ORIGIN`                 | Backend     | Allowed frontend origin for CORS.                                                    |
| `MONGODB_URI`                   | Backend     | Mongoose connection string; defaults to `mongodb://127.0.0.1:27017/wardrobex`.       |
| `TRUST_PROXY_HOPS`              | Backend     | Trusted reverse-proxy count; use `1` on Render and `0` for direct local development. |
| `JWT_ACCESS_SECRET`             | Backend     | Secret for signing short-lived access tokens (at least 32 characters).               |
| `JWT_REFRESH_SECRET`            | Backend     | Different secret for refresh tokens (at least 32 characters).                        |
| `ACCESS_TOKEN_TTL_SECONDS`      | Backend     | Access-token lifetime; defaults to 600 seconds.                                      |
| `REFRESH_TOKEN_TTL_DAYS`        | Backend     | Refresh-token lifetime; defaults to 7 days.                                          |
| `REFRESH_COOKIE_SAME_SITE`      | Backend     | `strict`, `lax`, or `none`; `none` is allowed only in production HTTPS.              |
| `SMTP_HOST`                     | Backend     | SMTP host; configure to enable password reset email.                                 |
| `SMTP_PORT`                     | Backend     | SMTP port; defaults to 587.                                                          |
| `SMTP_SECURE`                   | Backend     | Whether SMTP uses TLS immediately.                                                   |
| `SMTP_USER` / `SMTP_PASSWORD`   | Backend     | Optional SMTP credentials, configured together.                                      |
| `SMTP_FROM`                     | Backend     | Sender address for reset emails.                                                     |
| `CLOUDINARY_CLOUD_NAME`         | Backend     | Cloudinary cloud name for clothing image storage.                                    |
| `CLOUDINARY_API_KEY`            | Backend     | Cloudinary API key.                                                                  |
| `CLOUDINARY_API_SECRET`         | Backend     | Cloudinary API secret; keep private and never expose to the frontend.                |
| `REMOVEBG_API_KEY`              | Backend     | API key for transparent-background processing.                                       |
| `GEMINI_API_KEY`                | Backend     | Gemini API key for clothing attribute recognition.                                   |
| `GEMINI_MODEL`                  | Backend     | Gemini vision model; defaults to `gemini-2.5-flash`.                                 |
| `OPENWEATHERMAP_API_KEY`        | Backend     | Optional OpenWeatherMap key for live current conditions and forecasts.               |
| `AMAZON_CREATORS_CLIENT_ID`     | Backend     | Optional Amazon Creators API client ID for live Amazon India catalog search.         |
| `AMAZON_CREATORS_CLIENT_SECRET` | Backend     | Optional server-only Amazon Creators API secret; never expose it to the frontend.    |
| `AMAZON_CREATORS_PARTNER_TAG`   | Backend     | Amazon Associates partner tag used for India marketplace links.                      |
| `AMAZON_CREATORS_TOKEN_REGION`  | Backend     | Credential token region (`EU`, `NA`, or `FE`); defaults to `EU` for India.           |

The API waits for MongoDB before listening and exits with an explicit error if it cannot connect. Production requires non-development JWT secrets. Never commit real secrets; local `.env` files are ignored by Git.


## Made by 
Nityam Pal
