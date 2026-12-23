import Link from "next/link";
import { notFound } from "next/navigation";
import { origin, type Drama } from "../../data";
import { Save } from "../../saved";
async function detail(slug: string): Promise<Drama> {
  const r = await fetch(origin + "/dramas/" + encodeURIComponent(slug), {
    cache: "no-store",
  });
  if (r.status === 404) notFound();
  if (!r.ok) throw Error("Catalog unavailable");
  return r.json();
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const d = await detail((await params).slug);
  return {
    title: d.title,
    description: d.synopsis,
    openGraph: { images: [d.poster] },
  };
}
export default async function Series({ params }: Props) {
  const d = await detail((await params).slug);
  return (
    <>
      <div className="hero">
        <div>
          <small>
            {d.genres.join(" · ")} · {d.language}
          </small>
          <h1>{d.title}</h1>
          <p>{d.synopsis}</p>
          <Save drama={d} />
        </div>
        <img src={d.poster} alt="" />
      </div>
      <h2>Episodes</h2>
      {d.episodes?.length ? (
        d.episodes.map((e) => (
          <Link
            className="episode"
            key={e._id}
            href={"/watch/" + e._id + "?series=" + d.slug}
          >
            S{e.season} · E{e.number}　{e.title}　
            <small>
              {Date.parse(e.releaseAt) > Date.now() ? "Upcoming" : e.access}
            </small>
          </Link>
        ))
      ) : (
        <p>No episodes published yet.</p>
      )}
    </>
  );
}
