"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export type AddCategoryResult = { ok: true; name: string } | { ok: false; error: string };

// Rapikan spasi berlebih: "  air   mineral " -> "air mineral"
const normalize = (v: string) => v.trim().replace(/\s+/g, " ");

function validateName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = normalize(String(raw ?? ""));
  if (name.length < 2) return { ok: false, error: "Nama kategori minimal 2 karakter" };
  if (name.length > 40) return { ok: false, error: "Nama kategori maksimal 40 karakter" };
  return { ok: true, name };
}

export async function addCategory(rawName: string): Promise<AddCategoryResult> {
  await requireAdmin();
  const v = validateName(rawName);
  if (!v.ok) return v;
  const name = v.name;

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

export type CategoryActionResult = { ok: true; name?: string } | { ok: false; error: string };

// Ubah nama kategori. Produk yang memakai kategori ini ikut diperbarui dalam satu transaksi.
export async function renameCategory(id: number, rawName: string): Promise<CategoryActionResult> {
  await requireAdmin();
  const v = validateName(rawName);
  if (!v.ok) return v;
  const name = v.name;
  if (!Number.isInteger(id)) return { ok: false, error: "Kategori tidak valid" };

  try {
    const result = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({ name: schema.categories.name })
        .from(schema.categories)
        .where(eq(schema.categories.id, id))
        .for("update");
      if (!current) return { ok: false as const, error: "Kategori tidak ditemukan" };
      if (current.name === name) return { ok: true as const, name };

      // Boleh mengubah huruf besar/kecil kategori sendiri, tetapi tidak boleh sama dengan kategori lain
      const clash = await tx
        .select({ id: schema.categories.id, name: schema.categories.name })
        .from(schema.categories)
        .where(sql`lower(${schema.categories.name}) = lower(${name}) AND ${schema.categories.id} <> ${id}`)
        .limit(1);
      if (clash.length > 0) return { ok: false as const, error: `Kategori "${clash[0].name}" sudah ada` };

      await tx.update(schema.categories).set({ name }).where(eq(schema.categories.id, id));
      await tx
        .update(schema.products)
        .set({ category: name })
        .where(sql`lower(${schema.products.category}) = lower(${current.name})`);
      return { ok: true as const, name };
    });
    if (result.ok) {
      revalidatePath("/produk");
      revalidatePath("/kasir");
    }
    return result;
  } catch (e) {
    const msg = e instanceof Error ? `${e.message} ${(e as { cause?: Error }).cause?.message ?? ""}` : "";
    if (msg.includes("categories_name_lower_idx")) return { ok: false, error: "Kategori sudah ada" };
    console.error("renameCategory gagal", e);
    return { ok: false, error: "Gagal mengubah kategori" };
  }
}

// Hapus kategori hanya bila belum dipakai produk mana pun (termasuk produk nonaktif).
// Pemeriksaan dan penghapusan dalam satu pernyataan agar tidak balapan dengan penyimpanan produk.
export async function deleteCategory(id: number): Promise<CategoryActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id)) return { ok: false, error: "Kategori tidak valid" };

  const deleted = await db
    .delete(schema.categories)
    .where(
      sql`${schema.categories.id} = ${id} AND NOT EXISTS (
        SELECT 1 FROM ${schema.products} WHERE lower(${schema.products.category}) = lower(${schema.categories.name})
      )`,
    )
    .returning({ id: schema.categories.id });

  if (deleted.length === 0) {
    const [row] = await db
      .select({ name: schema.categories.name })
      .from(schema.categories)
      .where(eq(schema.categories.id, id));
    if (!row) return { ok: false, error: "Kategori tidak ditemukan" };
    return {
      ok: false,
      error: `Kategori "${row.name}" masih dipakai produk. Pindahkan produknya ke kategori lain dulu.`,
    };
  }
  revalidatePath("/produk");
  return { ok: true };
}
