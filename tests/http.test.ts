import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { makeApp } from "../apps/api/src/server.ts";
const server = makeApp().listen(0, "127.0.0.1");
let url = "";
before(async () => {
  if (!server.listening) await once(server, "listening");
  const a = server.address();
  if (!a || typeof a === "string") throw Error("No port");
  url = "http://127.0.0.1:" + a.port;
});
after(() => new Promise<void>((resolve) => server.close(() => resolve())));
test("process health is separate from repository readiness", async () => {
  assert.equal((await fetch(url + "/health")).status, 200);
  assert.equal((await fetch(url + "/ready")).status, 503);
});
test("admin catalog requires authentication", async () =>
  assert.equal((await fetch(url + "/admin/library")).status, 401));
test("malformed episode IDs rejected before repository access", async () =>
  assert.equal(
    (await fetch(url + "/episodes/no/play", { method: "POST" })).status,
    400,
  ));
test("unsigned provider event rejected", async () =>
  assert.equal(
    (
      await fetch(url + "/webhooks/mux", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      })
    ).status,
    401,
  ));
