import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/analyze/route";

test("Roboflow is disabled without a key or request origin, unknown providers fail", async () => {
  const old = process.env.ROBOFLOW_API_KEY;
  const submit = (provider: string, origin?: string) => POST(new Request("http://localhost/api/analyze", {
    method:"POST",headers:{"x-identcloud-provider":provider,...(origin ? {origin} : {})}
  }));
  try {
    delete process.env.ROBOFLOW_API_KEY;
    assert.equal((await submit("roboflow","http://localhost")).status,403);
    process.env.ROBOFLOW_API_KEY="mock";
    assert.equal((await submit("roboflow")).status,403);
    assert.equal((await submit("unknown")).status,400);
  } finally {
    if(old === undefined) delete process.env.ROBOFLOW_API_KEY;
    else process.env.ROBOFLOW_API_KEY=old;
  }
});
