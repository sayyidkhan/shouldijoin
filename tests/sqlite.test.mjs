import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { openDatabase } from "../db/runtime.sqlite.ts";

test("SQLite batches roll back failures and survive reopening", async () => {
  const folder = mkdtempSync(join(tmpdir(), "shouldijoin-sqlite-"));
  const path = join(folder, "shouldijoin.sqlite");
  let database;
  try {
    const connection = new DatabaseSync(path);
    connection.exec("CREATE TABLE research (workspace TEXT, id TEXT, PRIMARY KEY(workspace,id))");
    connection.close();
    database = openDatabase(path);
    await database.batch([
      database.prepare("INSERT INTO research VALUES(?,?)").bind("a", "report"),
      database.prepare("INSERT INTO research VALUES(?,?)").bind("b", "report"),
    ]);
    await assert.rejects(database.batch([
      database.prepare("INSERT INTO research VALUES(?,?)").bind("c", "report"),
      database.prepare("INSERT INTO research VALUES(?,?)").bind("a", "report"),
    ]));
    assert.equal((await database.prepare("SELECT * FROM research").all()).results.length, 2);
    database.close();
    database = openDatabase(path);
    assert.deepEqual((await database.prepare("SELECT id FROM research WHERE workspace=?").bind("a").all()).results.map(row => row.id), ["report"]);
    assert.equal((await database.prepare("SELECT * FROM research WHERE workspace=?").bind("c").all()).results.length, 0);
  } finally {
    database?.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

test("Migration preserves all records and refuses to overwrite an existing database", () => {
  const folder = mkdtempSync(join(tmpdir(), "shouldijoin-migration-"));
  const source = join(folder, "engine.sqlite");
  const target = join(folder, "shouldijoin.sqlite");
  try {
    const run = (path, args = []) => execFileSync(process.execPath, ["scripts/migrate-sqlite.mjs", ...args], {
      env: { ...process.env, SHOULDIJOIN_DATABASE_PATH: path }, stdio: "pipe",
    });
    run(source);
    const connection = new DatabaseSync(source);
    connection.prepare("INSERT INTO research VALUES(?,?,?)").run("existing-workspace", "saved", '{"name":"Retained"}');
    connection.prepare("INSERT INTO workspace_imports VALUES(?)").run("existing-workspace");
    connection.close();
    const result = JSON.parse(run(target, [source]));
    assert.equal(result.recordsVerified, true);
    assert.throws(() => run(target, [source]), /Destination already exists/);
    const migrated = new DatabaseSync(target, { readOnly: true });
    assert.equal(migrated.prepare("SELECT payload FROM research WHERE workspace=?").get("existing-workspace").payload, '{"name":"Retained"}');
    assert.equal(migrated.prepare("SELECT count(*) AS n FROM workspace_imports").get().n, 1);
    migrated.close();
    assert.throws(() => openDatabase(join(folder, "missing.sqlite")), /Database is missing/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
