# Architecture Diagram

WardrobeX is a TypeScript web application split into a React client and an Express REST API. MongoDB stores account and wardrobe data; image processing, AI recognition, weather, and shopping catalogs are reached through server-side integrations.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->

```mermaid
flowchart TD
    subgraph ClientLayer["Client Layer"]
        Browser["Web browser"]
        Vercel["Vercel static hosting"]
    end
    subgraph FrontendLayer["Frontend Layer"]
        ReactApp["React and Vite application"]
        ClientState["TanStack Query and Zustand"]
        ApiClient["Axios API client"]
    end
    subgraph ApiLayer["API Layer"]
        ExpressApi["Express REST API"]
        ApiRoutes["Authenticated API routes"]
        DomainServices["Application services"]
        Middleware["Security and validation middleware"]
    end
    subgraph DataLayer["Data Layer"]
        MongoDB[("MongoDB Atlas")]
    end
    subgraph ExternalLayer["External Services"]
        Cloudinary["Cloudinary image storage"]
        RemoveBg["Background removal"]
        Gemini["Gemini Vision and styling"]
        WeatherApi["OpenWeatherMap"]
        AmazonApi["Amazon Creators catalog"]
    end
    Render["Render API hosting"]

    Browser -->|"loads application"| Vercel
    Vercel -->|"serves static assets"| ReactApp
    ReactApp -->|"reads and updates UI data"| ClientState
    ClientState -->|"uses"| ApiClient
    ApiClient -->|"HTTPS JSON and image requests"| ExpressApi
    ExpressApi --> ApiRoutes
    ApiRoutes --> Middleware
    Middleware -->|"validated requests"| DomainServices
    DomainServices -->|"Mongoose queries"| MongoDB
    DomainServices -->|"image upload and delivery"| Cloudinary
    DomainServices -->|"transparent image processing"| RemoveBg
    DomainServices -->|"structured recognition and styling"| Gemini
    DomainServices -->|"weather lookups"| WeatherApi
    DomainServices -->|"authorized product search"| AmazonApi
    Render -->|"runs API process"| ExpressApi
```

### Technology Stack Summary

| Layer   | Technology           |     Version | Purpose                                        |
| ------- | -------------------- | ----------: | ---------------------------------------------- |
| Client  | React                |        19.3 | Responsive wardrobe and outfit interfaces      |
| Client  | Vite                 |         8.4 | Development server and static production build |
| Client  | TypeScript           |         7.0 | Strictly typed application code                |
| Client  | Tailwind CSS         |         4.1 | Utility CSS foundation alongside page styles   |
| Client  | React Router         |         7.9 | Client-side navigation and protected views     |
| Client  | TanStack Query       |        5.90 | Server-state caching and mutations             |
| Client  | Zustand              |         5.0 | In-memory session state                        |
| Client  | Axios                |        1.13 | Credentialed API client and token refresh      |
| API     | Node.js              |      22.18+ | Backend runtime                                |
| API     | Express              |         5.1 | REST routing and middleware                    |
| API     | Mongoose             |        8.19 | MongoDB data access and indexes                |
| API     | Zod                  |         4.1 | Environment and request validation             |
| API     | Vitest and Supertest | 5.1 and 7.x | Unit, integration, and HTTP API tests          |
| Hosting | Vercel and Render    |     Managed | Static frontend and Node API hosting           |

### Data Storage & External Services

MongoDB Atlas is the system of record for users, clothing items, saved outfits, generated recommendations, wear events, and shopping matches. Cloudinary stores original and transparent clothing images and serves optimized `q_auto,f_auto` variants. remove.bg and Gemini provide background removal and image attribute suggestions; OpenWeatherMap provides weather data; Amazon Creators API is queried for authorized live shopping listings. Provider credentials remain in the backend environment. TanStack Query caches API responses in the browser only; the API marks responses private and non-cacheable by shared proxies.

### Key Architectural Decisions

- The frontend and backend are independent npm workspaces; the API owns persistence, authentication, and third-party integrations.
- Access JWTs stay in memory; rotating refresh tokens are HTTP-only cookies, with cross-origin refresh protected by trusted-origin checks.
- User data is scoped in database queries, and outfit wear history is append-only with item snapshots for accurate analytics.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->

```mermaid
flowchart LR
    subgraph PresentationLayer["Presentation"]
        cPages["React pages"]
        cComponents["Reusable React components"]
        cClient["Axios API client"]
        cQuery["TanStack Query cache"]
        cStore["Zustand session store"]
    end
    subgraph ApiLayer["API and Domain"]
        cRoutes["Express routers"]
        cAuth["Authentication middleware"]
        cValidation["Zod request validators"]
        cControllers["Request controllers"]
        cServices["Domain and provider services"]
    end
    subgraph PersistenceLayer["Persistence"]
        cModels["Mongoose models"]
        cDatabase[("MongoDB collections")]
    end
    subgraph CrossCutting["Cross Cutting"]
        cSecurity["Helmet CORS and rate limits"]
        cErrors["Central error handler"]
        cLogs["Request IDs and structured logs"]
    end

    cPages -->|"renders"| cComponents
    cPages -->|"queries and mutations"| cQuery
    cQuery -->|"sends requests"| cClient
    cPages -->|"session state"| cStore
    cClient -->|"HTTP API"| cRoutes
    cRoutes --> cAuth
    cRoutes --> cValidation
    cAuth -->|"authorizes"| cControllers
    cValidation -->|"parsed input"| cControllers
    cControllers -->|"orchestrates"| cServices
    cServices -->|"reads and writes"| cModels
    cModels -->|"Mongoose ODM"| cDatabase
    cSecurity -.->|"protects requests"| cRoutes
    cControllers -.->|"forwards failures to"| cErrors
    cLogs -.->|"correlates responses"| cRoutes
```

### Component Inventory

| Component                       | Layer         | Type          | Responsibility                                                                     |
| ------------------------------- | ------------- | ------------- | ---------------------------------------------------------------------------------- |
| React pages                     | Presentation  | Pages         | Route-level authentication, wardrobe, outfits, shopping, and analytics experiences |
| Reusable React components       | Presentation  | Components    | Shared navigation, auth panels, and weather UI                                     |
| Axios API client                | Presentation  | Service       | Credentials, bearer tokens, refresh retry, and HTTP requests                       |
| TanStack Query cache            | Presentation  | State/cache   | Short-lived server-state cache and mutation invalidation                           |
| Zustand session store           | Presentation  | State store   | Current user and in-memory access-token lifecycle                                  |
| Express routers                 | API           | Routes        | HTTP endpoint mapping and per-feature rate limits                                  |
| Authentication middleware       | API           | Middleware    | JWT/session-version verification and user identity                                 |
| Zod request validators          | API           | Validators    | Runtime validation and normalization of input                                      |
| Request controllers             | API           | Controllers   | Owner-scoped application requests and response envelopes                           |
| Domain and provider services    | Domain        | Services      | Outfit scoring, analytics, recognition, weather, and catalog access                |
| Mongoose models                 | Persistence   | Models        | Schemas, validation rules, ownership, and query indexes                            |
| MongoDB collections             | Persistence   | Database      | Durable account, closet, outfit, shopping, and wear-history records                |
| Helmet CORS and rate limits     | Cross Cutting | Middleware    | Security headers, browser-origin policy, and request throttling                    |
| Central error handler           | Cross Cutting | Middleware    | Sanitized API failures, validation status codes, and upload errors                 |
| Request IDs and structured logs | Cross Cutting | Observability | Response correlation and platform-visible error/latency records                    |
