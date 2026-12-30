# AuraTrip AI · Travel planning API

[![API checks](https://github.com/anupkr11/AuraTrip-AI_Backend/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/anupkr11/AuraTrip-AI_Backend/actions/workflows/test.yml)

[Live app](https://aura-trip-ai.vercel.app/) · [Frontend and sample itinerary](https://github.com/anupkr11/AuraTrip-AI) · [Service health](https://auratrip-ai-backend.onrender.com/health) · [API reference](#api-reference)

This Node.js and Express service runs two workflows. **Personal planning** turns a prompt into a timed itinerary with a calculated group budget. **Travel operations** lets organizations replay expense reports, publish spending limits and review trip requests. The model drafts travel suggestions. Application code calculates totals and enforces approvals.

## Planning pipeline

```mermaid
flowchart TD
    A[Authenticated request] --> B[Flight routes]
    A --> C[Hotel search]
    B --> D[Structured itinerary]
    C --> D
    D --> E[Validate stops and costs]
    E --> F[Convert currency and total the trip]
    F --> G[Render Markdown summary]
    G --> H[Save under account ID]
    G --> I[Return JSON or stream events]
```

1. [LangGraph](src/graph/travelGraph.js) starts AviationStack and Tavily lookups in parallel. Flight lookup requires an airport pair such as `DEL to BOM`. Route records do not establish date-specific availability or fares.
2. [The itinerary agent](src/agents/itineraryAgent.js) requests daily stops and itemized costs from Groq. It makes up to two attempts to repair invalid output or find a lower-cost option. If neither attempt is valid, generation fails before the plan is saved.
3. [Planning rules](src/agents/plan.js) check recognized durations, party sizes and time constraints. They sort stops, remove conflicting suggestions and exclude a room charge on checkout day. Explicit flight requests with a specified departure time can reserve a four-hour transfer and check-in buffer.
4. [Currency conversion](src/currency.js) uses dated ECB reference rates. The service rounds displayed cost items before adding them. Daily costs cover lodging, meals, local rides and activities. The group total adds long-distance transport once.
5. [The final step](src/agents/finalAgent.js) renders the checked figures directly. A plan over budget displays its shortfall and, where possible, a daily target after accommodation and long-distance travel.

Prices, opening hours and transfer times remain estimates. The service does not verify every route or book travel.

## Run a disposable pilot

Use Node.js 22.15+ and npm.

```sh
git clone https://github.com/anupkr11/AuraTrip-AI_Backend.git
cd AuraTrip-AI_Backend
npm ci
npm run pilot
```

The [pilot](scripts/pilot.js) listens at `http://127.0.0.1:5319`. It starts a temporary MongoDB instance and generates a session secret. The first run may download a MongoDB binary. Stopping the process discards the data.

Live model, hotel and flight calls are disabled. Personal planning returns a demo message. The exchange-rate endpoint can still contact the ECB. Follow the [frontend setup](https://github.com/anupkr11/AuraTrip-AI#run-locally) to try the approval workflow with synthetic records.

## Configuration

For persistent storage and live itineraries, create a local `.env` in this repository. Set the following variables and run `npm start`. Use `npm run dev` for automatic restarts. Keep credentials out of Git and the frontend.

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection for accounts, plans and workspaces |
| `JWT_SECRET` | Strong, unique signing secret required by protected endpoints |
| `PORT` | HTTP port, default `5000` |
| `GROQ_API_KEY` | Enables itinerary generation |
| `GROQ_MODEL` | Defaults to `openai/gpt-oss-20b` |
| `AVIATIONSTACK_API_KEY` | Enables flight route lookup |
| `TAVILY_API_KEY` | Enables hotel search |
| `OPS_AI` | Set to `true` only when authorized to send headers or policy excerpts to Groq |
| `OPS_MODEL` | Optional override for operations AI. Falls back to the planner model |

Point the frontend at the server using `VITE_API_URL=http://localhost:5000` for the default local port.

## API reference

Requests use JSON. Register with `POST /api/auth/register` using `username`, `email` and `password`. Sign in at `POST /api/auth/login` using `emailOrUsername` and `password`. Send the returned `user.token` as `Authorization: Bearer <token>` on authenticated requests.

| Method and path | Behavior |
| --- | --- |
| `GET /health` | Service status on the persistent server |
| `GET /api/rates` | Public reference date and rates relative to EUR |
| `GET /api/auth/me` | Signed-in account |
| `POST /api/plan-trip` | Returns `success`, `data` and `savedId`. A null ID means the plan was not saved |
| `POST /api/plan-trip/stream` | Same request body, with server-sent events |
| `GET /api/history` | Up to 20 recent plans owned by the signed-in account |

### Example trip request

Send this body to either planning endpoint.

```json
{
  "userQuery": "DEL to BOM for 3 days, 2 adults under INR 25000 total including return flights. Vegetarian meals. Arrive 2pm, leave 5pm.",
  "currency": "INR"
}
```

The currency defaults to INR. Supported codes are INR, USD, EUR, GBP, JPY, AUD, CAD, SGD, THB and CHF. An unsupported code returns HTTP 400.

For streaming, use a POST-capable client such as `fetch`. The stream begins with `start`. Each `update` contains `agentName` and `state`. The first two lookups may finish in either order. Read `finalState` and `savedId` from `complete`. Handle `error` separately and treat a disconnect before completion as an interrupted request.

### Travel operations

All paths below are relative to `/api/ops`. Every request requires authentication. Membership determines which workspace records the caller may read or change.

| Method and path | Behavior |
| --- | --- |
| `GET /` · `POST /` | List memberships or create a workspace with `name` |
| `GET /:id` | Read a snapshot. Employees see only their own requests |
| `POST /:id/member` | Admin assigns a registered `username` the `employee` or `manager` role through `access` |
| `POST /:id/config` | Admin publishes `version`, `nightly`, `threshold`, `pages` and `mode` |
| `POST /:id/search` | Search policy pages by `question`. Optional `ai` requests an answer grounded in excerpts |
| `POST /:id/map` | Suggest field mappings from `headers` with operations AI enabled |
| `POST /:id/replay` | Evaluate historical `rows` without saving them |
| `POST /:id/trips` | Submit `destination`, `nights`, `nightly` and `fare` in whole INR |
| `POST /:id/decision` | Record `id`, `status` and `reason` for a pending request |
| `POST /:id/disruption` | Simulate an overnight delay for all approved trips matching `destination` |

**Shadow** pauses trip submissions and decisions while allowing historical evaluation. **Assisted** requires independent review for every new request. **Automated** approves requests within both limits. Reviewers cannot approve their own requests. An overnight delay preserves the previous estimate and returns affected trips to review. On a version conflict (HTTP 409), refresh before retrying.

## Reproduce the pilot results

Use the [six-row CSV](https://github.com/anupkr11/AuraTrip-AI/blob/main/public/pilot.csv) with the default ₹3,000 nightly cap and ₹25,000 trip threshold.

| Expected result | Explanation |
| --- | --- |
| 5 valid rows | Jaipur lacks a nightly rate |
| 2 flagged trips | Mumbai exceeds the hotel cap. Delhi exceeds the trip threshold |
| 4 of 5 labels agree | Delhi was labelled clear in the sample |
| ₹4,500 above nightly limits | Mumbai exceeds the cap by ₹1,500 for three nights |

Agreement compares rule outcomes with known historical labels. Hotel excess is a potential reduction, not realized savings. Policy documents support retrieval. The owner sets enforceable numeric limits separately.

## Tests and boundaries

Run `npm test` for [plan validation](test/plan.test.js), [currency checks](test/currency.test.js) and [MongoDB integration tests](test/ops.test.js). [GitHub Actions](.github/workflows/test.yml) runs the suite on pushes and pull requests.

Personal history is scoped to the authenticated account ID. Legacy username-only records remain excluded because ownership cannot be verified. Workspaces use optimistic concurrency and retain up to 500 requests, ten delay revisions per trip and 200 recent activity entries. Use synthetic pilot data. The simulator does not monitor real disruptions or send notifications.
