// Exercise the real discovery route with isolated synthetic local data.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { NextRequest } from "next/server";
import { GET } from "../src/app/api/discovery/route";
import { save } from "../src/server/store";
import assert from "node:assert/strict";
async function run() {
  assert(process.env.NETLIFY !== "true" && process.env.ULA_STORE !== "netlify");
  const cwd = process.cwd(),
    folder = mkdtempSync(join(tmpdir(), "ula-bench-"));
  try {
    process.chdir(folder);
    let at = 0;
    for (const count of [100, 1000, 10000]) {
      while (at < count) {
        const id = String(++at).padStart(6, "0");
        await save("trip-" + id, {
          trip: {
            id,
            place: "Ooty",
            members: [],
            photos: [],
            story:
              at % 5
                ? null
                : {
                    title: "Sample",
                    text: "Hill walks",
                    plan: [],
                    photoIds: [],
                    cost: 10000,
                  },
          },
          pending: {},
        });
      }
      const values: number[] = [];
      let bytes = 0;
      for (let i = 0; i < 21; i++) {
        const start = performance.now();
        const response = await GET(
          new NextRequest("http://localhost/api/discovery"),
        );
        const body = await response.text();
        if (i) values.push(performance.now() - start);
        assert.equal(JSON.parse(body).listings.length, 12);
        bytes = Buffer.byteLength(body);
      }
      console.log(
        count,
        "local trips,",
        bytes,
        "bytes, p95",
        values.sort((a, b) => a - b)[18].toFixed(2),
        "ms",
      );
    }
  } finally {
    process.chdir(cwd);
    rmSync(folder, { recursive: true, force: true });
  }
}
void run();
