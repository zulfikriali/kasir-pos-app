"use server";

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/auth";
import { computeDiscount } from "@/lib/discount";
import { db, schema } from "@/lib/db";
import { loadSaleReceipt } from "@/lib/sale-receipt";
import type { ReceiptLine } from "@/lib/receipt";

const checkoutSchema = z.object({
  items: z
    .array(z.object({ productId: z.number().int().positive(), qty: z.number().int().min(1).max(9999) }))
    .min(1, "Keranjang kosong"),
  // Diskon: nominal (rupiah, bulat) atau persen (0-100, maks. 2 desimal); dihitung ulang di server
  discountType: z.enum(["nominal", "persen"]).default("nominal"),
  discountValue: z.number().min(0).max(100_000_000).default(0),
  buyerType: z.enum(["umum", "tengkulak"]).default("umum"),
  delivery: z.boolean().default(false),
  // Angka yang diketik kasir: biaya tetap per pesanan (umum) atau tarif per item (tengkulak)
  deliveryFee: z.number().int().min(0).max(10_000_000).default(0),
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
  const { discountType, discountValue, paymentMethod, delivery, buyerType } = parsed.data;
  if (discountType === "nominal" && !Number.isInteger(discountValue)) {
    return { ok: false, error: "Diskon nominal harus bilangan bulat" };
  }
  if (discountType === "persen" && (discountValue > 100 || Math.round(discountValue * 100) / 100 !== discountValue)) {
    return { ok: false, error: "Diskon persen harus 0-100 (maksimal 2 angka desimal)" };
  }
  // Biaya antar hanya berlaku bila opsi kirim dicentang
  const enteredFee = delivery ? parsed.data.deliveryFee : 0;
  const perItem = delivery && buyerType === "tengkulak"; // tengkulak: biaya antar per item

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
      let totalQty = 0;
      const lines = rows.map((p) => {
        if (!p.active) throw new CheckoutError(`Produk "${p.name}" sudah tidak aktif`);
        const qty = qtyById.get(p.id)!;
        // Harga selalu dari database, bukan dari client. Tengkulak: harga tengkulak bila ada.
        const price = buyerType === "tengkulak" && p.tengkulakPrice != null ? p.tengkulakPrice : p.price;
        subtotal += price * qty;
        totalQty += qty;
        return { p, qty, price };
      });

      // Biaya antar: tengkulak = tarif x jumlah item; umum = biaya tetap per pesanan
      const deliveryFee = perItem ? enteredFee * totalQty : enteredFee;
      if (deliveryFee > 100_000_000) throw new CheckoutError("Biaya antar terlalu besar");

      if (discountType === "nominal" && discountValue > subtotal) {
        throw new CheckoutError("Diskon melebihi total belanja");
      }
      const discount = computeDiscount(subtotal, discountType, discountValue);
      const total = subtotal - discount + deliveryFee; // diskon hanya memotong harga barang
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
          discountPercent: discountType === "persen" && discountValue > 0 ? String(discountValue) : null,
          buyerType,
          delivery,
          deliveryFee,
          deliveryUnitFee: perItem ? enteredFee : null,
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
        lines.map(({ p, qty, price }) => ({
          saleId: sale.id,
          productId: p.id,
          name: p.name,
          price, // harga yang dipakai (umum atau tengkulak), disimpan sebagai snapshot
          cost: p.cost,
          qty,
          subtotal: price * qty,
        })),
      );

      return { saleId: sale.id, invoiceNo };
    });

    revalidatePath("/kasir");
    revalidatePath("/riwayat");
    revalidatePath("/");
    revalidatePath("/produk");
    return { ok: true, ...result };
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message };
    console.error("checkout gagal", e);
    return { ok: false, error: "Terjadi kesalahan saat memproses transaksi" };
  }
}

// Pembatalan transaksi (khusus admin): transaksi ditandai "batal" (tidak dihapus,
// agar jejak audit tetap ada) dan stok produk dikembalikan. Semuanya atomik.
export async function voidSale(
  saleId: number,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const cleanReason = reason.trim();
  if (!Number.isInteger(saleId)) return { ok: false, error: "Transaksi tidak valid" };
  if (cleanReason.length < 3) return { ok: false, error: "Alasan pembatalan wajib diisi" };
  if (cleanReason.length > 200) return { ok: false, error: "Alasan maksimal 200 karakter" };

  try {
    await db.transaction(async (tx) => {
      // Update bersyarat: hanya satu pembatalan yang bisa menang, mencegah stok dikembalikan dua kali
      const updated = await tx
        .update(schema.sales)
        .set({ status: "batal", voidedAt: new Date(), voidedBy: admin.userId, voidReason: cleanReason })
        .where(and(eq(schema.sales.id, saleId), eq(schema.sales.status, "selesai")))
        .returning({ id: schema.sales.id });
      if (updated.length === 0) throw new CheckoutError("Transaksi tidak ditemukan atau sudah dibatalkan");

      const items = await tx.select().from(schema.saleItems).where(eq(schema.saleItems.saleId, saleId));
      for (const it of items) {
        if (it.productId == null) continue;
        await tx
          .update(schema.products)
          .set({ stock: sql`${schema.products.stock} + ${it.qty}` })
          .where(and(eq(schema.products.id, it.productId), eq(schema.products.trackStock, true)));
      }
    });
  } catch (e) {
    if (e instanceof CheckoutError) return { ok: false, error: e.message };
    console.error("voidSale gagal", e);
    return { ok: false, error: "Terjadi kesalahan saat membatalkan transaksi" };
  }

  revalidatePath("/kasir");
  revalidatePath("/riwayat");
  revalidatePath(`/riwayat/${saleId}`);
  revalidatePath("/");
  revalidatePath("/produk");
  return { ok: true };
}

/** Baris struk untuk cetak langsung ke printer (kasir hanya boleh transaksinya sendiri). */
export async function getReceiptLines(saleId: number): Promise<ReceiptLine[] | null> {
  const session = await requireSession();
  if (!Number.isInteger(saleId)) return null;
  const r = await loadSaleReceipt(saleId, session);
  return r ? r.lines : null;
}
