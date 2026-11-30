import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { hashPassword } from "../lib/password";
import * as schema from "../lib/db/schema";

// Membuat akun admin awal (jika belum ada) dan contoh produk (opsional: SEED_DEMO=1)
async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diset");
  const username = (process.env.ADMIN_USERNAME ?? "admin").toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) throw new Error("ADMIN_PASSWORD wajib diset (min. 8 karakter)");

  const client = postgres(url, { max: 1, prepare: false });
  const db = drizzle(client, { schema });

  const [existing] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (existing) {
    console.log(`User "${username}" sudah ada, dilewati`);
  } else {
    await db.insert(schema.users).values({
      username,
      name: process.env.ADMIN_NAME ?? "Administrator",
      passwordHash: await hashPassword(password),
      role: "admin",
    });
    console.log(`Admin "${username}" dibuat`);
  }

  if (process.env.SEED_DEMO === "1") {
    await db
      .insert(schema.products)
      .values([
        { sku: "8991001", name: "Indomie Goreng", category: "Makanan", price: 3500, cost: 2900, stock: 120 },
        { sku: "8991002", name: "Aqua 600ml", category: "Minuman", price: 4000, cost: 3000, stock: 80 },
        { sku: "8991003", name: "Teh Botol Sosro", category: "Minuman", price: 5500, cost: 4400, stock: 48 },
        { sku: "8991004", name: "Kopi Sachet", category: "Minuman", price: 2000, cost: 1500, stock: 200 },
        { sku: "8991005", name: "Roti Tawar", category: "Makanan", price: 16000, cost: 13500, stock: 15 },
        { sku: "8991006", name: "Telur (butir)", category: "Sembako", price: 2500, cost: 2100, stock: 90 },
        { sku: "8991007", name: "Beras 5kg", category: "Sembako", price: 72000, cost: 66000, stock: 20 },
        { sku: "8991008", name: "Minyak Goreng 1L", category: "Sembako", price: 18000, cost: 16000, stock: 30 },
      ])
      .onConflictDoNothing();
    console.log("Produk contoh ditambahkan");
  }
  await client.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
