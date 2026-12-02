"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";

const productSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(120),
  sku: z.string().trim().max(60).optional().transform((v) => v || null),
  category: z.string().trim().min(1, "Pilih kategori").max(60),
  price: z.coerce.number().int().min(0, "Harga jual tidak valid"),
  // Kosong = sama dengan harga jual
  tengkulakPrice: z
    .union([z.literal(""), z.coerce.number().int().min(0, "Harga tengkulak tidak valid")])
    .transform((v) => (v === "" ? null : v)),
  cost: z.coerce.number().int().min(0, "Harga modal tidak valid").default(0),
  stock: z.coerce.number().int().min(0, "Stok tidak valid").default(0),
  trackStock: z.boolean(),
});

export type ProductFormState = { error?: string; ok?: boolean; values?: Record<string, string> };

function parse(formData: FormData) {
  return productSchema.safeParse({
    name: formData.get("name"),
    sku: formData.get("sku") ?? "",
    category: formData.get("category") ?? "",
    price: formData.get("price"),
    tengkulakPrice: String(formData.get("tengkulakPrice") ?? "").trim(),
    cost: formData.get("cost") || 0,
    stock: formData.get("stock") || 0,
    trackStock: formData.get("trackStock") === "on",
  });
}

function dbError(e: unknown): string {
  const msg = e instanceof Error ? `${e.message} ${(e as { cause?: Error }).cause?.message ?? ""}` : "";
  if (msg.includes("products_sku_unique")) return "SKU / barcode sudah dipakai produk lain";
  return "Gagal menyimpan produk";
}

// Isian yang dikirim dikembalikan saat gagal, agar form tidak kosong kembali
// (React mereset form setelah aksi selesai).
function echo(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["name", "sku", "price", "tengkulakPrice", "cost", "stock", "trackStock"]) {
    out[k] = String(formData.get(k) ?? "");
  }
  return out;
}

export async function saveProduct(
  _prev: ProductFormState | undefined,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin();
  const fail = (error: string): ProductFormState => ({ error, values: echo(formData) });

  const parsed = parse(formData);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  if (parsed.data.tengkulakPrice != null && parsed.data.tengkulakPrice > parsed.data.price) {
    return fail("Harga tengkulak tidak boleh lebih tinggi dari harga jual");
  }

  // Kategori harus salah satu dari daftar (dipakai nama persis seperti tersimpan)
  const [cat] = await db
    .select({ name: schema.categories.name })
    .from(schema.categories)
    .where(sql`lower(${schema.categories.name}) = lower(${parsed.data.category})`)
    .limit(1);
  if (!cat) return fail("Kategori tidak valid. Pilih dari daftar atau tambahkan dulu.");
  parsed.data.category = cat.name;

  const id = Number(formData.get("id") || 0);
  try {
    if (id) {
      await db.update(schema.products).set(parsed.data).where(eq(schema.products.id, id));
    } else {
      await db.insert(schema.products).values(parsed.data);
    }
  } catch (e) {
    return fail(dbError(e));
  }
  revalidatePath("/produk");
  revalidatePath("/kasir");
  return { ok: true };
}

// Produk yang sudah pernah terjual tidak dihapus, hanya dinonaktifkan,
// supaya riwayat transaksi tetap utuh.
export async function setProductActive(id: number, active: boolean) {
  await requireAdmin();
  await db.update(schema.products).set({ active }).where(eq(schema.products.id, id));
  revalidatePath("/produk");
  revalidatePath("/kasir");
}
