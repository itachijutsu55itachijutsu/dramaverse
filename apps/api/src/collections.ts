import { Schema, model } from "mongoose";
import type { Express } from "express";
import { z } from "zod";
import { Drama } from "./models.ts";
const form = z
  .object({
    title: z.string().trim().min(1).max(100),
    position: z.number().int().min(0).max(10000),
    enabled: z.boolean(),
    slugs: z
      .array(
        z
          .string()
          .regex(/^[a-z0-9-]+$/)
          .max(120),
      )
      .min(1)
      .max(30),
    languages: z.array(z.string().trim().min(2).max(35)).max(40),
    startsAt: z.iso.datetime().nullable(),
    endsAt: z.iso.datetime().nullable(),
    sponsored: z.boolean(),
  })
  .refine(
    (x) =>
      !x.startsAt || !x.endsAt || Date.parse(x.startsAt) < Date.parse(x.endsAt),
    "Invalid campaign dates",
  );
const Collection = model(
  "Collection",
  new Schema(
    {
      title: String,
      position: Number,
      enabled: Boolean,
      slugs: [String],
      languages: [String],
      startsAt: Date,
      endsAt: Date,
      sponsored: Boolean,
    },
    { timestamps: true },
  ),
);
export function collections(app: Express) {
  app.get("/home", async (req, res) => {
    const language = z.string().max(35).default("en").parse(req.query.lang);
    const now = new Date();
    const rows = await Collection.find({
      enabled: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
        { $or: [{ languages: { $size: 0 } }, { languages: language }] },
      ],
    })
      .sort({ position: 1, _id: 1 })
      .limit(40)
      .lean();
    const slugs = [...new Set(rows.flatMap((r) => r.slugs))];
    const items = await Drama.find({ slug: { $in: slugs }, published: true })
      .select("slug title poster genres synopsis")
      .lean();
    const bySlug = new Map(items.map((d) => [d.slug, d]));
    res.json(
      rows
        .map((r) => ({
          id: r._id,
          title: r.title,
          sponsored: r.sponsored,
          items: r.slugs.flatMap((s) => (bySlug.has(s) ? [bySlug.get(s)] : [])),
        }))
        .filter((r) => r.items.length),
    );
  });
  app.get("/admin/collections", async (_, res) =>
    res.json(await Collection.find().sort({ position: 1, _id: 1 }).limit(200)),
  );
  app.post("/admin/collections", async (req, res) =>
    res.status(201).json(await Collection.create(form.parse(req.body))),
  );
  app.post("/admin/collections/:id", async (req, res) => {
    const id = z
      .string()
      .regex(/^[a-f0-9]{24}$/)
      .parse(req.params.id);
    const updated = await Collection.findByIdAndUpdate(
      id,
      form.parse(req.body),
      { new: true },
    );
    if (!updated) return void res.sendStatus(404);
    res.json(updated);
  });
}
