"use client";
import { useRef, useState } from "react";
import { createUpload } from "@mux/upchunk";

type Series = { _id: string; title: string; published: boolean };
type Episode = {
  _id: string;
  drama: string;
  season: number;
  number: number;
  publication: string;
  processing: string;
};
type Call = (path: string, body?: object) => Promise<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function Bulk({
  call,
  series,
  episodes,
  refresh,
}: {
  call: Call;
  series: Series[];
  episodes: Episode[];
  refresh: () => Promise<void>;
}) {
  const [drama, setDrama] = useState(series[0]?._id ?? ""),
    [season, setSeason] = useState(1),
    [start, setStart] = useState(1),
    [free, setFree] = useState(8),
    [paid, setPaid] = useState<"coins" | "vip">("coins"),
    [price, setPrice] = useState(5),
    [files, setFiles] = useState<File[]>([]),
    [running, setRunning] = useState(false),
    [status, setStatus] = useState(""),
    [done, setDone] = useState(0),
    [log, setLog] = useState<string[]>([]);
  const stop = useRef(false),
    task = useRef<{ abort: () => void } | null>(null);

  const access = (n: number) => (n - start < free ? "free" : paid);
  const series1 = series.find((d) => d._id === drama);

  function pick(list: FileList | null) {
    const picked = [...(list ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    setFiles(picked);
    setLog([]);
    setDone(0);
  }

  async function sendVideo(id: string, file: File, label: string) {
    const { url } = await call("episodes/" + id + "/upload", {});
    await new Promise<void>((resolve, reject) => {
      const t = createUpload({ endpoint: url, file, chunkSize: 5120 });
      task.current = t;
      t.on("progress", (e) => setStatus(label + " · uploading " + Math.round(e.detail) + "%"));
      t.on("error", () => reject(Error("upload failed")));
      t.on("success", () => resolve());
    });
    await call("episodes/" + id + "/sync", {});
  }

  async function createAndUpload() {
    if (!drama || !files.length) return;
    setRunning(true);
    stop.current = false;
    setLog([]);
    setDone(0);
    const notes: string[] = [];
    try {
      const lib = await call("library");
      const known: Episode[] = lib.episodes;
      for (let i = 0; i < files.length; i++) {
        if (stop.current) {
          notes.push("Stopped. Run again to continue; finished episodes are skipped.");
          break;
        }
        const number = start + i,
          label = "Episode " + number + " (" + (i + 1) + " of " + files.length + ")";
        try {
          setStatus(label + " · creating");
          let ep = known.find(
            (e) => e.drama === drama && e.season === season && e.number === number,
          );
          if (ep && !["awaiting", "failed"].includes(ep.processing)) {
            notes.push("Episode " + number + ": already uploaded, skipped.");
            setDone(i + 1);
            continue;
          }
          if (!ep) {
            ep = await call("episodes", {
              drama,
              title: "Episode " + number,
              season,
              number,
              access: access(number),
              price: Math.max(1, Math.round(price)),
              releaseAt: new Date(Date.now() - 60000).toISOString(),
            });
          }
          await sendVideo(ep!._id, files[i], label);
          notes.push("Episode " + number + ": uploaded.");
        } catch (e) {
          notes.push(
            "Episode " + number + ": FAILED (" + (e instanceof Error ? e.message : "error") + "). Run again to retry it.",
          );
        }
        setDone(i + 1);
        setLog([...notes]);
      }
    } catch (e) {
      notes.push(e instanceof Error ? e.message : "Request failed");
    }
    setLog(notes);
    setStatus("Finished. Wait a few minutes, then press “Check processing”.");
    setRunning(false);
    task.current = null;
    await refresh().catch(() => {});
  }

  const mine = episodes.filter((e) => e.drama === drama && e.season === season);
  const pending = mine.filter((e) =>
    ["uploading", "processing", "allocating"].includes(e.processing),
  );
  const ready = mine.filter(
    (e) => e.processing === "ready" && e.publication !== "published",
  );

  async function bulkAction(
    list: Episode[],
    each: (e: Episode) => Promise<unknown>,
    text: string,
  ) {
    setRunning(true);
    setLog([]);
    try {
      for (let i = 0; i < list.length; i++) {
        setStatus(text + " " + (i + 1) + " of " + list.length);
        await each(list[i]).catch(() => {});
      }
      await refresh();
      setStatus("Done.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Request failed");
    }
    setRunning(false);
  }

  return (
    <section>
      <h2>Bulk add episodes</h2>
      <p>
        Pick all your video files at once. They are sorted by file name
        (ep01, ep02, …), turned into numbered episodes and uploaded one after
        another. Keep this page open and the computer awake.
      </p>
      <div className="stack">
        <label>
          Series
          <select
            value={drama}
            disabled={running}
            onChange={(e) => setDrama(e.target.value)}
          >
            {series.map((d) => (
              <option key={d._id} value={d._id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Season
          <input
            type="number"
            min={1}
            value={season}
            disabled={running}
            onChange={(e) => setSeason(Math.max(1, Number(e.target.value)))}
          />
        </label>
        <label>
          First episode number
          <input
            type="number"
            min={1}
            value={start}
            disabled={running}
            onChange={(e) => setStart(Math.max(1, Number(e.target.value)))}
          />
        </label>
        <label>
          How many episodes are free (from the start)
          <input
            type="number"
            min={0}
            value={free}
            disabled={running}
            onChange={(e) => setFree(Math.max(0, Number(e.target.value)))}
          />
        </label>
        <label>
          The rest are
          <select
            value={paid}
            disabled={running}
            onChange={(e) => setPaid(e.target.value as "coins" | "vip")}
          >
            <option value="coins">Unlocked with coins</option>
            <option value="vip">VIP subscription only</option>
          </select>
        </label>
        {paid === "coins" && (
          <label>
            Coins per locked episode
            <input
              type="number"
              min={1}
              value={price}
              disabled={running}
              onChange={(e) => setPrice(Math.max(1, Number(e.target.value)))}
            />
          </label>
        )}
        <label>
          Video files (select many)
          <input
            type="file"
            accept="video/*"
            multiple
            disabled={running}
            onChange={(e) => pick(e.target.files)}
          />
        </label>
      </div>

      {files.length > 0 && (
        <>
          <p>
            <strong>{files.length} files</strong> will become episodes{" "}
            {start}–{start + files.length - 1} of “{series1?.title}”, season{" "}
            {season}.
          </p>
          <div style={{ maxHeight: 220, overflow: "auto" }}>
            {files.map((f, i) => (
              <div className="episode" key={f.name + i}>
                Episode {start + i} · {access(start + i)} ·{" "}
                <small>
                  {f.name} ({Math.round(f.size / 1048576)} MB)
                </small>
              </div>
            ))}
          </div>
        </>
      )}

      <p>
        <button
          type="button"
          disabled={running || !files.length}
          onClick={() => void createAndUpload()}
        >
          Create and upload all
        </button>{" "}
        {running && (
          <button
            type="button"
            onClick={() => {
              stop.current = true;
              task.current?.abort();
            }}
          >
            Stop
          </button>
        )}
      </p>
      {(running || done > 0) && files.length > 0 && (
        <progress value={done} max={files.length} style={{ width: "100%" }} />
      )}
      <p aria-live="polite">{status}</p>
      {log.map((l, i) => (
        <small key={i} style={{ display: "block" }}>
          {l}
        </small>
      ))}

      <h3>After uploading</h3>
      <p>
        Season {season} of this series: {pending.length} still processing,{" "}
        {ready.length} ready to publish.
      </p>
      <button
        type="button"
        disabled={running || !pending.length}
        onClick={() =>
          void bulkAction(
            pending,
            (e) => call("episodes/" + e._id + "/sync", {}),
            "Checking",
          )
        }
      >
        Check processing ({pending.length})
      </button>{" "}
      <button
        type="button"
        disabled={running || !ready.length}
        onClick={() =>
          void bulkAction(
            ready,
            (e) => call("episodes/" + e._id + "/publication", { publish: true }),
            "Publishing",
          )
        }
      >
        Publish all ready ({ready.length})
      </button>
      <p>
        <small>
          Then publish the series itself from the Series list above, if you
          haven’t already.
        </small>
      </p>
    </section>
  );
}