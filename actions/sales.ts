"use server";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";

const checkoutSchema = z.object({
  items: z
    .array(z.object({ productId: z.number().int().positive(), qty: z.number().int().min(1).max(9999) }))
    .min(1, "Keranjang kosong"),
  discount: z.number().int().min(0).default(0),
  paid: z.number().int().min(0),
  paymentMethod: z.enum(["tunai", "qris", "transfer"]),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutResult = { ok: true; saleId: number; invoiceNo: string } | { ok: false; error: string };

class CheckoutError extends Error {}

export async function checkout(input: CheckoutInput): Promise<CheckoutResult> {
  const session = await requireSession();
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { discount, paymentMethod } = parsed.data;

  // Gabungkan baris duplikat
  const qtyById = new Map<number, number>();
  for (const it of parsed.data.items) {
    qtyById.set(it.productId, (qtyById.get(it.productId) ?? 0) + it.qty);
  }

  try {
    const result = await db.transaction(async (tx) => {
      const ids = [...qtyById.keys()];
      const rows = await tx.select().from(schema.products).where(inArray(schema.products.id, ids));
      if (rows.length !== ids.length) throw new CheckoutError("Ada produk yang tidak ditemukan");

      let subtotal = 0;
      const lines = rows.map((p) => {
        if (!p.active) throw new CheckoutError(`Produk "${p.name}" sudah tidak aktif`);
        const qty = qtyById.get(p.id)!;
        subtotal += p.price * qty; // harga selalu dari database, bukan dari client
        return { p, qty };
      });

      if (discount > subtotal) throw new CheckoutError("Diskon melebihi total belanja");
      const total = subtotal - discount;
      const paid = paymentMethod === "tunai" ? parsed.data.paid : total;
      if (paid < total) throw new CheckoutError("Uang yang dibayarkan kurang");

      // Kurangi stok secara atomik; gagal bila stok tidak cukup
      for (const { p, qty } of lines) {
        if (!p.trackStock) continue;
        const updated = await tx
          .update(schema.products)
          .set({ stock: sql`${schema.products.stock} - ${qty}` })
          .where(and(eq(schema.products.id, p.id), gte(schema.products.stock, qty)))
          .returning({ id: schema.products.id });
        if (updated.length === 0) {
          throw new CheckoutError(`Stok "${p.name}" tidak cukup (sisa ${p.stock})`);
        }
      }

      const [sale] = await tx
        .insert(schema.sales)
        .values({
          userId: session.userId,
          subtotal,
          discount,
          total,
          paid,
          change: paid - total,
          paymentMethod,
        })
        .returning({ id: schema.sales.id, createdAt: schema.sales.createdAt });

      // Nomor invoice: INV-YYYYMMDD-00001 (zona waktu WIB)
      const ymd = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" })
        .format(sale.createdAt)
        .replaceAll("-", "");
      const invoiceNo = `INV-${ymd}-${String(sale.id).padStart(5, "0")}`;
      await tx.update(schema.sales).set({ invoiceNo }).where(eq(schema.sales.id, sale.id));

      await tx.insert(schema.saleItems).values(
        lines.map(({ p, qty }) => ({
          saleId: sale.id,
          productId: p.id,
          name: p.name,
          price: p.price,
          cost: p.cost,
          qty,
          subtotal: p.price * qty,
        })),
      );

      return { saleId: sale.id, invoiceNo };
    });

    revalidatePath("/");
    revalidatePath("/riwayat");
    revalidatePath("/laporan");
    revalidatePath("/produk");
    return { ok: true, ...result };
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message };
    console.error("checkout gagal", e);
    return { ok: false, error: "Terjadi kesalahan saat memproses transaksi" };
  }
}
