"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import s from "@/styles/modules/replay.module.css";

export default function Replay({
  photos,
  start,
  place,
  close,
}: {
  photos: { src: string; day?: number; title?: string }[];
  start: number;
  place: string;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState("");
  const [broken, setBroken] = useState("");
  const photo = photos[index];
  const src = photo?.src;
  const end = index >= photos.length;
  function move(by: number) {
    setPlaying(false);
    setIndex((i) => Math.max(0, Math.min(i + by, photos.length)));
  }
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const hide = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  useEffect(() => {
    if (!playing || !src || (ready !== src && broken !== src)) return;
    const timer = setTimeout(() => setIndex((i) => i + 1), 4000);
    return () => clearTimeout(timer);
  }, [index, src, ready, broken, playing]);
  return (
    <dialog
      className={s.viewer}
      ref={dialog}
      onClose={close}
      aria-label="Trip replay"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
    >
      <div className={s.bar}>
        <strong>{place}</strong>
        <button
          aria-label="Close replay"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
      </div>
      <div
        className={s.frame}
        onTouchStart={(e) => {
          const t = e.touches[0];
          swipe.current =
            e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0],
            start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const dx = t.clientX - start.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - start.y))
            move(dx < 0 ? 1 : -1);
        }}
      >
        {end ? (
          <section className={s.postcard}>
            <small>Greetings from</small>
            <h2>{place}</h2>
            <p>
              {photos.length} {photos.length === 1 ? "memory" : "memories"}
            </p>
          </section>
        ) : broken === src ? (
          <span>Photo unavailable</span>
        ) : (
          <img
            key={src}
            src={src}
            alt={photo.title || place + " photo " + (index + 1)}
            onLoad={() => setReady(src)}
            onError={() => setBroken(src)}
          />
        )}
      </div>
      <div className={s.caption} aria-live={playing ? "off" : "polite"}>
        {end
          ? "End of replay"
          : [
              photo.day ? "Day " + photo.day : null,
              photo.title,
              index + 1 + " / " + photos.length,
            ]
              .filter(Boolean)
              .join(" · ")}
      </div>
      <div className={s.controls}>
        <button
          aria-label="Previous slide"
          disabled={!index}
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          onClick={() => {
            if (end) {
              setIndex(0);
              setPlaying(true);
            } else setPlaying(!playing);
          }}
        >
          {playing && !end ? (
            <>
              <Pause />
              Pause
            </>
          ) : (
            <>
              <Play />
              {end ? "Replay" : "Play"}
            </>
          )}
        </button>
        <button aria-label="Next slide" disabled={end} onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
    </dialog>
  );
}
