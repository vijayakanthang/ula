import { useState } from "react";
import styles from "./discovery.module.css";
import { MapPin } from "lucide-react";

// Public town centres only. Never derive pins from a private plan.
const centres: Record<string, [number, number]> = {
  kodaikanal: [10.24, 77.49],
  ooty: [11.41, 76.69],
  varkala: [8.74, 76.72],
  pondicherry: [11.94, 79.81],
  puducherry: [11.94, 79.81],
  gokarna: [14.55, 74.32],
  kochi: [9.93, 76.27],
  chennai: [13.08, 80.27],
  munnar: [10.09, 77.06],
  alappuzha: [9.5, 76.34],
  alleppey: [9.5, 76.34],

  coorg: [12.42, 75.74],
  madikeri: [12.42, 75.74],
  hampi: [15.33, 76.46],
  bengaluru: [12.97, 77.59],
  bangalore: [12.97, 77.59],
  mumbai: [19.07, 72.87],
  delhi: [28.61, 77.21],
  goa: [15.49, 73.83],
  hyderabad: [17.38, 78.48],
  mysore: [12.3, 76.64],
  mysuru: [12.3, 76.64],
  chikmagalur: [13.32, 75.77],
  madurai: [9.92, 78.12],
  coonoor: [11.35, 76.79],
  paris: [48.86, 2.35],
  london: [51.51, -0.13],
  tokyo: [35.68, 139.69],
  singapore: [1.29, 103.85],
  bali: [-8.65, 115.21],
  bangkok: [13.75, 100.5],
  dubai: [25.2, 55.27],
  sydney: [-33.87, 151.21],
  "new york": [40.71, -74],
  rome: [41.9, 12.49],
  srinagar: [34.09, 74.8],
  manali: [32.24, 77.19],
  jaipur: [26.91, 75.78],
  kolkata: [22.57, 88.36],
};
function centre(place: string) {
  const text = " " + place.toLowerCase().replace(/[^a-z]+/g, " ") + " ";
  return Object.entries(centres).find(([key]) =>
    text.includes(" " + key + " "),
  )?.[1];
}
type Pin = { x: number; y: number; places: string[]; count: number };
type Entry = {
  place: string;
  path: string;
  item: { title: string; cost: number };
};
function clusters(entries: Entry[]) {
  const pins: Pin[] = [];
  for (const { place } of entries) {
    const coords = centre(place);
    if (!coords) continue;
    const [lat, lng] = coords;
    const x = (lng + 180) / 360,
      y = (90 - lat) / 180;
    // Keep clusters far enough apart for touch even on a 320px phone.
    const existing = pins.find(
      (p) => Math.abs(p.x - x) < 0.17 && Math.abs(p.y - y) < 0.33,
    );
    if (existing) {
      if (!existing.places.includes(place)) existing.places.push(place);
      existing.count++;
    } else pins.push({ x, y, count: 1, places: [place] });
  }
  return pins;
}
export default function RegionMap({
  entries,
  remember,
}: {
  entries: Entry[];
  remember: () => void;
}) {
  const [selected, select] = useState("");
  const pins = clusters(entries);
  const [region, focus] = useState("");
  const active = pins.find((p) => p.places.includes(region));
  const nearby = active
    ? entries.filter((e) => active.places.includes(e.place))
    : entries;
  const places = Array.from(new Set(nearby.map((e) => e.place)));
  const coords = places.includes(selected) && centre(selected);
  const [lat, lng] = coords || [0, 0];
  const results = coords ? nearby.filter((e) => e.place === selected) : nearby;
  return (
    <section className={styles.atlas} aria-label="Trip map">
      {coords ? (
        <iframe
          title={selected + " region map"}
          referrerPolicy="no-referrer"
          src={
            "https://www.openstreetmap.org/export/embed.html?" +
            new URLSearchParams({
              bbox: [lng - 0.1, lat - 0.07, lng + 0.1, lat + 0.07].join(","),
              layer: "mapnik",
              marker: [lat, lng].join(","),
            })
          }
        />
      ) : (
        <div className={styles.world}>
          {pins.map((pin) => (
            <button
              type="button"
              key={pin.places[0]}
              aria-pressed={active === pin}
              aria-label={"Trips near " + pin.places.join(", ")}
              style={{
                left: "clamp(22px, " + pin.x * 100 + "%, 100% - 22px)",
                top: "clamp(22px, " + pin.y * 100 + "%, 100% - 22px)",
              }}
              onClick={() => focus(active === pin ? "" : pin.places[0])}
            >
              {pin.count}
            </button>
          ))}
        </div>
      )}
      <p>
        Choose a town to open its local map. Pins use public town centres only.
      </p>
      <div className={styles.suggestions}>
        {(active || coords) && (
          <button
            onClick={() => {
              select("");
              focus("");
            }}
          >
            World map
          </button>
        )}
        {places.map((place) =>
          centre(place) ? (
            <button
              key={place}
              aria-pressed={selected === place}
              onClick={() => select(place)}
            >
              <MapPin size={16} />
              {place}
            </button>
          ) : (
            <a
              key={place}
              href={
                "https://www.openstreetmap.org/search?query=" +
                encodeURIComponent(place)
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {place} ↗
            </a>
          ),
        )}
      </div>
      {results.map(({ path, item, place }) => (
        <a key={path} href={path} onClick={remember}>
          {item.title}
          <small>
            {place} · ₹{Math.round(item.cost / 100).toLocaleString("en-IN")} per
            person
          </small>
        </a>
      ))}
    </section>
  );
}
