"use client";
import { useEffect, useState } from "react";
import { Hosted, Following, type Card } from "./Hosted";
import { covers, type TravellerProfile } from "./covers";
import a from "@/styles/modules/account.module.css";
import PublicShell from "@/components/layout/PublicShell";
import s from "@/styles/modules/ideas.module.css";
type Data = {
  trips?: Card[];
  featured?: Card[];
  reserved?: string;
  user?: { id: string; name: string };
  profile: TravellerProfile;
  blocked?: boolean;
  own?: boolean;
  following: boolean | string[];
  seen: number;
  inbox: { time: number; kind: string; thread: string }[];
  reports: string[];
};
export default function Community({ handle }: { handle?: string }) {
  const url =
    "/api/community" + (handle ? "?handle=" + encodeURIComponent(handle) : "");
  const [data, set] = useState<Data>();
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [status, announce] = useState("");
  const [guest, login] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    warn("");
    fetch(url, { signal: c.signal })
      .then(async (r) => {
        if (r.status === 401) login(true);
        const body = await r.json();
        if (!r.ok) throw Error(body.message);
        set(body);
      })
      .catch((e) => {
        if (!c.signal.aborted) warn(e.message);
      });
    return () => c.abort();
  }, [url]);
  async function act(
    action: string,
    form?: HTMLFormElement,
    slug = handle,
    trip?: Card,
  ) {
    if (busy) return;
    lock(true);
    warn("");
    announce("");
    try {
      const r = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          id: trip?.id,
          kind: trip?.kind,
          handle: slug,
          ...(form ? Object.fromEntries(new FormData(form)) : {}),
        }),
      });
      if (!r.ok) throw Error((await r.json()).message);
      const fresh = await fetch(url);
      if (!fresh.ok) throw Error("Refresh to view changes.");
      set(await fresh.json());
      announce(
        action === "report"
          ? "Reported and blocked."
          : action === "hide"
            ? "Profile hidden."
            : "Changes saved.",
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  const profile = data?.profile;
  const signIn = (
    <a
      className={s.primary}
      href={
        "/login?returnTo=" +
        encodeURIComponent(handle ? "/u/" + handle : "/community")
      }
    >
      Sign in to continue
    </a>
  );
  return (
    <PublicShell user={data?.user} directory>
      <section className={s.board} aria-busy={busy}>
        {handle ? (
          <a href="/ideas">← Trip ideas</a>
        ) : (
          <a href="/profile">← My profile</a>
        )}
        {error && <p role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
        {guest && signIn}
        {!data && !error && <p>Loading community…</p>}
        {data &&
          profile &&
          (handle ? (
            <article>
              {!data.blocked && (
                <div
                  className={a.publicCover}
                  style={{
                    backgroundImage:
                      "url(" + covers[profile.cover || "hills"] + ")",
                  }}
                  aria-hidden="true"
                />
              )}
              <h1>{profile.name || "Blocked traveller"}</h1>
              <strong>@{profile.handle}</strong>
              <p>{profile.bio}</p>
              {profile.interests && (
                <p className={a.interests}>{profile.interests}</p>
              )}
              <Hosted trips={data.trips ?? []} />
              {!data.user ? (
                signIn
              ) : data.own ? (
                <a href="/community">Edit public profile</a>
              ) : data.blocked ? (
                <button disabled={busy} onClick={() => act("unblock")}>
                  Unblock
                </button>
              ) : (
                <div>
                  <button
                    disabled={busy}
                    className={s.primary}
                    onClick={() => act(data.following ? "unfollow" : "follow")}
                  >
                    {data.following ? "Unfollow" : "Follow traveller"}
                  </button>
                  <button disabled={busy} onClick={() => act("block")}>
                    Block
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Report this profile for moderator review and block it?",
                        )
                      )
                        void act("report");
                    }}
                  >
                    Report and block
                  </button>
                </div>
              )}
            </article>
          ) : (
            <>
              <h1>Edit public profile</h1>
              <a href="/activity">See your activity →</a>
              <form
                key={profile.handle || "hidden"}
                onSubmit={(e) => {
                  e.preventDefault();
                  void act("publish", e.currentTarget);
                }}
              >
                <h2>Traveller profile</h2>
                <p>
                  Publishing makes these fields visible to anyone. New ideas and
                  replies will link to this profile. Keep personal contact
                  details private.
                </p>
                <label>
                  Public handle
                  <input
                    name="handle"
                    required
                    pattern="[a-z][a-z0-9_]{2,23}"
                    maxLength={24}
                    readOnly={!!data.reserved}
                    defaultValue={data.reserved}
                    placeholder="nila_travels"
                  />
                </label>
                <small>
                  Choose carefully. This handle is permanent. 3–24 lowercase
                  letters, numbers or underscores. Start with a letter.
                </small>
                <label>
                  Public name
                  <input
                    required
                    name="name"
                    defaultValue={profile.name || data.user?.name}
                    maxLength={60}
                  />
                </label>
                <label>
                  About your travels
                  <textarea
                    name="bio"
                    defaultValue={profile.bio}
                    maxLength={200}
                    placeholder="Slow rail journeys and coastal walks"
                  />
                </label>
                <label>
                  Travel interests
                  <input
                    name="interests"
                    defaultValue={profile.interests}
                    maxLength={80}
                    placeholder="Hiking, train journeys, local food"
                  />
                </label>
                <fieldset className={a.coverChoices}>
                  <legend>Profile cover</legend>
                  {Object.entries(covers).map(([key, url]) => (
                    <label key={key}>
                      <input
                        type="radio"
                        name="cover"
                        value={key}
                        defaultChecked={(profile.cover || "hills") === key}
                      />
                      <span style={{ backgroundImage: "url(" + url + ")" }} />
                      {key}
                    </label>
                  ))}
                </fieldset>
                <button disabled={busy} className={s.primary}>
                  {profile.handle ? "Update profile" : "Publish profile"}
                </button>
                {profile.handle && (
                  <>
                    <a href={"/u/" + profile.handle}>View @{profile.handle}</a>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act("hide")}
                    >
                      Hide profile
                    </button>
                  </>
                )}
              </form>
              {profile.handle && (
                <article>
                  <h2>Featured trips</h2>
                  <p>
                    Choose “Feature on my public profile” on any public trip you
                    host. Each link stays active while that listing is public,
                    including if you publish it again. Hiding your profile
                    removes all links.
                  </p>
                  {data.featured?.map((t) => (
                    <div key={t.kind + t.id}>
                      {t.title ? (
                        <a href={"/trips/" + t.kind + "/" + t.id}>{t.title}</a>
                      ) : (
                        <span>Unavailable trip</span>
                      )}
                      <button
                        disabled={busy}
                        onClick={() =>
                          act("unfeature", undefined, undefined, t)
                        }
                      >
                        Remove link
                      </button>
                    </div>
                  ))}
                </article>
              )}
              <article>
                <h2 id="following">Following</h2>
                {Array.isArray(data.following) && data.following.length > 0 && (
                  <Following key={data.following.join(",")} />
                )}
                {Array.isArray(data.following) &&
                  data.following.map((name) => (
                    <div key={name}>
                      <a href={"/u/" + name}>@{name}</a>
                      <button
                        disabled={busy}
                        onClick={() => act("unfollow", undefined, name)}
                      >
                        Unfollow
                      </button>
                    </div>
                  ))}
                {Array.isArray(data.following) && !data.following.length && (
                  <p>
                    Open a traveller’s profile from Trip ideas to follow them.
                  </p>
                )}
              </article>
              {!!data.reports?.length && (
                <article>
                  <h2>Reported profiles</h2>
                  {data.reports.map((name) => (
                    <a href={"/u/" + name} key={name}>
                      @{name}
                    </a>
                  ))}
                </article>
              )}
            </>
          ))}
      </section>
    </PublicShell>
  );
}
