import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { RECEIPT_COLS, STORE_ADDRESS, STORE_NAME, STORE_PHONE } from "@/lib/config";
import { buildReceipt, type ReceiptLine } from "@/lib/receipt";
import type { SessionPayload } from "@/lib/session";

/** Baris struk sebuah transaksi (satu sumber untuk halaman struk dan cetak langsung). null bila tidak ada / bukan milik kasir ini. */
export async function loadSaleReceipt(
  id: number,
  session: SessionPayload,
): Promise<{ sale: typeof schema.sales.$inferSelect; lines: ReceiptLine[] } | null> {
  const [sale] = await db.select().from(schema.sales).where(eq(schema.sales.id, id));
  if (!sale) return null;
  if (session.role !== "admin" && sale.userId !== session.userId) return null;

  const items = await db
    .select()
    .from(schema.saleItems)
    .where(eq(schema.saleItems.saleId, id))
    .orderBy(asc(schema.saleItems.id));

  const lines = buildReceipt(
    {
      storeName: STORE_NAME,
      address: STORE_ADDRESS,
      phone: STORE_PHONE,
      createdAt: sale.createdAt,
      invoiceNo: sale.invoiceNo,
      buyerType: sale.buyerType,
      status: sale.status,
      voidReason: sale.voidReason,
      items,
      subtotal: sale.subtotal,
      discount: sale.discount,
      discountPercent: sale.discountPercent,
      delivery: sale.delivery,
      deliveryFee: sale.deliveryFee,
      deliveryUnitFee: sale.deliveryUnitFee,
      total: sale.total,
      paid: sale.paid,
      change: sale.change,
      paymentMethod: sale.paymentMethod,
    },
    RECEIPT_COLS,
  );
  return { sale, lines };
}
