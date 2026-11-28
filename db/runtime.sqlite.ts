import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export class Statement {
  constructor(database: DatabaseSync, sql: string, values: SQLInputValue[] = []) {
    this.database = database;
    this.sql = sql;
    this.values = values;
  }
  database: DatabaseSync;
  sql: string;
  values: SQLInputValue[];

  bind(...values: SQLInputValue[]) {
    return new Statement(this.database, this.sql, values);
  }

  execute() {
    return this.database.prepare(this.sql).all(...this.values);
  }

  async all<T>() {
    return { results: this.execute() as T[] };
  }

  async run() {
    return this.database.prepare(this.sql).run(...this.values);
  }
}

export function openDatabase(path: string) {
  if (!existsSync(path)) throw new Error("Database is missing; initialise or restore it before starting.");
  const connection = new DatabaseSync(path);
  connection.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
  return {
    prepare: (sql: string) => new Statement(connection, sql),
    async batch(statements: Statement[]) {
      connection.exec("BEGIN IMMEDIATE");
      try {
        const result = statements.map(statement => {
          if (statement.database !== connection) throw new Error("Batch database mismatch.");
          return { results: statement.execute() };
        });
        connection.exec("COMMIT");
        return result;
      } catch (error) {
        connection.exec("ROLLBACK");
        throw error;
      }
    },
    close: () => connection.close(),
  };
}

let database: ReturnType<typeof openDatabase> | undefined;

export function getDatabase() {
  database ??= openDatabase(resolve(process.env.SHOULDIJOIN_DATABASE_PATH || ".data/shouldijoin.sqlite"));
  return database;
}
