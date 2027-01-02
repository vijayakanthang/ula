"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil, Users, Link2, Ellipsis, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { Shared } from "./contracts";
import { outstanding, paise } from "./finance";
import { canTransition } from "./membership";
import { expectations, listingDetails, readDetails } from "./open-listing";
import s from "./members.module.css";

function Invite({ code, guest }: { code: string; guest?: string }) {
  const link = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setUrl(window.location.origin + "/invite/" + encodeURIComponent(code));
  }, [code]);
  if (!url) return null;
  return (
    <div className={s.invite}>
      {!guest && (
        <QRCodeSVG
          value={url}
          size={116}
          marginSize={2}
          title="Scan to join the trip"
        />
      )}
      <div className="stack">
        <p>
          {guest
            ? "Share only with " +
              guest +
              ". This link gives them access to their existing guest record."
            : "Anyone with this link can join the trip. Share it privately or let friends scan the QR code."}
        </p>
        <input
          ref={link}
          aria-label={
            guest ? "Private claim link for " + guest : "Trip invitation link"
          }
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <div className="row">
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                link.current?.select();
              }
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied
              ? "Copied"
              : guest
                ? "Copy private link"
                : "Copy invite link"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Links({
  trip,
  act,
  id,
}: {
  trip: Shared["trip"];
  act: Shared["act"];
  id?: string;
}) {
  const code = id ? trip.claims?.[id] : trip.code;
  const expires = id ? trip.claimExpires?.[id] : trip.codeExpires;
  const guest = trip.members.find((m) => m.id === id)?.name;
  const closed = ["Completed", "Cancelled"].includes(trip.stage);
  const active = !!code && !!expires && expires > Date.now();
  return (
    <div className="stack">
      {closed ? (
        <p>Invitations are paused while this trip is closed.</p>
      ) : active ? (
        <>
          <Invite key={code} code={code} guest={guest} />
          <p className="muted">Expires {new Date(expires).toLocaleString()}</p>
        </>
      ) : (
        <p>{code ? "Link expired. " : ""}New links last seven days.</p>
      )}
      <div className="row">
        {!closed && (
          <button onClick={() => act("invite", { guest: id }).catch(() => {})}>
            {active ? "Replace link" : "Create link"}
          </button>
        )}
        {code && (
          <button onClick={() => act("revoke", { guest: id }).catch(() => {})}>
            Revoke link
          </button>
        )}
      </div>
    </div>
  );
}

const stages = ["Planning", "Active", "Settling", "Completed", "Cancelled"];
export default function Members({ trip, me, update, act, go }: Shared) {
  const leader = me.role === "Leader",
    admin = leader || me.role === "Co-leader",
    demo = trip.id === "demo";
  const [edit, setEdit] = useState(false);
  const [listingError, setListingError] = useState("");
  const [listing, setListing] = useState(false);
  const manage = useRef<HTMLDialogElement>(null);
  const [person, setPerson] = useState("");
  const invite = useRef<HTMLDialogElement>(null);
  const [guest, setGuest] = useState("");
  const [error, setError] = useState("");
  const pending =
    outstanding(trip) > 0 || trip.payments.some((p) => !p.confirmed);
  const open = trip.open;
  const canHost =
    leader && !demo && !["Cancelled", "Completed"].includes(trip.stage);
  const publicFields = readDetails(open?.details);
  useEffect(() => {
    if (
      canHost &&
      new URLSearchParams(location.search).get("host") === trip.id
    ) {
      setListing(true);
      history.replaceState(
        history.state,
        "",
        location.pathname + location.hash,
      );
      return;
    }
    if (history.state?.tripId !== trip.id) return;
    const { membersAction, ...rest } = history.state;
    if (!membersAction) return;
    history.replaceState(rest, "");
    if (membersAction === "invite") invite.current?.showModal();
    if (membersAction === "listing" && canHost) setListing(true);
  }, [trip.id, canHost]);
  const current = trip.members.filter((m) => !trip.departed?.includes(m.id));
  const m = current.find((member) => member.id === person);
  useEffect(() => {
    if (!m || !leader || m.id === me.id) manage.current?.close();
  }, [m, leader, me.id]);
  const settings = useRef<HTMLElement>(null);
  const requests = useRef<HTMLElement>(null);
  const nominee = current.find((m) => m.id === trip.transferTo);
  const run = (action: string, member?: string) =>
    act(action, { member }).catch(() => {});

  return (
    <div className="stack">
      <div className={s.jump}>
        <button onClick={() => settings.current?.focus()}>Trip settings</button>
        {admin && trip.requests.length > 0 && (
          <button onClick={() => requests.current?.focus()}>
            Join requests · {trip.requests.length}
          </button>
        )}
      </div>
      <section className="card stack">
        <div className={s.heading}>
          <h2>
            <Users size={21} /> Members ({current.length})
          </h2>
          {admin && !demo && (
            <button
              className="primary"
              aria-haspopup="dialog"
              onClick={() => invite.current?.showModal()}
            >
              <Link2 size={18} /> Invite friends
            </button>
          )}
        </div>
        {demo && (
          <div className="row">
            <p className="muted">
              This sample stays on your device. Create a shared trip to invite
              friends.
            </p>
            <button className="primary" onClick={() => go("Trips")}>
              My trips
            </button>
          </div>
        )}
        {canHost && (
          <section className={s.host}>
            <div className={s.heading}>
              <h2>Open trip</h2>
              {!listing && (
                <button
                  onClick={() => {
                    setListingError("");
                    setListing(true);
                  }}
                >
                  {open ? "Edit listing" : "Create listing"}
                </button>
              )}
            </div>
            {!listing && (
              <p>
                {open
                  ? open.title + " · " + open.seats + " seats available"
                  : "Publish a public listing so other travellers can request to join. You decide who gets in."}
              </p>
            )}
            {open && !listing && (
              <a href={"/trips/open/" + trip.id + "#questions"}>
                View public listing and answer questions
              </a>
            )}
            {listing && (
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const details = listingDetails(data);
                  if (
                    details.length > 6000 ||
                    !String(data.get("details")).trim()
                  ) {
                    setListingError(
                      details.length > 6000
                        ? "Shorten your description and expectations to 6,000 characters in total."
                        : "Enter a public description.",
                    );
                    return;
                  }
                  setListingError("");
                  try {
                    await act("update", {
                      patch: {
                        open: {
                          title: String(data.get("title")).trim(),
                          details,
                          seats: Number(data.get("seats")),
                          cost: paise(String(data.get("cost"))),
                        },
                      },
                    });
                    setListing(false);
                  } catch {
                    setListingError(
                      "Couldn’t save your listing. Check your connection and try again.",
                    );
                  }
                }}
              >
                <p>
                  Anyone can see the destination <strong>{trip.place}</strong>{" "}
                  and what you enter below. Leave out exact dates, meeting
                  points, stays, names and contact details.
                </p>
                <label>
                  Listing title
                  <input
                    required
                    pattern=".*\S.*"
                    name="title"
                    placeholder="A weekend in the hills"
                    maxLength={6000}
                    defaultValue={open?.title ?? ""}
                  />
                </label>
                <div className={s.fields}>
                  <label>
                    Available seats
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      name="seats"
                      required
                      defaultValue={open?.seats ?? 1}
                    />
                  </label>
                  <label>
                    Cost per person (₹)
                    <input
                      inputMode="decimal"
                      pattern="[0-9]{1,9}([.][0-9]{1,2})?"
                      title="Enter an amount with up to two decimal places"
                      required
                      name="cost"
                      defaultValue={open ? open.cost / 100 : ""}
                    />
                  </label>
                </div>
                <fieldset className={s.expectations}>
                  <legend>What to expect (optional)</legend>
                  <div className={s.fields}>
                    {expectations.map(([name, example]) => (
                      <label key={name}>
                        {name}
                        <input
                          name={name}
                          placeholder={example}
                          defaultValue={publicFields[name]}
                          maxLength={240}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label>
                  Public description
                  <textarea
                    required
                    name="details"
                    maxLength={6000}
                    rows={4}
                    placeholder="Tell travellers about the group, activities and what to bring."
                    defaultValue={publicFields.details}
                  />
                </label>
                {listingError && <p role="alert">{listingError}</p>}
                <div className="row">
                  <button className="primary">
                    {open ? "Save listing" : "Publish listing"}
                  </button>
                  <button type="button" onClick={() => setListing(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
            {open && !listing && (
              <div className="row">
                <button onClick={() => update({ open: null })}>
                  Unpublish listing
                </button>
              </div>
            )}
          </section>
        )}
        {nominee && (leader || nominee.id === me.id) && (
          <div className={s.panel}>
            <p>
              {leader
                ? "Waiting for " + nominee.name + " to accept leadership."
                : "You’ve been invited to lead this trip."}{" "}
              On acceptance, the current leader becomes co-leader and guest
              settlement permissions reset to the new leader.
            </p>
            <div className="row">
              {!leader && (
                <button
                  className="primary"
                  onClick={() => run("acceptTransfer")}
                >
                  Accept leadership
                </button>
              )}
              <button onClick={() => run("cancelTransfer")}>
                {leader ? "Cancel transfer" : "Decline"}
              </button>
            </div>
          </div>
        )}
        {current.map((m) => (
          <div className={s.member} key={m.id}>
            <div className={s.heading}>
              <div className={s.person}>
                <span aria-hidden="true">
                  {m.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <strong>
                    {m.name}
                    {m.id === me.id ? " (you)" : ""}
                  </strong>
                  <div className="muted">{m.role}</div>
                </div>
              </div>
              {leader && m.id !== me.id && !demo && (
                <button
                  aria-label={"Manage " + m.name}
                  aria-haspopup="dialog"
                  className={s.more}
                  onClick={() => {
                    setPerson(m.id);
                    manage.current?.showModal();
                  }}
                >
                  <Ellipsis size={22} />
                </button>
              )}
              {admin && !demo && m.role === "Guest" && (
                <button
                  aria-label={guest === m.id ? "Hide link" : "Invite " + m.name}
                  aria-expanded={guest === m.id}
                  onClick={() => {
                    if (guest === m.id) {
                      setGuest("");
                      return;
                    }
                    setGuest(m.id);
                    if (
                      !trip.claims?.[m.id] &&
                      !["Cancelled", "Completed"].includes(trip.stage)
                    )
                      void act("invite", { guest: m.id }).catch(() => {});
                  }}
                >
                  {guest === m.id ? "Hide link" : "Invite"}
                </button>
              )}
            </div>
            {admin && !demo && m.role === "Guest" && guest === m.id && (
              <div className={s.claim}>
                <strong>Private claim link · {m.name}</strong>
                <Links trip={trip} act={act} id={m.id} />
              </div>
            )}
          </div>
        ))}
        <dialog
          ref={manage}
          className={s.sheet}
          aria-labelledby="member-management"
          onClose={() => setPerson("")}
        >
          <div className={s.heading}>
            <h3 id="member-management">Manage {m?.name}</h3>
            <button
              aria-label="Close member actions"
              onClick={() => manage.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          {leader && !demo && m && m.id !== me.id && (
            <>
              <p>{m.role}</p>
              <div className="row">
                {m.role !== "Guest" && (
                  <>
                    <button
                      onClick={() => {
                        manage.current?.close();
                        update({
                          members: trip.members.map((x) =>
                            x.id === m.id
                              ? {
                                  ...x,
                                  role:
                                    m.role === "Member"
                                      ? "Co-leader"
                                      : "Member",
                                }
                              : x,
                          ),
                        });
                      }}
                    >
                      {m.role === "Member" ? "Make co-leader" : "Make member"}
                    </button>
                    {!nominee && (
                      <button
                        onClick={() => {
                          manage.current?.close();
                          void run("transfer", m.id);
                        }}
                      >
                        Offer leadership
                      </button>
                    )}
                  </>
                )}
                <button
                  className="negative"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Remove " +
                          m.name +
                          "? Their shared history and balances will remain. Their personal expenses and private receipts will be deleted, and their name and photos will be removed from public stories. Removing an account also revokes all invitation links.",
                      )
                    ) {
                      manage.current?.close();
                      void run("remove", m.id);
                    }
                  }}
                >
                  Remove
                </button>
              </div>
            </>
          )}
        </dialog>
        {trip.departed?.length ? (
          <details className={s.controls}>
            <summary>Former members ({trip.departed.length})</summary>
            <p>
              {trip.members
                .filter((m) => trip.departed?.includes(m.id))
                .map((m) => m.name)
                .join(", ")}
            </p>
            <p>Balances stay in Money. Guest settlement permissions apply.</p>
          </details>
        ) : null}
        {leader && !demo && (
          <label>
            Who can settle on behalf of guests?
            <select
              value={trip.guestManager ?? ""}
              onChange={(e) => run("guestManager", e.target.value)}
            >
              <option value="">Leader only</option>
              {current
                .filter((m) => m.role !== "Guest" && m.id !== me.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    Leader and {m.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {!leader && !demo && (
          <div className="row">
            <button
              className="negative"
              onClick={() => {
                if (
                  window.confirm(
                    "Leave this trip? You’ll lose access. Your shared history and balances will stay with the group. Your personal expenses and private receipts will be deleted, and your name and photos will be removed from public stories. Co-leader departures revoke all invitation links.",
                  )
                )
                  void act("leave")
                    .then(() => go("Trips"))
                    .catch(() => {});
              }}
            >
              Leave trip
            </button>
          </div>
        )}
        {admin && !demo && (
          <form
            className={s.heading}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              await act("guest", {
                name: String(new FormData(form).get("guest")).trim(),
              });
              form.reset();
            }}
          >
            <label>
              Guest name
              <input
                name="guest"
                required
                pattern=".*\S.*"
                maxLength={80}
                placeholder="Travelling without an account"
              />
            </label>
            <button>Add guest</button>
          </form>
        )}
      </section>

      {admin && !demo && (
        <dialog
          className={s.sheet}
          ref={invite}
          aria-labelledby="invite-heading"
        >
          <div className={s.heading}>
            <h3 id="invite-heading">Invite friends</h3>
            <button
              aria-label="Close invitation"
              onClick={() => invite.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <p>
            For existing guests, use the personal invite next to their name
            instead.
          </p>
          <Links trip={trip} act={act} />
        </dialog>
      )}
      {admin && trip.requests.length > 0 && (
        <section className="card stack" ref={requests} tabIndex={-1}>
          <h2>Join requests</h2>
          {!open?.seats && (
            <p>
              Ask the trip leader to open more seats before accepting requests.
            </p>
          )}
          {trip.requests.map((r) => (
            <div key={r.id} className={s.member}>
              <strong>{r.name}</strong>
              <p>{r.text}</p>
              <div className="row">
                {[true, false].map((accept) => (
                  <button
                    key={String(accept)}
                    disabled={accept && !open?.seats}
                    className={accept ? "primary" : ""}
                    onClick={() => act("decide", { request: r.id, accept })}
                  >
                    {accept ? "Accept" : "Decline"}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="card stack" ref={settings} tabIndex={-1}>
        <div className={s.heading}>
          <h2>Trip settings</h2>
          {admin && !edit && (
            <button
              onClick={() => {
                setError("");
                setEdit(true);
              }}
            >
              <Pencil size={15} /> Edit trip
            </button>
          )}
        </div>
        {edit && admin ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const value = (key: string) => String(data.get(key)).trim();
              const name = value("name"),
                place = value("place"),
                start = value("start"),
                end = value("end");
              if (!name || !place)
                return setError("Enter a trip name and destination.");
              if (end < start)
                return setError(
                  "Choose an end date on or after the start date.",
                );
              update({ name, place, start, end });
              setEdit(false);
            }}
          >
            <label>
              Trip name
              <input name="name" defaultValue={trip.name} required />
            </label>
            <label>
              Destination
              <input name="place" defaultValue={trip.place} required />
            </label>
            <div className={s.fields}>
              <label>
                Start date
                <input
                  type="date"
                  name="start"
                  defaultValue={trip.start}
                  required
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  name="end"
                  defaultValue={trip.end}
                  required
                />
              </label>
            </div>
            {error && (
              <span className="negative" role="alert">
                {error}
              </span>
            )}
            <div className="row">
              <button className="primary">Save changes</button>
              <button type="button" onClick={() => setEdit(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div>
            <strong>{trip.name}</strong>
            <p>
              {trip.place} ·{" "}
              {trip.start ? trip.start + " – " + trip.end : "Dates flexible"}
            </p>
          </div>
        )}
        <h3>Trip stage{!leader && " · " + trip.stage}</h3>
        {leader && (
          <>
            <div className="row">
              {stages.map((stage) => (
                <button
                  key={stage}
                  className={stage === trip.stage ? "active" : ""}
                  aria-pressed={stage === trip.stage}
                  disabled={
                    stage === trip.stage ||
                    !canTransition(trip.stage, stage) ||
                    (stage === "Completed" && pending)
                  }
                  onClick={() => {
                    if (
                      trip.stage === "Completed" &&
                      !window.confirm(
                        "Reopen for settlement? This unpublishes the trip story.",
                      )
                    )
                      return;
                    if (
                      stage === "Cancelled" &&
                      !window.confirm(
                        "Cancel this trip and close its listing? History and balances will remain.",
                      )
                    )
                      return;
                    update({ stage });
                  }}
                >
                  {stage !== trip.stage &&
                  ["Cancelled", "Completed"].includes(trip.stage) &&
                  canTransition(trip.stage, stage)
                    ? "Reopen · " + stage
                    : stage}
                </button>
              ))}
            </div>
            {pending && (
              <p className="muted">
                Settle all balances and confirm pending payments before marking
                the trip complete.
              </p>
            )}
          </>
        )}
      </section>

      {leader &&
        !demo &&
        trip.members.filter((x) => x.role !== "Guest").length === 1 &&
        !trip.open &&
        !trip.story && (
          <details className="card">
            <summary>Delete this trip</summary>
            <p>
              Only the leader has an account on this private trip. All trip
              data, including guest balances, will be removed.
            </p>
            <button
              className="negative"
              onClick={() => {
                if (
                  confirm(
                    "Permanently delete this private trip and its ledger?",
                  )
                )
                  void act("deleteTrip").catch(() => {});
              }}
            >
              Delete permanently
            </button>
          </details>
        )}
    </div>
  );
}
