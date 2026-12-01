import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { formatDateTime, formatRupiah } from "@/lib/format";
import { PrintButton, VoidButton } from "./actions";
import { STORE_NAME } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function StrukPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [sale] = await db.select().from(schema.sales).where(eq(schema.sales.id, id));
  if (!sale) notFound();
  if (session.role !== "admin" && sale.userId !== session.userId) notFound();

  const items = await db
    .select()
    .from(schema.saleItems)
    .where(eq(schema.saleItems.saleId, id))
    .orderBy(asc(schema.saleItems.id));
  const [cashier] = sale.userId
    ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, sale.userId))
    : [];

  return (
    <div className="mx-auto max-w-xs space-y-3">
      <div className="no-print flex justify-end gap-2">
        {session.role === "admin" && sale.status === "selesai" && <VoidButton saleId={sale.id} />}
        <PrintButton />
      </div>
      {sale.status === "batal" && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-700 dark:text-red-300">
          <div className="font-bold">TRANSAKSI DIBATALKAN</div>
          <div>{sale.voidedAt ? formatDateTime(sale.voidedAt) : ""}</div>
          <div>Alasan: {sale.voidReason}</div>
        </div>
      )}
      <div className={`space-y-2 rounded-lg border bg-white dark:bg-slate-900 p-4 font-mono text-xs ${sale.status === "batal" ? "opacity-60" : ""}`}>
        <div className="text-center">
          <div className="text-base font-bold">{STORE_NAME}</div>
          <div>{formatDateTime(sale.createdAt)}</div>
          <div>{sale.invoiceNo}</div>
          <div>Kasir: {cashier?.name ?? "—"}</div>
          {sale.buyerType === "tengkulak" && <div className="font-bold">PEMBELI: TENGKULAK</div>}
          {sale.delivery && <div className="font-bold">** DIANTAR **</div>}
        </div>
        <hr className="border-dashed" />
        {items.map((it) => (
          <div key={it.id}>
            <div>{it.name}</div>
            <div className="flex justify-between">
              <span>
                {it.qty} x {formatRupiah(it.price)}
              </span>
              <span>{formatRupiah(it.subtotal)}</span>
            </div>
          </div>
        ))}
        <hr className="border-dashed" />
        <Line label="Subtotal" value={formatRupiah(sale.subtotal)} />
        {sale.discount > 0 && (
          <Line
            label={sale.discountPercent != null ? `Diskon (${String(Number(sale.discountPercent)).replace(".", ",")}%)` : "Diskon"}
            value={`-${formatRupiah(sale.discount)}`}
          />
        )}
        {sale.delivery && (
          <Line
            label={
              sale.deliveryUnitFee != null
                ? `Biaya antar (${items.reduce((n, it) => n + it.qty, 0)} x ${formatRupiah(sale.deliveryUnitFee)})`
                : "Biaya antar"
            }
            value={formatRupiah(sale.deliveryFee)}
          />
        )}
        <Line label="TOTAL" value={formatRupiah(sale.total)} bold />
        <Line label={`Bayar (${sale.paymentMethod})`} value={formatRupiah(sale.paid)} />
        <Line label="Kembali" value={formatRupiah(sale.change)} />
        <hr className="border-dashed" />
        <div className="text-center">Terima kasih atas kunjungan Anda</div>
      </div>
    </div>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "text-sm font-bold" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
