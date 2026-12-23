import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const web = process.env.SMOKE_WEB,
  admin = process.env.SMOKE_STUDIO,
  token = process.env.ADMIN_TOKEN;
if (!web || !admin || !token)
  throw Error(
    "Set SMOKE_WEB, SMOKE_STUDIO and ADMIN_TOKEN for an isolated test deployment.",
  );
const slug = "smoke-" + randomUUID();
const headers = {
  authorization: "Bearer " + token,
  "content-type": "application/json",
};
const r = await fetch(admin + "/backend/dramas", {
  method: "POST",
  headers,
  body: JSON.stringify({
    title: slug,
    slug,
    synopsis: "Temporary verification series",
    poster: "https://example.test/poster.jpg",
    genres: ["Mystery"],
    language: "en",
  }),
});
assert.equal(r.status, 201);
const d = await r.json();
async function publication(publish: boolean) {
  return fetch(admin + "/backend/dramas/" + d._id + "/publication", {
    method: "POST",
    headers,
    body: JSON.stringify({ publish }),
  });
}
try {
  assert.equal((await publication(true)).status, 204);
  assert.match(
    await (await fetch(web + "/drama/" + slug)).text(),
    /Temporary verification series/,
  );
  assert.ok((await (await fetch(web)).text()).includes(slug));
  assert.match(await (await fetch(admin)).text(), /Content studio/);
  const start = await fetch(web + "/account/start", {
    method: "POST",
    headers: { origin: web },
  });
  assert.equal(start.status, 204);
  const cookie = start.headers.get("set-cookie")!.split(";")[0];
  const before = await (
    await fetch(web + "/account/balance", { headers: { cookie } })
  ).json();
  assert.ok(
    before.daily > 0,
    "Enable DAILY_REWARD_COINS for this staging test",
  );
  assert.equal(
    (
      await fetch(web + "/account/check-in", {
        method: "POST",
        headers: { origin: web, cookie },
      })
    ).status,
    204,
  );
  assert.equal(
    (
      await (
        await fetch(web + "/account/balance", { headers: { cookie } })
      ).json()
    ).earned,
    before.daily,
  );
  assert.equal(
    (
      await fetch(web + "/account/check-in", {
        method: "POST",
        headers: { origin: "https://example.test", cookie },
      })
    ).status,
    403,
  );
  console.log(
    "PASS: studio publication, catalog SSR, guest cookies, daily claim and cross-origin rejection",
  );
} finally {
  assert.equal((await publication(false)).status, 204);
}
