# Shelfwise API

Backend for the Shelfwise grocery delivery app: catalog availability, checkout
and order history. Python 3.12, FastAPI 0.115, pydantic 2.

## Layout
```
app/
  main.py              create_app() and the module-level app
  config.py            Settings
  logging_config.py    log format and access log middleware
  dependencies.py      Container and Depends providers
  errors.py            domain errors and the JSON error envelope
  models.py            domain records (Product, Order, OrderLine)
  schemas.py           request and response models
  api/                 routers: catalog, orders, checkout, webhooks
  services/            availability, checkout, order history
  repositories/        catalog and orders (in memory here, Postgres in prod)
  clients/             inventory, payments and mail clients
  core/retry.py        retry helper for upstream calls
mocks/                 simulated inventory, payments gateway and mail services
tests/                 test suite and shared helpers (tests/conftest.py)
docs/                  architecture and upstream API docs
tickets/               tickets referenced in task.md
logs/                  production log excerpts
```

## Running tests
**Run Tests** runs every file in `tests/` and prints pytest-style output with the
application's captured logs for each failure. It also runs hidden acceptance
checks for the open tickets and reports only how many failed.

Tests are plain `async def` functions. Each one builds its own app and simulated
upstreams with `running_service()` from `tests/conftest.py`, then drives the API
through `svc.client`. Use `svc.gateway`, `svc.inventory` and `svc.mail` to inject
faults and inspect what the app sent:

```python
async with running_service() as svc:
    svc.gateway.fail_next("timeout_before_commit")
    response = await svc.client.post("/v1/checkout", json=checkout_body())
```

Fault options are documented at the top of each file in `mocks/`. On a laptop the
same files run under `pytest` with `asyncio_mode = "auto"`.
