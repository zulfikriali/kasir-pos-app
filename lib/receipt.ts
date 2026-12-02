// Isi struk sebagai deretan baris teks berlebar tetap (kolom), satu sumber untuk:
//  - tampilan layar dan cetak lewat browser,
//  - printer thermal Bluetooth (ESC/POS, lihat toEscPos).
// Kertas 58 mm = 32 kolom (font standar printer). Hanya karakter ASCII agar aman di printer thermal.

export type ReceiptLine = { text: string; bold?: boolean };

export type ReceiptData = {
  storeName: string;
  address: string;
  phone: string;
  createdAt: Date | string;
  invoiceNo: string | null;
  buyerType: "umum" | "tengkulak";
  status: "selesai" | "batal";
  voidReason?: string | null;
  items: { name: string; qty: number; price: number; subtotal: number }[];
  subtotal: number;
  discount: number;
  discountPercent: string | null; // "5.00" bila diskon persen
  delivery: boolean;
  deliveryFee: number;
  deliveryUnitFee: number | null; // tarif per item bila biaya antar per item
  total: number;
  paid: number;
  change: number;
  paymentMethod: string;
};

/** Ubah ke ASCII: hilangkan aksen, ganti spasi khusus, buang karakter lain. */
export function toAscii(s: string): string {
  return s
    .replace(/[   ]/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e]/g, "?");
}

/** Rupiah tanpa Intl agar hasilnya stabil di semua perangkat: "Rp 19.000", "-Rp 950". */
export function rp(n: number): string {
  const digits = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}Rp ${digits}`;
}

function wrap(text: string, cols: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (w.length > cols) {
      // kata lebih panjang dari satu baris: potong
      if (line) {
        out.push(line);
        line = "";
      }
      out.push(w.slice(0, cols));
      w = w.slice(cols);
    }
    if (!line) line = w;
    else if (line.length + 1 + w.length <= cols) line += " " + w;
    else {
      out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

const center = (text: string, cols: number) =>
  wrap(text, cols).map((l) => " ".repeat(Math.floor((cols - l.length) / 2)) + l);

/** Kiri-kanan dalam satu baris; bila tidak muat, kiri di baris sendiri lalu nilai rata kanan di baris berikutnya. */
function row(left: string, right: string, cols: number): string[] {
  if (left.length + 1 + right.length <= cols) {
    return [left + " ".repeat(cols - left.length - right.length) + right];
  }
  const lines = wrap(left, cols);
  return [...lines, " ".repeat(Math.max(cols - right.length, 0)) + right];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "30 Nov 2026 19.12" dalam WIB (UTC+7, tanpa daylight saving). */
export function formatReceiptDate(d: Date | string): string {
  const wib = new Date(new Date(d).getTime() + 7 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${wib.getUTCDate()} ${MONTHS[wib.getUTCMonth()]} ${wib.getUTCFullYear()} ${p(wib.getUTCHours())}.${p(wib.getUTCMinutes())}`;
}

export function buildReceipt(d: ReceiptData, cols = 32): ReceiptLine[] {
  const out: ReceiptLine[] = [];
  const add = (lines: string[], bold = false) => lines.forEach((text) => out.push({ text: toAscii(text), bold }));
  const dashes = "-".repeat(cols);

  add(center(d.storeName, cols), true);
  add(center(d.address, cols));
  add(center(`No. HP: ${d.phone}`, cols));
  add([""]);
  add(center(formatReceiptDate(d.createdAt), cols));
  if (d.invoiceNo) add(center(d.invoiceNo, cols));
  if (d.buyerType === "tengkulak") add(center("PEMBELI: TENGKULAK", cols), true);
  if (d.status === "batal") {
    add(center("** TRANSAKSI DIBATALKAN **", cols), true);
    if (d.voidReason) add(center(`Alasan: ${d.voidReason}`, cols));
  }
  add([dashes]);

  for (const it of d.items) {
    add(wrap(it.name, cols));
    add(row(`${it.qty} x ${rp(it.price)}`, rp(it.subtotal), cols));
  }
  add([dashes]);

  add(row("Subtotal", rp(d.subtotal), cols));
  if (d.discount > 0) {
    const pct = d.discountPercent != null ? ` (${String(Number(d.discountPercent)).replace(".", ",")}%)` : "";
    add(row(`Diskon${pct}`, `-${rp(d.discount)}`, cols));
  }
  if (d.delivery) {
    const qty = d.items.reduce((n, i) => n + i.qty, 0);
    const label = d.deliveryUnitFee != null ? `Antar (${qty} x ${rp(d.deliveryUnitFee)})` : "Biaya antar";
    add(row(label, rp(d.deliveryFee), cols));
  }
  add(row("TOTAL", rp(d.total), cols), true);
  add(row(`Bayar (${d.paymentMethod})`, rp(d.paid), cols));
  add(row("Kembali", rp(d.change), cols));
  add([dashes]);
  add(center("Terimakasih telah berbelanja", cols));
  return out;
}

/**
 * Perintah ESC/POS standar untuk printer thermal: inisialisasi, cetak tebal, umpan kertas, potong.
 * BELUM diuji dengan printer sungguhan; disiapkan untuk integrasi Bluetooth.
 */
export function toEscPos(lines: ReceiptLine[], opts: { feed?: number; cut?: boolean } = {}): Uint8Array {
  const { feed = 3, cut = false } = opts;
  const bytes: number[] = [0x1b, 0x40]; // ESC @  (reset printer)
  let bold = false;
  for (const l of lines) {
    if (!!l.bold !== bold) {
      bold = !!l.bold;
      bytes.push(0x1b, 0x45, bold ? 1 : 0); // ESC E n  (tebal on/off)
    }
    for (const ch of toAscii(l.text)) bytes.push(ch.charCodeAt(0));
    bytes.push(0x0a); // LF
  }
  if (bold) bytes.push(0x1b, 0x45, 0);
  for (let i = 0; i < feed; i++) bytes.push(0x0a);
  if (cut) bytes.push(0x1d, 0x56, 0x00); // GS V 0  (potong)
  return Uint8Array.from(bytes);
}
