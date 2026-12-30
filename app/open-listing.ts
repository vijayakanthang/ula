export const expectations = [
  ["Month", "March or April"],
  ["Departure city", "Chennai"],
  ["Duration", "3 days"],
  ["Pace", "Early starts, easy walks"],
  ["Shared costs", "Split fuel equally, pay for your own meals"],
] as const;

// Keep the public description readable for clients that only support plain text.
export function listingDetails(form: FormData) {
  const lines = expectations.flatMap(([key]) => {
    const value = String(form.get(key) ?? "").trim();
    return value ? [key + ": " + value] : [];
  });
  return [lines.join("\n"), String(form.get("details") ?? "").trim()]
    .filter(Boolean)
    .join("\n\n");
}

export function readDetails(details = ""): Record<string, string> {
  const separator = details.indexOf("\n\n");
  if (separator < 0) return { details };
  const result: Record<string, string> = {
    details: details.slice(separator + 2),
  };
  for (const line of details.slice(0, separator).split("\n")) {
    const key = expectations.find(([name]) =>
      line.startsWith(name + ": "),
    )?.[0];
    if (!key || key in result) return { details };
    result[key] = line.slice(key.length + 2);
  }
  return result;
}
