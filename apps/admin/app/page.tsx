"use client";
import { useState, type FormEvent } from "react";
import { Collections } from "./collections";
import { Bulk } from "./bulk";
import { SeriesRow, type SeriesFull } from "./manage";
import { createUpload } from "@mux/upchunk";
type Series = SeriesFull;
type Episode = {
  _id: string;
  title: string;
  drama: string;
  season: number;
  number: number;
  publication: string;
  processing: string;
};
export default function Studio() {
  const [token, setToken] = useState(""),
    [open, setOpen] = useState(false),
    [series, setSeries] = useState<Series[]>([]),
    [episodes, setEpisodes] = useState<Episode[]>([]);
  const [message, msg] = useState(""),
    [busy, setBusy] = useState(false);
  async function call(path: string, body?: object) {
    const r = await fetch("/backend/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok)
      throw Error(
        "Request failed (" + r.status + "). " + (await r.text()).slice(0, 180),
      );
    return r.status === 204 ? null : r.json();
  }
  async function refresh() {
    const d = await call("library");
    setSeries(d.dramas);
    setEpisodes(d.episodes);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    msg("");
    try {
      await fn();
      await refresh();
      setOpen(true);
      msg("Library updated.");
    } catch (e) {
      msg(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  function form(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
  }
  async function upload(id: string, file: File) {
    const { url } = await call("episodes/" + id + "/upload", {});
    await new Promise<void>((resolve, reject) => {
      const task = createUpload({ endpoint: url, file, chunkSize: 5120 });
      task.on("progress", (e) =>
        msg("Uploading " + Math.round(e.detail) + "%"),
      );
      task.on("error", () =>
        reject(Error("Upload failed. Check provider status before retrying.")),
      );
      task.on("success", () => resolve());
    });
    await call("episodes/" + id + "/sync", {});
  }
  return (
    <>
      <h1>Content studio</h1>
      <p aria-live="polite">{message}</p>
      {!open ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {});
          }}
        >
          <label>
            Operator access token
            <input
              required
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
          <button disabled={busy}>Open studio</button>
        </form>
      ) : (
        <fieldset disabled={busy} style={{ border: 0, padding: 0 }}>
          <button
            onClick={() => {
              setOpen(false);
              setToken("");
              msg("");
            }}
          >
            Sign out
          </button>
          <h2>Create series</h2>
          <form
            onSubmit={(e) => {
              const f = form(e);
              void run(async () => {
                await call("dramas", {
                  ...f,
                  genres: f.genres
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                });
              });
            }}
          >
            {["title", "slug", "synopsis", "poster", "language", "genres"].map(
              (k) => (
                <label key={k}>
                  {k === "poster"
                    ? "Poster HTTPS URL"
                    : k === "genres"
                      ? "Genres (comma separated)"
                      : k}
                  <input
                    name={k}
                    type={k === "poster" ? "url" : "text"}
                    required
                  />
                </label>
              ),
            )}
            <button>Create draft</button>
          </form>
          <h2>Series</h2>
          {series.map((d) => (
            <SeriesRow key={d._id} d={d} call={call} run={run} />
          ))}
          {series.length > 0 && (
            <>
              <h2>Add episode</h2>
              <form
                onSubmit={(e) => {
                  const f = form(e);
                  void run(() =>
                    call("episodes", {
                      ...f,
                      price: Number(f.price),
                      season: Number(f.season),
                      number: Number(f.number),
                      releaseAt: new Date(f.releaseAt).toISOString(),
                    }),
                  );
                }}
              >
                <label>
                  Series
                  <select name="drama">
                    {series.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Title
                  <input name="title" required />
                </label>
                {["season", "number"].map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      name={k}
                      type="number"
                      min={1}
                      defaultValue={1}
                      required
                    />
                  </label>
                ))}
                <label>
                  Episode access
                  <select name="access">
                    <option value="free">Free</option>
                    <option value="coins">Coins</option>
                    <option value="vip">VIP subscription</option>
                  </select>
                </label>
                <label>
                  Coin price for coin episodes
                  <input
                    type="number"
                    name="price"
                    defaultValue={1}
                    min={1}
                    required
                  />
                </label>
                <label>
                  Release time (local)
                  <input type="datetime-local" name="releaseAt" required />
                </label>
                <button>Create episode draft</button>
              </form>
            </>
          )}
          {series.length > 0 && (
            <Bulk
              call={call}
              series={series}
              episodes={episodes}
              refresh={refresh}
            />
          )}
          <Collections call={call} />
          <h2>Episode library</h2>
          <button onClick={() => void run(async () => {})}>
            Refresh status
          </button>
          {episodes.map((ep) => (
            <section key={ep._id} className="episode">
              <strong>
                {series.find((d) => d._id === ep.drama)?.title} · S{ep.season} E
                {ep.number} · {ep.title}
              </strong>
              <p>
                {ep.processing} · {ep.publication}
              </p>
              {["awaiting", "failed"].includes(ep.processing) ? (
                <label>
                  Upload video
                  <input
                    type="file"
                    accept="video/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void run(() => upload(ep._id, f));
                    }}
                  />
                </label>
              ) : (
                <button
                  onClick={() =>
                    void run(() => call("episodes/" + ep._id + "/sync", {}))
                  }
                >
                  Sync status
                </button>
              )}{" "}
              {ep.processing === "ready" && (
                <button
                  onClick={() =>
                    void run(() =>
                      call("episodes/" + ep._id + "/publication", {
                        publish: ep.publication !== "published",
                      }),
                    )
                  }
                >
                  {ep.publication === "published"
                    ? "Unpublish episode"
                    : "Publish episode"}
                </button>
              )}{" "}
              {ep.publication === "published" ? (
                <small>Unpublish before deleting</small>
              ) : (
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this episode and its video permanently?",
                      )
                    )
                      void run(async () => {
                        await call("episodes/" + ep._id + "/delete", {});
                      });
                  }}
                >
                  Delete
                </button>
              )}
            </section>
          ))}
        </fieldset>
      )}
    </>
  );
}
