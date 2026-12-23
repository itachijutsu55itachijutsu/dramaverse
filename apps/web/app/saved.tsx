"use client";
import { useEffect, useState } from "react";
import { Cards } from "./cards";
import type { Drama } from "./data";
function saved(): Drama[] {
  try {
    return JSON.parse(localStorage.getItem("dv.list") ?? "[]");
  } catch {
    return [];
  }
}
export function Save({ drama }: { drama: Drama }) {
  const [active, set] = useState(false);
  useEffect(
    () => set(saved().some((d) => d.slug === drama.slug)),
    [drama.slug],
  );
  return (
    <button
      aria-pressed={active}
      onClick={() => {
        const rest = saved().filter((d) => d.slug !== drama.slug);
        localStorage.setItem(
          "dv.list",
          JSON.stringify(active ? rest : [drama, ...rest]),
        );
        set(!active);
      }}
    >
      {active ? "Remove from My List" : "+ My List"}
    </button>
  );
}
export function Saved() {
  const [items, set] = useState<Drama[]>([]);
  useEffect(() => set(saved()), []);
  return items.length ? (
    <Cards items={items} />
  ) : (
    <p>Save a series from its detail page to find it here.</p>
  );
}
