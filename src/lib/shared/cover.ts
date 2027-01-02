export function coverFor(place: string) {
  return /pondicherry|puducherry|varkala|gokarna|beach|goa\b|coast|kovalam|mahabalipuram/i.test(
    place,
  )
    ? "/assets/images/heroes/coast.svg"
    : "/assets/images/heroes/hills-mobile.webp";
}
