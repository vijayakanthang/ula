"use client";
import { useState, useRef, useEffect } from "react";
import { ArrowLeft, ArrowRight, Columns2, X } from "lucide-react";
import type { Listing } from "@/lib/domain/contracts";
import { coverFor } from "@/lib/shared/cover";
import s from "@/styles/modules/shortlist.module.css";
type Entry = {
  id: string;
  place: string;
  path: string;
  story?: Listing["story"];
  days: number;
  daily?: number;
};
type Candidate = Entry & { story: NonNullable<Listing["story"]> };
function image(entry: Candidate) {
  const src = entry.story.photos[0] || coverFor(entry.place);
  return src.startsWith("/api?") ? src + "&size=thumb" : src;
}
function Detail({
  entry,
  highlight,
}: {
  entry: Candidate;
  highlight: boolean;
}) {
  const [result, setResult] = useState<Listing | null>();
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/discovery?kind=public&id=" + encodeURIComponent(entry.id), {
      signal: c.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!c.signal.aborted)
          setResult(
            data.listings.find((l: Listing) => l.id === entry.id && l.story) ??
              null,
          );
      })
      .catch(() => {
        if (!c.signal.aborted) setResult(null);
      });
    return () => c.abort();
  }, [entry.id]);
  if (!result?.story)
    return (
      <p role="status">
        {result === null ? "Trip unavailable" : "Opening trip…"}
      </p>
    );
  const { story, place } = result;
  const cover = story.photos[0] || coverFor(place);
  const days = story.days || entry.days;
  return (
    <section className={s.detail}>
      <img
        alt=""
        src={cover.startsWith("/api?") ? cover + "&size=card" : cover}
      />
      <strong>{place}</strong>
      <h3>{story.title}</h3>
      <p>
        {days ? days + " days" : "Duration unknown"} ·{" "}
        {story.travellers
          ? story.travellers + " travellers"
          : "Group size unknown"}
      </p>
      <b>
        {days && story.cost != null
          ? "₹" +
            Math.round(story.cost / 100 / days).toLocaleString("en-IN") +
            " / person / day"
          : "Daily cost unavailable"}
      </b>
      <p>
        {story.plan
          .slice(0, 4)
          .map((p) => p.title)
          .join(" → ") || "Route unavailable"}
      </p>
      {highlight && <p>{story.text}</p>}
      <a href={entry.path}>
        View trip <ArrowRight size={16} />
      </a>
    </section>
  );
}
export default function TripShortlist({
  entries,
  directory,
  remember,
}: {
  entries: Entry[];
  directory: boolean;
  remember: () => void;
}) {
  const stories = entries.filter((e): e is Candidate => !!e.story);
  const [selection, select] = useState<string[]>([]);
  const [viewing, show] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<number | null>(null);
  const selected = stories.filter((e) => selection.includes(e.id));
  if (stories.length < (directory ? 2 : 1)) return null;
  const highlights = stories.slice(0, 8);
  const current = Math.min(index, highlights.length - 1);
  function step(delta: number) {
    setIndex((current + delta + highlights.length) % highlights.length);
  }
  return (
    <>
      {directory ? (
        <button
          className={s.compare}
          onClick={() => {
            show(false);
            setChoosing(true);
            dialog.current?.showModal();
          }}
        >
          <Columns2 size={17} />
          Compare trips{selected.length ? " (" + selected.length + ")" : ""}
        </button>
      ) : (
        <nav className={s.strip} aria-label="Destination highlights">
          {highlights.map((e, i) => (
            <button
              key={e.id}
              aria-label={"Preview " + e.story.title}
              onClick={() => {
                setIndex(i);
                show(true);
                dialog.current?.showModal();
              }}
            >
              <img alt="" src={image(e)} loading="lazy" />
              <span>{e.place}</span>
            </button>
          ))}
        </nav>
      )}
      <dialog
        className={s.modal}
        ref={dialog}
        aria-label={directory ? "Compare trips" : "Destination highlights"}
        onClose={() => {
          setChoosing(false);
          show(false);
        }}
      >
        <header>
          <h2>{directory ? "Compare trips" : "Highlights"}</h2>
          <button
            aria-label="Close preview"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </header>
        {directory && choosing && !viewing && (
          <>
            <p>Choose two or three travelogues.</p>
            {stories.map((e) => (
              <label key={e.id} className={s.choice}>
                <input
                  type="checkbox"
                  checked={selected.includes(e)}
                  disabled={selected.length >= 3 && !selected.includes(e)}
                  onChange={(ev) =>
                    select(
                      ev.target.checked
                        ? [...selected.map((t) => t.id), e.id]
                        : selection.filter((id) => id !== e.id),
                    )
                  }
                />
                <img alt="" loading="lazy" src={image(e)} />
                {e.story.title}
              </label>
            ))}
            <button
              className="primary"
              disabled={selected.length < 2}
              onClick={() => {
                show(true);
                dialog.current?.scrollTo(0, 0);
              }}
            >
              Compare selected ({selected.length})
            </button>
          </>
        )}
        {viewing && (
          <div
            onClickCapture={(ev) => {
              if (ev.target instanceof Element && ev.target.closest("a"))
                remember();
            }}
          >
            {directory ? (
              <>
                <button onClick={() => show(false)}>Change selection</button>
                <div className={s.columns}>
                  {selected.map((e) => (
                    <Detail key={e.id} entry={e} highlight={false} />
                  ))}
                </div>
              </>
            ) : (
              <div
                onTouchStart={(e) => {
                  touch.current = e.touches[0].clientX;
                }}
                onTouchEnd={(e) => {
                  if (touch.current == null) return;
                  const dx = e.changedTouches[0].clientX - touch.current;
                  touch.current = null;
                  if (Math.abs(dx) > 70) step(dx < 0 ? 1 : -1);
                }}
              >
                {highlights.length > 1 && (
                  <div className={s.steps}>
                    <button
                      aria-label="Previous highlight"
                      onClick={() => step(-1)}
                    >
                      <ArrowLeft />
                    </button>
                    <span aria-live="polite">
                      {current + 1} / {highlights.length}
                    </span>
                    <button aria-label="Next highlight" onClick={() => step(1)}>
                      <ArrowRight />
                    </button>
                  </div>
                )}
                <Detail
                  key={highlights[current].id}
                  entry={highlights[current]}
                  highlight
                />
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
