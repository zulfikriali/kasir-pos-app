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
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Invoice</th>
              <th className="p-3">Waktu</th>
              <th className="p-3">Kasir</th>
              <th className="p-3">Metode</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-3 font-medium">{r.invoiceNo}</td>
                <td className="p-3">{formatDateTime(r.createdAt)}</td>
                <td className="p-3">{r.cashier ?? "—"}</td>
                <td className="p-3 capitalize">{r.paymentMethod}</td>
                <td className="p-3 text-right">{formatRupiah(r.total)}</td>
                <td className="p-3 text-right">
                  <Link href={`/riwayat/${r.id}`} className="text-emerald-700 hover:underline">
                    Lihat struk
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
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
