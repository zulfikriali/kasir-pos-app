import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReceipt, formatReceiptDate, rp, toAscii, toEscPos, type ReceiptData } from "./receipt";

const base: ReceiptData = {
  storeName: "Toko Barokah Abadi",
  address: "Jl Pahlawan, Suko Damarsi",
  phone: "0877 0336 8194",
  createdAt: "2026-11-30T12:12:00Z", // 19.12 WIB
  invoiceNo: "INV-20261130-00005",
  buyerType: "umum",
  status: "selesai",
  items: [{ name: "Galon Isi Ulang", qty: 1, price: 10000, subtotal: 10000 }],
  subtotal: 10000, discount: 0, discountPercent: null,
  delivery: false, deliveryFee: 0, deliveryUnitFee: null,
  total: 10000, paid: 20000, change: 10000, paymentMethod: "tunai",
};
const text = (d: ReceiptData, cols = 32) => buildReceipt(d, cols).map((l) => l.text);

test("rp memformat rupiah dengan titik ribuan", () => {
  assert.equal(rp(0), "Rp 0");
  assert.equal(rp(950), "Rp 950");
  assert.equal(rp(19000), "Rp 19.000");
  assert.equal(rp(1234567), "Rp 1.234.567");
  assert.equal(rp(-950), "-Rp 950");
});

test("tanggal dalam WIB", () => {
  assert.equal(formatReceiptDate("2026-11-30T12:12:00Z"), "30 Nov 2026 19.12");
  assert.equal(formatReceiptDate("2026-12-31T20:00:00Z"), "1 Jan 2027 03.00"); // lintas tahun
});

test("toAscii membuang aksen dan spasi khusus", () => {
  assert.equal(toAscii("Café Rp"), "Cafe Rp");
  assert.equal(toAscii("a→b"), "a?b");
});

test("tidak ada baris yang melebihi 32 kolom, dan semuanya ASCII", () => {
  const long: ReceiptData = {
    ...base,
    storeName: "Toko Barokah Abadi Sentosa Jaya Makmur Sejahtera",
    items: [
      { name: "Air Mineral Botol Besar Ukuran 1500ml Dingin Sekali", qty: 12, price: 5500, subtotal: 66000 },
      { name: "Supercalifragilisticexpialidocious-panjang-sekali-tanpa-spasi", qty: 1, price: 1000, subtotal: 1000 },
    ],
    discount: 6700, discountPercent: "10.00", delivery: true, deliveryFee: 13000, deliveryUnitFee: 1000,
    buyerType: "tengkulak", subtotal: 67000, total: 73300, paid: 100000, change: 26700,
  };
  for (const cols of [32, 42, 48]) {
    for (const t of text(long, cols)) {
      assert.ok(t.length <= cols, `kolom ${cols}: "${t}" (${t.length})`);
      assert.match(t, /^[\x20-\x7e]*$/);
    }
  }
});

test("baris kiri-kanan rata: nilai selalu di kolom terakhir", () => {
  const lines = text(base);
  for (const label of ["Subtotal", "TOTAL", "Bayar (tunai)", "Kembali"]) {
    const l = lines.find((x) => x.startsWith(label))!;
    assert.equal(l.length, 32, label);
    assert.match(l, /Rp [\d.]+$/);
  }
});

test("urutan isi struk dan tidak ada tulisan DIANTAR", () => {
  const lines = text({ ...base, delivery: true, deliveryFee: 500 });
  const j = lines.join("\n");
  assert.ok(!/DIANTAR/i.test(j));
  assert.ok(!/Kasir/i.test(j));
  assert.ok(lines.some((l) => l.startsWith("Biaya antar")));
  const idx = (s: string) => lines.findIndex((l) => l.includes(s));
  assert.ok(idx("Toko Barokah Abadi") < idx("Jl Pahlawan") && idx("Jl Pahlawan") < idx("No. HP: 0877 0336 8194"));
  assert.ok(idx("No. HP") < idx("INV-") && idx("INV-") < idx("Galon Isi Ulang") && idx("Kembali") < idx("Terimakasih"));
});

test("diskon persen, biaya antar per item, label tengkulak, dan batal", () => {
  const d: ReceiptData = {
    ...base, buyerType: "tengkulak", status: "batal", voidReason: "Salah input",
    items: [{ name: "Galon", qty: 20, price: 18000, subtotal: 360000 }],
    subtotal: 360000, discount: 18000, discountPercent: "5.00",
    delivery: true, deliveryFee: 10000, deliveryUnitFee: 500, total: 352000, paid: 400000, change: 48000,
  };
  const j = text(d).join("\n");
  assert.match(j, /PEMBELI: TENGKULAK/);
  assert.match(j, /TRANSAKSI DIBATALKAN/);
  assert.match(j, /Alasan: Salah input/);
  assert.match(j, /Diskon \(5%\)\s+-Rp 18\.000/);
  assert.match(j, /Antar \(20 x Rp 500\)\s+Rp 10\.000/); // satu baris
  assert.match(j, /Rp 10\.000/);
  const d2 = { ...d, discountPercent: "2.50" };
  assert.match(text(d2).join("\n"), /Diskon \(2,5%\)/);
});

test("toEscPos: reset, tebal hidup-mati, umpan, dan potong opsional", () => {
  const b = toEscPos([{ text: "Hi", bold: true }, { text: "ok" }], { feed: 2, cut: true });
  assert.deepEqual([...b.slice(0, 2)], [0x1b, 0x40]);
  assert.deepEqual([...b.slice(2, 5)], [0x1b, 0x45, 1]);
  const asText = String.fromCharCode(...b.filter((x) => x >= 0x20 && x < 0x7f && x !== 0x45 && x !== 0x40));
  assert.ok(asText.includes("Hi") && asText.includes("ok"));
  assert.deepEqual([...b.slice(-3)], [0x1d, 0x56, 0x00]);
  assert.equal(b.filter((x) => x === 0x0a).length, 2 + 2); // 2 baris + 2 umpan
  const plain = toEscPos([{ text: "a" }]);
  assert.ok(![...plain].some((x, i, a) => x === 0x1d && a[i + 1] === 0x56)); // tanpa potong bila tidak diminta
});
