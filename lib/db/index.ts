import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { _sql?: ReturnType<typeof postgres> };

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diset");
  return postgres(url, {
    // Aman untuk connection pooler (Neon / Vercel Postgres / Supabase pgbouncer)
    prepare: false,
    max: process.env.VERCEL ? 1 : 10,
    idle_timeout: 20,
  });
}

const sql = (globalForDb._sql ??= createClient());
export const db = drizzle(sql, { schema });
export { schema };
