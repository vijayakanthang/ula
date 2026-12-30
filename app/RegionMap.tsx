import { useState } from "react";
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
};
export default function RegionMap({ places }: { places: string[] }) {
  const [selected, select] = useState("");
  const centre = (place: string) =>
    Object.entries(centres).find(([key]) =>
      place
        .toLowerCase()
        .split(/[^a-z]+/)
        .includes(key),
    )?.[1];
  const coords = places.includes(selected) && centre(selected);
  const [lat, lng] = coords || [0, 0];
  return (
    <details
      className="regionMap"
      onToggle={(e) => {
        if (!e.currentTarget.open) select("");
      }}
    >
      <summary>Explore destinations on a map</summary>
      <p>Choose a region to load OpenStreetMap. Pins show town centres.</p>
      <div>
        {places.map((place) =>
          centre(place) ? (
            <button
              key={place}
              aria-pressed={place === selected}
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
      {coords && (
        <iframe
          title={selected + " region map"}
          referrerPolicy="no-referrer"
          loading="lazy"
          src={
            "https://www.openstreetmap.org/export/embed.html?" +
            new URLSearchParams({
              bbox: [lng - 0.1, lat - 0.07, lng + 0.1, lat + 0.07].join(","),
              layer: "mapnik",
              marker: [lat, lng].join(","),
            })
          }
        />
      )}
    </details>
  );
}
