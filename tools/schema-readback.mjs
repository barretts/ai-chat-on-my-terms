// Compares a real install's schema with the checked-in snapshot. Reads sqlite_master only; no rows.
//   node tools/schema-readback.mjs <path to locallab.db> packages/schema/migrations/fixtures/app-schema.snapshot.json
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const [dbPath, snapshotPath] = process.argv.slice(2);
const norm = (sql) =>
  sql.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").trim();
const db = new DatabaseSync(dbPath, { readOnly: true });
const rows = db
  .prepare(
    "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'",
  )
  .all();
const real = new Map(
  rows.map((r) => [`${r.type}:${r.name}`, r.sql ? norm(r.sql) : null]),
);
const snap = new Map(
  JSON.parse(readFileSync(snapshotPath, "utf8")).map((r) => [
    `${r.type}:${r.name}`,
    r.sql,
  ]),
);
const onlyReal = [...real.keys()].filter((k) => !snap.has(k));
const missing = [...snap.keys()].filter((k) => !real.has(k));
const differ = [...real.keys()].filter(
  (k) => snap.has(k) && snap.get(k) !== real.get(k),
);
console.log(`install: ${real.size} objects; snapshot: ${snap.size}`);
console.log(
  `in the install but not the snapshot (${onlyReal.length}):`,
  onlyReal.join(", "),
);
console.log(
  `in the snapshot, not yet created in this install (${missing.length}):`,
  missing.join(", "),
);
console.log(`same name, different SQL (${differ.length}):`);
for (const k of differ)
  console.log(
    `- ${k}\n    install:  ${real.get(k)}\n    snapshot: ${snap.get(k)}`,
  );
