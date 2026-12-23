import { cookies } from "next/headers";
import { origin } from "../../data";
export async function POST(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return new Response(null, { status: 400 });
  const secret = (await cookies()).get("dv_guest")?.value;
  const r = await fetch(origin + "/episodes/" + id + "/play", {
    method: "POST",
    headers: secret ? { authorization: "Bearer " + secret } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  return new Response(r.body, {
    status: r.status,
    headers: {
      "content-type": r.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
    },
  });
}
