"use client";
import { useState, type FormEvent } from "react";

export type SeriesFull = {
  _id: string;
  title: string;
  published: boolean;
  slug?: string;
  poster?: string;
  synopsis?: string;
  genres?: string[];
  language?: string;
  featured?: boolean;
};
type Call = (path: string, body?: object) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Run = (fn: () => Promise<void>) => Promise<void>;

export function SeriesRow({
  d,
  call,
  run,
}: {
  d: SeriesFull;
  call: Call;
  run: Run;
}) {
  const [edit, setEdit] = useState(false);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    void run(async () => {
      await call("dramas/" + d._id + "/update", {
        title: text("title"),
        poster: text("poster"),
        synopsis: text("synopsis"),
        language: text("language"),
        genres: text("genres")
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean),
        featured: f.get("featured") === "on",
      });
      setEdit(false);
    });
  }
  return (
    <div className="episode">
      {d.poster && (
        <img
          src={d.poster}
          alt=""
          width={48}
          style={{ borderRadius: 6, verticalAlign: "middle", marginRight: 10 }}
        />
      )}
      <strong>{d.title}</strong>
      {d.slug && <small> /{d.slug}</small>}
      {d.featured && <small> ★ featured</small>}　
      <button
        type="button"
        onClick={() =>
          void run(async () => {
            await call("dramas/" + d._id + "/publication", {
              publish: !d.published,
            });
          })
        }
      >
        {d.published ? "Unpublish" : "Publish"}
      </button>{" "}
      <button type="button" onClick={() => setEdit(!edit)}>
        {edit ? "Close" : "Edit"}
      </button>{" "}
      <button
        type="button"
        onClick={() => {
          if (
            confirm(
              "Delete the series “" +
                d.title +
                "”? This only works when it has no episodes left.",
            )
          )
            void run(async () => {
              await call("dramas/" + d._id + "/delete", {});
            });
        }}
      >
        Delete
      </button>
      {edit && (
        <form onSubmit={save} className="stack">
          <label>
            Title
            <input name="title" defaultValue={d.title} required />
          </label>
          <label>
            Poster (thumbnail) HTTPS URL
            <input
              name="poster"
              type="url"
              defaultValue={d.poster}
              required
            />
          </label>
          <label>
            Synopsis
            <input name="synopsis" defaultValue={d.synopsis} required />
          </label>
          <label>
            Language
            <input name="language" defaultValue={d.language} required />
          </label>
          <label>
            Genres (comma separated)
            <input name="genres" defaultValue={d.genres?.join(", ")} />
          </label>
          <label>
            <input
              name="featured"
              type="checkbox"
              defaultChecked={d.featured}
            />{" "}
            Featured (shown first on the home banner)
          </label>
          <button>Save changes</button>
        </form>
      )}
    </div>
  );
}
