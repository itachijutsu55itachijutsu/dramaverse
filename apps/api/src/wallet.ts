import { createHash, randomBytes } from "node:crypto";
import type { Express, Request } from "express";
import rateLimit from "express-rate-limit";
import mongoose, { Schema, model } from "mongoose";
import { z } from "zod";
import { Drama, Episode } from "./models.ts";
import { authorize } from "../../../packages/policy/access.ts";
import { Device } from "./identity.ts";
const walletSchema = new Schema(
  {
    billingId: { type: String, unique: true, sparse: true },
    email: { type: String, unique: true, sparse: true },
    secretHash: { type: String, required: true, unique: true },
    earned: { type: Number, default: 0 },
    purchased: { type: Number, default: 0 },
    promotional: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export const Wallet = model("Wallet", walletSchema);
const ledgerSchema = new Schema(
  {
    wallet: { type: Schema.Types.ObjectId, required: true },
    key: { type: String, required: true },
    reason: { type: String, required: true },
    earned: { type: Number, required: true },
    promotional: { type: Number, required: true },
    purchased: { type: Number, required: true },
    episode: Schema.Types.ObjectId,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
ledgerSchema.index({ wallet: 1, key: 1 }, { unique: true });
export const Ledger = model("Ledger", ledgerSchema);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function token(req: Request) {
  const value = req.get("authorization");
  return value?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
}
export async function viewer(req: Request) {
  const value = token(req);
  if (!value) return null;
  const hashed = hash(value);
  const guest = await Wallet.findOne({ secretHash: hashed }).select(
    "-secretHash",
  );
  if (guest) return guest;
  const device = await Device.findOne({
    token: hashed,
    expires: { $gt: new Date() },
  }).lean();
  return device ? Wallet.findById(device.wallet).select("-secretHash") : null;
}
export async function hasPurchase(req: Request, episode: string) {
  const account = await viewer(req);
  return (
    !!account &&
    !!(await Ledger.exists({ wallet: account._id, key: "episode:" + episode }))
  );
}
function checkinAmount() {
  return z.coerce
    .number()
    .int()
    .min(0)
    .max(1000)
    .default(0)
    .parse(process.env.DAILY_REWARD_COINS);
}
export function walletRoutes(app: Express) {
  app.post(
    "/guest",
    rateLimit({ windowMs: 3600_000, limit: 30 }),
    async (_, res) => {
      const secret = randomBytes(32).toString("hex");
      await Wallet.create({ secretHash: hash(secret) });
      res.set("Cache-Control", "no-store").status(201).json({ secret });
    },
  );
  app.get("/wallet", async (req, res) => {
    const account = await viewer(req);
    if (!account) return void res.sendStatus(401);
    const history = await Ledger.find({ wallet: account._id })
      .select("reason earned purchased promotional createdAt episode")
      .sort({ _id: -1 })
      .limit(50)
      .lean();
    const date = new Date().toISOString().slice(0, 10);
    res.set("Cache-Control", "no-store").json({
      earned: account.earned,
      promotional: account.promotional,
      purchased: account.purchased,
      history,
      daily: checkinAmount(),
      claimed: !!(await Ledger.exists({
        wallet: account._id,
        key: "daily:" + date,
      })),
    });
  });
  app.post("/wallet/check-in", async (req, res) => {
    const account = await viewer(req);
    if (!account) return void res.sendStatus(401);
    const earned = checkinAmount();
    if (!earned) return void res.sendStatus(404);
    const key = "daily:" + new Date().toISOString().slice(0, 10);
    try {
      await mongoose.connection.transaction(async (session) => {
        if (await Ledger.exists({ wallet: account._id, key }).session(session))
          return;
        await Ledger.create(
          [
            {
              wallet: account._id,
              key,
              reason: "daily",
              earned,
              promotional: 0,
              purchased: 0,
            },
          ],
          { session },
        );
        const changed = await Wallet.updateOne(
          { _id: account._id },
          { $inc: { earned } },
          { session },
        );
        if (!changed.matchedCount) throw Error("Wallet session changed");
      });
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e;
    }
    res.sendStatus(204);
  });
  app.post("/episodes/:id/unlock", async (req, res) => {
    const account = await viewer(req);
    if (!account) return void res.sendStatus(401);
    const id = z
      .string()
      .regex(/^[a-f0-9]{24}$/)
      .parse(req.params.id);
    const key = "episode:" + id;
    try {
      const status = await mongoose.connection.transaction(async (session) => {
        const ep = await Episode.findById(id).session(session);
        if (
          !ep ||
          ep.access !== "coins" ||
          !ep.playbackId ||
          !(await Drama.exists({ _id: ep.drama, published: true }).session(
            session,
          ))
        )
          return 404;
        if (
          authorize(
            {
              ...ep.toObject(),
              publication: ep.publication!,
              processing: ep.processing!,
              access: "free",
            },
            new Date(),
          ) !== "allowed"
        )
          return 403;
        if (await Ledger.exists({ wallet: account._id, key }).session(session))
          return 204;
        const w = await Wallet.findById(account._id).session(session);
        if (!w) return 401;
        const price = ep.price;
        if (!Number.isSafeInteger(price) || price <= 0) return 409;
        if (w.earned + w.purchased + w.promotional < price) return 402;
        const promo = Math.min(w.promotional, price),
          earned = Math.min(w.earned, price - promo),
          purchased = price - promo - earned;
        const delta = {
          earned: -earned,
          promotional: -promo,
          purchased: -purchased,
        };
        await Wallet.updateOne({ _id: w._id }, { $inc: delta }, { session });
        await Ledger.create(
          [{ wallet: w._id, key, episode: ep._id, reason: "unlock", ...delta }],
          { session },
        );
        return 204;
      });
      res.sendStatus(status);
    } catch (e) {
      if (
        (e as { code?: number }).code === 11000 &&
        (await Ledger.exists({ wallet: account._id, key }))
      )
        return void res.sendStatus(204);
      throw e;
    }
  });
}
