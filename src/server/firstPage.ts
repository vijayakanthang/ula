import { cookies } from "next/headers";
import { listingPage } from "@/server/listingPage";
// Keep authenticated discovery client-side so the first frame respects blocks.
// Slow storage must not hold up the entire navigation shell.
export async function firstPage() {
  if ((await cookies()).has("ula")) return;
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const page = await Promise.race([
      listingPage(undefined, null, null, null, abort.signal),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => {
          abort.abort();
          resolve(undefined);
        }, 800);
      }),
    ]);
    return page?.listings.length ? page : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}
