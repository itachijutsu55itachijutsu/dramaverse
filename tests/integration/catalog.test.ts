import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, generateKeyPairSync, verify } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import { makeApp } from "../../apps/api/src/server.ts";
import { Drama, Episode } from "../../apps/api/src/models.ts";
const server = makeApp().listen(0, "127.0.0.1");
const secret = randomBytes(32).toString("hex");
const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
let origin = "";
before(async () => {
  if (!process.env.TEST_MONGO_URI)
    throw Error("Set TEST_MONGO_URI to a disposable MongoDB service");
  await mongoose.connect(process.env.TEST_MONGO_URI, {
    dbName: "dv_test_" + randomBytes(12).toString("hex"),
    serverSelectionTimeoutMS: 4000,
  });
  await Promise.all([Drama.init(), Episode.init()]);
  if (!server.listening) await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error("No port");
  origin = "http://127.0.0.1:" + addr.port;
  process.env.ADMIN_TOKEN = secret;
  process.env.MUX_SIGNING_KEY_ID = "ephemeral-test-key";
  process.env.MUX_PRIVATE_KEY = Buffer.from(
    pair.privateKey.export({ type: "pkcs8", format: "pem" }),
  ).toString("base64");
});
after(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  if (mongoose.connection.readyState === 1)
    await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
function post(path: string, data: object) {
  return fetch(origin + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + secret,
    },
    body: JSON.stringify(data),
  });
}
test("draft, publication, catalog, discovery, signing and revocation use persistent records", async () => {
  const r = await post("/admin/dramas", {
    title: "Integration fixture",
    slug: "fixture",
    synopsis: "Database integration fixture.",
    poster: "https://example.test/poster.jpg",
    genres: ["Mystery"],
    language: "en",
  });
  assert.equal(r.status, 201);
  const d = await r.json();
  assert.equal((await fetch(origin + "/dramas/fixture")).status, 404);
  const episode = {
    title: "Opening",
    drama: d._id,
    season: 1,
    number: 1,
    releaseAt: new Date(Date.now() - 60000),
  };
  const created = await post("/admin/episodes", episode);
  assert.equal(created.status, 201);
  const e = await created.json();
  assert.equal((await post("/admin/episodes", episode)).status, 409);
  assert.equal(
    (await post("/admin/episodes/" + e._id + "/publication", { publish: true }))
      .status,
    409,
  );
  // Provider-ready fixture exercises authorization with a generated key. No remote video is used.
  await Episode.updateOne(
    { _id: e._id },
    { processing: "ready", playbackId: "fixtureSignedId", duration: 70 },
  );
  assert.equal(
    (await post("/admin/episodes/" + e._id + "/publication", { publish: true }))
      .status,
    204,
  );
  assert.equal((await post("/episodes/" + e._id + "/play", {})).status, 404);
  assert.equal(
    (await post("/admin/dramas/" + d._id + "/publication", { publish: true }))
      .status,
    204,
  );
  const search = await (await fetch(origin + "/dramas?q=mystery")).json();
  assert.equal(search[0].slug, "fixture");
  const series = await (await fetch(origin + "/dramas/fixture")).json();
  assert.equal(series.episodes[0].playbackId, undefined);
  const c = await post("/admin/collections", {
    title: "Editors",
    slugs: ["fixture"],
    position: 1,
    enabled: true,
    sponsored: true,
    languages: ["en"],
    startsAt: null,
    endsAt: null,
  });
  assert.equal(c.status, 201);
  assert.equal(
    (await (await fetch(origin + "/home")).json())[0].items[0].slug,
    "fixture",
  );
  assert.deepEqual(await (await fetch(origin + "/home?lang=fr")).json(), []);
  const signed = await post("/episodes/" + e._id + "/play", {});
  assert.equal(signed.status, 200);
  const url = new URL((await signed.json()).url);
  const [h, b, s] = url.searchParams.get("token")!.split(".");
  assert.ok(
    verify(
      "RSA-SHA256",
      Buffer.from(h + "." + b),
      pair.publicKey,
      Buffer.from(s, "base64url"),
    ),
  );
  assert.equal(
    JSON.parse(Buffer.from(b, "base64url").toString()).sub,
    "fixtureSignedId",
  );
  await Episode.updateOne({ _id: e._id }, { access: "vip" });
  assert.equal((await post("/episodes/" + e._id + "/play", {})).status, 403);
  await post("/admin/dramas/" + d._id + "/publication", { publish: false });
  assert.equal((await post("/episodes/" + e._id + "/play", {})).status, 404);
});
