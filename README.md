# AuraTrip AI · Travel operations API

[Frontend and sample CSV](https://github.com/anupkr11/AuraTrip-AI/tree/feature/travel-ops) · [Pilot walkthrough](#pilot-walkthrough)

A simulated corporate travel deployment. Managers can test a policy against historical expenses, require independent approval and reopen affected requests after a delay. No reservations, payments or employee messages are sent.

## Pilot walkthrough

Use Node 22.15+ and npm. Run `npm ci`, then `npm run pilot`. The API binds to 127.0.0.1:5319, starts a disposable MongoDB instance and disables external model calls. The first run downloads a MongoDB binary. Stopping the process discards the workspace. Start the paired frontend on localhost:3000 with VITE_API_URL=http://127.0.0.1:5319.

1. Register an owner. Create a workspace and open Shadow pilot. Load the synthetic sample.
2. Inspect the column mapping and run evaluation. Default caps produce five valid rows, two flags, four agreements out of five comparisons and ₹4,500 above nightly caps. Jaipur has a missing rate. Delhi disagrees with its historical label because total spend exceeds ₹25,000.
3. Publish the automated mode with a ₹3,000 nightly cap. Submit Pune, two nights at ₹2,800 plus ₹12,000 transport. The ₹17,600 request qualifies.
4. Simulate an overnight delay in Pune. The revised ₹20,400 proposal needs human review even though it is within limits.
5. Register another account and assign it manager access by exact username. Review as that manager, then refresh the owner view. Switch to shadow to pause further trip writes.

## Deployment and API

For persistent data set MONGODB_URI and a strong, unique JWT_SECRET, then run `npm start`. Never use production credentials for a pilot. Set OPS_AI=true and GROQ_API_KEY only with authorization to share column names and policy excerpts with Groq. OPS_MODEL overrides the default model. The personal planner separately uses GROQ_API_KEY, TAVILY_API_KEY and AVIATIONSTACK_API_KEY. Flight lookup requires an explicit airport pair such as DEL to BOM. It checks routes, not date-specific fares.

The planner uses Groq openai/gpt-oss-20b by default. Override with GROQ_MODEL. Both trip endpoints and history require a verified account. Old username-only records stay in MongoDB and are excluded because their ownership cannot be verified.

Use the token from POST /api/auth/login as a Bearer token. Operations paths below are relative to /api/ops.

| Method and path | Behavior |
| --- | --- |
| GET / or POST / | List memberships or create with name |
| GET /:id | Current snapshot, employees see only their trips |
| POST /:id/member | Owner assigns username and access (employee or manager) |
| POST /:id/config | Publish version, nightly, threshold, pages and mode |
| POST /:id/search | Retrieve up to three keyword matches by page. Optional ai requests a grounded answer |
| POST /:id/map | Suggest field mappings from headers via Groq |
| POST /:id/replay | Evaluate rows without persisting them |
| POST /:id/trips | Submit destination, nights, nightly and fare in whole INR |
| POST /:id/decision | Reviewer sends id, status and reason |
| POST /:id/disruption | Reopen all approved trips matching destination |

## Design and boundaries

The personal planner streams compiled LangGraph updates. Operations uses a separate durable MongoDB state machine. A model cannot authorize spend. The owner confirms numeric rules independently of uploaded PDF text. Reviewers cannot decide their own requests. Concurrent writes use optimistic version checks. On HTTP 409 refresh before retrying.

Historical replay compares rule outcomes against supplied clear/review labels. Agreement excludes malformed and unlabelled rows. Hotel excess equals the positive rate difference times nights. It is an estimate, not verified savings or a model accuracy score.

This pilot caps each workspace at 500 requests, ten delay revisions per request and 200 recent audit events. Policies are version tagged, without a full document archive. Use synthetic data. Before real deployment add retention controls, revocation, tenant-specific rate limits, idempotent external booking adapters and immutable audit storage. The original personal trip history is outside workspace authorization.

Run `npm test` for graph, evaluation and MongoDB integration tests.