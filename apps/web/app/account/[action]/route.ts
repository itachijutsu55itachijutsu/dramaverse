import { cookies } from "next/headers";
import { origin } from "../../data";
async function handle(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  const publicOrigin = new URL(process.env.WEB_ORIGIN ?? req.url);
  if (
    req.method === "POST" &&
    req.headers.get("origin") !== publicOrigin.origin
  )
    return new Response(null, { status: 403 });
  const jar = await cookies();
  const secret = jar.get("dv_guest")?.value;
  const identityHeaders = secret
    ? { authorization: "Bearer " + secret }
    : undefined;
  if (action === "identity" && req.method === "GET") {
    const r = await fetch(origin + "/identity", {
      headers: identityHeaders,
      cache: "no-store",
    });
    return Response.json(await r.json(), {
      status: r.status,
      headers: { "cache-control": "no-store" },
    });
  }
  if (
    req.method === "POST" &&
    ["request", "verify", "logout"].includes(action)
  ) {
    if (!secret) return new Response(null, { status: 401 });
    const r = await fetch(origin + "/identity/" + action, {
      method: "POST",
      headers: {
        authorization: "Bearer " + secret,
        "content-type": "application/json",
      },
      body: await req.text(),
      cache: "no-store",
    });
    if (!r.ok) return new Response(null, { status: r.status });
    if (action === "verify") {
      const data = await r.json();
      jar.set("dv_guest", data.secret, {
        httpOnly: true,
        sameSite: "strict",
        secure: publicOrigin.protocol === "https:",
        path: "/",
        maxAge: 30 * 86400,
      });
    }
    if (action === "logout") jar.delete("dv_guest");
    return new Response(null, { status: 204 });
  }
  if (action === "start" && req.method === "POST") {
    if (secret) {
      const identity = await fetch(origin + "/identity", {
        headers: identityHeaders,
        cache: "no-store",
      });
      if (!identity.ok) return new Response(null, { status: 503 });
      if ((await identity.json()).active)
        return new Response(null, { status: 204 });
    }
    const r = await fetch(origin + "/guest", {
      method: "POST",
      cache: "no-store",
    });
    if (!r.ok) return new Response(null, { status: r.status });
    const data = await r.json();
    jar.set("dv_guest", data.secret, {
      httpOnly: true,
      sameSite: "strict",
      secure: publicOrigin.protocol === "https:",
      path: "/",
      maxAge: 365 * 86400,
    });
    return new Response(null, { status: 204 });
  }
  if (!secret) return new Response(null, { status: 401 });
  let path = "";
  if (action === "balance" && req.method === "GET") path = "/wallet";
  else if (action === "check-in" && req.method === "POST")
    path = "/wallet/check-in";
  else if (action === "unlock" && req.method === "POST") {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!/^[a-f0-9]{24}$/.test(id)) return new Response(null, { status: 400 });
    path = "/episodes/" + id + "/unlock";
  } else return new Response(null, { status: 404 });
  const r = await fetch(origin + path, {
    method: req.method,
    headers: { authorization: "Bearer " + secret },
    cache: "no-store",
  });
  return new Response(r.body, {
    status: r.status,
    headers: {
      "cache-control": "no-store",
      "content-type": r.headers.get("content-type") ?? "text/plain",
    },
  });
}
export { handle as GET, handle as POST };
