"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil, Users, Link2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { Shared } from "./contracts";
import { outstanding, paise } from "./finance";
import s from "./members.module.css";

function Invite({ code, guest }: { code: string; guest?: string }) {
  const link = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setUrl(window.location.origin + "/?invite=" + encodeURIComponent(code));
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

const stages = ["Planning", "Active", "Settling", "Completed", "Cancelled"];
export default function Members({ trip, me, update, act, go }: Shared) {
  const leader = me.role === "Leader",
    admin = leader || me.role === "Co-leader",
    demo = trip.id === "demo";
  const [edit, setEdit] = useState(false);
  const [listing, setListing] = useState(false);
  const [guest, setGuest] = useState("");
  const [error, setError] = useState("");
  const pending =
    outstanding(trip) > 0 || trip.payments.some((p) => !p.confirmed);
  const open = trip.open;
  return (
    <div className="stack">
      <section className="card stack">
        <div className={s.heading}>
          <h2>
            <Users size={21} /> Members ({trip.members.length})
          </h2>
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
        {trip.members.map((m) => (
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
              {leader && (m.role === "Member" || m.role === "Co-leader") && (
                <button
                  onClick={() =>
                    update({
                      members: trip.members.map((x) =>
                        x.id === m.id
                          ? {
                              ...x,
                              role:
                                m.role === "Member" ? "Co-leader" : "Member",
                            }
                          : x,
                      ),
                    })
                  }
                >
                  {m.role === "Member" ? "Make co-leader" : "Make member"}
                </button>
              )}
              {admin && !demo && m.role === "Guest" && (
                <button
                  onClick={() => {
                    if (guest === m.id) {
                      setGuest("");
                      return;
                    }
                    setGuest(m.id);
                    if (!trip.claims?.[m.id])
                      void act("invite", { guest: m.id });
                  }}
                >
                  {guest === m.id ? "Hide link" : "Invite " + m.name}
                </button>
              )}
            </div>
            {admin && !demo && guest === m.id && trip.claims?.[m.id] && (
              <Invite
                key={trip.claims[m.id]}
                code={trip.claims[m.id]}
                guest={m.name}
              />
            )}
          </div>
        ))}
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

      {admin && !demo && trip.code && (
        <section className="card stack">
          <h2>
            <Link2 size={20} /> Invite friends
          </h2>
          <Invite key={trip.code} code={trip.code} />
        </section>
      )}
      {admin && trip.requests.length > 0 && (
        <section className="card stack">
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

      <section className="card stack">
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
              {trip.place} · {trip.start} – {trip.end}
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
                  disabled={stage === "Completed" && pending}
                  onClick={() => update({ stage })}
                >
                  {stage}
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

      {leader && !demo && !["Cancelled", "Completed"].includes(trip.stage) && (
        <section className="card stack">
          <div className={s.heading}>
            <h2>Open trip</h2>
            {!listing && (
              <button onClick={() => setListing(true)}>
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
          {listing && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                update({
                  open: {
                    title: String(data.get("title")).trim(),
                    details: String(data.get("details")).trim(),
                    seats: Number(data.get("seats")),
                    cost: paise(String(data.get("cost"))),
                  },
                });
                setListing(false);
              }}
            >
              <label>
                Listing title
                <input
                  required
                  pattern=".*\S.*"
                  name="title"
                  defaultValue={open?.title ?? trip.name}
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
              <label>
                Public description
                <textarea
                  required
                  name="details"
                  defaultValue={open?.details}
                />
              </label>
              <p className="muted">
                Your destination and listing details will be public. Leave out
                private contact information.
              </p>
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
    </div>
  );
}
