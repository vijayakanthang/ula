import { setEnvironmentContext } from "@netlify/blobs";
import postgres from "postgres";
import { collect, reconcile, sandbox } from "./rehearsal.ts";

async function run() {
  const [mode = "rehearse", source = "local"] = process.argv.slice(2);
  if (
    !["rehearse", "verify", "import"].includes(mode) ||
    !["local", "netlify"].includes(source)
  )
    throw Error();
  if (source === "netlify") {
    const token = process.env.NETLIFY_AUTH_TOKEN;
    if (!token) throw Error();
    setEnvironmentContext({
      siteID: "c2d0011d-9393-4d06-9841-cba907598347",
      token,
    });
  } else if (process.env.NETLIFY === "true") throw Error();
  process.env.ULA_STORE = source;
  const store = await import("../src/server/store.ts");
  const { batch, skipped, checkSource, blockedByInlineMedia } = await collect(
    store,
    mode === "rehearse",
  );
  if (!batch.trips.length) throw Error("No source trips");
  if (mode === "rehearse") {
    const db = await sandbox();
    try {
      const counts = await db.transaction((tx) =>
        reconcile(tx.query.bind(tx), batch, "import"),
      );
      await reconcile(db.query.bind(db), batch, "verify");
      await checkSource();
      if (blockedByInlineMedia) process.exitCode = 2;
      return { mode, source, skipped, counts, blockedByInlineMedia };
    } finally {
      await db.close();
    }
  }
  const url = process.env.ULA_STAGING_DATABASE_URL;
  if (
    !url ||
    process.env.ULA_STAGING_ONLY !== "yes" ||
    [process.env.DATABASE_URL, process.env.DIRECT_URL].includes(url)
  )
    throw Error();
  const host = new URL(url).hostname;
  if (
    host.includes("qhhburqsuqcbphksvkav") ||
    decodeURIComponent(url).includes("qhhburqsuqcbphksvkav")
  )
    throw Error();
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ssl: { rejectUnauthorized: true },
    onnotice: () => {},
  });
  try {
    await checkSource();
    const counts = await sql.begin(
      mode === "verify"
        ? "isolation level repeatable read read only"
        : "isolation level serializable",
      async (tx) => {
        await tx.unsafe("set local lock_timeout = '5s'");
        if (mode === "import")
          await tx.unsafe(
            "lock table ula.profiles,ula.trips,ula.memberships,ula.itinerary_items,ula.expenses,ula.payments,ula.messages,ula.photos in share row exclusive mode",
          );
        const counts = await reconcile(
          async (sql, params) => ({ rows: await tx.unsafe(sql, params) }),
          batch,
          mode,
        );
        await checkSource();
        return counts;
      },
    );
    return { mode, source, skipped, counts };
  } finally {
    await sql.end();
  }
}
// Error details can contain data values, database endpoints or authentication material.
try {
  console.log(JSON.stringify(await run()));
} catch (error) {
  const safe = [
    "Missing record or version",
    "Trip key mismatch",
    "Source changed during export",
    "Source inventory changed",
    "Target must be empty",
    "No source trips",
    "Photo requires a trip-scoped storage key",
  ];
  console.error(
    "Trip migration stopped.",
    safe.includes(error.message)
      ? error.message
      : "Check configuration, source validation and staging constraints.",
  );
  process.exitCode = 1;
}
