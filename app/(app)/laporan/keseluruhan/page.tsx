import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatRupiah } from "@/lib/format";
import { marginPct, pointsDelta } from "@/lib/margin";

export const dynamic = "force-dynamic";

// Pengelompokan hari memakai zona waktu WIB (sama dengan Dashboard)
const DAY = sql`(s.created_at AT TIME ZONE 'Asia/Jakarta')::date`;
const TODAY = sql`(now() AT TIME ZONE 'Asia/Jakarta')::date`;
// Jendela hari: (hari lalu - dari, hari lalu - sampai]; dari=hari, sampai=0 -> "hari" hari terakhir termasuk hari ini
const win = (dari: number, sampai: number): SQL =>
  sql`${DAY} > ${TODAY} - ${dari}::int AND ${DAY} <= ${TODAY} - ${sampai}::int`;

const PERIODS = [7, 30, 90] as const;
const n = (v: unknown) => Number(v ?? 0);
const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`);
const share = (part: number, whole: number) => (whole > 0 ? pct((part / whole) * 100) : "—");

type Items = { gross: number; hpp: number; grossCosted: number };
type SalesAgg = { discount: number; delivery: number; total: number; trx: number };

async function items(w: SQL): Promise<Items> {
  const [r] = (await db.execute(sql`
    SELECT coalesce(sum(i.price::bigint * i.qty), 0)::float8 AS gross,
           coalesce(sum(i.cost::bigint * i.qty), 0)::float8 AS hpp,
           coalesce(sum(i.price::bigint * i.qty) FILTER (WHERE i.cost > 0), 0)::float8 AS gross_costed
    FROM sale_items i JOIN sales s ON s.id = i.sale_id
    WHERE s.status = 'selesai' AND ${w}
  `)) as unknown as Record<string, unknown>[];
  return { gross: n(r.gross), hpp: n(r.hpp), grossCosted: n(r.gross_costed) };
}

async function salesAgg(w: SQL): Promise<SalesAgg> {
  const [r] = (await db.execute(sql`
    SELECT coalesce(sum(s.discount), 0)::float8 AS discount,
           coalesce(sum(s.delivery_fee), 0)::float8 AS delivery,
           coalesce(sum(s.total), 0)::float8 AS total,
           count(*)::int AS trx
    FROM sales s WHERE s.status = 'selesai' AND ${w}
  `)) as unknown as Record<string, unknown>[];
  return { discount: n(r.discount), delivery: n(r.delivery), total: n(r.total), trx: n(r.trx) };
}

export default async function KeseluruhanPage({ searchParams }: { searchParams: Promise<{ hari?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const hari = (PERIODS as readonly number[]).includes(Number(sp.hari)) ? Number(sp.hari) : 30;

  const cur = win(hari, 0);
  const prev = win(hari * 2, hari);
  const [curItems, prevItems, curSales] = await Promise.all([items(cur), items(prev), salesAgg(cur)]);

  // Per kategori (kategori produk saat ini; produk yang sudah terhapus masuk "Lainnya")
  const catSold = (await db.execute(sql`
    SELECT coalesce(p.category, 'Lainnya') AS category,
           sum(i.price::bigint * i.qty)::float8 AS gross,
           sum(i.cost::bigint * i.qty)::float8 AS hpp
    FROM sale_items i JOIN sales s ON s.id = i.sale_id LEFT JOIN products p ON p.id = i.product_id
    WHERE s.status = 'selesai' AND ${cur}
    GROUP BY 1
  `)) as unknown as Record<string, unknown>[];

  // Stok sekarang: hanya produk aktif yang stoknya dilacak. Produk tanpa modal tidak ikut dihitung marginnya.
  const catStock = (await db.execute(sql`
    SELECT category,
           coalesce(sum(stock::bigint * price) FILTER (WHERE cost > 0), 0)::float8 AS jual,
           coalesce(sum(stock::bigint * cost) FILTER (WHERE cost > 0), 0)::float8 AS modal,
           coalesce(sum(stock::bigint * price) FILTER (WHERE cost <= 0), 0)::float8 AS jual_tanpa_modal,
           (count(*) FILTER (WHERE cost <= 0))::int AS n_tanpa_modal
    FROM products WHERE active AND track_stock AND stock > 0
    GROUP BY category
  `)) as unknown as Record<string, unknown>[];

  // ---- angka utama
  const profit = curItems.gross - curItems.hpp; // keuntungan barang (sebelum diskon dan biaya antar)
  const margin = marginPct(curItems.gross, curItems.hpp);
  const prevMargin = marginPct(prevItems.gross, prevItems.hpp);
  const delta = pointsDelta(margin, prevMargin);
  const finalProfit = profit - curSales.discount + curSales.delivery; // sama dengan "Keuntungan" di Dashboard
  const finalMargin = marginPct(curSales.total, curSales.total - finalProfit);
  const coverage = curItems.gross > 0 ? (curItems.grossCosted / curItems.gross) * 100 : null;

  // ---- tabel kategori (gabungan penjualan dan stok)
  type Cat = { name: string; gross: number; hpp: number; jual: number; modal: number; jualTanpaModal: number; nTanpaModal: number };
  const cats = new Map<string, Cat>();
  const get = (name: string) => {
    if (!cats.has(name)) cats.set(name, { name, gross: 0, hpp: 0, jual: 0, modal: 0, jualTanpaModal: 0, nTanpaModal: 0 });
    return cats.get(name)!;
  };
  for (const r of catSold) Object.assign(get(String(r.category)), { gross: n(r.gross), hpp: n(r.hpp) });
  for (const r of catStock)
    Object.assign(get(String(r.category)), {
      jual: n(r.jual), modal: n(r.modal), jualTanpaModal: n(r.jual_tanpa_modal), nTanpaModal: n(r.n_tanpa_modal),
    });
  const rows = [...cats.values()].sort((a, b) => b.gross - a.gross || b.jual - a.jual || a.name.localeCompare(b.name, "id"));

  const stock = rows.reduce(
    (t, c) => ({ jual: t.jual + c.jual, modal: t.modal + c.modal, tanpa: t.tanpa + c.jualTanpaModal, nTanpa: t.nTanpa + c.nTanpaModal }),
    { jual: 0, modal: 0, tanpa: 0, nTanpa: 0 },
  );
  const stockProfit = stock.jual - stock.modal;
  const stockMargin = marginPct(stock.jual, stock.modal);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Margin keseluruhan toko. <b>Margin penjualan nyata</b> dihitung dari transaksi yang sudah terjadi;{" "}
          <b>margin potensial stok</b> dari barang yang ada di rak sekarang, bila semuanya terjual dengan harga jual saat ini.
        </p>
        <div className="text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Periode penjualan</span>
          <div className="flex gap-1" role="group" aria-label="Periode">
            {PERIODS.map((d) => (
              <Link
                key={d}
                href={`/laporan/keseluruhan?hari=${d}`}
                aria-current={d === hari ? "true" : undefined}
                className={`rounded-lg border px-3 py-2 ${
                  d === hari
                    ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                    : "hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {d} hari
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ---------- Penjualan nyata ---------- */}
      <section className="space-y-3">
        <h2 className="font-semibold">Margin penjualan nyata ({hari} hari terakhir)</h2>

        {coverage !== null && coverage < 99.95 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            Hanya <b>{pct(coverage)}</b> penjualan yang harga modalnya terisi. Sisanya dihitung bermodal Rp 0, sehingga margin
            terlihat lebih besar dari sebenarnya.{" "}
            <Link href="/laporan/margin?f=kosong" className="font-medium underline">
              Isi modal yang kosong
            </Link>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Margin barang" value={pct(margin)} hint={
            delta === null
              ? "Belum ada pembanding dari periode sebelumnya"
              : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta).toLocaleString("id-ID", { maximumFractionDigits: 1 })} poin dari ${hari} hari sebelumnya (${pct(prevMargin)})`
          } />
          <Card label="Penjualan barang" value={formatRupiah(curItems.gross)} hint={`${curSales.trx} transaksi`} />
          <Card label="Modal barang terjual" value={formatRupiah(curItems.hpp)} hint="Harga modal saat transaksi" />
          <Card label="Keuntungan barang" value={formatRupiah(profit)} hint="Penjualan barang dikurangi modal" />
        </div>

        <div className="max-w-xl overflow-hidden rounded-xl border bg-white dark:bg-slate-900">
          <table className="w-full text-sm">
            <caption className="bg-slate-50 p-3 text-left font-medium dark:bg-slate-800">
              Dari margin barang ke keuntungan akhir
            </caption>
            <tbody className="divide-y">
              <Line label="Keuntungan barang" value={formatRupiah(profit)} sub={`margin ${pct(margin)}`} />
              <Line label="− Diskon" value={`-${formatRupiah(curSales.discount)}`} sub={`${share(curSales.discount, curItems.gross)} dari penjualan barang`} />
              <Line label="+ Biaya antar" value={`+${formatRupiah(curSales.delivery)}`} sub="uang masuk ke toko" />
              <Line label="Keuntungan akhir" value={formatRupiah(finalProfit)} sub={`sama dengan "Keuntungan" di Dashboard${finalMargin === null ? "" : `, ${pct(finalMargin)} dari pendapatan`}`} bold />
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Margin barang = (penjualan barang − modal barang terjual) ÷ penjualan barang. Diskon dan biaya antar sengaja
          dipisah supaya margin barang tidak naik atau turun hanya karena keduanya.
        </p>
      </section>

      {/* ---------- Potensial stok ---------- */}
      <section className="space-y-3">
        <h2 className="font-semibold">Margin potensial stok (stok sekarang)</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="Margin potensial" value={pct(stockMargin)} hint="Bila seluruh stok terjual di harga jual saat ini" />
          <Card label="Nilai jual stok" value={formatRupiah(stock.jual)} hint="Stok × harga jual" />
          <Card label="Modal tertanam" value={formatRupiah(stock.modal)} hint="Stok × harga modal" />
          <Card label="Potensi keuntungan" value={formatRupiah(stockProfit)} hint="Nilai jual dikurangi modal" />
        </div>
        {stock.nTanpa > 0 && (
          <p className="text-sm text-amber-800 dark:text-amber-200">
            {stock.nTanpa} produk bermodal kosong (nilai jual {formatRupiah(stock.tanpa)}) tidak ikut dihitung.
          </p>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Hanya produk aktif yang stoknya dilacak. Ini perkiraan: mengira semua laku di harga jual normal, tanpa diskon
          dan tanpa harga tengkulak.
        </p>
      </section>

      {/* ---------- Per kategori ---------- */}
      <section className="space-y-2">
        <h2 className="font-semibold">Per kategori</h2>
        <div className="overflow-x-auto rounded-xl border bg-white dark:bg-slate-900">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-slate-50 dark:bg-slate-800" rowSpan={2}>Kategori</th>
                <th className="border-l p-2 text-center" colSpan={3}>Penjualan nyata ({hari} hari)</th>
                <th className="border-l p-2 text-center" colSpan={3}>Stok sekarang</th>
              </tr>
              <tr>
                <th className="border-l p-2 text-right">Penjualan</th>
                <th className="p-2 text-right">Keuntungan</th>
                <th className="p-2 text-right">Margin</th>
                <th className="border-l p-2 text-right">Nilai jual</th>
                <th className="p-2 text-right">Modal tertanam</th>
                <th className="p-2 text-right">Margin potensial</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.name}>
                  <td className="p-3 font-medium sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-white dark:bg-slate-900">{c.name}</td>
                  <td className="border-l p-2 text-right whitespace-nowrap">
                    {c.gross > 0 ? formatRupiah(c.gross) : "—"}
                    {c.gross > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">{share(c.gross, curItems.gross)} dari total</div>}
                  </td>
                  <td className="p-2 text-right whitespace-nowrap">
                    {c.gross > 0 ? formatRupiah(c.gross - c.hpp) : "—"}
                    {c.gross > 0 && profit > 0 && <div className="text-xs text-slate-500 dark:text-slate-400">{share(c.gross - c.hpp, profit)} dari total</div>}
                  </td>
                  <td className="p-2 text-right font-medium">{c.gross > 0 ? pct(marginPct(c.gross, c.hpp)) : "—"}</td>
                  <td className="border-l p-2 text-right whitespace-nowrap">{c.jual > 0 ? formatRupiah(c.jual) : "—"}</td>
                  <td className="p-2 text-right whitespace-nowrap">{c.jual > 0 ? formatRupiah(c.modal) : "—"}</td>
                  <td className="p-2 text-right font-medium">
                    {c.jual > 0 ? pct(marginPct(c.jual, c.modal)) : c.nTanpaModal > 0 ? <span className="text-xs font-normal text-amber-700 dark:text-amber-300">modal kosong</span> : "—"}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">Belum ada data.</td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="bg-slate-50 font-semibold dark:bg-slate-800">
                <tr>
                  <td className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-slate-50 dark:bg-slate-800">Total</td>
                  <td className="border-l p-2 text-right">{formatRupiah(curItems.gross)}</td>
                  <td className="p-2 text-right">{formatRupiah(profit)}</td>
                  <td className="p-2 text-right">{pct(margin)}</td>
                  <td className="border-l p-2 text-right">{formatRupiah(stock.jual)}</td>
                  <td className="p-2 text-right">{formatRupiah(stock.modal)}</td>
                  <td className="p-2 text-right">{pct(stockMargin)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Kategori mengikuti kategori produk saat ini. Bila margin nyata sebuah kategori jauh di atas margin
          potensialnya, yang laku adalah barang bermargin besar sedangkan rak dipenuhi barang bermargin tipis.
        </p>
      </section>
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-white p-4 dark:bg-slate-900">
      <div className="text-sm text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

function Line({ label, value, sub, bold }: { label: string; value: string; sub?: string; bold?: boolean }) {
  return (
    <tr className={bold ? "bg-slate-50 font-bold dark:bg-slate-800" : ""}>
      <td className="p-3">
        {label}
        {sub && <div className="text-xs font-normal text-slate-500 dark:text-slate-400">{sub}</div>}
      </td>
      <td className="p-3 text-right whitespace-nowrap">{value}</td>
    </tr>
  );
}
