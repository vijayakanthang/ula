export function coverFor(place: string) {
  return /pondicherry|puducherry|varkala|gokarna|beach|goa\b|coast|kovalam|mahabalipuram/i.test(
    place,
  )
    ? "/coast.svg"
    : "/hills-mobile.webp";
}
