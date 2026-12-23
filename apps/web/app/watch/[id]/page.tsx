import { catalog, type Drama } from "../../data";
import { Player } from "./player";
import { notFound } from "next/navigation";
export default async function Watch({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ series?: string }>;
}) {
  const { series } = await searchParams;
  if (!series || !/^[a-z0-9-]+$/.test(series)) notFound();
  const d = await catalog<Drama>("/dramas/" + series);
  const { id } = await params;
  const i = d.episodes?.findIndex((e) => e._id === id) ?? -1;
  if (i < 0 || !d.episodes) notFound();
  return (
    <Player
      key={id}
      episode={d.episodes[i]}
      slug={series}
      drama={d}
      previous={d.episodes[i - 1]?._id}
      next={d.episodes[i + 1]?._id}
    />
  );
}