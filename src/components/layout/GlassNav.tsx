"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  House,
  Compass,
  Plus,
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
  ["Create", "", Plus],
  ["My Trips", "/trips", BriefcaseBusiness],
  ["Profile", "/profile", UserRound],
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
  active: (typeof main)[number][0] | "Activity" | "Settings" | "Saved";
  activity?: ReactNode;
  inert?: boolean;
}) {
  const gate = (url: string) =>
    signedIn ? url : "/login?returnTo=" + encodeURIComponent(url);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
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
        {main.map(([label, url, Icon]) =>
          url ? (
            <a
              key={label}
              {...feedback(label)}
              aria-label={label}
              title={label}
              href={
                url.startsWith("/trips") || url === "/profile" ? gate(url) : url
              }
              aria-current={active === label ? "page" : undefined}
            >
              <Icon aria-hidden />
              <span>{label}</span>
            </a>
          ) : (
            <button
              key={label}
              {...feedback(label)}
              type="button"
              title={label}
              aria-label={label}
              aria-haspopup="dialog"
              className="createAction"
              onClick={() => {
                setOpen(true);
                dialog.current?.showModal();
              }}
            >
              <Icon aria-hidden />
              <span>{label}</span>
            </button>
          ),
        )}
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
              <h2>What are we planning?</h2>
              <button
                autoFocus
                aria-label="Close creation menu"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            {actions.map(([title, description, url, Icon]) => (
              <a
                key={title}
                href={gate(url)}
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
          </section>
        )}
      </dialog>
    </>
  );
}
