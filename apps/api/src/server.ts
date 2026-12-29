import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createHash, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import { z, ZodError } from "zod";
import pino from "pino";
import { Drama, Episode } from "./models.ts";
import { subscriptionRoutes, verifiedMembership } from "./subscriptions.ts";
import { identityRoutes } from "./identity.ts";
import { walletRoutes, hasPurchase } from "./wallet.ts";
import { collections } from "./collections.ts";
import { mux, reconcile } from "./provider.ts";
import { authorize, tokenExpiry } from "../../../packages/policy/access.ts";
export const log = pino();
const id = z.string().regex(/^[a-f\d]{24}$/i);
const name = z.string().trim().min(1).max(160);
const dramaInput = z.object({
  title: name,
  slug: z
    .string()
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  synopsis: z.string().trim().min(1).max(4000),
  poster: z.url().regex(/^https:\/\//),
  genres: z.array(name).max(12),
  language: name,
  cast: z.array(name).max(80).default([]),
  director: name.optional(),
  featured: z.boolean().default(false),
});
const episodeInput = z
  .object({
    drama: id,
    title: name,
    season: z.number().int().positive(),
    number: z.number().int().positive(),
    releaseAt: z.coerce.date(),
    expiresAt: z.coerce.date().optional(),
    countries: z
      .array(z.string().regex(/^[A-Z]{2}$/))
      .max(250)
      .default([]),
    price: z.number().int().min(1).max(1000000).default(1),
    access: z.enum(["free", "vip", "coins", "ad"]).default("free"),
  })
  .refine(
    (e) => !e.expiresAt || e.expiresAt > e.releaseAt,
    "License must extend beyond release",
  );
const publicFields =
  "title slug synopsis poster genres language cast director featured";
export function makeApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.get("/health", (_, res) => res.json({ status: "up" }));
  app.get("/ready", (_, res) =>
    res.sendStatus(mongoose.connection.readyState === 1 ? 200 : 503),
  );
  app.post(
    "/webhooks/mux",
    express.raw({ type: "application/json", limit: "512kb" }),
    async (req, res) => {
      let event;
      try {
        event = await mux().webhooks.unwrap(
          req.body.toString("utf8"),
          req.headers,
        );
      } catch {
        return void res.sendStatus(401);
      }
      const data = event.data as {
        passthrough?: string;
        new_asset_settings?: { passthrough?: string };
      };
      const ep = data.passthrough ?? data.new_asset_settings?.passthrough;
      if (ep && id.safeParse(ep).success) await reconcile(ep);
      res.sendStatus(204);
    },
  );
  app.use(
    rateLimit({ windowMs: 60000, limit: 180 }),
    express.json({ limit: "64kb" }),
  );
  walletRoutes(app);
  identityRoutes(app);
  subscriptionRoutes(app);
  app.get("/dramas", async (req, res) => {
    const q = z.string().trim().max(120).default("").parse(req.query.q);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(5000)
      .default(1)
      .parse(req.query.page);
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = q
      ? {
          $or: ["title", "genres", "cast", "director"].map((key) => ({
            [key]: { $regex: escaped, $options: "i" },
          })),
        }
      : {};
    res.json(
      await Drama.find({ published: true, ...filter })
        .select(publicFields)
        .sort({ featured: -1, createdAt: -1, _id: -1 })
        .skip((page - 1) * 24)
        .limit(24)
        .lean(),
    );
  });
  app.get("/dramas/:slug", async (req, res) => {
    const drama = await Drama.findOne({
      slug: req.params.slug,
      published: true,
    })
      .select(publicFields)
      .lean();
    if (!drama) return void res.sendStatus(404);
    const episodes = await Episode.find({
      drama: drama._id,
      publication: "published",
      processing: "ready",
    })
      .select("title season number access price releaseAt expiresAt duration")
      .sort({ season: 1, number: 1 })
      .lean();
    res.json({ ...drama, episodes });
  });
  app.post("/episodes/:id/play", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const ep = await Episode.findById(id.parse(req.params.id));
    if (
      !ep ||
      !ep.playbackId ||
      !(await Drama.exists({ _id: ep.drama, published: true }))
    )
      return void res.sendStatus(404);
    const now = new Date();
    const rule = {
      publication: ep.publication!,
      processing: ep.processing!,
      releaseAt: ep.releaseAt,
      expiresAt: ep.expiresAt,
      countries: ep.countries,
      access: ep.access!,
      duration: ep.duration,
    };
    if (rule.access === "coins" && (await hasPurchase(req, ep.id)))
      rule.access = "free";
    if (
      rule.access === "vip" &&
      authorize({ ...rule, access: "free" }, now) === "allowed"
    ) {
      const membership = await verifiedMembership(req);
      if (membership) {
        rule.access = "free";
        rule.expiresAt = new Date(
          Math.min(membership.getTime(), rule.expiresAt?.getTime() ?? Infinity),
        );
      }
    }
    const decision = authorize(rule, now);
    if (decision !== "allowed")
      return void res
        .status(decision === "unavailable" ? 404 : 403)
        .json({ error: decision });
    const ttl = tokenExpiry(rule, now) - Math.floor(now.getTime() / 1000);
    if (ttl <= 0) return void res.sendStatus(403);
    const token = await mux().jwt.signPlaybackId(ep.playbackId, {
      type: "video",
      expiration: ttl + "s",
    });
    res.json({
      url: "https://stream.mux.com/" + ep.playbackId + ".m3u8?token=" + token,
    });
  });
  app.use("/admin", (req, res, next) => {
    const secret = process.env.ADMIN_TOKEN;
    const digest = (s: string) => createHash("sha256").update(s).digest();
    if (
      !secret ||
      secret.length < 32 ||
      !timingSafeEqual(
        digest(req.get("authorization") ?? ""),
        digest("Bearer " + secret),
      )
    )
      return void res.sendStatus(401);
    next();
  });
  collections(app);
  app.get("/admin/library", async (_, res) =>
    res.json({
      dramas: await Drama.find().sort({ createdAt: -1 }).limit(100),
      episodes: await Episode.find()
        .select("-playbackId")
        .sort({ createdAt: -1 })
        .limit(1000),
    }),
  );
  app.post("/admin/dramas", async (req, res) =>
    res.status(201).json(await Drama.create(dramaInput.parse(req.body))),
  );
  app.post("/admin/episodes", async (req, res) => {
    const data = episodeInput.parse(req.body);
    if (!(await Drama.exists({ _id: data.drama })))
      return void res.sendStatus(404);
    res.status(201).json(await Episode.create(data));
  });
  app.post("/admin/episodes/:id/upload", async (req, res) => {
    const ep = await Episode.findOneAndUpdate(
      {
        _id: id.parse(req.params.id),
        publication: "draft",
        processing: { $in: ["awaiting", "failed"] },
      },
      { processing: "allocating" },
      { new: true },
    );
    if (!ep) return void res.sendStatus(409);
    try {
      const upload = await mux().video.uploads.create({
        cors_origin: z.url().parse(process.env.ADMIN_ORIGIN),
        new_asset_settings: {
          playback_policies: ["signed"],
          video_quality: "basic",
          passthrough: ep.id,
        },
      });
      await Episode.updateOne(
        { _id: ep._id },
        { uploadId: upload.id, processing: "uploading" },
      );
      res.set("Cache-Control", "no-store").json({ url: upload.url });
    } catch (e) {
      await Episode.updateOne(
        { _id: ep._id, processing: "allocating" },
        { processing: "failed" },
      );
      throw e;
    }
  });
  app.post("/admin/episodes/:id/sync", async (req, res) => {
    await reconcile(id.parse(req.params.id));
    res.sendStatus(204);
  });
  const dramaEdit = dramaInput.omit({ slug: true }).partial();
  app.post("/admin/dramas/:id/update", async (req, res) => {
    const r = await Drama.updateOne(
      { _id: id.parse(req.params.id) },
      dramaEdit.parse(req.body),
    );
    res.sendStatus(r.matchedCount ? 204 : 404);
  });
  app.post("/admin/dramas/:id/delete", async (req, res) => {
    const key = id.parse(req.params.id);
    if (await Episode.exists({ drama: key })) return void res.sendStatus(409);
    const r = await Drama.deleteOne({ _id: key });
    res.sendStatus(r.deletedCount ? 204 : 404);
  });
  app.post("/admin/episodes/:id/delete", async (req, res) => {
    const key = id.parse(req.params.id);
    // Only unpublished episodes can be deleted.
    if (!(await Episode.exists({ _id: key, publication: "draft" })))
      return void res.sendStatus(409);
    await reconcile(key).catch(() => {});
    const ep = await Episode.findById(key);
    if (!ep) return void res.sendStatus(404);
    try {
      if (ep.assetId) await mux().video.assets.delete(ep.assetId);
      else if (ep.uploadId) await mux().video.uploads.cancel(ep.uploadId);
    } catch (e) {
      if ((e as { status?: number }).status !== 404) throw e;
    }
    await Episode.deleteOne({ _id: key });
    res.sendStatus(204);
  });
  app.post("/admin/:kind/:id/publication", async (req, res) => {
    const publish = z.boolean().parse(req.body.publish);
    const key = id.parse(req.params.id);
    let result;
    if (req.params.kind === "dramas")
      result = await Drama.updateOne({ _id: key }, { published: publish });
    else if (req.params.kind === "episodes")
      result = await Episode.updateOne(
        { _id: key, ...(publish ? { processing: "ready" } : {}) },
        { publication: publish ? "published" : "draft" },
      );
    else return void res.sendStatus(404);
    res.sendStatus(result.matchedCount ? 204 : 409);
  });
  app.use(
    (
      err: Error & { code?: number; status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (err instanceof ZodError)
        return void res.status(400).json({
          error: "Invalid input",
          fields: err.issues.map((i) => i.path.join(".")),
        });
      if (err.code === 11000)
        return void res.status(409).json({ error: "Already exists" });
      if (err.status === 400 || err.status === 413)
        return void res.sendStatus(err.status);
      log.error({ errorType: err.name, detail: err.message }, "Request failed");
      res.status(500).json({ error: "Request failed" });
    },
  );
  return app;
}
