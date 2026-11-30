"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export type AddCategoryResult = { ok: true; name: string } | { ok: false; error: string };

// Rapikan spasi berlebih: "  air   mineral " -> "air mineral"
const normalize = (v: string) => v.trim().replace(/\s+/g, " ");

export async function addCategory(rawName: string): Promise<AddCategoryResult> {
  await requireAdmin();
  const name = normalize(String(rawName ?? ""));
  if (name.length < 2) return { ok: false, error: "Nama kategori minimal 2 karakter" };
  if (name.length > 40) return { ok: false, error: "Nama kategori maksimal 40 karakter" };

  // Cek dulu tanpa membedakan huruf besar/kecil agar pesan errornya jelas
  const existing = await db
    .select({ name: schema.categories.name })
    .from(schema.categories)
    .where(sql`lower(${schema.categories.name}) = lower(${name})`)
    .limit(1);
  if (existing.length > 0) return { ok: false, error: `Kategori "${existing[0].name}" sudah ada` };

  try {
    await db.insert(schema.categories).values({ name });
  } catch (e) {
    const msg = e instanceof Error ? `${e.message} ${(e as { cause?: Error }).cause?.message ?? ""}` : "";
    if (msg.includes("categories_name_lower_idx")) return { ok: false, error: "Kategori sudah ada" };
    console.error("addCategory gagal", e);
    return { ok: false, error: "Gagal menambah kategori" };
  }
  revalidatePath("/produk");
  return { ok: true, name };
}
