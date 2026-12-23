import type { Express, Request } from "express";
import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import { Schema, model } from "mongoose";
import { z } from "zod";
import { viewer, Wallet } from "./wallet.ts";
const snapshot = z.object({
  subscriber: z.object({
    entitlements: z.record(
      z.string(),
      z.object({
        product_identifier: z.string(),
        expires_date: z.string().nullable(),
      }),
    ),
    subscriptions: z.record(
      z.string(),
      z.object({
        is_sandbox: z.boolean(),
        expires_date: z.string().nullable(),
        grace_period_expires_date: z.string().nullable().optional(),
        refunded_at: z.string().nullable().optional(),
      }),
    ),
  }),
});
export function vipUntil(
  payload: unknown,
  entitlement: string,
  sandbox: boolean,
  now = Date.now(),
) {
  const { subscriber } = snapshot.parse(payload),
    vip = subscriber.entitlements[entitlement];
  if (!vip?.expires_date) return null;
  const subscription = subscriber.subscriptions[vip.product_identifier];
  if (
    !subscription ||
    subscription.is_sandbox !== sandbox ||
    subscription.refunded_at
  )
    return null;
  const end = Math.min(
    Date.parse(vip.expires_date),
    Date.parse(subscription.expires_date ?? ""),
  );
  if (!Number.isFinite(end)) return null;
  const grace = Date.parse(subscription.grace_period_expires_date ?? "");
  const expiry = Number.isFinite(grace) ? Math.max(end, grace) : end;
  return expiry > now ? new Date(expiry) : null;
}
const mode = () => process.env.RC_ENVIRONMENT;
function enabled() {
  return !!(
    process.env.RC_SECRET_KEY &&
    process.env.RC_ENTITLEMENT_ID &&
    ["SANDBOX", "PRODUCTION"].includes(mode() ?? "")
  );
}
async function customer(req: Request) {
  if (!enabled()) return null;
  const w = await viewer(req);
  if (!w?.email) return null;
  if (w.billingId) return w.billingId;
  const linked = await Wallet.findOneAndUpdate(
    { _id: w._id, billingId: { $exists: false } },
    { $set: { billingId: randomUUID() } },
    { new: true },
  );
  return linked?.billingId ?? (await Wallet.findById(w._id))?.billingId ?? null;
}
async function lookup(id: string) {
  const r = await fetch(
    "https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(id),
    {
      headers: { authorization: "Bearer " + process.env.RC_SECRET_KEY },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!r.ok) throw Error("Membership verification unavailable");
  return vipUntil(
    await r.json(),
    process.env.RC_ENTITLEMENT_ID!,
    mode() === "SANDBOX",
  );
}
export async function verifiedMembership(req: Request) {
  const id = await customer(req);
  return id ? lookup(id) : null;
}
const events = new Schema({
  eventId: { type: String, required: true, unique: true },
  kind: String,
  environment: String,
  receivedAt: Date,
  customers: [String],
  product: String,
});
export const BillingEvent = model("BillingEvent", events);
export function subscriptionRoutes(app: Express) {
  app.get("/membership", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!enabled()) return void res.json({ enabled: false });
    const id = await customer(req);
    if (!id) return void res.json({ enabled: true, signInRequired: true });
    const until = await lookup(id);
    const history = await BillingEvent.find({
      customers: id,
      environment: mode(),
    })
      .sort({ receivedAt: -1 })
      .limit(25)
      .select("kind product receivedAt")
      .lean();
    res.json({ enabled: true, customer: id, until, history });
  });
  app.post("/webhooks/revenuecat", async (req, res) => {
    const key = process.env.RC_WEBHOOK_AUTH;
    const hash = (s: string) => createHash("sha256").update(s).digest();
    if (
      !enabled() ||
      !key ||
      key.length < 32 ||
      !timingSafeEqual(hash(req.get("authorization") ?? ""), hash(key))
    )
      return void res.sendStatus(401);
    const { event: e } = z
      .object({
        event: z.object({
          id: z.string().min(1).max(200),
          type: z.string().max(80),
          environment: z.string().optional(),
          app_user_id: z.string().optional(),
          transferred_from: z.array(z.string()).optional(),
          transferred_to: z.array(z.string()).optional(),
          product_id: z.string().optional(),
        }),
      })
      .parse(req.body);
    if (e.type === "TEST" || e.environment !== mode())
      return void res.sendStatus(204);
    const customers = [
      e.app_user_id,
      ...(e.transferred_from ?? []),
      ...(e.transferred_to ?? []),
    ].filter((v): v is string => !!v && z.uuid().safeParse(v).success);
    try {
      await BillingEvent.updateOne(
        { eventId: e.id },
        {
          $setOnInsert: {
            kind: e.type,
            environment: e.environment,
            receivedAt: new Date(),
            customers,
            product: e.product_id,
          },
        },
        { upsert: true },
      );
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
    }
    res.sendStatus(204);
  });
}
