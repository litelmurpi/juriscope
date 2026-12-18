import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let database: NeonHttpDatabase<typeof schema> | PostgresJsDatabase<typeof schema> | undefined;

export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) return;

  if (!database) {
    const host = new URL(url).hostname;
    database = ["localhost", "127.0.0.1", "[::1]"].includes(host)
      ? drizzlePostgres(postgres(url, { prepare: false }), { schema })
      : drizzleNeon(neon(url), { schema });
  }
  return database;
}
