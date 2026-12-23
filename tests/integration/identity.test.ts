import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { makeApp } from "../../apps/api/src/server.ts";
import { Wallet, Ledger } from "../../apps/api/src/wallet.ts";
import { Device, Proof } from "../../apps/api/src/identity.ts";
test("email verification retains guest credit, restores the same wallet, prevents replay and revokes sessions", async (t) => {
  if (!process.env.TEST_MONGO_URI) throw Error("Set TEST_MONGO_URI");
  await mongoose.connect(process.env.TEST_MONGO_URI, {
    dbName: "dv_identity_test_" + randomBytes(12).toString("hex"),
  });
  const server = makeApp().listen(0, "127.0.0.1");
  try {
    await Promise.all([
      Wallet.init(),
      Ledger.init(),
      Device.init(),
      Proof.init(),
    ]);
    if (!server.listening) await once(server, "listening");
    const a = server.address();
    if (!a || typeof a === "string") throw Error("No port");
    const url = "http://127.0.0.1:" + a.port,
      realFetch = globalThis.fetch;
    let delivered = "";
    // Capture only the outbound provider request. The API, tokens and DB transactions run normally.
    t.mock.method(
      globalThis,
      "fetch",
      (target: RequestInfo | URL, init?: RequestInit) => {
        if (target !== "https://api.resend.com/emails")
          return realFetch(target, init);
        const payload = JSON.parse(String(init?.body));
        assert.deepEqual(payload.to, ["viewer@example.test"]);
        delivered = payload.text.match(/[a-f0-9]{32}/)[0];
        return Promise.resolve(Response.json({ id: "test-delivery" }));
      },
    );
    process.env.RESEND_API_KEY = "test-only";
    process.env.EMAIL_FROM = "studio@example.test";
    process.env.DAILY_REWARD_COINS = "7";
    const call = (path: string, secret = "", body?: object) =>
      realFetch(url + path, {
        method: body ? "POST" : "GET",
        headers: {
          authorization: "Bearer " + secret,
          "content-type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    async function guest() {
      return (await (await call("/guest", "", {})).json()).secret as string;
    }
    async function verify(secret: string) {
      assert.equal(
        (
          await call("/identity/request", secret, {
            email: "VIEWER@example.test",
          })
        ).status,
        202,
      );
      return call("/identity/verify", secret, { code: delivered });
    }
    const initial = await guest(),
      other = await guest();
    await call("/wallet/check-in", initial, {});
    assert.equal(
      (
        await call("/identity/request", initial, {
          email: "viewer@example.test",
        })
      ).status,
      202,
    );
    assert.equal(
      (await call("/identity/verify", other, { code: delivered })).status,
      401,
    );
    const confirmed = await call("/identity/verify", initial, {
      code: delivered,
    });
    assert.equal(confirmed.status, 200);
    const device1 = (await confirmed.json()).secret;
    assert.equal(
      (await call("/identity/verify", initial, { code: delivered })).status,
      401,
    );
    assert.equal((await call("/wallet", initial)).status, 401);
    const restored = await verify(other);
    assert.equal(restored.status, 200);
    const device2 = (await restored.json()).secret;
    assert.equal((await (await call("/wallet", device2)).json()).earned, 7);
    assert.equal(
      (await (await call("/identity", device1)).json()).email,
      "viewer@example.test",
    );
    const funded = await guest();
    await call("/wallet/check-in", funded, {});
    assert.equal((await verify(funded)).status, 409);
    assert.equal((await (await call("/wallet", funded)).json()).earned, 7);
    assert.equal(
      (await call("/identity/logout", device2, { all: true })).status,
      204,
    );
    for (const key of [device1, device2])
      assert.equal((await call("/wallet", key)).status, 401);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
