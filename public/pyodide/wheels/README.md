# Pure-Python wheels for the `fastapi-0.115` Pyodide runtime profile

Served same-origin and unpacked into Pyodide's site-packages by `public/workers/python-sandbox-worker.js`.
Profile definition (single source of truth): `public/workers/python-runtime-profiles.js`.
All are `py3-none-any` wheels downloaded unmodified from PyPI. pydantic, pydantic-core,
typing-extensions, annotated-types and idna come from the Pyodide CDN instead (compiled or pinned there).

| Wheel | Version | License |
| --- | --- | --- |
| fastapi | 0.115.6 | MIT |
| starlette | 0.41.3 | BSD-3-Clause |
| anyio | 4.7.0 | MIT |
| sniffio | 1.3.1 | MIT / Apache-2.0 |
| httpx | 0.28.1 | BSD-3-Clause |
| httpcore | 1.0.7 | BSD-3-Clause |
| h11 | 0.14.0 | MIT |
