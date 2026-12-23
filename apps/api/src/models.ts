import mongoose from "mongoose";
const { Schema, model } = mongoose;
export const Drama = model(
  "Drama",
  new Schema(
    {
      title: { type: String, required: true },
      slug: { type: String, required: true, unique: true },
      synopsis: { type: String, required: true },
      poster: String,
      genres: [String],
      language: String,
      cast: [String],
      director: String,
      featured: { type: Boolean, default: false },
      published: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);
const episode = new Schema(
  {
    drama: { type: Schema.Types.ObjectId, required: true, ref: "Drama" },
    season: { type: Number, required: true },
    number: { type: Number, required: true },
    title: { type: String, required: true },
    access: {
      type: String,
      enum: ["free", "vip", "coins", "ad"],
      default: "free",
    },
    releaseAt: { type: Date, required: true },
    expiresAt: Date,
    countries: [String],
    publication: { type: String, default: "draft" },
    processing: { type: String, default: "awaiting" },
    price: { type: Number, default: 1 },
    uploadId: String,
    assetId: String,
    playbackId: String,
    duration: { type: Number, default: 0 },
  },
  { timestamps: true },
);
episode.index({ drama: 1, season: 1, number: 1 }, { unique: true });
export const Episode = model("Episode", episode);
