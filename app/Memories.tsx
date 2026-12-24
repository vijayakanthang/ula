"use client";

import { useRef, useState } from "react";
import {
  Camera,
  Check,
  Earth,
  Heart,
  ImagePlus,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { uid, type Props } from "./model";
import s from "./memories.module.css";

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

async function resize(file: File) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL("image/jpeg", 0.8);
    if (!src.startsWith("data:image/jpeg;base64,")) throw new Error();
    return src;
  } finally {
    image.close();
  }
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
  async function read(files: File[]) {
    setImages([]);
    setError("");
    setLoading(true);
    try {
      const result = [];
      for (const file of files) result.push(await resize(file));
      setImages(result);
    } catch {
      setError("Couldn’t read a photo. Try choosing JPEG, PNG or WebP files.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <form
      className="card stack"
      onSubmit={(event) => {
        event.preventDefault();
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
      {loading && <span role="status">Preparing photos…</span>}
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
  const selected = allowed.filter((p) => ids.includes(p.id));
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
          {selected.map((p) => (
            <img key={p.id} src={p.src} alt="Selected trip photo" />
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
                <img loading="lazy" src={p.src} alt="" />
                {ids.includes(p.id) && <Check size={22} />}
              </button>
            ))}
          </div>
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
  const filtered = photos.filter((p) => !day || p.day === day);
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
  const expanded = photos.find((p) => p.id === full);
  return (
    <div className="stack">
      <div className={s.between}>
        <div>
          <h2>Trip album</h2>
          <small className="muted">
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
                nameConsent: { ...trip.nameConsent, [me.id]: e.target.checked },
              })
            }
          />
          <span>
            Show my display name ({me.name}) in this trip’s public story on
            Explore
          </span>
        </label>
      </div>
      {photos.length > 0 && (
        <div className="tabs">
          {[0, ...days].map((d) => (
            <button
              key={d}
              aria-pressed={day === d}
              className={day === d ? "active" : ""}
              onClick={() => setDay(d)}
            >
              {d ? "Day " + d : "All days"}
            </button>
          ))}
        </div>
      )}
      {!filtered.length && (
        <div className={s.empty}>
          <Camera size={38} />
          <h3>
            {day ? `No photos for day ${day} yet` : "Your album is empty"}
          </h3>
          <p>Save a view, a meal or a moment with your group.</p>
        </div>
      )}
      <div className={s.gallery}>
        {filtered.map((p) => {
          const owner = me.id === p.author;
          const liked = p.likes.includes(me.id);
          return (
            <article key={p.id} className={s.entry}>
              <button
                className={s.cover}
                aria-label="View full photo"
                onClick={() => {
                  setFull(p.id);
                  dialog.current?.showModal();
                }}
              >
                <img loading="lazy" src={p.src} alt={p.title || "Trip photo"} />
                <span>Day {p.day}</span>
              </button>
              <div className={s.details}>
                <div className={s.between}>
                  <strong>{name(p.author)}</strong>
                  {owner && (
                    <button
                      aria-label="Delete photo"
                      onClick={() => {
                        if (confirm("Delete this photo and its comments?"))
                          change(p, null);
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
                {story?.photoIds.includes(p.id) && (
                  <small>Visible on Explore</small>
                )}
                {owner && (
                  <label className={s.check}>
                    <input
                      type="checkbox"
                      checked={p.consent}
                      onChange={(e) => change(p, { consent: e.target.checked })}
                    />
                    Allow in public story
                  </label>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <dialog
        ref={dialog}
        className={s.modal}
        aria-label="Full photo"
        onClick={() => dialog.current?.close()}
      >
        <button aria-label="Close photo">
          <X />
        </button>
        {expanded && (
          <img src={expanded.src} alt={expanded.title || "Trip photo"} />
        )}
      </dialog>
    </div>
  );
}
