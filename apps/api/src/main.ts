import mongoose from "mongoose";
import { makeApp, log } from "./server.ts";
import { BillingEvent } from "./subscriptions.ts";
import { Device, Proof } from "./identity.ts";
import { Wallet, Ledger } from "./wallet.ts";
import { Drama, Episode } from "./models.ts";
if (!process.env.MONGO_URI) throw Error("Set MONGO_URI");
await mongoose.connect(process.env.MONGO_URI, {
  serverSelectionTimeoutMS: 8000,
});
await Promise.all([
  Drama.init(),
  Episode.init(),
  Wallet.init(),
  Ledger.init(),
  Device.init(),
  Proof.init(),
  BillingEvent.init(),
]);
const server = makeApp().listen(Number(process.env.PORT ?? 4000), () =>
  log.info("API listening"),
);
function stop() {
  server.close(() => void mongoose.disconnect());
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
