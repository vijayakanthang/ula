"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  House,
  Compass,
  Plus,
  MessageCircle,
  Images,
  BriefcaseBusiness,
  UserRound,
  Bell,
  Bookmark,
  Settings,
  Globe2,
  Lightbulb,
  Ticket,
  X,
  ChevronRight,
} from "lucide-react";

const main = [
  ["Home", "/", House],
  ["Explore", "/explore", Compass],
  ["Chat", "/chat", MessageCircle],
  ["My Trips", "/trips", BriefcaseBusiness],
  ["Account", "/profile", UserRound],
] as const;
const actions = [
  [
    "Plan a trip",
    "Travel with friends and family",
    "/trips/new",
    BriefcaseBusiness,
  ],
  [
    "Host an open trip",
    "Invite new travel companions",
    "/trips/new?mode=open",
    Globe2,
  ],
  [
    "Share a trip idea",
    "Find people who want to go",
    "/ideas?compose=1",
    Lightbulb,
  ],
  ["Join with a code", "Use a group invitation", "/trips/join", Ticket],
] as const;

export default function GlassNav({
  mobile = false,
  signedIn,
  active,
  activity,
  inert = false,
}: {
  mobile?: boolean;
  signedIn: boolean;
  active:
    (typeof main)[number][0] | "Profile" | "Activity" | "Settings" | "Saved";
  activity?: ReactNode;
  inert?: boolean;
}) {
  const gate = (url: string) =>
    signedIn ? url : "/login?returnTo=" + encodeURIComponent(url);
  // Touch browsers may defer :active until release. Keep navigation on click.
  const [pressed, setPressed] = useState<string>();
  const release = () => setPressed(undefined);
  const feedback = (label: string) =>
    mobile
      ? {
          "data-pressed": pressed === label || undefined,
          onPointerDown: (event: React.PointerEvent) => {
            if (event.pointerType === "touch" && event.isPrimary)
              setPressed(label);
          },
          onPointerUp: release,
          onPointerCancel: release,
          onLostPointerCapture: release,
        }
      : {};
  return (
    <>
      <nav
        className={mobile ? "bottom glassDock" : "glassRail"}
        aria-label={mobile ? "Main navigation" : "Global"}
        inert={inert}
      >
        {main.map(([label, url, Icon]) => (
          <a
            key={label}
            {...feedback(label)}
            aria-label={label}
            title={label}
            href={
              url.startsWith("/trips") || url === "/profile" || url === "/chat"
                ? gate(url)
                : url
            }
            aria-current={
              (active === "Profile" ? "Account" : active) === label
                ? "page"
                : undefined
            }
          >
            <Icon aria-hidden />
            <span>{label}</span>
          </a>
        ))}
        {!mobile && (
          <>
            {activity ||
              (signedIn && (
                <a
                  href="/activity"
                  aria-label="Activity"
                  title="Activity"
                  aria-current={active === "Activity" ? "page" : undefined}
                >
                  <Bell />
                  <span>Activity</span>
                </a>
              ))}
            <a
              href="/saved"
              aria-label="Saved"
              title="Saved"
              aria-current={active === "Saved" ? "page" : undefined}
            >
              <Bookmark />
              <span>Saved</span>
            </a>
            <a
              href={gate("/settings")}
              aria-label="Settings"
              title="Settings"
              aria-current={active === "Settings" ? "page" : undefined}
            >
              <Settings />
              <span>Settings</span>
            </a>
          </>
        )}
      </nav>
    </>
  );
}
export function CreateMenu({ trips }: { trips: import("./model").Trip[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [publish, setPublish] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Create"
        aria-haspopup="dialog"
        className="tripFab"
        onClick={() => {
          setPublish(false);
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Plus />
      </button>
      <dialog
        ref={dialog}
        className="createSheet"
        aria-label="What are we planning?"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        {open && (
          <section>
            <header>
              <h2>
                {publish
                  ? "Share a travel experience"
                  : "What are we planning?"}
              </h2>
              <button
                autoFocus
                aria-label="Close creation menu"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            {publish ? (
              <>
                <p>
                  Choose a trip to select memories, review consent and publish a
                  travelogue.
                </p>
                {trips.map((t) => (
                  <a key={t.id} href={"/trips/" + t.id + "/memories"}>
                    {t.name}
                    <ChevronRight />
                  </a>
                ))}
                {!trips.length && <a href="/trips/new">Plan your first trip</a>}
                <button onClick={() => setPublish(false)}>Back</button>
              </>
            ) : (
              <>
                {actions.map(([title, description, url, Icon]) => (
                  <a
                    key={title}
                    href={url}
                    onClick={() => dialog.current?.close()}
                  >
                    <Icon />
                    <span>
                      <strong>{title}</strong>
                      {description}
                    </span>
                    <ChevronRight size={18} />
                  </a>
                ))}
                <button
                  className="shareExperience"
                  onClick={() => setPublish(true)}
                >
                  <Images /> Share a travel experience{" "}
                  <ChevronRight size={18} />
                </button>
                <a href="/ideas?compose=1&question=1">
                  <MessageCircle />
                  <span>
                    <strong>Ask a travel question</strong>Get advice from
                    travellers
                  </span>
                  <ChevronRight size={18} />
                </a>
              </>
            )}
          </section>
        )}
      </dialog>
    </>
  );
}
