export type Episode = {
  _id: string;
  title: string;
  number: number;
  season: number;
  duration: number;
  access: string;
  price: number;
  releaseAt: string;
};
export type Drama = {
  _id: string;
  slug: string;
  title: string;
  poster: string;
  synopsis: string;
  genres: string[];
  language: string;
  cast: string[];
  director?: string;
  episodes?: Episode[];
};
export const origin = process.env.API_ORIGIN ?? "http://localhost:4000";
export async function catalog<T>(path: string): Promise<T> {
  const response = await fetch(origin + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Catalog unavailable");
  return response.json();
}
