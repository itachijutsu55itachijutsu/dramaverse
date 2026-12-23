"use client";
import { useEffect, useState } from "react";
type Row = {
  _id: string;
  title: string;
  position: number;
  enabled: boolean;
  slugs: string[];
  languages: string[];
  startsAt: string | null;
  endsAt: string | null;
  sponsored: boolean;
};
type Props = { call: (path: string, body?: object) => Promise<any> };
export function Collections({ call }: Props) {
  const [rows, setRows] = useState<Row[]>([]),
    [selected, select] = useState(""),
    [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const row = rows.find((r) => r._id === selected);
  const load = async () => setRows(await call("collections"));
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  const local = (v?: string | null) =>
    v
      ? new Date(Date.parse(v) - new Date(v).getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : "";
  return (
    <section>
      <h2>Homepage collections</h2>
      <label>
        Edit collection
        <select value={selected} onChange={(e) => select(e.target.value)}>
          <option value="">New collection</option>
          {rows.map((r) => (
            <option key={r._id} value={r._id}>
              {r.position} · {r.title}
            </option>
          ))}
        </select>
      </label>
      <form
        key={selected}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const str = (k: string) => String(f.get(k) ?? "").trim();
          const list = (k: string) =>
            str(k)
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean);
          setSaving(true);
          setError("");
          try {
            const saved = await call(
              "collections" + (selected ? "/" + selected : ""),
              {
                title: str("title"),
                position: Number(str("position")),
                slugs: list("slugs"),
                languages: list("languages"),
                startsAt: str("from")
                  ? new Date(str("from")).toISOString()
                  : null,
                endsAt: str("to") ? new Date(str("to")).toISOString() : null,
                enabled: f.has("enabled"),
                sponsored: f.has("sponsored"),
              },
            );
            await load();
            select(saved._id);
            setError("Saved.");
          } catch (e) {
            setError(e instanceof Error ? e.message : "Save failed");
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Title
          <input name="title" required defaultValue={row?.title} />
        </label>
        <label>
          Display order
          <input
            type="number"
            name="position"
            min={0}
            max={10000}
            required
            defaultValue={row?.position ?? 10}
          />
        </label>
        <label>
          Series slugs in display order, comma separated
          <input name="slugs" required defaultValue={row?.slugs.join(", ")} />
        </label>
        <label>
          Interface languages, comma separated (blank for all)
          <input name="languages" defaultValue={row?.languages.join(", ")} />
        </label>
        <label>
          Start (local time)
          <input
            type="datetime-local"
            name="from"
            defaultValue={local(row?.startsAt)}
          />
        </label>
        <label>
          End (local time)
          <input
            type="datetime-local"
            name="to"
            defaultValue={local(row?.endsAt)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={row?.enabled ?? true}
          />
          Visible
        </label>
        <label>
          <input
            type="checkbox"
            name="sponsored"
            defaultChecked={row?.sponsored}
          />
          Sponsored
        </label>
        <button disabled={saving}>Save collection</button>
      </form>
      <p role="status">{error}</p>
    </section>
  );
}
