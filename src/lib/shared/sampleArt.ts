// Original, bundled illustrations are public artwork. Never substitute a
// member's private photo when a story has no approved cover.
export function sampleArt(id: string) {
  const start =
    id === "20693479-9feb-4292-bbed-505b433cab97"
      ? 1
      : id === "4e171636-4089-445c-a054-bc18a9f88f55"
        ? 7
        : 0;
  return start
    ? Array.from({ length: 6 }, (_, i) => "/assets/images/samples/" + (start + i) + ".webp")
    : [];
}
