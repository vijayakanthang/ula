import type { DiscoverySettings } from "./Discovery";
import s from "./discovery.module.css";

const typeLabels = ["Any destination", "Hill station", "Beach", "City"];
const budget = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export default function DiscoveryFilters({
  filters,
  setFilters,
  open,
  children,
  reset,
  count,
}: {
  filters: DiscoverySettings;
  setFilters: (next: DiscoverySettings) => void;
  open: boolean;
  children: React.ReactNode;
  reset: () => void;
  count: number;
}) {
  return (
    <>
      {!open && (
        <>
          <fieldset>
            <legend>Budget per day</legend>
            <label>
              From {budget.format(filters.low)}
              <input
                type="range"
                min={0}
                max={10000}
                step={100}
                value={filters.low}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    low: Math.min(+e.target.value, filters.high),
                  })
                }
              />
            </label>
            <label>
              To{" "}
              {filters.high === 10000
                ? "any amount"
                : budget.format(filters.high)}
              <input
                type="range"
                min={0}
                max={10000}
                step={100}
                value={filters.high}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    high: Math.max(+e.target.value, filters.low),
                  })
                }
              />
            </label>
          </fieldset>
          {(["duration", "group"] as const).map((k) => (
            <fieldset key={k}>
              <legend>{k === "duration" ? "Duration" : "Group size"}</legend>
              <div className={s.pills}>
                {["Any", "1–2", "3–5", "6+"].map((n, i) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={filters[k] === i}
                    onClick={() => setFilters({ ...filters, [k]: i })}
                  >
                    {n}
                    {k === "duration" && i > 0 ? " days" : ""}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </>
      )}
      <label>
        Destination type
        <select
          value={filters.type}
          onChange={(e) => setFilters({ ...filters, type: +e.target.value })}
        >
          {typeLabels.map((label, i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Vibes</legend>
        {children}
      </fieldset>
      {!open && (
        <label>
          Sort by
          <select
            value={filters.sort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
          >
            {["Newest", "Popular", "Lowest budget"].map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </label>
      )}
      <div className={s.tools}>
        <button type="button" onClick={reset}>
          Clear filters
        </button>
        <button className="primary">Show trips ({count})</button>
      </div>
    </>
  );
}
