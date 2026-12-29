import { notFound } from "next/navigation";
import { guides } from "../guides";
import PublicShell from "../../PublicShell";
import { discoverable } from "../../search";
import { anonymousStory } from "../../storyReader";
import { coverFor } from "../../cover";
import s from "../../guide.module.css";
type Props = { params: Promise<{ place: string }> };
async function guide({ params }: Props) {
  const { place } = await params;
  return guides.find((g) => g.slug === place) ?? notFound();
}
export async function generateMetadata(props: Props) {
  const g = await guide(props);
  return discoverable(
    "/destinations/" + g.slug,
    g.name + " in " + g.days.length + " days · Ula",
    g.description,
  );
}
export default async function Destination(props: Props) {
  const g = await guide(props);
  const story = await anonymousStory(g.sample);
  return (
    <PublicShell directory>
      <article className={s.guide}>
        <header
          style={{
            backgroundImage:
              "linear-gradient(90deg,#143828f5,#143828aa),url(" +
              coverFor(g.name) +
              ")",
          }}
        >
          <strong>{g.days.length} day guide</strong>
          <h1>{g.name}</h1>
          <p>{g.description}</p>
        </header>
        {g.days.map((day, i) => (
          <section key={day}>
            <h2>Day {i + 1}</h2>
            <p>{day}</p>
          </section>
        ))}
        <section>
          <h2>Before you go</h2>
          <p>{g.tip}</p>
          {story ? (
            <a href={"/trips/public/" + story.id}>
              See the sample itinerary and costs →
            </a>
          ) : (
            <a href="/explore">Explore itineraries →</a>
          )}
        </section>
      </article>
    </PublicShell>
  );
}
