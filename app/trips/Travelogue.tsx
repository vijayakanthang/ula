"use client";
import { ViewTransition } from "react";
import dynamic from "next/dynamic";
import { sampleArt } from "../sampleArt";
import { coverFor } from "../cover";
import HostLink from "../community/HostLink";
import Board from "../ideas/Board";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Share2, LockKeyhole, Flag, X, MapPin } from "lucide-react";
import type { Session, Listing } from "../contracts";
import PublicShell from "../PublicShell";
import s from "./travelogue.module.css";
const Replay = dynamic(() => import("../Replay"));
const money = (n: number) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
type Intent = "clone" | "join" | "report";
export default function Travelogue({
  initialListing,
  kind,
  slug,
}: {
  kind: "public" | "open";
  initialListing?: Listing;
  slug: string;
}) {
  const [session, setSession] = useState<Session | undefined>(
    initialListing ? { trips: [], listings: [initialListing] } : undefined,
  );
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState<Intent>();
  const [canRequest, setCanRequest] = useState(false);
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const path = "/trips/" + kind + "/" + encodeURIComponent(slug);
  const listing = session?.listings.find((x) => x.id === slug);
  const story = listing?.story,
    open = listing?.open,
    item = story || open;
  const illustrations = sampleArt(slug);
  const [slide, setSlide] = useState<number>();
  const gallery = story?.photos.length ? story.photos : illustrations;
  const user = session?.user;
  const action = kind === "public" ? "clone" : "join";
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/discovery?id=" + encodeURIComponent(slug) + "&kind=" + kind, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data: Session & { phoneRequired: boolean } = await r.json();
        setSession(data);
        setCanRequest(!data.phoneRequired || !!data.user?.phoneVerified);
        setPending(!!data.listings[0]?.pending);
        const q = new URLSearchParams(location.search).get("intent");
        if (
          data.user &&
          (q === action || q === "report") &&
          !(q === "join" && data.listings[0]?.pending)
        )
          setIntent(q);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Couldn’t load this trip. Please try again.");
      });
    return () => controller.abort();
  }, [slug, kind, action]);
  useEffect(() => {
    if (intent && item) dialog.current?.showModal();
  }, [intent, item]);
  function start(next: Intent) {
    const url = path + "?intent=" + next;
    if (!user) {
      location.assign("/login?returnTo=" + encodeURIComponent(url));
      return;
    }
    history.replaceState(history.state, "", url);
    setError("");
    setIntent(next);
  }
  function close() {
    dialog.current?.close();
    history.replaceState(history.state, "", path);
    setIntent(undefined);
    setError("");
  }
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(form));
    try {
      const verify = intent === "join" && !canRequest;
      const body = verify
        ? {
            provider: "phone",
            action: phone ? "check" : "link",
            ...values,
            phone: phone || values.phone,
          }
        : intent === "clone"
          ? {
              action: "create",
              data: {
                source: slug,
                name: values.name,
                place: listing?.place,
                start: "",
                end: "",
                guests: [],
              },
            }
          : {
              action: intent === "join" ? "request" : intent,
              data: { id: slug, ...values },
            };
      const res = await fetch(verify ? "/api/identity" : "/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok)
        throw Error(data.message || "Please check your details and try again.");
      if (verify) {
        if (phone) setCanRequest(true);
        else setPhone(String(values.phone));
        return;
      }
      if (intent === "clone") {
        try {
          localStorage.setItem("ula-last", data.id);
        } catch {}
        location.assign("/trips#Home");
        return;
      }
      if (intent === "report") {
        location.replace("/explore");
        return;
      }
      setPending(true);
      setStatus("Request sent. The host will review your message.");
      close();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Something went wrong. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const days =
    story?.days ?? Math.max(1, ...(story?.plan.map((p) => p.day) ?? []));
  const title =
    intent === "clone"
      ? "Clone trip"
      : intent === "report"
        ? "Report trip"
        : canRequest
          ? "Ask to join"
          : "Verify your phone";
  return (
    <PublicShell user={user} directory>
      <div className={s.page}>
        <a
          className={s.back}
          href={kind === "open" ? "/explore?mode=open" : "/explore"}
        >
          <ArrowLeft size={18} />
          Explore trips
        </a>
        {!item || !listing ? (
          <section className={s.panel} role="status">
            {error ? (
              <>
                {error} <button onClick={() => location.reload()}>Retry</button>
              </>
            ) : session ? (
              "This trip is no longer available."
            ) : (
              <div className={s.shimmer}>Opening trip…</div>
            )}
          </section>
        ) : (
          <>
            {story && <span aria-hidden className={s.reading} />}
            {story && gallery.length > 0 && slide !== undefined && (
              <Replay
                photos={gallery.map((src) => ({ src }))}
                start={slide}
                place={listing.place}
                close={() => setSlide(undefined)}
              />
            )}
            <div className={s.hero}>
              <ViewTransition
                default="none"
                name={"cover-" + slug}
                share="journey"
              >
                <img alt="" src={gallery[0] || coverFor(listing.place)} />
              </ViewTransition>
              <div>
                <strong>
                  {listing.place} · {open ? "Open trip" : days + " days"}
                </strong>
                <h1>{item.title}</h1>
                {story && (
                  <p>
                    {story.plan
                      .slice(0, 5)
                      .map((p) => p.title)
                      .join(" → ")}
                  </p>
                )}
                <b>
                  {money(open ? item.cost : item.cost / days)}{" "}
                  {open ? "estimated per person" : " / person / day"}{" "}
                  {story?.verified && "· Verified"}
                </b>
              </div>
              {story && gallery.length > 0 && (
                <button
                  className={s.launch}
                  onClick={() => setSlide(0)}
                  aria-haspopup="dialog"
                >
                  View photos · {gallery.length}
                </button>
              )}
            </div>
            <HostLink key={path} slug={slug} kind={kind} />
            <div className={s.actions}>
              <button
                className={s.primary}
                disabled={pending && !!open}
                onClick={() => start(action)}
              >
                {story
                  ? "Use this plan"
                  : pending
                    ? "Request sent"
                    : "Request to join"}
              </button>
              <button
                aria-label="Share"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.origin + path);
                    setStatus("Trip link copied.");
                  } catch {
                    setStatus(location.origin + path);
                  }
                }}
              >
                <Share2 size={18} />
                <span>Share</span>
              </button>
              <button aria-label="Report trip" onClick={() => start("report")}>
                <Flag size={18} />
                <span>Report</span>
              </button>
            </div>
            {status && <p role="status">{status}</p>}
            {open && (
              <section className={s.panel}>
                <b>
                  {open.seats} {open.seats === 1 ? "seat" : "seats"} left
                </b>
                <h2>What to expect</h2>
                <p style={{ whiteSpace: "pre-line" }}>{open.details}</p>
                <div className={s.privacy}>
                  <LockKeyhole size={18} />
                  Exact stays &amp; meeting points unlock after host approval
                </div>
              </section>
            )}
            {story && (
              <>
                <section className={s.panel}>
                  <h2>Travel notes</h2>
                  <p>{story.text}</p>
                  {!!illustrations.length && (
                    <small>
                      Sample itinerary · Original AI-generated illustrations
                    </small>
                  )}
                  {!!story.names?.length && (
                    <strong>Travelled with {story.names.join(", ")}</strong>
                  )}
                </section>
                {story.plan.length > 0 && (
                  <section className={s.panel}>
                    <h2>Route map</h2>
                    <ol className={s.route}>
                      {story.plan.map((p, i) => (
                        <li key={i}>
                          <MapPin size={16} />
                          {p.title}
                        </li>
                      ))}
                    </ol>
                    <h2>Day by day</h2>
                    {Array.from(new Set(story.plan.map((p) => p.day)))
                      .sort((a, b) => a - b)
                      .map((day) => (
                        <div className={s.day} key={day}>
                          <strong>Day {day}</strong>
                          <div>
                            {story.plan
                              .filter((p) => p.day === day)
                              .map((p, i) => (
                                <p key={i}>
                                  {p.food ? "Food stop · " : ""}
                                  {p.title}
                                </p>
                              ))}
                          </div>
                        </div>
                      ))}
                  </section>
                )}
                <section className={s.panel}>
                  <h2>{story.verified ? "Verified costs" : "Shared costs"}</h2>
                  {story.total !== undefined && (
                    <p>
                      Group total for {story.travellers} travellers ·{" "}
                      {money(story.total)}
                    </p>
                  )}
                  <p>Per person · {money(story.cost)}</p>
                  <strong>{money(story.cost / days)} per person per day</strong>
                  {story.verified && (
                    <small>
                      Checked against the shared expense ledger at publication.
                    </small>
                  )}
                </section>
                {story.stays && (
                  <section className={s.panel}>
                    <h2>Stays</h2>
                    <p>{story.stays}</p>
                  </section>
                )}
                {story.packing && (
                  <section className={s.panel}>
                    <h2>Packing checklist</h2>
                    {story.packing.split("\n").map((x, i) => (
                      <label key={i}>
                        <input type="checkbox" /> {x}
                      </label>
                    ))}
                  </section>
                )}
                {gallery.slice(1).map((src, i) => (
                  <button
                    className={s.preview}
                    key={src}
                    onClick={() => setSlide(i + 1)}
                    aria-haspopup="dialog"
                  >
                    <img
                      className={s.photo}
                      loading="lazy"
                      alt={listing.place + " · Trip photo " + (i + 2)}
                      src={src}
                    />
                  </button>
                ))}
              </>
            )}
            {open && <Board trip={slug} />}
            {story && /^[a-f0-9-]{36}$/i.test(slug) && (
              <Board trip={slug} story />
            )}
            <dialog
              ref={dialog}
              className={s.dialog}
              aria-labelledby="sheet-title"
              onCancel={close}
            >
              <form
                key={title + phone}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(e.currentTarget);
                }}
              >
                <button type="button" aria-label="Close" onClick={close}>
                  <X />
                </button>
                <h2 id="sheet-title">{title}</h2>
                {intent === "clone" ? (
                  <>
                    <p>
                      Copy the published stops and per-person budget into a
                      private trip with flexible dates.
                    </p>
                    <label>
                      Trip name
                      <input
                        required
                        name="name"
                        maxLength={80}
                        defaultValue={item.title.slice(0, 80)}
                      />
                    </label>
                  </>
                ) : intent === "report" ? (
                  <label>
                    What happened?
                    <textarea name="reason" required maxLength={300} />
                  </label>
                ) : canRequest ? (
                  <>
                    <p>
                      The host will see your display name and message. You’ll
                      join {item.title} only if they approve.
                    </p>
                    <label>
                      Message to the host
                      <textarea
                        required
                        name="text"
                        maxLength={80}
                        rows={3}
                        aria-describedby="intro-help"
                        placeholder="I love hiking and would like to join the group."
                      />
                    </label>
                    <small id="intro-help">
                      Up to 80 characters. Leave out contact details.
                    </small>
                  </>
                ) : phone ? (
                  <label>
                    Code sent to {phone}
                    <input
                      name="code"
                      required
                      autoComplete="one-time-code"
                      inputMode="numeric"
                    />
                  </label>
                ) : (
                  <>
                    <p>
                      Verify a mobile number to request a seat. This links the
                      number to your account.
                    </p>
                    <label>
                      Phone with country code
                      <input
                        type="tel"
                        name="phone"
                        required
                        placeholder="+91…"
                      />
                    </label>
                    {!user?.googleOnly && (
                      <label>
                        Current password
                        <input
                          name="password"
                          type="password"
                          required
                          autoComplete="current-password"
                        />
                      </label>
                    )}
                  </>
                )}
                {error && <p role="alert">{error}</p>}
                <button className={s.primary} disabled={busy}>
                  {intent === "clone"
                    ? "Create trip"
                    : intent === "report"
                      ? "Report and block"
                      : canRequest
                        ? "Send request"
                        : phone
                          ? "Verify code"
                          : "Send code"}
                </button>
              </form>
            </dialog>
          </>
        )}
      </div>
    </PublicShell>
  );
}
