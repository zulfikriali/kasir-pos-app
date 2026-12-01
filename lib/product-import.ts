import "server-only";
import ExcelJS from "exceljs";
import { inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export const MAX_ROWS = 2000;
export const MAX_BYTES = 4 * 1024 * 1024; // di bawah batas muatan fungsi Vercel (4,5 MB)

export class ImportError extends Error {}

export type ParsedProduct = {
  name: string;
  sku: string | null;
  category: string; // nama kategori resmi (huruf sesuai yang tersimpan, atau ejaan di file bila baru)
  price: number;
  tengkulakPrice: number | null;
  cost: number;
  stock: number;
  trackStock: boolean;
};

export type ImportRow = {
  row: number; // nomor baris di Excel
  status: "ok" | "skip" | "error";
  message?: string;
  name: string;
  sku: string;
  category: string;
  price: string;
  data?: ParsedProduct;
  newCategory?: boolean;
};

export type ImportPreview = {
  rows: ImportRow[];
  newCategories: string[];
  counts: { total: number; ok: number; skip: number; error: number };
};

// ---------- membaca sel ----------

type Raw = string | number | boolean | null;

function cellRaw(cell: ExcelJS.Cell): Raw {
  const v = cell.value as unknown;
  if (v == null) return null;
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join("").trim();
    if ("result" in o) return typeof o.result === "string" || typeof o.result === "number" ? (o.result as Raw) : null; // rumus
    if (typeof o.text === "string") return o.text.trim(); // hyperlink
  }
  return null;
}

const isEmpty = (r: Raw) => r === null || r === "";
const text = (r: Raw) => (isEmpty(r) ? "" : String(r).trim().replace(/\s+/g, " "));

/** Angka rupiah/stok: bilangan bulat >= 0. Menerima 19000, "19000", "Rp 19.000". null bila kosong. */
function parseWhole(r: Raw, label: string, example = "19000"): number | null {
  if (isEmpty(r)) return null;
  let n: number;
  if (typeof r === "number") {
    n = r;
  } else {
    const t = String(r).replace(/\s/g, "").replace(/^rp\.?/i, "");
    if (/^\d+$/.test(t)) n = Number(t);
    else if (/^\d{1,3}([.,]\d{3})+$/.test(t)) n = Number(t.replace(/[.,]/g, ""));
    else throw new ImportError(`${label} harus angka bulat (mis. ${example})`);
  }
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new ImportError(`${label} harus angka bulat (mis. ${example})`);
  if (n < 0) throw new ImportError(`${label} tidak boleh negatif`);
  if (n > 100_000_000) throw new ImportError(`${label} terlalu besar`);
  return n;
}

function parseSku(r: Raw): string | null {
  if (isEmpty(r)) return null;
  if (typeof r === "number") {
    if (!Number.isInteger(r)) throw new ImportError("SKU / barcode tidak valid");
    return String(r);
  }
  const t = String(r).trim();
  if (t.length > 60) throw new ImportError("SKU / barcode maksimal 60 karakter");
  return t;
}

function parseTrack(r: Raw): boolean {
  if (isEmpty(r)) return true;
  const t = String(r).trim().toLowerCase();
  if (["ya", "y", "yes", "true", "1"].includes(t)) return true;
  if (["tidak", "t", "n", "no", "false", "0"].includes(t)) return false;
  throw new ImportError('Lacak Stok harus "Ya" atau "Tidak"');
}

// ---------- header ----------

const norm = (s: string) =>
  s.toLowerCase().replace(/\(.*?\)/g, "").replace(/\*/g, "").replace(/\s+/g, " ").trim();

const HEADERS: Record<string, string[]> = {
  name: ["nama produk", "nama"],
  sku: ["sku / barcode", "sku", "barcode"],
  category: ["kategori"],
  price: ["harga jual"],
  tengkulak: ["harga tengkulak"],
  cost: ["harga modal", "modal"],
  stock: ["stok"],
  track: ["lacak stok"],
};
const REQUIRED: [keyof typeof HEADERS, string][] = [
  ["name", "Nama Produk"],
  ["category", "Kategori"],
  ["price", "Harga Jual"],
];

// ---------- parse + validasi (tanpa menulis ke database) ----------

export async function parseProductWorkbook(buf: Buffer): Promise<ImportPreview> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw new ImportError("File bukan Excel .xlsx yang valid. Simpan ulang dari Excel sebagai .xlsx.");
  }
  const ws = wb.getWorksheet("Produk") ?? wb.worksheets[0];
  if (!ws) throw new ImportError("File tidak memiliki sheet.");

  // Petakan kolom berdasarkan judul di baris 1 (bukan posisi), supaya tahan terhadap perubahan urutan
  const col: Partial<Record<keyof typeof HEADERS, number>> = {};
  ws.getRow(1).eachCell((cell, c) => {
    const h = norm(text(cellRaw(cell)));
    for (const [key, names] of Object.entries(HEADERS)) {
      if (names.includes(h) && col[key as keyof typeof HEADERS] === undefined) col[key as keyof typeof HEADERS] = c;
    }
  });
  const missing = REQUIRED.filter(([k]) => col[k] === undefined).map(([, label]) => label);
  if (missing.length) {
    throw new ImportError(
      `Kolom tidak ditemukan di baris 1 sheet "${ws.name}": ${missing.join(", ")}. Gunakan template dan jangan ubah judul kolom.`,
    );
  }
  const get = (row: ExcelJS.Row, k: keyof typeof HEADERS): Raw => (col[k] === undefined ? null : cellRaw(row.getCell(col[k]!)));

  // Kategori & produk yang sudah ada
  const catRows = await db.select({ name: schema.categories.name }).from(schema.categories);
  const catByLower = new Map(catRows.map((c) => [c.name.toLowerCase(), c.name]));

  type Pending = ImportRow & { _skuLower?: string; _nameLower: string };
  const rows: Pending[] = [];
  const last = Math.min(ws.actualRowCount > 0 ? ws.rowCount : 1, MAX_ROWS + 1 + 5000);
  let dataRows = 0;

  for (let r = 2; r <= last; r++) {
    const row = ws.getRow(r);
    const raw = {
      name: get(row, "name"), sku: get(row, "sku"), category: get(row, "category"), price: get(row, "price"),
      tengkulak: get(row, "tengkulak"), cost: get(row, "cost"), stock: get(row, "stock"), track: get(row, "track"),
    };
    if (Object.values(raw).every(isEmpty)) continue; // baris kosong dilewati
    if (++dataRows > MAX_ROWS) throw new ImportError(`Maksimal ${MAX_ROWS} produk per file. Pecah menjadi beberapa file.`);

    const item: Pending = {
      row: r, status: "ok", name: text(raw.name), sku: text(raw.sku), category: text(raw.category), price: text(raw.price),
      _nameLower: text(raw.name).toLowerCase(),
    };
    try {
      if (!item.name) throw new ImportError("Nama produk kosong");
      if (item.name.length > 120) throw new ImportError("Nama produk maksimal 120 karakter");
      if (!item.category) throw new ImportError("Kategori kosong");
      if (item.category.length < 2 || item.category.length > 40) throw new ImportError("Kategori harus 2-40 karakter");
      const price = parseWhole(raw.price, "Harga jual");
      if (price === null) throw new ImportError("Harga jual kosong");
      const tengkulakPrice = parseWhole(raw.tengkulak, "Harga tengkulak");
      if (tengkulakPrice !== null && tengkulakPrice > price) {
        throw new ImportError("Harga tengkulak tidak boleh lebih tinggi dari harga jual");
      }
      const cost = parseWhole(raw.cost, "Harga modal") ?? 0;
      const stock = parseWhole(raw.stock, "Stok", "50") ?? 0;
      const sku = parseSku(raw.sku);
      const trackStock = parseTrack(raw.track);
      const canonical = catByLower.get(item.category.toLowerCase());
      item.newCategory = !canonical;
      item.data = { name: item.name, sku, category: canonical ?? item.category, price, tengkulakPrice, cost, stock, trackStock };
      item._skuLower = sku?.toLowerCase();
    } catch (e) {
      if (!(e instanceof ImportError)) throw e;
      item.status = "error";
      item.message = e.message;
      item.newCategory = false;
      item.data = undefined;
    }
    rows.push(item);
  }
  if (rows.length === 0) throw new ImportError("Tidak ada baris produk di file. Isi mulai dari baris 2 pada sheet Produk.");

  // Duplikat di dalam file
  const skuFirst = new Map<string, number>();
  const nameFirst = new Map<string, number>();
  for (const it of rows) {
    if (it.status !== "ok" || !it.data) continue;
    if (it._skuLower) {
      const first = skuFirst.get(it._skuLower);
      if (first !== undefined) {
        it.status = "error";
        it.message = `SKU sama dengan baris ${first}`;
        continue;
      }
      skuFirst.set(it._skuLower, it.row);
    } else {
      const first = nameFirst.get(it._nameLower);
      if (first !== undefined) {
        it.status = "error";
        it.message = `Nama sama dengan baris ${first}. Beri SKU berbeda bila memang produk berbeda.`;
        continue;
      }
      nameFirst.set(it._nameLower, it.row);
    }
  }

  // Sudah ada di database: dilewati (tidak ditimpa). SKU dibandingkan persis seperti aturan unik di database.
  const skus = [...new Set(rows.filter((i) => i.status === "ok" && i.data?.sku).map((i) => i.data!.sku!))];
  const names = [...new Set(rows.filter((i) => i.status === "ok" && !i.data?.sku).map((i) => i._nameLower))];
  const existingSku = new Map<string, string>();
  for (let i = 0; i < skus.length; i += 500) {
    const found = await db
      .select({ sku: schema.products.sku, name: schema.products.name })
      .from(schema.products)
      .where(inArray(schema.products.sku, skus.slice(i, i + 500)));
    for (const f of found) if (f.sku) existingSku.set(f.sku, f.name);
  }
  const existingName = new Set<string>();
  for (let i = 0; i < names.length; i += 500) {
    const found = await db
      .select({ name: schema.products.name })
      .from(schema.products)
      .where(inArray(sql`lower(${schema.products.name})`, names.slice(i, i + 500)));
    for (const f of found) existingName.add(f.name.toLowerCase());
  }
  for (const it of rows) {
    if (it.status !== "ok" || !it.data) continue;
    if (it.data.sku && existingSku.has(it.data.sku)) {
      it.status = "skip";
      it.message = `SKU sudah dipakai produk "${existingSku.get(it.data.sku)}"`;
    } else if (!it.data.sku && existingName.has(it._nameLower)) {
      it.status = "skip";
      it.message = "Produk dengan nama yang sama sudah ada";
    }
  }

  // Kategori baru: hanya dari baris yang benar-benar akan diimpor; satu ejaan per nama
  const newCats = new Map<string, string>();
  for (const it of rows) {
    if (it.status !== "ok" || !it.data || !it.newCategory) continue;
    const key = it.data.category.toLowerCase();
    if (!newCats.has(key)) newCats.set(key, it.data.category);
    it.data.category = newCats.get(key)!; // samakan ejaan di semua baris
  }

  const clean = rows.map(({ _skuLower, _nameLower, ...rest }) => {
    void _skuLower; void _nameLower;
    return rest as ImportRow;
  });
  const count = (s: ImportRow["status"]) => clean.filter((r) => r.status === s).length;
  return {
    rows: clean,
    newCategories: [...newCats.values()],
    counts: { total: clean.length, ok: count("ok"), skip: count("skip"), error: count("error") },
  };
}

// ---------- tulis ke database ----------

export type CommitResult = { added: number; skipped: number; errors: number; categoriesAdded: number };

export async function commitImport(preview: ImportPreview): Promise<CommitResult> {
  const toAdd = preview.rows.filter((r) => r.status === "ok" && r.data).map((r) => r.data!);
  let added = 0;
  let categoriesAdded = 0;
  await db.transaction(async (tx) => {
    if (preview.newCategories.length > 0) {
      const inserted = await tx
        .insert(schema.categories)
        .values(preview.newCategories.map((name) => ({ name })))
        .onConflictDoNothing()
        .returning({ id: schema.categories.id });
      categoriesAdded = inserted.length;
    }
    for (let i = 0; i < toAdd.length; i += 500) {
      const inserted = await tx
        .insert(schema.products)
        .values(toAdd.slice(i, i + 500))
        .onConflictDoNothing() // bila SKU ternyata baru dipakai pihak lain: dilewati, bukan gagal
        .returning({ id: schema.products.id });
      added += inserted.length;
    }
  });
  return {
    added,
    skipped: preview.counts.skip + (toAdd.length - added),
    errors: preview.counts.error,
    categoriesAdded,
  };
}
