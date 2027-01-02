import { discoverable } from "@/lib/shared/search";
import PublicShell from "@/components/layout/PublicShell";
import s from "@/styles/modules/guide.module.css";
export const metadata = discoverable(
  "/about",
  "About Ula · Travel together",
  "Learn how Ula helps friends plan trips, find travel companions, split costs and publish travel stories.",
);
export default function About() {
  return (
    <PublicShell directory>
      <article className={s.guide}>
        <header>
          <strong>About Ula</strong>
          <h1>Travel together</h1>
          <p>
            From the first “who’s coming?” to the last shared photo, Ula gives
            your group one place to plan a trip.
          </p>
        </header>
        <section>
          <h2>Start with an idea</h2>
          <p>
            Browse travelogues for routes and budgets. Save a favourite or use
            its plan as a starting point for your own private trip.
          </p>
          <a href="/explore">Explore travelogues →</a>
        </section>
        <section>
          <h2>Choose your company</h2>
          <p>
            Invite friends privately or look for an open group. Ask about the
            pace and costs before you apply. A host reviews each request. Keep
            contact details and meeting points out of public posts.
          </p>
          <a href="/explore?mode=open">Find travel companions →</a>
        </section>
        <section>
          <h2>Decide what to share</h2>
          <p>
            Plan each day, chat, split expenses and collect photos with your
            trip members. When the trip ends, your group can publish a
            travelogue with selected stops and approved photos.
          </p>
          <a href="/trips#Sample">Try the Ooty demo →</a>
        </section>
      </article>
    </PublicShell>
  );
}
