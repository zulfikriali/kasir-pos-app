import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { formatDateTime, formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function RiwayatPage() {
  const session = await requireSession();
  const q = db
    .select({
      id: schema.sales.id,
      invoiceNo: schema.sales.invoiceNo,
      total: schema.sales.total,
      paymentMethod: schema.sales.paymentMethod,
      status: schema.sales.status,
      buyerType: schema.sales.buyerType,
      delivery: schema.sales.delivery,
      deliveryFee: schema.sales.deliveryFee,
      createdAt: schema.sales.createdAt,
      cashier: schema.users.name,
    })
    .from(schema.sales)
    .leftJoin(schema.users, eq(schema.sales.userId, schema.users.id))
    .orderBy(desc(schema.sales.createdAt))
    .limit(100);
  // Kasir hanya melihat transaksinya sendiri
  const rows = await (session.role === "admin" ? q : q.where(eq(schema.sales.userId, session.userId)));

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Riwayat transaksi</h1>

      {/* HP: satu kartu per transaksi; seluruh kartu bisa diketuk */}
      <ul className="space-y-2 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link
              href={`/riwayat/${r.id}`}
              className="block rounded-xl border bg-white p-3 active:bg-slate-50 dark:bg-slate-900 dark:active:bg-slate-800"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold">{r.invoiceNo}</div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {formatDateTime(r.createdAt)} · {r.cashier ?? "—"} · <span className="capitalize">{r.paymentMethod}</span>
                  </div>
                </div>
                <div className={`shrink-0 text-right font-bold ${r.status === "batal" ? "text-slate-400 line-through" : ""}`}>
                  {formatRupiah(r.total)}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {r.status === "batal" ? (
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600 dark:bg-red-950/50 dark:text-red-400">Dibatalkan</span>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">Selesai</span>
                )}
                {r.buyerType === "tengkulak" && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">Tengkulak</span>
                )}
                {r.delivery && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                    Diantar {formatRupiah(r.deliveryFee)}
                  </span>
                )}
                <span className="ml-auto text-xs font-medium text-emerald-700 dark:text-emerald-400">Lihat struk ›</span>
              </div>
            </Link>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            Belum ada transaksi.
          </li>
        )}
      </ul>
      <div className="hidden overflow-x-auto rounded-xl border bg-white md:block dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-left text-slate-500 dark:text-slate-400">
            <tr>
              <th className="p-3">Invoice</th>
              <th className="p-3">Waktu</th>
              <th className="p-3">Kasir</th>
              <th className="p-3">Metode</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-3 font-medium">
                  {r.invoiceNo}
                  {r.buyerType === "tengkulak" && (
                    <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                      Tengkulak
                    </span>
                  )}
                  {r.delivery && (
                    <span
                      className="ml-2 rounded-full bg-sky-50 dark:bg-sky-950 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-300"
                      title={`Biaya antar ${formatRupiah(r.deliveryFee)}`}
                    >
                      Diantar
                    </span>
                  )}
                </td>
                <td className="p-3">{formatDateTime(r.createdAt)}</td>
                <td className="p-3">{r.cashier ?? "—"}</td>
                <td className="p-3 capitalize">{r.paymentMethod}</td>
                <td className="p-3">
                  {r.status === "batal" ? (
                    <span className="rounded-full bg-red-50 dark:bg-red-950/50 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">Dibatalkan</span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">Selesai</span>
                  )}
                </td>
                <td className={`p-3 text-right ${r.status === "batal" ? "text-slate-400 line-through" : ""}`}>
                  {formatRupiah(r.total)}
                </td>
                <td className="p-3 text-right">
                  <Link href={`/riwayat/${r.id}`} className="text-emerald-700 dark:text-emerald-400 hover:underline">
                    Lihat struk
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                  Belum ada transaksi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
