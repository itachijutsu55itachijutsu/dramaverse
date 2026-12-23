import Link from "next/link";
import { catalog, type Drama } from "./data";
import { Cards, Rail } from "./cards";
import { Slider } from "./hero";
export const dynamic = "force-dynamic";
const GLYPHS: Record<string, string> = {
  romance: "♥",
  ceo: "♛",
  drama: "☺",
  revenge: "☆",
};
const DEFAULT_CATEGORIES = ["Romance", "CEO", "Drama", "Revenge"];
export default async function Home() {
  const [items, sections] = await Promise.all([
    catalog<Drama[]>("/dramas"),
    catalog<
      { id: string; title: string; sponsored: boolean; items: Drama[] }[]
    >("/home"),
  ]);
  if (!items.length)
    return (
      <>
        <h1>Short dramas</h1>
        <p>The first series will appear here when published.</p>
      </>
    );
  const details = (
    await Promise.allSettled(
      items.slice(0, 4).map((d) => catalog<Drama>("/dramas/" + d.slug)),
    )
  ).flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const featured = details.length ? details : items.slice(0, 1);
  const genres = [...new Set(items.flatMap((d) => d.genres))].slice(0, 8);
  const categories = genres.length ? genres : DEFAULT_CATEGORIES;
  return (
    <>
      <Slider count={featured.length}>
        {featured.map((d, i) => {
          const first = d.episodes?.find(
            (e) => e.access === "free" && Date.parse(e.releaseAt) <= Date.now(),
          );
          const Title = i === 0 ? "h1" : "h2";
          return (
            <article className="slide" key={d._id}>
              <img className="bg" src={d.poster} alt="" />
              <div className="slide-text">
                <small>{d.genres.join(" · ")}</small>
                <Title className="slide-title">{d.title}</Title>
                <p>{d.synopsis}</p>
                <Link
                  className="button pill"
                  href={
                    first
                      ? "/watch/" + first._id + "?series=" + d.slug
                      : "/drama/" + d.slug
                  }
                >
                  {first ? "▶ Watch Now" : "View episodes"}
                </Link>
              </div>
            </article>
          );
        })}
      </Slider>
      <div className="sec">
        <h2>
          <span className="accent">🔥</span> Trending Now
        </h2>
        <Link href="/explore">See All ›</Link>
      </div>
      <Rail items={items} />
      <div className="sec">
        <h2>
          <span className="accent">▦</span> Browse by Category
        </h2>
        <Link href="/explore">See All ›</Link>
      </div>
      <div className="cats">
        {categories.map((name) => (
          <Link
            className="cat"
            key={name}
            href={"/explore?q=" + encodeURIComponent(name)}
          >
            <span className="glyph">{GLYPHS[name.toLowerCase()] ?? "★"}</span>
            {name}
          </Link>
        ))}
      </div>
      {sections.map((section) => (
        <section key={section.id}>
          <div className="sec">
            <h2>{section.title}</h2>
          </div>
          {section.sponsored && <small>Sponsored</small>}
          <Rail items={section.items} />
        </section>
      ))}
      <div className="sec">
        <h2>All series</h2>
      </div>
      <Cards items={items} />
    </>
  );
}