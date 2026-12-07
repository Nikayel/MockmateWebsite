import asyncio
import importlib
import inspect
import json
import linecache
import logging
import os
import sys
import time
import traceback
import warnings

sys.path.insert(0, os.getcwd())
warnings.simplefilter("ignore")

WIDTH = 80
ROOT = os.getcwd()
VISIBLE = [
    ("tests/test_smoke.py", "tests.test_smoke", "smoke"),
    ("tests/test_order_history.py", "tests.test_order_history", "order history"),
    ("tests/test_catalog_availability.py", "tests.test_catalog_availability", "catalog availability"),
    ("tests/test_checkout.py", "tests.test_checkout", "checkout payments"),
]
HIDDEN_MODULE = "tests.hidden.test_acceptance"
HIDDEN_TICKETS = {"order history": "SHW-431", "catalog availability": "SHW-433", "checkout payments": "SHW-436"}
LOG_FORMAT = "%(levelname)-8s %(name)s:%(filename)s:%(lineno)d %(message)s"


class _Capture(logging.Handler):
    def __init__(self):
        super().__init__(level=logging.NOTSET)
        self.records = []

    def emit(self, record):
        self.records.append(record)


CAPTURE = _Capture()
CAPTURE.setFormatter(logging.Formatter(LOG_FORMAT))


def _rule(title="", char="="):
    if not title:
        return char * WIDTH
    side = max(WIDTH - len(title) - 2, 2)
    left = side // 2
    return f"{char * left} {title} {char * (side - left)}"


def _version(name):
    try:
        from importlib.metadata import version

        return version(name)
    except Exception:
        module = sys.modules.get(name) or importlib.import_module(name)
        return getattr(module, "__version__", "?")


def _relative(filename):
    try:
        path = os.path.relpath(filename, ROOT)
    except ValueError:
        return None
    if path.startswith("app/") or path.startswith("mocks/") or (
        path.startswith("tests/") and not path.startswith("tests/hidden/") and path != "tests/run_workspace_tests.py"
    ):
        return path
    return None


def _short_error(exc):
    text = str(exc).strip().splitlines()
    detail = text[0] if text else ""
    return f"{type(exc).__name__}: {detail}" if detail else type(exc).__name__


def _format_failure(exc):
    lines = []
    for frame in traceback.extract_tb(exc.__traceback__):
        path = _relative(frame.filename)
        if path is None:
            continue
        lines.append(f"{path}:{frame.lineno}: in {frame.name}")
        source = (frame.line or linecache.getline(frame.filename, frame.lineno)).strip()
        if source:
            lines.append(f"    {source}")
    message = str(exc).strip().splitlines() or [""]
    lines.append(f"E   {type(exc).__name__}: {message[0]}" if message[0] else f"E   {type(exc).__name__}")
    lines.extend(f"E   {line}" for line in message[1:])
    return lines


async def _run_one(func):
    CAPTURE.records = []
    started = time.perf_counter()
    try:
        await func()
        error = None
    except Exception as exc:
        error = exc
    logs = [CAPTURE.format(record) for record in CAPTURE.records]
    return error, logs, time.perf_counter() - started


def _tests_in(module):
    tests = [
        (name, func)
        for name, func in inspect.getmembers(module, inspect.iscoroutinefunction)
        if name.startswith("test_") and func.__module__ == module.__name__
    ]
    return sorted(tests, key=lambda item: item[1].__code__.co_firstlineno)


def _readable(name):
    return name[len("test_"):].replace("_", " ") if name.startswith("test_") else name


async def __async_main__():
    started = time.perf_counter()
    results = []
    failures = []
    collection_errors = []
    print(_rule("test session starts"))
    try:
        import fastapi  # noqa: F401
        import pydantic  # noqa: F401
        versions = f"fastapi-{_version('fastapi')}, pydantic-{_version('pydantic')}, httpx-{_version('httpx')}"
    except Exception:
        versions = "fastapi not importable"
    python = ".".join(str(part) for part in sys.version_info[:3])
    print(f"platform {sys.platform} -- Python {python}, {versions}")
    print(f"rootdir: {ROOT}")

    collected = []
    for path, module_name, suite in VISIBLE:
        try:
            module = importlib.import_module(module_name)
            collected.append((path, suite, _tests_in(module)))
        except Exception as exc:
            collection_errors.append((path, suite, exc))

    root = logging.getLogger()
    root.handlers = [CAPTURE]

    total = sum(len(tests) for _, _, tests in collected)
    errors_note = f" / {len(collection_errors)} errors" if collection_errors else ""
    print(f"collected {total} items{errors_note}")
    print()

    done = 0
    for path, suite, tests in collected:
        marks = ""
        for name, func in tests:
            error, logs, _ = await _run_one(func)
            done += 1
            marks += "." if error is None else "F"
            results.append({"suite": suite, "name": _readable(name), "passed": error is None,
                            "error": None if error is None else _short_error(error), "isHidden": False})
            if error is not None:
                failures.append((path, name, error, logs))
        percent = int(done * 100 / total) if total else 100
        line = f"{path} {marks}"
        print(line.ljust(WIDTH - 7) + f" [{percent:3d}%]")

    for path, suite, exc in collection_errors:
        results.append({"suite": suite, "name": f"collect {path}", "passed": False,
                        "error": _short_error(exc), "isHidden": False})

    hidden_total = hidden_failed = 0
    try:
        hidden = importlib.import_module(HIDDEN_MODULE)
        suites = hidden.SUITES
    except Exception as exc:
        suites = {}
        for suite in ("order history", "catalog availability", "checkout payments"):
            hidden_total += 1
            hidden_failed += 1
            results.append({"suite": suite, "name": "hidden checks could not load", "passed": False,
                            "error": _short_error(exc), "isHidden": True})
    # Hidden checks are reported by ticket and number only: their function names describe the
    # scenario they reproduce, and the candidate should find that from the tickets and logs.
    for suite, tests in suites.items():
        ticket = HIDDEN_TICKETS.get(suite, suite)
        for number, func in enumerate(tests, start=1):
            error, _, _ = await _run_one(func)
            hidden_total += 1
            hidden_failed += error is not None
            results.append({"suite": suite, "name": f"{ticket} acceptance check {number}", "passed": error is None,
                            "error": None if error is None else _short_error(error), "isHidden": True})
    root.handlers = []

    if collection_errors:
        print()
        print(_rule("ERRORS"))
        for path, _, exc in collection_errors:
            print(_rule(f"ERROR collecting {path}", "_"))
            for line in _format_failure(exc):
                print(line)

    if failures:
        print()
        print(_rule("FAILURES"))
        for path, name, error, logs in failures:
            print(_rule(name, "_"))
            for line in _format_failure(error):
                print(line)
            if logs:
                print(_rule("Captured log call", "-"))
                for line in logs:
                    print(line)

    if failures or collection_errors:
        print(_rule("short test summary info"))
        for path, name, error, _ in failures:
            print(f"FAILED {path}::{name} - {_short_error(error)}")
        for path, _, exc in collection_errors:
            print(f"ERROR {path} - {_short_error(exc)}")

    if hidden_failed:
        print(f"hidden checks: {hidden_failed} of {hidden_total} failed (details are not shown)")
    else:
        print(f"hidden checks: {hidden_total} of {hidden_total} passed")

    passed = sum(1 for r in results if r["passed"] and not r["isHidden"])
    parts = []
    if failures:
        parts.append(f"{len(failures)} failed")
    parts.append(f"{passed} passed")
    if collection_errors:
        parts.append(f"{len(collection_errors)} errors")
    elapsed = time.perf_counter() - started
    print(_rule(f"{', '.join(parts)} in {elapsed:.2f}s"))
    print("__WORKSPACE_TEST_RESULTS__:" + json.dumps(results))


if __name__ == "__main__":
    asyncio.run(__async_main__())
