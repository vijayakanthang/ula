import { CalendarDays, Wallet, Images, ArrowRight } from "lucide-react";
import type { Shared } from "@/lib/domain/contracts";

export default function Welcome({ go, act, session }: Shared) {
  return (
    <div className="stack">
      <section className="hero welcome">
        <div className="stage">
          <i />
          Ula · Group travel
        </div>
        <h1>Travel together.</h1>
        <p>
          From the first idea to the last split, keep everyone on the same page.
        </p>
        <div className="row">
          <button
            className="primary"
            onClick={() => go(session.user ? "Trips" : "Account")}
          >
            Start a trip <ArrowRight size={17} />
          </button>
          <button onClick={() => act("select", { id: "demo" }).catch(() => {})}>
            Try Ooty
          </button>
        </div>
      </section>
      <div className="grid">
        {[
          {
            icon: CalendarDays,
            title: "Plan the days",
            text: "Add places, sort out stays and claim items on the shared packing list.",
            page: "Plan",
          },
          {
            icon: Wallet,
            title: "Share the cost",
            text: "Agree on a budget, split a bill and confirm payments together.",
            page: "Money",
          },
          {
            icon: Images,
            title: "Keep the memories",
            text: "Collect photos in a private album. Choose what goes into a public story.",
            page: "Memories",
          },
        ].map(({ icon: Icon, title, text, page }) => (
          <section key={page} className="card stack">
            <span className="tile">
              <Icon />
            </span>
            <h2>{title}</h2>
            <p>{text}</p>
            <button onClick={() => go(page)}>Open {page}</button>
          </section>
        ))}
      </div>
      <section className="card stack">
        <h2>Already have an invitation?</h2>
        <p>
          Use the link or enter your code to see the trip before joining. A
          personal claim link lets you keep expenses already recorded for you.
        </p>
        <div className="row">
          <button className="primary" onClick={() => go("Trips")}>
            Join with a code
          </button>
          <button onClick={() => go("Explore")}>Explore trips</button>
        </div>
      </section>
      <div className="row">
        <a href="/privacy">Privacy policy</a>
        <a href="/terms">Terms of use</a>
      </div>
    </div>
  );
}
