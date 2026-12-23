import test from "node:test";
import assert from "node:assert/strict";
import { vipUntil } from "../apps/api/src/subscriptions.ts";
const now = Date.parse("2026-11-28T00:00:00Z"),
  past = new Date(now - 10000).toISOString(),
  future = new Date(now + 10000).toISOString();
function data(end: string, extra: Record<string, unknown> = {}) {
  return {
    subscriber: {
      entitlements: {
        vip: { expires_date: end, product_identifier: "monthly" },
      },
      subscriptions: {
        monthly: { expires_date: end, is_sandbox: true, ...extra },
      },
    },
  };
}
test("VIP uses matching store environment and current expiry", () => {
  assert.equal(vipUntil(data(future), "vip", true, now)?.toISOString(), future);
  assert.equal(vipUntil(data(future), "vip", false, now), null);
  assert.equal(vipUntil(data(past), "vip", true, now), null);
  assert.equal(vipUntil(data(future), "other", true, now), null);
});
test("VIP handles grace period, cancellation and refund", () => {
  assert.equal(
    vipUntil(
      data(past, { grace_period_expires_date: future }),
      "vip",
      true,
      now,
    )?.toISOString(),
    future,
  );
  assert.equal(
    vipUntil(
      data(future, { unsubscribe_detected_at: past }),
      "vip",
      true,
      now,
    )?.toISOString(),
    future,
  );
  assert.equal(
    vipUntil(data(future, { refunded_at: past }), "vip", true, now),
    null,
  );
});
