"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Drama, Episode } from "../../data";

type Panel = null | "speed" | "quality" | "episodes" | "audio" | "subs";
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const read = (key: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
};
const clock = (t: number) => {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60),
    s = Math.floor(t % 60);
  return m + ":" + String(s).padStart(2, "0");
};

export function Player({
  episode,
  slug,
  drama,
  next,
  previous,
}: {
  episode: Episode;
  slug: string;
  drama: Drama;
  next?: string;
  previous?: string;
}) {
  const root = useRef<HTMLDivElement>(null),
    video = useRef<HTMLVideoElement>(null),
    touch = useRef(0),
    hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    engine = useRef<import("hls.js").default | null>(null),
    router = useRouter();
  const [error, setError] = useState(""),
    [attempt, retry] = useState(0),
    [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [length, setLength] = useState(0),
    [speed, setSpeed] = useState(1),
    [levels, setLevels] = useState<number[]>([]),
    [level, setLevel] = useState(-1),
    [audio, setAudio] = useState<string[]>([]),
    [audioIdx, setAudioIdx] = useState(0),
    [subs, setSubs] = useState<string[]>([]),
    [subIdx, setSubIdx] = useState(-1),
    [panel, setPanel] = useState<Panel>(null),
    [chrome, setChrome] = useState(true),
    [liked, setLiked] = useState(false),
    [saved, setSaved] = useState(false),
    [full, setFull] = useState(false),
    [canFull, setCanFull] = useState(false),
    [muted, setMuted] = useState(false),
    [toast, setToast] = useState("");
  const episodes = drama.episodes ?? [];

  const say = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }, []);
  const wake = useCallback(() => {
    setChrome(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setChrome(false), 3500);
  }, []);
  const go = (id?: string) => {
    if (id) router.replace("/watch/" + id + "?series=" + slug);
  };
  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }, []);

  async function unlock() {
    try {
      const start = await fetch("/account/start", { method: "POST" });
      if (!start.ok) throw Error("Guest wallet unavailable.");
      const r = await fetch("/account/unlock?id=" + episode._id, {
        method: "POST",
      });
      if (!r.ok)
        throw Error(
          r.status === 402
            ? "Insufficient coins. Open Profile to view your wallet."
            : "This episode cannot be unlocked.",
        );
      retry(attempt + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    setLiked(read("dv.likes").includes(episode._id));
    setSaved(
      read("dv.list").some((d) => (d as unknown as Drama).slug === drama.slug),
    );
    setSpeed(Number(localStorage.getItem("dv.speed")) || 1);
    setCanFull(!!document.fullscreenEnabled);
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, [episode._id, drama.slug]);

  useEffect(() => {
    const v = video.current!,
      controller = new AbortController();
    let hls: import("hls.js").default | undefined,
      alive = true;
    setError("");
    setLevels([]);
    setLevel(-1);
    setAudio([]);
    setSubs([]);
    setSubIdx(-1);
    async function start() {
      const r = await fetch("/play/" + episode._id, {
        method: "POST",
        signal: controller.signal,
      });
      if (!r.ok)
        throw Error(
          r.status === 403
            ? "Access is restricted for this episode."
            : r.status === 404
              ? "This episode is unavailable."
              : "Could not connect to the streaming service.",
        );
      const { url } = await r.json();
      if (!alive) return;
      const safari = navigator.vendor.startsWith("Apple");
      if (safari && v.canPlayType("application/vnd.apple.mpegurl")) v.src = url;
      else {
        const { default: Hls } = await import("hls.js");
        if (!alive) return;
        if (!Hls.isSupported())
          throw Error("This browser cannot play HLS video.");
        hls = new Hls({ maxBufferLength: 18, maxMaxBufferLength: 32 });
        engine.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (alive && hls) setLevels(hls.levels.map((l) => l.height));
        });
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          if (alive && hls)
            setAudio(
              hls.audioTracks.map((t, i) => t.name || t.lang || "Track " + (i + 1)),
            );
        });
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
          if (alive && hls)
            setSubs(
              hls.subtitleTracks.map((t, i) => t.name || t.lang || "Track " + (i + 1)),
            );
        });
        hls.on(Hls.Events.ERROR, (_, e) => {
          if (e.fatal) setError("Playback interrupted. Retry to reconnect.");
        });
        hls.loadSource(url);
        hls.attachMedia(v);
      }
    }
    start().catch((e) => {
      if (alive) setError(e.message);
    });
    const position = "dv.position." + episode._id;
    function restore() {
      const p = Number(localStorage.getItem(position));
      if (p > 0 && p < v.duration - 2) v.currentTime = p;
      v.playbackRate = Number(localStorage.getItem("dv.speed")) || 1;
      setLength(v.duration);
      // Start straight away. If the browser blocks sound, start muted instead.
      v.play().catch(() => {
        v.muted = true;
        void v.play().catch(() => {});
      });
    }
    function persist() {
      if (Number.isFinite(v.currentTime) && v.currentTime > 0)
        localStorage.setItem(position, String(v.ended ? 0 : v.currentTime));
    }
    function visibility() {
      if (document.hidden) {
        persist();
        v.pause();
      }
    }
    const onPlay = () => {
        setPlaying(true);
        wake();
      },
      onPause = () => {
        setPlaying(false);
        setChrome(true);
        clearTimeout(hideTimer.current);
        persist();
      },
      onTime = () => setTime(v.currentTime),
      onMeta = () => setLength(v.duration),
      onVolume = () => setMuted(v.muted);
    v.addEventListener("loadedmetadata", restore);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("durationchange", onMeta);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("volumechange", onVolume);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", persist);
    return () => {
      alive = false;
      controller.abort();
      persist();
      engine.current = null;
      hls?.destroy();
      clearTimeout(hideTimer.current);
      v.removeEventListener("loadedmetadata", restore);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("durationchange", onMeta);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("volumechange", onVolume);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", persist);
      v.removeAttribute("src");
      v.load();
    };
  }, [episode._id, attempt, wake]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      const v = video.current;
      if (!v || (e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === " " || e.key === "k") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowRight") v.currentTime += 5;
      else if (e.key === "ArrowLeft") v.currentTime -= 5;
      else if (e.key === "Escape") setPanel(null);
      wake();
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [toggle, wake]);

  function like() {
    const all = read("dv.likes").filter((id) => id !== episode._id);
    localStorage.setItem(
      "dv.likes",
      JSON.stringify(liked ? all : [episode._id, ...all]),
    );
    setLiked(!liked);
  }
  function save() {
    const rest = read("dv.list").filter(
      (d) => (d as unknown as Drama).slug !== drama.slug,
    );
    localStorage.setItem(
      "dv.list",
      JSON.stringify(saved ? rest : [drama, ...rest]),
    );
    setSaved(!saved);
    say(saved ? "Removed from My List" : "Added to My List");
  }
  async function share() {
    const url = location.origin + "/drama/" + slug;
    try {
      if (navigator.share) await navigator.share({ title: drama.title, url });
      else {
        await navigator.clipboard.writeText(url);
        say("Link copied");
      }
    } catch {
      /* share dismissed */
    }
  }
  function pickSpeed(s: number) {
    setSpeed(s);
    localStorage.setItem("dv.speed", String(s));
    if (video.current) video.current.playbackRate = s;
    setPanel(null);
  }
  function pickLevel(i: number) {
    if (engine.current) engine.current.currentLevel = i;
    setLevel(i);
    setPanel(null);
  }
  function pickAudio(i: number) {
    if (engine.current) engine.current.audioTrack = i;
    setAudioIdx(i);
    setPanel(null);
  }
  function pickSub(i: number) {
    if (engine.current) engine.current.subtitleTrack = i;
    setSubIdx(i);
    setPanel(null);
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => {});
  }
  const open = (p: Panel) => setPanel(panel === p ? null : p);
  const shown = chrome || !playing || panel !== null || !!error;

  return (
    <div
      ref={root}
      className={"pl" + (shown ? " show" : "")}
      onMouseMove={wake}
      onTouchStart={(e) => {
        const busy = (e.target as HTMLElement).closest(
          ".pl-sheet,.pl-seek,.pl-bar,.pl-rail,.pl-top",
        );
        touch.current = busy ? Number.NaN : e.touches[0].clientY;
        wake();
      }}
      onTouchEnd={(e) => {
        if (Number.isNaN(touch.current)) return;
        const delta = e.changedTouches[0].clientY - touch.current;
        if (Math.abs(delta) > 85) go(delta < 0 ? next : previous);
      }}
    >
      <video
        ref={video}
        playsInline
        hidden={!!error}
        onError={() => {
          if (video.current?.error)
            setError("Video unavailable. Retry playback.");
        }}
        onEnded={() => go(next)}
      />
      {!error && (
        <button
          type="button"
          className="pl-stage"
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => {
            if (panel) setPanel(null);
            else {
              toggle();
              wake();
            }
          }}
        >
          {!playing && <span className="pl-big">▶</span>}
        </button>
      )}

      <div className="pl-top">
        <Link href={"/drama/" + slug} aria-label="Back to episodes">
          ←
        </Link>
        <div className="pl-title">
          <strong>{drama.title}</strong>
          <small>
            Episode {episode.number}
            {episode.title ? " · " + episode.title : ""}
          </small>
        </div>
        <button type="button" aria-label="Share" onClick={() => void share()}>
          ⤴
        </button>
      </div>

      {muted && playing && !error && (
        <button
          type="button"
          className="pl-unmute"
          onClick={() => {
            if (video.current) video.current.muted = false;
          }}
        >
          🔇 Tap to unmute
        </button>
      )}
      {error && (
        <div role="alert" className="pl-error">
          <p>{error}</p>
          {episode.access === "coins" && (
            <button type="button" onClick={() => void unlock()}>
              Unlock for {episode.price} coins
            </button>
          )}{" "}
          <button type="button" onClick={() => retry(attempt + 1)}>
            Retry
          </button>
        </div>
      )}

      <div className="pl-rail">
        <button
          type="button"
          aria-pressed={liked}
          className={liked ? "on" : ""}
          onClick={like}
        >
          <span>{liked ? "♥" : "♡"}</span>Like
        </button>
        <button
          type="button"
          aria-pressed={saved}
          className={saved ? "on" : ""}
          onClick={save}
        >
          <span>{saved ? "★" : "☆"}</span>Save
        </button>
        <button type="button" onClick={() => open("episodes")}>
          <span>☰</span>List
        </button>
        {audio.length > 1 && (
          <button type="button" onClick={() => open("audio")}>
            <span>♪</span>Audio
          </button>
        )}
        {subs.length > 0 && (
          <button type="button" onClick={() => open("subs")}>
            <span>CC</span>Subtitles
          </button>
        )}
      </div>

      <div className="pl-bottom">
        <div className="pl-seek">
          <span>{clock(time)}</span>
          <input
            type="range"
            aria-label="Seek"
            min={0}
            max={Number.isFinite(length) && length > 0 ? length : 0}
            step={0.1}
            value={Math.min(time, length || 0)}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (video.current) video.current.currentTime = t;
              setTime(t);
            }}
          />
          <span>{clock(length)}</span>
        </div>
        <div className="pl-bar">
          <button
            type="button"
            disabled={!previous}
            aria-label="Previous episode"
            onClick={() => go(previous)}
          >
            ⏮
          </button>
          <button type="button" className="pill" onClick={() => open("speed")}>
            {speed}x
          </button>
          {levels.length > 1 && (
            <button
              type="button"
              className="pill"
              onClick={() => open("quality")}
            >
              {level < 0 ? "Auto" : levels[level] + "p"}
            </button>
          )}
          {canFull && (
            <button
              type="button"
              className="pill"
              aria-label="Fullscreen"
              onClick={fullscreen}
            >
              {full ? "⤡" : "⛶"}
            </button>
          )}
          <button
            type="button"
            disabled={!next}
            aria-label="Next episode"
            onClick={() => go(next)}
          >
            ⏭
          </button>
        </div>
      </div>

      {panel && (
        <div className="pl-sheet" role="dialog" aria-label={panel}>
          {panel === "speed" && (
            <>
              <h3>Playback speed</h3>
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={s === speed ? "on" : ""}
                  onClick={() => pickSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </>
          )}
          {panel === "quality" && (
            <>
              <h3>Quality</h3>
              <button
                type="button"
                className={level < 0 ? "on" : ""}
                onClick={() => pickLevel(-1)}
              >
                Auto
              </button>
              {levels.map((h, i) => (
                <button
                  key={i}
                  type="button"
                  className={level === i ? "on" : ""}
                  onClick={() => pickLevel(i)}
                >
                  {h}p
                </button>
              ))}
            </>
          )}
          {panel === "audio" && (
            <>
              <h3>Audio</h3>
              {audio.map((name, i) => (
                <button
                  key={i}
                  type="button"
                  className={audioIdx === i ? "on" : ""}
                  onClick={() => pickAudio(i)}
                >
                  {name}
                </button>
              ))}
            </>
          )}
          {panel === "subs" && (
            <>
              <h3>Subtitles</h3>
              <button
                type="button"
                className={subIdx < 0 ? "on" : ""}
                onClick={() => pickSub(-1)}
              >
                Off
              </button>
              {subs.map((name, i) => (
                <button
                  key={i}
                  type="button"
                  className={subIdx === i ? "on" : ""}
                  onClick={() => pickSub(i)}
                >
                  {name}
                </button>
              ))}
            </>
          )}
          {panel === "episodes" && (
            <>
              <h3>{drama.title}</h3>
              <div className="pl-eps">
                {episodes.map((e) => (
                  <Link
                    key={e._id}
                    href={"/watch/" + e._id + "?series=" + slug}
                    replace
                    className={e._id === episode._id ? "on" : ""}
                    onClick={() => setPanel(null)}
                  >
                    {e.number}
                    {e.access !== "free" && (
                      <i aria-label="Locked">🔒</i>
                    )}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {toast && (
        <div className="pl-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}