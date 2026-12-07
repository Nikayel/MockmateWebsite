/**
 * Real Pyodide (Node) smoke test: installs the fastapi-0.115 profile and runs a tiny FastAPI
 * workspace through the `__async_main__` convention. Downloads pydantic from the Pyodide CDN on
 * first run, hence the long timeout.
 */
import { beforeAll, describe, expect, it } from "vitest"
import { getNodePyodide, runWorkspaceInNodePyodide, type NodePyodide } from "./helpers/node-pyodide"

const FILES = [
  { path: "app/__init__.py", content: "" },
  {
    path: "app/main.py",
    content: `
from fastapi import Depends, FastAPI
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    qty: int

def get_prefix():
    return "item:"

@app.post("/items")
def create(item: Item, prefix: str = Depends(get_prefix)):
    return {"id": prefix + item.name, "qty": item.qty}
`,
  },
  {
    path: "run_tests.py",
    content: `
import asyncio, json, os, sys
sys.path.insert(0, os.getcwd())  # cwd is not on sys.path in Pyodide
import httpx
from app.main import app

async def __async_main__():
    rows = []
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as client:
        ok = await client.post("/items", json={"name": "milk", "qty": 2})
        rows.append({"suite": "api", "name": "creates item", "passed": ok.status_code == 200 and ok.json() == {"id": "item:milk", "qty": 2}, "error": None})
        bad = await client.post("/items", json={"name": "milk", "qty": "many"})
        rows.append({"suite": "api", "name": "rejects bad qty", "passed": bad.status_code == 422, "error": None})
    print("__WORKSPACE_TEST_RESULTS__:" + json.dumps(rows))

if __name__ == "__main__":
    asyncio.run(__async_main__())
`,
  },
]

describe("fastapi-0.115 runtime profile in real Pyodide", () => {
  let ctx: NodePyodide
  beforeAll(async () => {
    ctx = await getNodePyodide()
  }, 180_000)

  it("runs a FastAPI workspace through __async_main__ (def dependency, 422 validation)", async () => {
    const run = await runWorkspaceInNodePyodide(ctx, {
      files: FILES,
      entrypoint: "run_tests.py",
      runtimeProfile: "fastapi-0.115",
    })
    expect(run.error).toBeUndefined()
    expect(run.results.map((r) => [r.name, r.passed])).toEqual([
      ["creates item", true],
      ["rejects bad qty", true],
    ])
  }, 180_000)

  it("surfaces an exception inside __async_main__ with its traceback", async () => {
    const run = await runWorkspaceInNodePyodide(ctx, {
      files: [
        { path: "r.py", content: "async def __async_main__():\n    raise ValueError('boom')\n" },
      ],
      entrypoint: "r.py",
      runtimeProfile: "fastapi-0.115",
    })
    expect(run.error).toMatch(/ValueError: boom/)
  }, 60_000)
})
