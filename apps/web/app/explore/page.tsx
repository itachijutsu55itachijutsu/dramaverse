import Link from "next/link";
import { catalog, type Drama } from "../data";
import { Cards } from "../cards";
export default async function Explore({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; p?: string }>;
}) {
  const { q = "", p } = await searchParams;
  const page = Math.max(1, Math.min(5000, parseInt(p ?? "1") || 1));
  const items = await catalog<Drama[]>(
    "/dramas?q=" + encodeURIComponent(q.slice(0, 120)) + "&page=" + page,
  );
  const link = (n: number) => "?q=" + encodeURIComponent(q) + "&p=" + n;
  return (
    <>
      <h1>Explore</h1>
      <form>
        <label>
          Search titles, genres and people
          <input name="q" defaultValue={q} maxLength={120} />
        </label>
        <button>Search</button>
      </form>
      <h2>{q ? "Search results" : "All series"}</h2>
      <Cards items={items} />
      {!items.length && <p>No matching series.</p>}
      <div className="line">
        {page > 1 && <Link href={link(page - 1)}>Previous page</Link>}
        {items.length === 24 && <Link href={link(page + 1)}>Next page</Link>}
      </div>
    </>
  );
}
