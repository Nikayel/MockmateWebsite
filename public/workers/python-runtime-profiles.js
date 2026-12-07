// Named Python runtime profiles for the Pyodide worker. SINGLE SOURCE OF TRUTH for what a profile
// installs. Loaded by the worker via importScripts and by the Node test harness via require; the
// TS side (lib/workspace-execution/python-sandbox/runtime-profiles.ts) only mirrors id + label +
// timeout, and a test fails if they disagree.
;(function () {
  const profiles = {
    "fastapi-0.115": {
      label: "FastAPI 0.115.6, pydantic 2.7.0",
      // Loaded by name from the pinned Pyodide CDN (pydantic-core is compiled to wasm there).
      pyodidePackages: ["pydantic", "typing-extensions", "annotated-types", "idna"],
      // Pure wheels served from /pyodide/wheels/ and unpacked into site-packages.
      wheels: [
        "fastapi-0.115.6-py3-none-any.whl",
        "starlette-0.41.3-py3-none-any.whl",
        "anyio-4.7.0-py3-none-any.whl",
        "sniffio-1.3.1-py3-none-any.whl",
        "httpx-0.28.1-py3-none-any.whl",
        "httpcore-1.0.7-py3-none-any.whl",
        "h11-0.14.0-py3-none-any.whl",
      ],
      // Run once after the wheels are unpacked. Wrapped in a function so nothing leaks into
      // __main__ globals.
      bootstrap: `
def _bootstrap_fastapi_profile():
    import sys, types

    # anyio imports \`ssl\` at import time, but Pyodide's ssl is a 4 MB optional package we do not
    # need (no sockets). A stub module with the names anyio/httpcore touch is enough.
    ssl_stub = types.ModuleType("ssl")
    for name in ("SSLContext", "SSLObject", "SSLSocket", "MemoryBIO", "TLSVersion"):
        setattr(ssl_stub, name, type(name, (), {}))
    ssl_stub.SSLError = type("SSLError", (OSError,), {})
    for name in ("SSLZeroReturnError", "SSLEOFError", "SSLWantReadError", "SSLSyscallError"):
        setattr(ssl_stub, name, type(name, (ssl_stub.SSLError,), {}))
    ssl_stub.CertificateError = type("CertificateError", (ValueError,), {})
    ssl_stub.Purpose = type("Purpose", (), {"SERVER_AUTH": 1, "CLIENT_AUTH": 2})
    ssl_stub.create_default_context = lambda *a, **k: ssl_stub.SSLContext()
    ssl_stub.HAS_ALPN = False
    ssl_stub.OP_NO_SSLv2 = ssl_stub.OP_NO_SSLv3 = ssl_stub.OP_NO_COMPRESSION = 0
    ssl_stub.CERT_NONE = 0
    ssl_stub.CERT_REQUIRED = 2
    sys.modules["ssl"] = ssl_stub

    # Starlette runs sync endpoints and dependencies through anyio.to_thread.run_sync, and
    # Pyodide cannot start threads. Run the callable inline instead.
    import anyio.to_thread

    async def run_sync_inline(func, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
        return func(*args)

    anyio.to_thread.run_sync = run_sync_inline

_bootstrap_fastapi_profile()
del _bootstrap_fastapi_profile
`,
    },
  }

  if (typeof self !== "undefined") self.CS_PYTHON_RUNTIME_PROFILES = profiles
  if (typeof module !== "undefined" && module.exports) module.exports = profiles
})()
