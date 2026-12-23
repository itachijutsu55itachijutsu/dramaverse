import test from "node:test";
import assert from "node:assert/strict";
import {
  authorize,
  tokenExpiry,
  type Rules,
} from "../packages/policy/access.ts";
const now = new Date("2026-01-01T00:00:00Z");
const base: Rules = {
  publication: "published",
  processing: "ready",
  access: "free",
  countries: [],
  releaseAt: now,
  duration: 75,
};
test("guest can watch at release", () =>
  assert.equal(authorize(base, now), "allowed"));
for (const change of [
  { publication: "draft" },
  { processing: "failed" },
  { releaseAt: new Date(+now + 1) },
  { expiresAt: now },
  { duration: NaN },
]) {
  test("unavailable " + JSON.stringify(change), () =>
    assert.equal(authorize({ ...base, ...change }, now), "unavailable"),
  );
}
for (const access of ["vip", "ad", "coins", "unknown"])
  test("lock " + access, () =>
    assert.equal(authorize({ ...base, access }, now), "locked"),
  );
test("territorial rights require trusted matching territory", () => {
  const rules = { ...base, countries: ["GB"] };
  assert.equal(authorize(rules, now), "restricted");
  assert.equal(authorize(rules, now, "PK"), "restricted");
  assert.equal(authorize(rules, now, "GB"), "allowed");
});
test("token expiration respects rights expiry", () =>
  assert.equal(
    tokenExpiry({ ...base, expiresAt: new Date(+now + 9000) }, now),
    +now / 1000 + 9,
  ));
