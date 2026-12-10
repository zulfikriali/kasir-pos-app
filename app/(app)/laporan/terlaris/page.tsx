import Link from "next/link";
import { sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatRupiah } from "@/lib/format";
import { daysBetween, daysOfStock } from "@/lib/terlaris";

export const dynamic = "force-dynamic";

// Pengelompokan hari memakai zona waktu WIB (sama dengan Dashboard)
const DAY = sql`(s.created_at AT TIME ZONE 'Asia/Jakarta')::date`;
const TODAY = sql`(now() AT TIME ZONE 'Asia/Jakarta')::date`;

const PERIODS = [7, 30, 90] as const;
const DEAD = [30, 60, 90, 180] as const;
const SORTS = [
  { key: "qty", label: "Jumlah terjual" },
  { key: "omzet", label: "Penjualan" },
  { key: "untung", label: "Keuntungan" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];
const TOP = 10;

const n = (v: unknown) => Number(v ?? 0);
const pct = (v: number) => `${v.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const tgl = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Top = {
  id: number; name: string; category: string | null; stock: number; track: boolean;
  qty: number; revenue: number; profit: number; noCost: boolean;
};
type Dead = {
  id: number; name: string; category: string; stock: number; cost: number; price: number;
  last: string | null; created: string;
};

function href(p: { hari: number; mati: number; urut: SortKey }) {
  return `/laporan/terlaris?hari=${p.hari}&mati=${p.mati}&urut=${p.urut}`;
}

export default async function TerlarisPage({
  searchParams,
}: {
  searchParams: Promise<{ hari?: string; mati?: string; urut?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const hari = (PERIODS as readonly number[]).includes(Number(sp.hari)) ? Number(sp.hari) : 30;
  const mati = (DEAD as readonly number[]).includes(Number(sp.mati)) ? Number(sp.mati) : 60;
  const urut: SortKey = SORTS.some((s) => s.key === sp.urut) ? (sp.urut as SortKey) : "qty";
  const cur = { hari, mati, urut };

  // ---- Terlaris: dari transaksi selesai dalam periode, per produk (harga/modal saat transaksi)
  const orderBy = urut === "qty" ? sql`qty DESC, revenue DESC` : urut === "omzet" ? sql`revenue DESC` : sql`profit DESC, qty DESC`;
  const top = ((await db.execute(sql`
    SELECT p.id, p.name, p.category, p.stock, p.track_stock AS track,
           sum(i.qty)::int AS qty,
           sum(i.price::bigint * i.qty)::float8 AS revenue,
           sum((i.price - i.cost)::bigint * i.qty)::float8 AS profit,
           bool_or(i.cost <= 0) AS no_cost
    FROM sale_items i
    JOIN sales s ON s.id = i.sale_id
    JOIN products p ON p.id = i.product_id
    WHERE s.status = 'selesai' AND ${DAY} > ${TODAY} - ${hari}::int
    GROUP BY p.id
    ORDER BY ${orderBy}
    LIMIT ${TOP}
  `)) as unknown as Record<string, unknown>[]).map(
    (r): Top => ({
      id: n(r.id), name: String(r.name), category: (r.category as string) ?? null, stock: n(r.stock), track: Boolean(r.track),
      qty: n(r.qty), revenue: n(r.revenue), profit: n(r.profit), noCost: Boolean(r.no_cost),
    }),
  );

  // ---- Barang mati: aktif, stok dilacak & > 0, tidak ada penjualan selesai dalam `mati` hari,
  // dan sudah didaftarkan lebih lama dari `mati` hari (produk baru belum dianggap mati).
  const dead = ((await db.execute(sql`
    SELECT p.id, p.name, p.category, p.stock, p.cost, p.price,
           (SELECT max((s.created_at AT TIME ZONE 'Asia/Jakarta')::date)::text
              FROM sale_items i JOIN sales s ON s.id = i.sale_id
              WHERE i.product_id = p.id AND s.status = 'selesai') AS last,
           (p.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS created,
           (${TODAY})::text AS today
    FROM products p
    WHERE p.active AND p.track_stock AND p.stock > 0
      AND (p.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${TODAY} - ${mati}::int
      AND NOT EXISTS (
        SELECT 1 FROM sale_items i JOIN sales s ON s.id = i.sale_id
        WHERE i.product_id = p.id AND s.status = 'selesai' AND ${DAY} > ${TODAY} - ${mati}::int)
  `)) as unknown as Record<string, unknown>[]).map(
    (r): Dead & { today: string } => ({
      id: n(r.id), name: String(r.name), category: String(r.category), stock: n(r.stock), cost: n(r.cost), price: n(r.price),
      last: (r.last as string) ?? null, created: String(r.created), today: String(r.today),
    }),
  );
  // Yang paling banyak menahan uang di atas (bila modal kosong, dinilai dari harga jual)
  const held = (d: Dead) => d.stock * (d.cost > 0 ? d.cost : d.price);
  dead.sort((a, b) => held(b) - held(a));
  const withCost = dead.filter((d) => d.cost > 0);
  const heldCost = withCost.reduce((s, d) => s + d.stock * d.cost, 0);
  const noCostDead = dead.filter((d) => d.cost <= 0);
  const noCostValue = noCostDead.reduce((s, d) => s + d.stock * d.price, 0);

  return (
    <div className="mt-4 space-y-8">
      <p className="max-w-3xl text-sm">
        Barang <strong>Fast Moving</strong> adalah barang yang paling cepat laku. Barang <strong>Slow Moving</strong> adalah
        stok yang lama tidak laku, yaitu uang yang tertahan di rak.
      </p>

      {/* ================= TERLARIS ================= */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Barang Fast Moving ({hari} hari terakhir)</h2>
          <div className="flex flex-wrap gap-4">
            <Chips label="Periode" items={PERIODS.map((d) => ({ text: `${d} hari`, on: d === hari, to: href({ ...cur, hari: d }) }))} />
            <Chips label="Urutkan" items={SORTS.map((s) => ({ text: s.label, on: s.key === urut, to: href({ ...cur, urut: s.key }) }))} />
          </div>
        </div>

        {top.length === 0 ? (
          <div className="rounded-xl border bg-white p-6 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            Belum ada penjualan dalam {hari} hari terakhir.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-white dark:bg-slate-900">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="hidden p-3 sm:table-cell">#</th>
                  <th className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-slate-50 dark:bg-slate-800">Barang</th>
                  <th className="p-3 text-right">Terjual</th>
                  <th className="p-3 text-right">Penjualan</th>
                  <th className="p-3 text-right">Keuntungan</th>
                  <th className="p-3 text-right">Margin</th>
                  <th className="p-3 text-right">Stok sisa</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {top.map((r, i) => {
                  const left = r.track ? daysOfStock(r.stock, r.qty, hari) : null;
                  const m = r.noCost || r.revenue <= 0 ? null : (r.profit / r.revenue) * 100;
                  return (
                    <tr key={r.id}>
                      <td className="hidden p-3 text-slate-500 sm:table-cell">{i + 1}</td>
                      <td className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-white dark:bg-slate-900">
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{r.category ?? "—"}</div>
                      </td>
                      <td className="p-3 text-right font-semibold">{r.qty}</td>
                      <td className="p-3 text-right whitespace-nowrap">{formatRupiah(r.revenue)}</td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {r.noCost ? <span className="text-amber-700 dark:text-amber-400">modal kosong</span> : formatRupiah(r.profit)}
                      </td>
                      <td className="p-3 text-right">{m === null ? "—" : pct(m)}</td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {!r.track ? (
                          <span className="text-slate-500 dark:text-slate-400">tidak dilacak</span>
                        ) : r.stock <= 0 ? (
                          <span className="font-semibold text-red-700 dark:text-red-400">habis</span>
                        ) : (
                          <>
                            {r.stock}
                            {left !== null && (
                              <div className={`text-xs ${left < 7 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
                                cukup ±{left} hari{left < 7 ? " · segera restok" : ""}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Menampilkan {TOP} teratas. Keuntungan memakai harga dan modal saat transaksi, belum dikurangi diskon dan biaya antar.
          &ldquo;Cukup ± N hari&rdquo; = stok ÷ rata-rata terjual per hari dalam periode ini, jadi hanya perkiraan kasar.
        </p>
      </section>

      {/* ================= BARANG MATI ================= */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Barang Slow Moving (tidak laku {mati} hari)</h2>
          <Chips label="Dianggap slow moving bila tidak laku" items={DEAD.map((d) => ({ text: `${d} hari`, on: d === mati, to: href({ ...cur, mati: d }) }))} />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Card label="Jumlah barang slow moving" value={`${dead.length} produk`} hint={`Stok > 0 dan tidak terjual ${mati} hari`} />
          <Card label="Modal tertahan" value={formatRupiah(heldCost)} hint="Stok × harga modal" />
          <Card
            label="Modal kosong"
            value={noCostDead.length ? formatRupiah(noCostValue) : "—"}
            hint={noCostDead.length ? `${noCostDead.length} produk, dinilai dari harga jual` : "Semua barang slow moving punya modal"}
          />
        </div>

        {dead.length === 0 ? (
          <div className="rounded-xl border bg-white p-6 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            Tidak ada barang slow moving dalam {mati} hari. Semua stok bergerak.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-white dark:bg-slate-900">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-slate-50 dark:bg-slate-800">Barang</th>
                  <th className="p-3 text-right">Stok</th>
                  <th className="p-3 text-right">Modal tertahan</th>
                  <th className="p-3">Terakhir terjual</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {dead.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-white dark:bg-slate-900">
                      <div className="font-medium">{d.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{d.category}</div>
                    </td>
                    <td className="p-3 text-right">{d.stock}</td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {d.cost > 0 ? (
                        formatRupiah(d.stock * d.cost)
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400">modal kosong</span>
                      )}
                    </td>
                    <td className="p-3">
                      {d.last ? (
                        <>
                          {tgl(d.last)}
                          <div className="text-xs text-slate-500 dark:text-slate-400">{daysBetween(d.today, d.last)} hari lalu</div>
                        </>
                      ) : (
                        <>
                          belum pernah
                          <div className="text-xs text-slate-500 dark:text-slate-400">terdaftar {daysBetween(d.today, d.created)} hari lalu</div>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Hanya produk aktif dengan stok dilacak. Produk yang didaftarkan kurang dari {mati} hari lalu tidak dianggap slow moving karena belum
          cukup waktu untuk dinilai. Diurutkan dari yang paling banyak menahan uang. Pertimbangkan diskon, paket, atau berhenti
          membeli lagi.
        </p>
      </section>
    </div>
  );
}

function Chips({ label, items }: { label: string; items: { text: string; on: boolean; to: string }[] }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="flex flex-wrap gap-1">
        {items.map((it) => (
          <Link
            key={it.text}
            href={it.to}
            aria-current={it.on ? "true" : undefined}
            className={`rounded-lg border px-3 py-1.5 text-sm ${
              it.on
                ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                : "hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {it.text}
          </Link>
        ))}
      </div>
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
