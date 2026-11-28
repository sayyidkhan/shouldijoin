import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, existsSync, chmodSync, readFileSync, renameSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";

if (process.argv.includes("--help")) {
  console.log("Usage: node scripts/migrate-sqlite.mjs [existing-database]\nCreates .data/shouldijoin.sqlite (or SHOULDIJOIN_DATABASE_PATH). Stop the app before migration. Existing destinations are never overwritten. Without a source, initialises the schema.");
  process.exit(0);
}
if (process.argv.length > 3) throw new Error("Expected at most one source database.");
const target = resolve(process.env.SHOULDIJOIN_DATABASE_PATH || ".data/shouldijoin.sqlite");
const temporary = target + ".migrating";
if (existsSync(target) || existsSync(temporary)) throw new Error("Destination already exists; refusing to overwrite it.");
mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
const quote = value => '"' + value.replaceAll('"', '""') + '"';
function verify(database) {
  if (database.prepare("PRAGMA integrity_check").all().some(row => row.integrity_check !== "ok")) {
    throw new Error("Database integrity check failed.");
  }
  if (database.prepare("PRAGMA foreign_key_check").all().length) throw new Error("Foreign key check failed.");
}
function inventory(database) {
  return database.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all().map(({ name, sql }) => {
    const rows = database.prepare("SELECT * FROM " + quote(name)).all().map(row => JSON.stringify(row)).sort();
    return { name, sql, count: rows.length, hash: createHash("sha256").update(JSON.stringify(rows)).digest("hex") };
  });
}
let source;
let destination;
try {
  if (process.argv[2]) {
    source = new DatabaseSync(resolve(process.argv[2]), { readOnly: true });
    verify(source);
    await backup(source, temporary);
    destination = new DatabaseSync(temporary);
    verify(destination);
    if (JSON.stringify(inventory(source)) !== JSON.stringify(inventory(destination))) throw new Error("Migrated schema or records differ.");
  } else {
    destination = new DatabaseSync(temporary);
    const journal = JSON.parse(readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"));
    destination.exec("BEGIN IMMEDIATE");
    for (const entry of journal.entries) {
      destination.exec(readFileSync(new URL("../drizzle/" + entry.tag + ".sql", import.meta.url), "utf8"));
    }
    destination.exec("COMMIT");
    verify(destination);
  }
  for (const table of ["company_reports", "research", "workspace_imports", "seed_versions"]) {
    destination.prepare("SELECT count(*) FROM " + quote(table)).get();
  }
  const counts = inventory(destination).filter(row => !row.name.startsWith("_")).map(({ name, count }) => ({ table: name, rows: count }));
  destination.close();
  destination = undefined;
  source?.close();
  source = undefined;
  chmodSync(temporary, 0o600);
  renameSync(temporary, target);
  console.log(JSON.stringify({ path: target, integrity: "ok", recordsVerified: Boolean(process.argv[2]), tables: counts }));
} catch (error) {
  destination?.close();
  source?.close();
  rmSync(temporary, { force: true });
  throw error;
}
