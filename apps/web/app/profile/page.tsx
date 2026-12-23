"use client";
import { WalletPanel } from "../account/wallet";
import { Identity } from "../account/identity";
import { useEffect, useState } from "react";
export default function Profile() {
  const [speed, set] = useState("1");
  useEffect(() => set(localStorage.getItem("dv.speed") ?? "1"), []);
  return (
    <>
      <h1>Profile</h1>
      <p>Your list and playback positions are saved in this browser.</p>
      <label>
        Default playback speed
        <select
          value={speed}
          onChange={(e) => {
            set(e.target.value);
            localStorage.setItem("dv.speed", e.target.value);
          }}
        >
          {[0.75, 1, 1.25, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </label>
      <Identity />
      <WalletPanel />
    </>
  );
}
