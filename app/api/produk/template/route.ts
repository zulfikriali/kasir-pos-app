import ExcelJS from "exceljs";
import { asc } from "drizzle-orm";
import { getAdminUser } from "@/lib/auth";
import { db, schema } from "@/lib/db";

// Template Excel untuk impor produk; daftar kategori selalu mengikuti data terbaru.
export async function GET() {
  const admin = await getAdminUser();
  if (!admin) return new Response("Hanya admin", { status: 403 });

  const cats = await db.select({ name: schema.categories.name }).from(schema.categories).orderBy(asc(schema.categories.name));

  const FONT = "Arial";
  const wb = new ExcelJS.Workbook();
  const green = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } } as const;
  const grey = { type: "pattern", pattern: "solid", fgColor: { argb: "FF64748B" } } as const;

  const cols = [
    { title: "Nama Produk*", req: true, w: 34, fmt: "@", note: "Wajib. Maks. 120 karakter." },
    { title: "SKU / Barcode", req: false, w: 18, fmt: "@", note: "Opsional. Harus unik. Berformat teks agar angka 0 di depan tidak hilang." },
    { title: "Kategori*", req: true, w: 22, fmt: "@", note: "Wajib. Pilih dari daftar. Boleh ketik kategori baru (dibuat saat impor)." },
    { title: "Harga Jual (Rp)*", req: true, w: 18, fmt: "#,##0", note: "Wajib. Angka bulat tanpa 'Rp' dan titik. Contoh: 19000" },
    { title: "Harga Tengkulak (Rp)", req: false, w: 22, fmt: "#,##0", note: "Opsional. Kosong = sama dengan harga jual. Tidak boleh lebih tinggi dari harga jual." },
    { title: "Harga Modal (Rp)", req: false, w: 18, fmt: "#,##0", note: "Opsional. Kosong = 0. Dipakai untuk menghitung laba." },
    { title: "Stok", req: false, w: 10, fmt: "0", note: "Opsional. Kosong = 0." },
    { title: "Lacak Stok", req: false, w: 13, fmt: "@", note: "Opsional. Ya / Tidak. Kosong = Ya." },
  ];
  const LAST = 2000;
  // exceljs mendukung validasi per rentang di runtime, tetapi tipenya tidak mendeklarasikannya
  const validations = (sheet: ExcelJS.Worksheet) =>
    (sheet as unknown as { dataValidations: { add(range: string, v: ExcelJS.DataValidation): void } }).dataValidations;

  // Sheet Produk
  const ws = wb.addWorksheet("Produk", { views: [{ state: "frozen", ySplit: 1 }] });
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.w;
    col.numFmt = c.fmt;
    col.font = { name: FONT, size: 10 };
    const h = ws.getCell(1, i + 1);
    h.value = c.title;
    h.font = { name: FONT, bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    h.fill = c.req ? green : grey;
    h.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  ws.getRow(1).height = 32;
  validations(ws).add(`C2:C${LAST}`, {
    type: "list", allowBlank: true, formulae: ["Kategori!$A$2:$A$300"], showErrorMessage: true, errorStyle: "warning",
    errorTitle: "Kategori baru", error: "Kategori ini belum ada di daftar. Lanjutkan? (akan dibuat saat impor)",
  });
  validations(ws).add(`H2:H${LAST}`, {
    type: "list", allowBlank: true, formulae: ['"Ya,Tidak"'], showErrorMessage: true, errorTitle: "Lacak Stok", error: "Isi dengan Ya atau Tidak (atau kosongkan).",
  });
  validations(ws).add(`D2:G${LAST}`, {
    type: "whole", operator: "greaterThanOrEqual", allowBlank: true, formulae: [0], showErrorMessage: true,
    errorTitle: "Angka tidak valid", error: "Isi dengan angka bulat 0 atau lebih (tanpa titik, koma, atau 'Rp').",
  });

  // Sheet Petunjuk
  const pt = wb.addWorksheet("Petunjuk");
  pt.getColumn(1).width = 24;
  for (let c = 2; c <= 8; c++) pt.getColumn(c).width = 20;
  const put = (r: number, c: number, v: string | number, o: Partial<ExcelJS.Font> = {}) => {
    const cell = pt.getCell(r, c);
    cell.value = v;
    cell.font = { name: FONT, size: 10, ...o };
    return cell;
  };
  put(1, 1, "Template Impor Produk", { bold: true, size: 14 });
  put(3, 1, "Cara pakai", { bold: true });
  [
    "Isi sheet \"Produk\" mulai dari baris 2. Satu baris = satu produk. Jangan ubah judul kolom di baris 1.",
    "Kolom berjudul hijau (bertanda *) wajib diisi. Kolom abu-abu boleh dikosongkan.",
    "Isi harga dan stok dengan angka bulat saja: tanpa \"Rp\", titik, atau koma. Contoh: 19000 (bukan 19.000).",
    "Kategori: pilih dari dropdown. Kategori yang belum ada boleh diketik; akan dibuat saat impor.",
    "Produk yang SKU-nya sudah ada (atau, tanpa SKU, namanya sudah ada) dilewati dan tidak ditimpa.",
    "Jangan menambah kolom, menggabung sel, atau menyisipkan baris judul. Baris kosong dilewati.",
    "Simpan sebagai file .xlsx (bukan .xls atau .csv), lalu unggah lewat menu Produk > Impor Excel.",
  ].forEach((t, i) => {
    put(4 + i, 1, `${i + 1}.`);
    put(4 + i, 2, t);
  });
  put(12, 1, "Contoh pengisian (hanya contoh, tidak ikut diimpor)", { bold: true });
  cols.forEach((c, i) => {
    const h = put(13, i + 1, c.title, { bold: true, color: { argb: "FFFFFFFF" } });
    h.fill = c.req ? green : grey;
    h.alignment = { horizontal: "center", wrapText: true };
  });
  ["Galon Isi Ulang", "8991234500011", "Air Isi Ulang", 19000, 18000, 15000, 50, "Ya"].forEach((v, i) => {
    const c = put(14, i + 1, v, { color: { argb: "FF666666" } });
    c.numFmt = cols[i].fmt;
  });

  // Arti tiap kolom (tanpa catatan sel/komentar agar file tetap mudah dibaca berbagai aplikasi Excel)
  put(16, 1, "Arti isian", { bold: true });
  cols.forEach((c, i) => {
    put(17 + i, 1, c.title.replace("*", ""), { bold: true });
    put(17 + i, 2, c.note);
  });

  // Sheet Kategori (sumber dropdown)
  const kt = wb.addWorksheet("Kategori");
  kt.getColumn(1).width = 26;
  const kh = kt.getCell(1, 1);
  kh.value = "Kategori";
  kh.font = { name: FONT, bold: true, size: 10, color: { argb: "FFFFFFFF" } };
  kh.fill = green;
  cats.forEach((c, i) => {
    kt.getCell(i + 2, 1).value = c.name;
    kt.getCell(i + 2, 1).font = { name: FONT, size: 10 };
  });
  kt.getCell(1, 3).value = "Daftar ini dipakai untuk dropdown (sesuai kategori di aplikasi saat template diunduh).";
  kt.getCell(1, 3).font = { name: FONT, size: 10, color: { argb: "FF666666" } };

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="Template-Impor-Produk.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
