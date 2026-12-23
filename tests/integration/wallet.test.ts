import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { makeApp } from "../../apps/api/src/server.ts";
import { Wallet, Ledger } from "../../apps/api/src/wallet.ts";
import { Drama, Episode } from "../../apps/api/src/models.ts";
test("parallel check-ins and overlapping coin unlocks preserve the ledger and balance", async () => {
  if (!process.env.TEST_MONGO_URI)
    throw Error("Set TEST_MONGO_URI to a replica set");
  await mongoose.connect(process.env.TEST_MONGO_URI, {
    dbName: "dv_wallet_test_" + randomBytes(12).toString("hex"),
  });
  const server = makeApp().listen(0, "127.0.0.1");
  try {
    await Promise.all([
      Ledger.init(),
      Wallet.init(),
      Drama.init(),
      Episode.init(),
    ]);
    if (!server.listening) await once(server, "listening");
    const a = server.address();
    if (!a || typeof a === "string") throw Error("No port");
    const base = "http://127.0.0.1:" + a.port;
    process.env.DAILY_REWARD_COINS = "5";
    const guest = await (
      await fetch(base + "/guest", { method: "POST" })
    ).json();
    const headers = { authorization: "Bearer " + guest.secret };
    const post = (path: string) =>
      fetch(base + path, { method: "POST", headers }).then((r) => r.status);
    assert.deepEqual(
      await Promise.all(
        Array.from({ length: 5 }, () => post("/wallet/check-in")),
      ),
      Array(5).fill(204),
    );
    const d = await Drama.create({
      title: "Fixture",
      slug: "fixture",
      synopsis: "Fixture",
      published: true,
    });
    const episodes = await Episode.create(
      [1, 2].map((number) => ({
        title: "Fixture",
        number,
        season: 1,
        drama: d._id,
        access: "coins" as const,
        price: 4,
        releaseAt: new Date(),
        processing: "ready",
        publication: "published",
        duration: 80,
        playbackId: "fixture",
      })),
    );
    const urls = episodes.map((e) => "/episodes/" + e.id + "/unlock");
    const results = await Promise.all(urls.map(post));
    assert.deepEqual([...results].sort(), [204, 402]);
    assert.equal(await post(urls[results.indexOf(204)]), 204);
    const balance = await (await fetch(base + "/wallet", { headers })).json();
    assert.equal(balance.earned, 1);
    assert.equal(balance.history.length, 2);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
