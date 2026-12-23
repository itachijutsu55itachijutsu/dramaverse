type Ctx = { params: Promise<{ path: string[] }> };
async function forward(req: Request, { params }: Ctx) {
  const { path } = await params;
  if (!path.length || path.some((s) => !/^[a-zA-Z0-9-]+$/.test(s)))
    return new Response(null, { status: 400 });
  const auth = req.headers.get("authorization");
  if (!auth) return new Response(null, { status: 401 });
  const target =
    (process.env.API_ORIGIN ?? "http://localhost:4000") +
    "/admin/" +
    path.join("/");
  const r = await fetch(target, {
    method: req.method,
    headers: { authorization: auth, "content-type": "application/json" },
    body: req.method === "POST" ? await req.text() : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  return new Response(r.body, {
    status: r.status,
    headers: {
      "cache-control": "no-store",
      "content-type": r.headers.get("content-type") ?? "text/plain",
    },
  });
}
export { forward as GET, forward as POST };
