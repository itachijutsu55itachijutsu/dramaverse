import Link from "next/link";
import type { Drama } from "./data";
export function Cards({ items }: { items: Drama[] }) {
  return (
    <div className="grid">
      {items.map((d) => (
        <Link className="card" href={"/drama/" + d.slug} key={d._id}>
          <img loading="lazy" src={d.poster} alt="" />
          <strong>{d.title}</strong>
          <small>{d.genres.join(" · ")}</small>
        </Link>
      ))}
    </div>
  );
}
export function Rail({ items }: { items: Drama[] }) {
  return (
    <div className="rail">
      {items.map((d) => (
        <Link className="card" href={"/drama/" + d.slug} key={d._id}>
          <span className="poster">
            <img loading="lazy" src={d.poster} alt="" />
            {d.genres[0] && <span className="badge">{d.genres[0]}</span>}
          </span>
          <strong>{d.title}</strong>
        </Link>
      ))}
    </div>
  );
}