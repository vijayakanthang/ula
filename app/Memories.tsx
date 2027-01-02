"use client";

import dynamic from "next/dynamic";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Camera,
  Download,
  Play,
  Check,
  Earth,
  Heart,
  ImagePlus,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Send,
  Trash2,
  Star,
  ZoomIn,
  ZoomOut,
  X,
} from "lucide-react";
import { uid, type Props } from "./model";
import { resize } from "./resize";
import s from "./memories.module.css";

const Replay = dynamic(() => import("./Replay"));
type Comment = { id: string; author: string; text: string };
type Photo = {
  id: string;
  author: string;
  src: string;
  title: string;
  day: number;
  place: string;
  price: string;
  consent: boolean;
  likes: string[];
  comments: Comment[];
};
type Story = {
  title: string;
  text: string;
  photoIds: string[];
  stays?: string;
  packing?: string;
  plan: { day: number; title: string }[];
  cost: number;
};

function thumbnail(src: string) {
  return src.startsWith("/api?") ? src + "&size=thumb" : src;
}

function Upload({
  days,
  day,
  author,
  save,
  close,
}: {
  days: number[];
  day: number;
  author: string;
  save: (photos: Photo[]) => void;
  close: () => void;
}) {
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const cancelled = useRef(false);
  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);
  async function read(files: File[]) {
    setImages([]);
    setError("");
    setLoading(true);
    try {
      const result = [];
      for (const file of files) {
        if (cancelled.current) return;
        setProgress(
          "Preparing photo " + (result.length + 1) + " of " + files.length,
        );
        result.push(await resize(file));
      }
      if (cancelled.current) return;
      setImages(result);
    } catch {
      setError("Couldn’t read a photo. Try choosing JPEG, PNG or WebP files.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <form
      className={`card stack ${s.upload}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (loading || !images.length) return;
        const data = new FormData(event.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "").trim();
        save(
          images.map((src) => ({
            src,
            id: uid(),
            author,
            day: Number(field("day")),
            title: field("title"),
            place: field("place"),
            price: field("price"),
            consent: data.has("consent"),
            likes: [],
            comments: [],
          })),
        );
      }}
    >
      <div className={s.between}>
        <h3>Add photos</h3>
        <button type="button" aria-label="Cancel upload" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <label>
        Choose photos
        <input
          type="file"
          required
          multiple
          disabled={loading}
          accept="image/*"
          onChange={(e) => read(Array.from(e.target.files ?? []))}
        />
      </label>
      {loading && <span role="status">{progress}</span>}
      {error && (
        <span role="alert" className="negative">
          {error}
        </span>
      )}
      {images.length > 0 && (
        <div className={s.thumbs}>
          {images.map((src, i) => (
            <img key={i} src={src} alt={`Upload ${i + 1}`} />
          ))}
        </div>
      )}
      {images.length > 1 && (
        <small>These details apply to all {images.length} photos.</small>
      )}
      <label>
        Caption
        <input
          name="title"
          placeholder="What made this moment special?"
          maxLength={240}
        />
      </label>
      <div className={s.fields}>
        <label>
          Day
          <select defaultValue={day || 1} name="day">
            {days.map((d) => (
              <option key={d} value={d}>
                Day {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          Place
          <input
            name="place"
            placeholder="Café, trail, beach…"
            maxLength={90}
          />
        </label>
        <label>
          Price (₹)
          <input
            type="number"
            name="price"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder="Optional"
          />
        </label>
      </div>
      <label className={s.check}>
        <input type="checkbox" name="consent" />
        Allow the leader to include these photos in a public story
      </label>
      <div className="row">
        <button className="primary" disabled={!images.length || loading}>
          Save to album
        </button>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function StoryEditor({
  trip,
  photos,
  initial,
  save,
  close,
}: {
  trip: Props["trip"];
  photos: Photo[];
  initial?: Story;
  save: (story: Story) => void;
  close: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [text, setText] = useState(initial?.text ?? "");
  const [stays, setStays] = useState(initial?.stays ?? "");
  const [packing, setPacking] = useState(initial?.packing ?? "");
  const [ids, setIds] = useState(initial?.photoIds ?? []);
  const [preview, setPreview] = useState(false);
  const allowed = photos.filter((p) => p.consent);
  const approved = new Map(allowed.map((p) => [p.id, p]));
  const selected = ids.flatMap((id) => approved.get(id) ?? []);
  const plan = trip.stops
    .filter((stop) => stop.type.toLowerCase() !== "stay")
    .map(({ day, title, type }) => ({ day, title, food: type === "Food" }))
    .sort((a, b) => a.day - b.day);
  const cost = Math.round(
    trip.expenses.reduce((total, e) => total + e.amount, 0) /
      Math.max(1, trip.members.length),
  );
  const names = trip.members
    .filter((m) => trip.nameConsent?.[m.id] && !trip.departed?.includes(m.id))
    .map((m) => m.name);
  const ready = !!(title.trim() && text.trim());
  return (
    <section className="card stack">
      <div className={s.between}>
        <h3>{preview ? "Public preview" : "Write your trip story"}</h3>
        <button aria-label="Close story editor" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <p className="muted">
        Anyone on Explore can read this story. It includes the destination,
        average spend, approved display names and activities excluding stays.
        Leave out personal details and check each image before sharing.
      </p>
      {preview ? (
        <article className={s.preview}>
          {selected[0] && (
            <img
              className={s.hero}
              alt="Selected trip photo"
              src={selected[0].src}
            />
          )}
          <h2>{title.trim()}</h2>
          <strong>
            {trip.place} · ₹{(cost / 100).toLocaleString("en-IN")} per person
          </strong>
          {names.length > 0 && <div>Travelled with {names.join(", ")}</div>}
          <p>{text.trim()}</p>
          {stays && <p>Stays · {stays}</p>}
          {packing && <p>Packing · {packing}</p>}
          {plan.map((stop, i) => (
            <div key={i}>
              Day {stop.day} · {stop.title}
            </div>
          ))}
          {selected.slice(1).map((p) => (
            <img
              key={p.id}
              loading="lazy"
              src={thumbnail(p.src)}
              alt="Selected trip photo"
            />
          ))}
        </article>
      ) : (
        <>
          <label>
            Story title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="Give your story a title"
            />
          </label>
          <label>
            Story
            <textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={4000}
              placeholder="Share a favourite stop or tip for the next traveller…"
            />
          </label>
          <label>
            Public stay tips (optional)
            <textarea
              maxLength={600}
              value={stays}
              onChange={(e) => setStays(e.target.value)}
              placeholder="Share a neighbourhood or stay type. Leave out addresses."
            />
          </label>
          <label>
            Packing checklist (optional)
            <textarea
              maxLength={600}
              value={packing}
              onChange={(e) => setPacking(e.target.value)}
              placeholder="One item per line"
            />
          </label>
          <strong>Public photos · {selected.length} selected</strong>
          <small className="muted">
            {allowed.length
              ? "Only photos with the uploader’s permission appear here."
              : "Nobody has approved photos for sharing yet. You can still publish a text story."}
          </small>
          <div className={s.thumbs}>
            {allowed.map((p, i) => (
              <button
                key={p.id}
                aria-pressed={ids.includes(p.id)}
                aria-label={`Select ${p.title || "photo " + (i + 1)}`}
                onClick={() =>
                  setIds(
                    ids.includes(p.id)
                      ? ids.filter((id) => id !== p.id)
                      : [...ids, p.id],
                  )
                }
              >
                <img loading="lazy" src={thumbnail(p.src)} alt="" />
                {ids.includes(p.id) && <Check size={22} />}
              </button>
            ))}
          </div>
          {selected[0] && (
            <label>
              Explore cover
              <select
                value={selected[0].id}
                onChange={(e) =>
                  setIds([
                    e.target.value,
                    ...ids.filter((id) => id !== e.target.value),
                  ])
                }
              >
                {selected.map((p) => (
                  <option key={p.id} value={p.id}>
                    Day {p.day} · Photo {allowed.indexOf(p) + 1}{" "}
                    {p.title || p.place}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      <div className="row">
        {preview ? (
          <>
            <button
              className="primary"
              disabled={!ready}
              onClick={() =>
                save({
                  stays: stays.trim(),
                  packing: packing.trim(),
                  plan,
                  cost,
                  title: title.trim(),
                  text: text.trim(),
                  photoIds: selected.map((p) => p.id),
                })
              }
            >
              {initial ? "Publish changes" : "Publish to Explore"}
            </button>
            <button onClick={() => setPreview(false)}>Back to edit</button>
          </>
        ) : (
          <button
            className="primary"
            disabled={!ready}
            onClick={() => setPreview(true)}
          >
            Preview story
          </button>
        )}
        <button onClick={close}>Cancel</button>
      </div>
    </section>
  );
}

export default function Memories(props: Props) {
  return <Album key={props.trip.id + ":" + props.me.id} {...props} />;
}

function Album({ trip, me, update, go }: Props) {
  const [offerId, setOfferId] = useState("");
  const [draftError, setDraftError] = useState(false);
  const [day, setDay] = useState(0);
  const [panel, setPanel] = useState<"album" | "upload" | "story">("album");
  const [discussion, setDiscussion] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState("");
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const selectedDay = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel !== "album") return;
    const chip = selectedDay.current;
    if (!chip || !chip.parentElement) return;
    const bar = chip.parentElement;
    const offset =
      chip.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    if (offset < 0 || offset + chip.offsetWidth > bar.clientWidth)
      bar.scrollLeft += offset - (bar.clientWidth - chip.offsetWidth) / 2;
  }, [day, panel]);
  const days = Array.from(
    {
      length:
        Math.max(
          1,
          1 + (Date.parse(trip.end) - Date.parse(trip.start)) / 86400000,
        ) || 1,
    },
    (_, i) => i + 1,
  );
  const photos = trip.photos as Photo[];
  const favKey = "ula-favourites:" + trip.id + ":" + me.id;
  const [favourites, setFavourites] = useState<Set<string>>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(favKey) ?? "[]");
      return new Set<string>(Array.isArray(stored) ? stored : []);
    } catch {
      return new Set<string>();
    }
  });
  const [favError, setFavError] = useState(false);
  const [mine, setMine] = useState(false);
  const [place, setPlace] = useState("");
  const places = [...new Set(photos.map((p) => p.place).filter(Boolean))];
  const [onlyFavourites, showFavourites] = useState(false);
  const [zoom, setZoom] = useState(false);
  function favourite(id: string) {
    const next = new Set(favourites);
    if (!next.delete(id)) next.add(id);
    try {
      localStorage.setItem(favKey, JSON.stringify([...next]));
      setFavError(false);
    } catch {
      setFavError(true);
    }
    setFavourites(next);
    if (onlyFavourites && !next.has(id)) dialog.current?.close();
  }
  const filtered = photos
    .filter(
      (p) =>
        (!day || p.day === day) &&
        (!mine || p.author === me.id) &&
        (!place || p.place === place) &&
        (!onlyFavourites || favourites.has(p.id)),
    )
    .sort((a, b) => a.day - b.day);
  const [replay, setReplay] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const index = filtered.findIndex((p) => p.id === full);
  useEffect(() => {
    if (index < 0) dialog.current?.close();
    else {
      if (!dialog.current?.open) dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    }
  }, [index]);
  function move(offset: number) {
    setZoom(false);
    setFull(filtered[(index + offset + filtered.length) % filtered.length].id);
  }
  const story: Story | undefined = trip.story;
  const canPublish = me.role === "Leader" && trip.stage === "Completed";
  const close = () => setPanel("album");
  const name = (id: string) =>
    trip.members.find((m) => m.id === id)?.name ?? "Former member";

  function change(photo: Photo, patch: Partial<Photo> | null) {
    const next = patch
      ? photos.map((p) => (p.id === photo.id ? { ...p, ...patch } : p))
      : photos.filter((p) => p.id !== photo.id);
    // The server also removes deleted or unapproved photos from the story.
    update({ photos: next });
  }

  if (panel === "upload")
    return (
      <Upload
        days={days}
        day={day}
        author={me.id}
        close={close}
        save={(added) => {
          showFavourites(false);
          setMine(false);
          setPlace("");
          update({ photos: [...added, ...photos] });
          setDraftError(false);
          setOfferId(Number(added[0].price) > 0 ? added[0].id : "");
          if (day) setDay(added[0].day);
          close();
        }}
      />
    );
  if (panel === "story" && canPublish)
    return (
      <StoryEditor
        trip={trip}
        photos={photos}
        initial={story}
        close={close}
        save={(story) => {
          update({ story });
          close();
        }}
      />
    );
  // Offer a single draft per batch, only once the upload appears in the album.
  const offer = photos.find((p) => p.id === offerId);

  return (
    <div className={`stack ${s.album}`}>
      <div className={s.between}>
        <div>
          <h2>Trip album</h2>
          <small className="muted" aria-live="polite">
            {day || onlyFavourites || mine || place
              ? filtered.length + " of "
              : ""}
            {photos.length} {photos.length === 1 ? "photo" : "photos"}
          </small>
        </div>
        <button className="primary" onClick={() => setPanel("upload")}>
          <ImagePlus size={18} /> Add photos
        </button>
      </div>
      {offer && (
        <section className={s.offer} aria-label="Photo expense">
          <div aria-live="polite">
            <strong>Draft an expense for ₹{offer.price}?</strong>
            <div>
              Review one expense for this upload before adding it to the trip.
            </div>
            {draftError && (
              <span role="alert" className="negative">
                Couldn’t open the draft. Your photos are saved. Add the expense
                manually in Money.
              </span>
            )}
          </div>
          <div className="row">
            <button
              className="primary"
              onClick={() => {
                try {
                  sessionStorage.setItem(
                    "ula-expense:" + trip.id,
                    JSON.stringify({
                      title: (
                        offer.title ||
                        offer.place ||
                        "Trip expense"
                      ).slice(0, 100),
                      amount: offer.price,
                    }),
                  );
                } catch {
                  setDraftError(true);
                  return;
                }
                setOfferId("");
                go("Expense");
              }}
            >
              Draft expense
            </button>
            <button onClick={() => setOfferId("")}>Skip</button>
          </div>
        </section>
      )}
      <details
        className={s.privacy}
        open={privacy}
        onToggle={(e) => setPrivacy(e.currentTarget.open)}
      >
        <summary>
          <span>Sharing &amp; privacy</span>
          <strong>{story ? "Story published" : "Private"}</strong>
        </summary>
        <div className={s.banner}>
          {story ? <Earth size={20} /> : <LockKeyhole size={19} />}
          <div>
            {story ? (
              <>
                <strong>{story.title}</strong>
                <div>Public on Explore · {story.photoIds.length} photos</div>
              </>
            ) : (
              "Only trip members can see this album. The leader can publish a story with approved photos after the trip."
            )}
          </div>
          {(canPublish || (story && me.role === "Leader")) && (
            <div className="row">
              {canPublish && (
                <button onClick={() => setPanel("story")}>
                  {story ? "Edit story" : "Create story"}
                </button>
              )}
              {story && me.role === "Leader" && (
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Remove this story from Explore? Your album will stay private.",
                      )
                    )
                      update({ story: null });
                  }}
                >
                  Unpublish
                </button>
              )}
            </div>
          )}
          <label className={s.check}>
            <input
              type="checkbox"
              checked={trip.nameConsent?.[me.id] ?? false}
              onChange={(e) =>
                update({
                  nameConsent: {
                    ...trip.nameConsent,
                    [me.id]: e.target.checked,
                  },
                })
              }
            />
            <span>
              Show my display name ({me.name}) in this trip’s public story on
              Explore
            </span>
          </label>
        </div>
      </details>
      {photos.length > 0 && (
        <div className={s.days} role="group" aria-label="Filter photos by day">
          <button aria-pressed={mine} onClick={() => setMine(!mine)}>
            Mine
          </button>
          {(places.length > 0 || place) && (
            <select
              aria-label="Filter photos by place"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
            >
              <option value="">All places</option>
              {[...new Set([...places, place])].filter(Boolean).map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          )}
          <button
            aria-label="Favourites"
            aria-pressed={onlyFavourites}
            onClick={() => showFavourites(!onlyFavourites)}
          >
            <Star size={16} fill={onlyFavourites ? "currentColor" : "none"} />
            Favourites
          </button>
          {[0, ...days].map((d) => (
            <button
              key={d}
              ref={day === d ? selectedDay : undefined}
              aria-pressed={day === d}
              className={day === d ? "active" : ""}
              onClick={() => setDay(d)}
            >
              {d ? "Day " + d : "All days"}
            </button>
          ))}
        </div>
      )}
      {onlyFavourites && (
        <small className="muted">Favourites are private to this device.</small>
      )}
      {favError && (
        <span role="alert">
          Favourites will disappear when you leave this album. Check device
          storage.
        </span>
      )}
      {!filtered.length && (
        <div className={s.empty}>
          <Camera size={38} />
          <h3>
            {onlyFavourites
              ? day
                ? `No favourites for day ${day} yet`
                : "No favourites yet"
              : mine || place
                ? "No matching photos"
                : day
                  ? `No photos for day ${day} yet`
                  : "Your album is empty"}
          </h3>
          {onlyFavourites || mine || place ? (
            <button
              onClick={() => {
                showFavourites(false);
                setMine(false);
                setPlace("");
                setDay(0);
              }}
            >
              Show all photos
            </button>
          ) : (
            <p>Save a view, a meal or a moment with your group.</p>
          )}
        </div>
      )}
      {!!filtered.length && (
        <button
          className={s.play}
          aria-haspopup="dialog"
          onClick={() => setReplay(true)}
        >
          <Play size={15} aria-hidden fill="currentColor" /> Trip replay ·{" "}
          {filtered.length} {filtered.length === 1 ? "photo" : "photos"}
        </button>
      )}
      {replay && !!filtered.length && (
        <Replay
          photos={filtered}
          start={0}
          place={trip.place}
          close={() => setReplay(false)}
        />
      )}
      <div className={s.gallery} key={day + ":" + onlyFavourites}>
        {filtered.map((p, index) => (
          <Fragment key={p.id}>
            {filtered[index - 1]?.day !== p.day && (
              <h3 className={s.dayLabel}>
                Day {p.day}
                {trip.start && (
                  <small>
                    {new Date(
                      Date.parse(trip.start) + (p.day - 1) * 86400000,
                    ).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      timeZone: "UTC",
                    })}
                  </small>
                )}
              </h3>
            )}
            <button
              key={p.id}
              className={s.cover}
              aria-label="View full photo"
              aria-description={p.title || "Day " + p.day}
              aria-haspopup="dialog"
              onClick={() => {
                setZoom(false);
                setFull(p.id);
              }}
            >
              <img
                loading="lazy"
                decoding="async"
                src={thumbnail(p.src)}
                alt={p.title || "Trip photo"}
              />
              {favourites.has(p.id) && (
                <span className={s.favourite}>
                  <Star size={15} fill="currentColor" />
                </span>
              )}
              {story?.photoIds.includes(p.id) && p.consent && (
                <span className={s.published}>
                  <Earth size={13} />
                  Public
                </span>
              )}
            </button>
          </Fragment>
        ))}
      </div>
      <dialog
        ref={dialog}
        className={s.modal}
        aria-label="Full photo"
        onClose={() => setFull("")}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(e) => {
          if (e.target instanceof HTMLInputElement || filtered.length < 2)
            return;
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
      >
        <div className={s.controls}>
          <button
            aria-label="Close photo"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          <span aria-live="polite">
            {index + 1} of {filtered.length}
          </span>
          <button
            aria-label={zoom ? "Zoom out" : "Zoom in"}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
          </button>
          {filtered.length > 1 && (
            <>
              <button aria-label="Previous photo" onClick={() => move(-1)}>
                <ChevronLeft />
              </button>
              <button aria-label="Next photo" onClick={() => move(1)}>
                <ChevronRight />
              </button>
            </>
          )}
        </div>
        {filtered
          .filter((p) => p.id === full)
          .map((p) => {
            const owner = me.id === p.author;
            const liked = p.likes.includes(me.id);
            return (
              <div className={s.view} key={p.id}>
                <div className={s.canvas} data-zoom={zoom}>
                  <img
                    src={p.src}
                    onDoubleClick={() => setZoom(!zoom)}
                    alt={p.title || "Trip photo"}
                    onTouchStart={(e) => {
                      const touch = e.touches[0];
                      gesture.current =
                        e.touches.length === 1
                          ? { x: touch.clientX, y: touch.clientY }
                          : null;
                    }}
                    onTouchCancel={() => {
                      gesture.current = null;
                    }}
                    onTouchEnd={(e) => {
                      const start = gesture.current;
                      gesture.current = null;
                      if (
                        zoom ||
                        !start ||
                        filtered.length < 2 ||
                        e.touches.length ||
                        !window.matchMedia("(max-width: 740px)").matches
                      )
                        return;
                      const touch = e.changedTouches[0];
                      const dx = touch.clientX - start.x;
                      if (
                        Math.abs(dx) > 55 &&
                        Math.abs(dx) > 2 * Math.abs(touch.clientY - start.y)
                      )
                        move(dx < 0 ? 1 : -1);
                    }}
                  />
                </div>
                <div className={s.details}>
                  <div className={s.between}>
                    <strong>{name(p.author)}</strong>
                    <a
                      className={s.download}
                      href={p.src}
                      download
                      aria-label="Download photo"
                    >
                      <Download size={18} />
                    </a>
                    <button
                      aria-label={
                        favourites.has(p.id)
                          ? "Remove from favourites"
                          : "Add to favourites"
                      }
                      title="Favourites on this device"
                      aria-pressed={favourites.has(p.id)}
                      onClick={() => favourite(p.id)}
                    >
                      <Star
                        size={18}
                        fill={favourites.has(p.id) ? "currentColor" : "none"}
                      />
                    </button>
                    {owner && (
                      <button
                        aria-label="Delete photo"
                        onClick={() => {
                          if (confirm("Delete this photo and its comments?")) {
                            dialog.current?.close();
                            if (photos.length === 1) {
                              setDay(0);
                              setPlace("");
                              setMine(false);
                              showFavourites(false);
                            }
                            change(p, null);
                          }
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  {p.title && <p>{p.title}</p>}
                  {(p.place || p.price) && (
                    <div className="muted">
                      {p.place && (
                        <>
                          <MapPin size={14} /> {p.place}{" "}
                        </>
                      )}
                      {p.price && " ₹" + p.price}
                    </div>
                  )}
                  <div className="row">
                    <button
                      aria-label={liked ? "Unlike" : "Like"}
                      aria-pressed={liked}
                      onClick={() =>
                        change(p, {
                          likes: liked
                            ? p.likes.filter((id) => id !== me.id)
                            : [...p.likes, me.id],
                        })
                      }
                    >
                      <Heart size={17} fill={liked ? "#c2410c" : "none"} />{" "}
                      {p.likes.length}
                    </button>
                    <button
                      aria-expanded={discussion === p.id}
                      onClick={() =>
                        setDiscussion(discussion === p.id ? "" : p.id)
                      }
                    >
                      <MessageCircle size={17} /> Comments ({p.comments.length})
                    </button>
                  </div>
                  {discussion === p.id && (
                    <>
                      {p.comments.map((c) => (
                        <div key={c.id} className={s.between}>
                          <div>
                            <strong>{name(c.author)} </strong>
                            {c.text}
                          </div>
                          {me.id === c.author && (
                            <button
                              aria-label="Delete comment"
                              onClick={() =>
                                change(p, {
                                  comments: p.comments.filter(
                                    (other) => other.id !== c.id,
                                  ),
                                })
                              }
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                      <form
                        className={s.compose}
                        onSubmit={(event) => {
                          event.preventDefault();
                          const text = String(
                            new FormData(event.currentTarget).get("comment"),
                          ).trim();
                          if (!text) return;
                          change(p, {
                            comments: [
                              ...p.comments,
                              { id: uid(), author: me.id, text },
                            ],
                          });
                          event.currentTarget.reset();
                        }}
                      >
                        <input
                          aria-label="Comment"
                          name="comment"
                          required
                          maxLength={600}
                          placeholder="Write a comment…"
                        />
                        <button className="primary" aria-label="Post comment">
                          <Send size={17} />
                        </button>
                      </form>
                    </>
                  )}
                  <small className={s.visibility}>
                    {p.consent && story?.photoIds.includes(p.id) ? (
                      <>
                        <Earth size={15} />
                        Visible on Explore
                      </>
                    ) : (
                      <>
                        <LockKeyhole size={15} />
                        {p.consent
                          ? "Approved for a story · Not published"
                          : "Only trip members can see this photo"}
                      </>
                    )}
                  </small>
                  {owner && (
                    <label className={s.check}>
                      <input
                        type="checkbox"
                        checked={p.consent}
                        onChange={(e) =>
                          change(p, { consent: e.target.checked })
                        }
                      />
                      Allow in public story
                    </label>
                  )}
                </div>
              </div>
            );
          })}
      </dialog>
    </div>
  );
}
