import { Queue, Worker } from "bullmq";
import mongoose from "mongoose";
import { Episode } from "../../api/src/models.ts";
import { reconcile } from "../../api/src/provider.ts";
if (!process.env.MONGO_URI || !process.env.REDIS_URL)
  throw Error("Set MONGO_URI and REDIS_URL");
await mongoose.connect(process.env.MONGO_URI);
const connection = { url: process.env.REDIS_URL };
const queue = new Queue("video-reconcile", { connection });
await queue.upsertJobScheduler(
  "sweep",
  { every: 60_000 },
  { name: "sweep", data: {}, opts: { removeOnComplete: 30, removeOnFail: 100 } },
);
const worker = new Worker(
  "video-reconcile",
  async (job) => {
    if (job.name === "episode") {
      await reconcile(job.data.id);
      return;
    }
    await Episode.updateMany(
      {
        processing: "allocating",
        updatedAt: { $lt: new Date(Date.now() - 600_000) },
      },
      { processing: "failed" },
    );
    for await (const ep of Episode.find({
      processing: { $in: ["uploading", "processing"] },
    })
      .select("_id")
      .cursor()) {
      await queue.add(
        "episode",
        { id: ep.id },
        {
          jobId: "episode-" + ep.id,
          attempts: 4,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    }
  },
  { connection, concurrency: 4 },
);
worker.on("failed", (job, error) =>
  console.error(JSON.stringify({ job: job?.name, error: error.name })),
);
async function stop() {
  await worker.close();
  await queue.close();
  await mongoose.disconnect();
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
