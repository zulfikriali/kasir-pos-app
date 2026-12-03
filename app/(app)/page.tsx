import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";
import { formatRupiah } from "@/lib/format";
import { DailyView, type DayPoint } from "@/components/DailyView";
import { lastDays } from "@/lib/chart";

export const dynamic = "force-dynamic";

// Semua pengelompokan hari memakai zona waktu WIB
const DAY = sql`(s.created_at AT TIME ZONE 'Asia/Jakarta')::date`;
const TODAY = sql`(now() AT TIME ZONE 'Asia/Jakarta')::date`;

type Row = Record<string, string | number>;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ hari?: string }> }) {
  // Halaman utama: Dashboard untuk admin; akun kasir langsung ke layar Kasir (tidak boleh melihat keuntungan)
  const session = await requireSession();
  if (session.role !== "admin") redirect("/kasir");
  const sp = await searchParams;
  const hari = Number(sp.hari) === 30 ? 30 : 7;

  const daily = (await db.execute(sql`
    SELECT ${DAY} AS day,
           count(DISTINCT s.id)::int AS trx,
           coalesce(sum(s.total), 0)::int AS revenue,
           coalesce(sum(s.delivery_fee), 0)::int AS delivery_fee,
           -- keuntungan = (harga jual - modal) barang - diskon + biaya antar (diantar pegawai sendiri, uang masuk toko)
           (coalesce(sum(p.profit), 0) + coalesce(sum(s.delivery_fee), 0) - coalesce(sum(s.discount), 0))::int AS profit
    FROM sales s
    LEFT JOIN (
      SELECT sale_id, sum((price - cost) * qty) AS profit FROM sale_items GROUP BY sale_id
    ) p ON p.sale_id = s.id
    WHERE s.status = 'selesai' AND ${DAY} > ${TODAY} - ${hari}::int
    GROUP BY 1 ORDER BY 1 DESC
  `)) as unknown as Row[];

  const byBuyer = (await db.execute(sql`
    SELECT s.buyer_type AS buyer,
           count(DISTINCT s.id)::int AS trx,
           coalesce(sum(s.total), 0)::int AS revenue,
           (coalesce(sum(p.profit), 0) + coalesce(sum(s.delivery_fee), 0) - coalesce(sum(s.discount), 0))::int AS profit
    FROM sales s
    LEFT JOIN (
      SELECT sale_id, sum((price - cost) * qty) AS profit FROM sale_items GROUP BY sale_id
    ) p ON p.sale_id = s.id
    WHERE s.status = 'selesai' AND ${DAY} > ${TODAY} - ${hari}::int
    GROUP BY 1 ORDER BY 1
  `)) as unknown as Row[];

  const top = (await db.execute(sql`
    SELECT i.name, sum(i.qty)::int AS qty, sum(i.subtotal)::int AS revenue
    FROM sale_items i JOIN sales s ON s.id = i.sale_id
    WHERE s.status = 'selesai' AND ${DAY} > ${TODAY} - 30
    GROUP BY i.name ORDER BY qty DESC LIMIT 10
  `)) as unknown as Row[];

  const lowStock = (await db.execute(sql`
    SELECT name, stock FROM products
    WHERE active AND track_stock AND stock <= 5 ORDER BY stock, name LIMIT 20
  `)) as unknown as Row[];

  // Produk aktif tanpa harga modal: membuat "Keuntungan" terlihat lebih besar dari sebenarnya
  const [noCost] = (await db.execute(sql`
    SELECT count(*)::int AS n FROM products WHERE active AND cost = 0
  `)) as unknown as { n: number }[];

  const todayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" }).format(new Date());
  const today = daily.find((d) => String(d.day).slice(0, 10) === todayKey);
  // Grafik memakai semua hari (hari tanpa penjualan = 0), urut lama ke baru
  const byDay = new Map(daily.map((d) => [String(d.day).slice(0, 10), d]));
  const series: DayPoint[] = lastDays(todayKey, hari).map((day) => {
    const d = byDay.get(day);
    return { day, trx: Number(d?.trx ?? 0), revenue: Number(d?.revenue ?? 0), deliveryFee: Number(d?.delivery_fee ?? 0), profit: Number(d?.profit ?? 0) };
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Dashboard</h1>

      {noCost?.n > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <b>{noCost.n} produk aktif belum punya harga modal</b> (Rp 0), sehingga Keuntungan bisa terlihat lebih besar
          dari sebenarnya.{" "}
          <Link href="/laporan/margin?f=kosong" className="font-medium underline">
            Isi di Laporan margin
          </Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card
          label="Pendapatan hari ini"
          value={formatRupiah(Number(today?.revenue ?? 0))}
          hint="Total uang dari penjualan"
        />
        <Card
          label="Keuntungan hari ini"
          value={formatRupiah(Number(today?.profit ?? 0))}
          hint="Pendapatan dikurangi modal barang. Belum dikurangi gaji, listrik, dan biaya lain."
        />
        <Card label="Transaksi hari ini" value={String(today?.trx ?? 0)} hint="Transaksi yang tidak dibatalkan" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DailyView series={series} hari={hari} />
        <Section title={`Per jenis pembeli (${hari} hari)`}>
          <Table
            head={["Pembeli", "Transaksi", "Pendapatan", "Keuntungan"]}
            rows={byBuyer.map((b) => [
              b.buyer === "tengkulak" ? "Tengkulak" : "Pembeli umum",
              String(b.trx),
              formatRupiah(Number(b.revenue)),
              formatRupiah(Number(b.profit)),
            ])}
          />
        </Section>
        <Section title="Produk terlaris (30 hari)">
          <Table
            head={["Produk", "Terjual", "Pendapatan"]}
            rows={top.map((t) => [String(t.name), String(t.qty), formatRupiah(Number(t.revenue))])}
          />
        </Section>
        <Section title="Stok menipis (≤ 5)">
          <Table head={["Produk", "Sisa"]} rows={lowStock.map((l) => [String(l.name), String(l.stock)])} />
        </Section>
      </div>
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-white dark:bg-slate-900 p-4">
      <div className="text-sm text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 space-y-2">
      <h2 className="font-semibold">{title}</h2>
      <div className="overflow-x-auto rounded-xl border bg-white dark:bg-slate-900">{children}</div>
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 dark:bg-slate-800 text-left text-slate-500 dark:text-slate-400">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={`p-3 ${i > 0 ? "text-right" : ""}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} className={`p-3 ${j > 0 ? "text-right" : ""}`}>{c}</td>
            ))}
          </tr>
        ))}
        {rows.length === 0 && (
          <tr>
            <td colSpan={head.length} className="p-6 text-center text-slate-500 dark:text-slate-400">Belum ada data.</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
