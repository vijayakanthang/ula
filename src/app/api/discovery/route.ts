import { upcoming } from "@/server/upcoming";
import { identityProviders } from "@/server/providers";
import type { NextRequest } from "next/server";
import { identify } from "@/server/accounts";
import { listingPage } from "@/server/listingPage";
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const cursor = params.get("cursor");
  const id = params.get("id"),
    kind = params.get("kind");
  if (
    (cursor !== null &&
      (id !== null || !/^[a-z0-9_-]{1,100}$/i.test(cursor))) ||
    (id !== null && !/^[a-z0-9_-]{1,100}$/i.test(id)) ||
    (kind !== null && !["public", "open"].includes(kind))
  )
    return new Response(null, { status: 400 });
  const { user, account } = await identify(req);
  if (params.get("summary") === "upcoming") {
    return Response.json(
      { upcoming: user ? await upcoming(user.id, req.signal) : null },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  return Response.json(
    {
      ...(await listingPage(user?.id, id, kind, cursor)),
      phoneRequired: identityProviders().phone,
      trips: [],
      user: user
        ? {
            id: user.id,
            name: user.name,
            googleOnly: user.googleOnly,
            phoneVerified: !!account?.data.identities?.phone,
          }
        : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
