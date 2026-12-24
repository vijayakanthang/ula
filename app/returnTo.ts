// Validate each decoding layer of the path without altering signed query values.
export function safeReturnTo(input: unknown): string {
  const fallback = "/trips";
  if (
    typeof input !== "string" ||
    input.length > 2048 ||
    /[\\\u0000-\u001f\u007f]/.test(input)
  )
    return fallback;
  try {
    const base = "https://ula.invalid";
    let path = input.split(/[?#]/, 1)[0];
    for (let i = 0; i < 5; i++) {
      if (!/^\/(?!\/)/.test(path) || /[\\\u0000-\u001f\u007f]/.test(path))
        return fallback;
      const url = new URL(path, base);
      if (
        url.origin !== base ||
        url.pathname.startsWith("//") ||
        /^\/(login|auth\/callback)\/?$/.test(url.pathname)
      )
        return fallback;
      const decoded = decodeURIComponent(path);
      if (decoded === path) return input;
      path = decoded;
    }
  } catch {}
  return fallback;
}
export function isAdult(date: unknown) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return false;
  const birthday = new Date(date + "T00:00:00Z");
  if (
    !Number.isFinite(birthday.getTime()) ||
    birthday.toISOString().slice(0, 10) !== date ||
    birthday.getUTCFullYear() < 1900
  )
    return false;
  birthday.setUTCFullYear(birthday.getUTCFullYear() + 18);
  return birthday.getTime() <= Date.now();
}
