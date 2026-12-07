# Shelfwise API architecture

## Request flow
```
client -> AccessLogMiddleware -> FastAPI router (app/api/*) -> service (app/services/*)
       -> repositories (app/repositories/*) and upstream clients (app/clients/*)
```

- **Routes** (`app/api/`) parse and validate input with the pydantic models in
  `app/schemas.py`, ask for a service through `Depends`, and translate the
  service result into a response model. No business logic.
- **Services** (`app/services/`) hold business rules. They do not import FastAPI
  and raise domain errors from `app/errors.py`.
- **Repositories** (`app/repositories/`) store orders and the catalog. Production
  uses Postgres behind the same methods; this repository keeps them in memory.
- **Clients** (`app/clients/`) wrap one upstream service each and turn HTTP
  details into return values and typed exceptions.
- **Dependencies** (`app/dependencies.py`) build one `Container` per app with
  the repositories and clients, and construct services per request.

## Upstream services
| Service | Client | Docs |
| --- | --- | --- |
| Inventory v2 | `InventoryClient` | `docs/inventory-api.md` |
| Payments gateway | `PaymentsClient` | `docs/payments-gateway.md` |
| Mail | `MailClient` | fire and forget; failures are logged, never fatal |

In deployed builds the clients use real network transports. Locally and in tests,
`create_app` plugs in the simulated services from `mocks/` through
`httpx.MockTransport`, so requests still go through the real client code.
`mocks/` is shared with other teams' test suites; do not change it.

## Errors
Domain errors (`ShelfwiseError` subclasses) become
`{"error": {"code": ..., "message": ...}}` with the error's status code.
Request validation failures use FastAPI's default 422 body. Anything else is a
500, logged by uvicorn as "Exception in ASGI application".

## Logging
`configure_logging` writes `<time> <LEVEL> [<logger>] <message>` to stderr. The
`shelfwise` logger tree logs at INFO in production, so DEBUG lines are dropped.
Alerts fire on WARNING and above. Every request gets one `shelfwise.access` line.
