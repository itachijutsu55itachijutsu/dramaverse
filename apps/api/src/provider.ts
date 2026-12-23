import Mux from "@mux/ts";
import { Episode } from "./models.ts";
export function mux() {
  return new Mux({
    tokenId: process.env.MUX_TOKEN_ID,
    tokenSecret: process.env.MUX_TOKEN_SECRET,
    jwtSigningKey: process.env.MUX_SIGNING_KEY_ID,
    jwtPrivateKey: process.env.MUX_PRIVATE_KEY,
    webhookSecret: process.env.MUX_WEBHOOK_SECRET,
  });
}
// Reconcile from the provider's current state, including on duplicate or reordered events.
export async function reconcile(id: string) {
  const ep = await Episode.findById(id);
  if (!ep?.uploadId) return;
  const provider = mux();
  const upload = await provider.video.uploads.retrieve(ep.uploadId);
  const match = { _id: ep._id, uploadId: ep.uploadId };
  if (!upload.asset_id) {
    if (["errored", "cancelled", "timed_out"].includes(upload.status))
      await Episode.updateOne(match, { processing: "failed" });
    return;
  }
  const asset = await provider.video.assets.retrieve(upload.asset_id);
  const playback = asset.playback_ids?.find((p) => p.policy === "signed");
  const ready = asset.status === "ready" && playback && asset.duration;
  const processing = ready
    ? "ready"
    : asset.status === "errored"
      ? "failed"
      : "processing";
  if (processing === "processing")
    Object.assign(match, { processing: { $nin: ["ready", "failed"] } });
  await Episode.updateOne(match, {
    assetId: asset.id,
    processing,
    playbackId: playback?.id,
    duration: asset.duration ?? 0,
  });
}
