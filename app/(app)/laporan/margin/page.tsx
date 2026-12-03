import { asc, eq, sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { MarginTable, type FilterKey } from "./table";

export const dynamic = "force-dynamic";

// Pengelompokan hari memakai zona waktu WIB (sama dengan Dashboard)
const DAY = sql`(s.created_at AT TIME ZONE 'Asia/Jakarta')::date`;
const TODAY = sql`(now() AT TIME ZONE 'Asia/Jakarta')::date`;

const PERIODS = [7, 30, 90] as const;
const FILTERS: FilterKey[] = ["semua", "perhatian", "kosong", "rugi", "tipis", "aman"];

export default async function MarginPage({
  searchParams,
}: {
  searchParams: Promise<{ hari?: string; f?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const hari = (PERIODS as readonly number[]).includes(Number(sp.hari)) ? Number(sp.hari) : 30;
  const filter = FILTERS.includes(sp.f as FilterKey) ? (sp.f as FilterKey) : "semua";

  const products = await db
    .select({
      id: schema.products.id,
      name: schema.products.name,
      sku: schema.products.sku,
      category: schema.products.category,
      price: schema.products.price,
      tengkulakPrice: schema.products.tengkulakPrice,
      cost: schema.products.cost,
    })
    .from(schema.products)
    .where(eq(schema.products.active, true))
    .orderBy(asc(schema.products.name));

  // Yang sudah terjual dalam periode: memakai harga dan modal saat transaksi (snapshot), transaksi batal tidak dihitung.
  // Belum dikurangi diskon dan biaya antar, karena keduanya melekat pada transaksi, bukan pada barang.
  const soldRows = (await db.execute(sql`
    SELECT i.product_id AS id,
           sum(i.qty)::int AS qty,
           sum(i.subtotal)::int AS revenue,
           sum((i.price - i.cost) * i.qty)::int AS profit
    FROM sale_items i JOIN sales s ON s.id = i.sale_id
    WHERE s.status = 'selesai' AND i.product_id IS NOT NULL AND ${DAY} > ${TODAY} - ${hari}::int
    GROUP BY i.product_id
  `)) as unknown as { id: number; qty: number; revenue: number; profit: number }[];
  const sold = new Map(soldRows.map((r) => [Number(r.id), r]));

  const rows = products.map((p) => {
    const s = sold.get(p.id);
    return { ...p, qty: s?.qty ?? 0, revenue: s?.revenue ?? 0, profit: s?.profit ?? 0 };
  });

  return <MarginTable rows={rows} hari={hari} initialFilter={filter} />;
}
