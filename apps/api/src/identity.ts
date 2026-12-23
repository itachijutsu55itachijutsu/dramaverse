import { createHash, randomBytes } from "node:crypto";
import mongoose, { Schema, model } from "mongoose";
import type { Express } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { Wallet, Ledger, viewer } from "./wallet.ts";
import brand from "../../../packages/config/brand.json" with { type: "json" };
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const sessionSchema = new Schema({
  token: { type: String, required: true, unique: true },
  wallet: { type: Schema.Types.ObjectId, required: true, index: true },
  expires: { type: Date, required: true, expires: 0 },
});
export const Device = model("Device", sessionSchema);
const proofSchema = new Schema({
  code: { type: String, required: true, unique: true },
  email: { type: String, required: true },
  wallet: { type: Schema.Types.ObjectId, required: true },
  bucket: { type: Number, required: true },
  expires: { type: Date, required: true, expires: 0 },
});
proofSchema.index({ email: 1, bucket: 1 }, { unique: true });
export const Proof = model("EmailProof", proofSchema);
const emailInput = z.object({
  email: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
});
export function identityRoutes(app: Express) {
  const limit = rateLimit({ windowMs: 15 * 60_000, limit: 25 });
  app.get("/identity", async (req, res) => {
    const wallet = await viewer(req);
    res
      .set("Cache-Control", "no-store")
      .json({
        active: !!wallet,
        email: wallet?.email ?? null,
        enabled: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
      });
  });
  app.post("/identity/request", limit, async (req, res) => {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
      return void res.sendStatus(503);
    const { email } = emailInput.parse(req.body);
    const wallet = await viewer(req);
    if (!wallet) return void res.sendStatus(401);
    if (wallet.email) return void res.sendStatus(409);
    const code = randomBytes(16).toString("hex");
    try {
      await Proof.create({
        code: digest(code),
        email,
        wallet: wallet._id,
        bucket: Math.floor(Date.now() / 60000),
        expires: new Date(Date.now() + 600000),
      });
    } catch (e) {
      if ((e as { code?: number }).code === 11000)
        return void res.sendStatus(429);
      throw e;
    }
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: {
          authorization: "Bearer " + process.env.RESEND_API_KEY,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [email],
          subject: brand.name + " sign-in code",
          text:
            "Paste this code into the device where you requested sign-in. It expires in ten minutes.\n\n" +
            code +
            "\n\nIf you did not request this, ignore this email.",
        }),
      });
      if (!r.ok) throw Error("Email delivery unavailable");
    } catch {
      await Proof.deleteOne({ code: digest(code) });
      return void res.sendStatus(503);
    }
    res.sendStatus(202);
  });
  app.post("/identity/verify", limit, async (req, res) => {
    const code = z
      .string()
      .regex(/^[a-f0-9]{32}$/)
      .parse(req.body.code);
    const guest = await viewer(req);
    if (!guest || guest.email) return void res.sendStatus(401);
    const secret = randomBytes(32).toString("hex");
    const status = await mongoose.connection.transaction(async (session) => {
      const proof = await Proof.findOneAndDelete(
        { code: digest(code), wallet: guest._id, expires: { $gt: new Date() } },
        { session },
      );
      if (!proof) return 401;
      const source = await Wallet.findById(guest._id).session(session);
      if (
        !source ||
        source.email ||
        source.secretHash !== digest((req.get("authorization") ?? "").slice(7))
      )
        return 401;
      const existing = await Wallet.findOne({ email: proof.email }).session(
        session,
      );
      if (
        existing &&
        (await Ledger.exists({ wallet: source._id }).session(session))
      )
        return 409;
      // Taking the wallet write lock also serializes sign-in with concurrent guest debits.
      if (existing) {
        await Wallet.deleteOne({ _id: source._id }, { session });
      } else {
        source.email = proof.email;
        source.secretHash = digest(randomBytes(32).toString("hex"));
        await source.save({ session });
      }
      await Device.create(
        [
          {
            wallet: existing?._id ?? source._id,
            token: digest(secret),
            expires: new Date(Date.now() + 30 * 86400000),
          },
        ],
        { session },
      );
      return 200;
    });
    if (status !== 200) return void res.sendStatus(status);
    res.set("Cache-Control", "no-store").json({ secret });
  });
  app.post("/identity/logout", async (req, res) => {
    const wallet = await viewer(req);
    if (!wallet?.email) return void res.sendStatus(401);
    const all = z.boolean().default(false).parse(req.body.all);
    const filter = all
      ? { wallet: wallet._id }
      : {
          wallet: wallet._id,
          token: digest((req.get("authorization") ?? "").slice(7)),
        };
    await Device.deleteMany(filter);
    res.sendStatus(204);
  });
}
