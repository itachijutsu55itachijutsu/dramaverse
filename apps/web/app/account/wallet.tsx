"use client";
import { useEffect, useState } from "react";
type Wallet = {
  earned: number;
  purchased: number;
  promotional: number;
  daily: number;
  claimed: boolean;
  history: {
    _id: string;
    reason: string;
    earned: number;
    promotional: number;
    purchased: number;
  }[];
};
export function WalletPanel() {
  const [w, set] = useState<Wallet>(),
    [message, msg] = useState(""),
    [busy, lock] = useState(false);
  async function load() {
    const r = await fetch("/account/balance", { cache: "no-store" });
    if (r.status === 401) return;
    if (!r.ok) throw Error("Could not load your wallet.");
    set(await r.json());
  }
  async function action(name: string) {
    lock(true);
    try {
      const r = await fetch("/account/" + name, { method: "POST" });
      if (!r.ok) throw Error("Wallet request failed.");
      await load();
      msg("");
    } catch (e) {
      msg((e as Error).message);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    load().catch((e) => msg(e.message));
  }, []);
  return (
    <section>
      <h2>Wallet</h2>
      {w ? (
        <>
          <p>
            Purchased {w.purchased} · Earned {w.earned} · Promotional{" "}
            {w.promotional}
          </p>
          {w.daily > 0 && (
            <button
              disabled={busy || w.claimed}
              onClick={() => void action("check-in")}
            >
              {w.claimed
                ? "Checked in today (UTC)"
                : "Daily check-in · " + w.daily + " coins"}
            </button>
          )}
          {w.history.map((e) => (
            <p key={e._id}>
              {e.reason === "daily" ? "Daily check-in" : "Episode unlock"}　
              {e.earned + e.promotional + e.purchased} coins
            </p>
          ))}
        </>
      ) : (
        <button disabled={busy} onClick={() => void action("start")}>
          Open guest wallet
        </button>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
