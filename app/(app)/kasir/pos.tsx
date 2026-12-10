"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { checkout, getReceiptLines } from "@/actions/sales";
import { PrintDirectButton, PrinterStatus } from "@/components/PrintDirect";
import { Button, inputCls } from "@/components/ui";
import { computeDiscount, type DiscountType } from "@/lib/discount";
import { formatRupiah } from "@/lib/format";
import { getAutoPrint, printerSupported, printLines, setAutoPrint, subscribePrinter } from "@/lib/printer";

type P = {
  id: number;
  sku: string | null;
  name: string;
  category: string;
  price: number;
  tengkulakPrice: number | null;
  stock: number;
  trackStock: boolean;
};
type Method = "tunai" | "qris" | "transfer";
type Buyer = "umum" | "tengkulak";

// Teks isian diskon -> angka. Nominal: hanya digit. Persen: boleh koma/titik desimal, 0-100, maks. 2 desimal.
function parseDiscount(type: DiscountType, text: string): number {
  if (type === "nominal") return Number(text.replace(/\D/g, "")) || 0;
  const n = parseFloat(text.replace(",", ".").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(Math.max(n, 0), 100) * 100) / 100;
}

export function Pos({ products }: { products: P[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cart, setCart] = useState<Record<number, number>>({});
  const [buyer, setBuyer] = useState<Buyer>("umum");
  const [discountOn, setDiscountOn] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>("nominal");
  const [discountText, setDiscountText] = useState("");
  const [delivery, setDelivery] = useState(false);
  const [deliveryFeeText, setDeliveryFeeText] = useState("");
  const [method, setMethod] = useState<Method>("tunai");
  const [paid, setPaid] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: number; invoiceNo: string; change: number } | null>(null);
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const autoPrint = useSyncExternalStore(subscribePrinter, getAutoPrint, () => false);
  const canPrint = useSyncExternalStore(() => () => {}, printerSupported, () => false);
  const [autoNote, setAutoNote] = useState<{ ok: boolean; text: string } | null>(null);
  const cartRef = useRef<HTMLElement>(null);
  const [cartInView, setCartInView] = useState(false);
  const focusSearch = () => {
    if (window.matchMedia("(pointer: fine)").matches) searchRef.current?.focus();
  };
  useEffect(focusSearch, []);
  // Bilah keranjang di HP disembunyikan saat keranjang sudah terlihat
  useEffect(() => {
    const el = cartRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setCartInView(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const categories = useMemo(() => ["Semua", ...new Set(products.map((p) => p.category))], [products]);

  const filtered = products.filter((p) => {
    if (category !== "Semua" && p.category !== category) return false;
    const q = query.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q);
  });

  // Tengkulak: harga tengkulak bila produk punya, jika tidak harga normal
  const priceOf = (p: P) => (buyer === "tengkulak" && p.tengkulakPrice != null ? p.tengkulakPrice : p.price);

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ p: byId.get(Number(id))!, qty }))
    .filter((l) => l.p);
  const subtotal = lines.reduce((s, l) => s + priceOf(l.p) * l.qty, 0);
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  // Diskon hanya memotong harga barang (bukan biaya antar); persen dihitung otomatis
  const discountValue = discountOn ? parseDiscount(discountType, discountText) : 0;
  const disc = computeDiscount(subtotal, discountType, discountValue);
  // Biaya antar: ketik bebas, hanya angka yang dipakai ("1.000" -> 1000); hanya berlaku bila dicentang
  const enteredFee = delivery ? Number(deliveryFeeText.replace(/\D/g, "")) || 0 : 0;
  // Tengkulak: biaya antar per item (tarif x jumlah item); pembeli umum: biaya tetap per pesanan
  const perItem = buyer === "tengkulak";
  const deliveryFee = perItem ? enteredFee * totalQty : enteredFee;
  const total = subtotal - disc + deliveryFee;
  const paidAmount = method === "tunai" ? paid : total;
  const change = paidAmount - total;

  function setQty(p: P, qty: number) {
    if (qty > 0 && p.trackStock && qty > p.stock) {
      setError(`Stok "${p.name}" hanya ${p.stock}`);
      return;
    }
    setError(null);
    setCart((c) => {
      const next = { ...c };
      if (qty > 0) next[p.id] = qty;
      else delete next[p.id];
      return next;
    });
  }
  const add = (p: P) => setQty(p, (cart[p.id] ?? 0) + 1);
  function reset() {
    setCart({});
    setBuyer("umum");
    setDiscountOn(false);
    setDiscountType("nominal");
    setDiscountText("");
    setDelivery(false);
    setDeliveryFeeText("");
    setPaid(0);
    setMethod("tunai");
    setError(null);
    setQuery("");
    focusSearch();
  }

  // Enter pada kolom pencarian: tambahkan produk dengan SKU/barcode persis sama (scanner barcode)
  function onSearchEnter() {
    const q = query.trim().toLowerCase();
    const exact = products.find((p) => p.sku && p.sku.toLowerCase() === q);
    const target = exact ?? (filtered.length === 1 ? filtered[0] : undefined);
    if (target) {
      add(target);
      setQuery("");
    }
  }

  function pay() {
    setError(null);
    startTransition(async () => {
      const res = await checkout({
        items: lines.map((l) => ({ productId: l.p.id, qty: l.qty })),
        discountType,
        // Nominal dikirim sesudah dibatasi total belanja; server tetap menghitung ulang
        discountValue: discountType === "nominal" ? disc : discountValue,
        buyerType: buyer,
        delivery,
        deliveryFee: enteredFee, // server menghitung ulang total biaya antar
        paid: paidAmount,
        paymentMethod: method,
      });
      if (res.ok) {
        setDone({ id: res.saleId, invoiceNo: res.invoiceNo, change: Math.max(change, 0) });
        setAutoNote(null);
        if (autoPrint) void autoPrintSale(res.saleId);
      } else {
        setError(res.error);
      }
    });
  }

  // Cetak otomatis: tanpa membuka daftar printer (printer yang pernah dipilih disambung ulang diam-diam)
  async function autoPrintSale(saleId: number) {
    try {
      const receiptLines = await getReceiptLines(saleId);
      const ok = receiptLines ? await printLines(receiptLines, false) : false;
      setAutoNote(ok ? { ok: true, text: "Struk dicetak." } : { ok: false, text: "Printer belum tersambung. Ketuk Cetak langsung." });
    } catch {
      setAutoNote({ ok: false, text: "Gagal mencetak otomatis. Ketuk Cetak langsung." });
    }
  }

  const canPay = lines.length > 0 && paidAmount >= total && !pending;
  const quick = [...new Set([total, 10000, 20000, 50000, 100000].filter((n) => n >= total && n > 0))].slice(0, 4);

  return (
    <div className={`grid gap-4 lg:grid-cols-[1fr_380px] ${lines.length > 0 ? "pb-20 lg:pb-0" : ""}`}>
      <section className="min-w-0 space-y-3">
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSearchEnter()}
          placeholder="Cari produk atau scan barcode…"
          className={inputCls}
        />
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm sm:px-3 sm:py-1 ${
                c === category ? "border-emerald-600 bg-emerald-600 text-white" : "bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => {
            const out = p.trackStock && p.stock <= 0;
            return (
              <button
                key={p.id}
                disabled={out}
                onClick={() => add(p)}
                className="relative rounded-xl border bg-white p-3 text-left shadow-sm transition hover:border-emerald-500 active:scale-[0.98] disabled:opacity-40 dark:bg-slate-900"
              >
                {cart[p.id] > 0 && (
                  <span className="absolute right-2 top-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                    {cart[p.id]}
                  </span>
                )}
                <div className="line-clamp-2 min-h-10 pr-7 text-sm font-medium">{p.name}</div>
                <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(priceOf(p))}
                  {priceOf(p) !== p.price && (
                    <span className="ml-1 text-xs font-normal text-slate-400 line-through">{formatRupiah(p.price)}</span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {p.trackStock ? (out ? "Stok habis" : `Stok ${p.stock}`) : "Tanpa stok"}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="col-span-full py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Produk tidak ditemukan.
            </p>
          )}
        </div>
      </section>

      <aside id="keranjang" ref={cartRef} className="h-fit scroll-mt-3 space-y-3 rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-sm lg:sticky lg:top-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Jenis pembeli">
          {(["umum", "tengkulak"] as Buyer[]).map((b) => (
            <button
              key={b}
              onClick={() => {
                setBuyer(b);
                setDeliveryFeeText(""); // arti angka biaya antar berbeda (tetap vs per item)
              }}
              aria-pressed={buyer === b}
              className={`rounded-lg border py-2.5 text-sm lg:py-2 ${
                buyer === b
                  ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                  : "hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {b === "umum" ? "Pembeli umum" : "Tengkulak"}
            </button>
          ))}
        </div>
        <h2 className="font-semibold">Keranjang</h2>
        <ul className="max-h-72 divide-y overflow-auto">
          {lines.map(({ p, qty }) => (
            <li key={p.id} className="flex items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{p.name}</div>
                <div className="text-slate-500 dark:text-slate-400">{formatRupiah(priceOf(p))}</div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => setQty(p, qty - 1)} className="size-9 rounded border text-lg hover:bg-slate-100 lg:size-7 lg:text-base dark:hover:bg-slate-800">−</button>
                <input
                  type="number"
                  min={0}
                  value={qty}
                  onChange={(e) => setQty(p, Number(e.target.value))}
                  className="w-12 rounded border bg-white py-1.5 text-center text-base lg:py-1 lg:text-sm dark:bg-slate-900"
                />
                <button onClick={() => setQty(p, qty + 1)} className="size-9 rounded border text-lg hover:bg-slate-100 lg:size-7 lg:text-base dark:hover:bg-slate-800">+</button>
              </div>
              <div className="w-20 text-right font-medium">{formatRupiah(priceOf(p) * qty)}</div>
            </li>
          ))}
          {lines.length === 0 && <li className="py-6 text-center text-sm text-slate-400">Belum ada item</li>}
        </ul>

        <div className="space-y-2 border-t pt-3 text-sm">
          <Row label="Subtotal" value={formatRupiah(subtotal)} />
          <label className="flex cursor-pointer items-center gap-2 py-1 font-medium">
            <input
              type="checkbox"
              checked={discountOn}
              onChange={(e) => {
                setDiscountOn(e.target.checked);
                if (!e.target.checked) setDiscountText("");
              }}
              className="size-5 accent-emerald-600 lg:size-4"
            />
            Diskon
          </label>
          {discountOn && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="grid grid-cols-2 gap-1" role="group" aria-label="Jenis diskon">
                  {(["nominal", "persen"] as DiscountType[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        setDiscountType(t);
                        setDiscountText(""); // arti angka berbeda (rupiah vs persen)
                      }}
                      aria-pressed={discountType === t}
                      className={`rounded-lg border px-3 py-2 text-sm ${
                        discountType === t
                          ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {t === "nominal" ? "Rp" : "%"}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  inputMode={discountType === "persen" ? "decimal" : "numeric"}
                  value={discountText}
                  onChange={(e) => setDiscountText(e.target.value)}
                  placeholder={discountType === "persen" ? "Persen, mis. 5" : "Nominal, mis. 5000"}
                  maxLength={discountType === "persen" ? 6 : 9}
                  autoFocus
                  aria-label="Nilai diskon"
                  className={`${inputCls} text-right`}
                />
              </div>
              {disc > 0 && (
                <Row
                  label={discountType === "persen" ? `Diskon ${String(discountValue).replace(".", ",")}%` : "Diskon"}
                  value={`-${formatRupiah(disc)}`}
                />
              )}
            </div>
          )}
          <label className="flex cursor-pointer items-center gap-2 py-1 font-medium">
            <input
              type="checkbox"
              checked={delivery}
              onChange={(e) => {
                setDelivery(e.target.checked);
                if (!e.target.checked) setDeliveryFeeText("");
              }}
              className="size-5 accent-emerald-600 lg:size-4"
            />
            Kirim / diantar
          </label>
          {delivery && (
            <label className="flex items-center justify-between gap-2">
              {perItem ? "Biaya antar per item (Rp)" : "Biaya antar (Rp)"}
              <input
                type="text"
                inputMode="numeric"
                value={deliveryFeeText}
                onChange={(e) => setDeliveryFeeText(e.target.value)}
                placeholder="0"
                maxLength={9}
                autoFocus
                aria-label="Biaya antar"
                className={`${inputCls} w-32 text-right`}
              />
            </label>
          )}
          {delivery && perItem && enteredFee > 0 && (
            <Row
              label={`Biaya antar: ${formatRupiah(enteredFee)} × ${totalQty} item`}
              value={formatRupiah(deliveryFee)}
            />
          )}
          <div className="flex items-center justify-between text-lg font-bold">
            <span>Total</span>
            <span>{formatRupiah(total)}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(["tunai", "qris", "transfer"] as Method[]).map((m) => (
            <button
              key={m}
              onClick={() => setMethod(m)}
              className={`rounded-lg border py-2.5 text-sm capitalize lg:py-2 ${
                m === method ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950 font-semibold text-emerald-700 dark:text-emerald-400" : "hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {method === "tunai" && (
          <div className="space-y-2">
            <input
              type="number"
              min={0}
              value={paid || ""}
              onChange={(e) => setPaid(Number(e.target.value))}
              placeholder="Uang diterima"
              className={`${inputCls} text-right`}
            />
            <div className="flex flex-wrap gap-2">
              {quick.map((n) => (
                <button key={n} onClick={() => setPaid(n)} className="rounded border px-3 py-2 text-sm hover:bg-slate-100 lg:px-2 lg:py-1 lg:text-xs dark:hover:bg-slate-800">
                  {n === total ? "Uang pas" : formatRupiah(n)}
                </button>
              ))}
            </div>
            <Row label="Kembalian" value={formatRupiah(Math.max(change, 0))} bold />
          </div>
        )}

        {canPrint && (
          <div className="space-y-2 border-t pt-3">
            <PrinterStatus />
            <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
              <input type="checkbox" checked={autoPrint} onChange={(e) => setAutoPrint(e.target.checked)} className="size-5 accent-emerald-600 lg:size-4" />
              Cetak struk otomatis setelah bayar
            </label>
          </div>
        )}

        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={reset} disabled={pending || lines.length === 0}>
            Batal
          </Button>
          <Button onClick={pay} disabled={!canPay} className="flex-1">
            {pending ? "Memproses…" : "Bayar"}
          </Button>
        </div>
      </aside>

      {/* HP: ringkasan keranjang menempel di bawah; ketuk untuk menggulir ke keranjang */}
      {lines.length > 0 && !cartInView && !done && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t bg-white/95 p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden dark:bg-slate-900/95">
          <button
            type="button"
            onClick={() => cartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-emerald-600 px-4 py-3 text-white active:bg-emerald-700"
          >
            <span className="text-sm font-medium">🛒 {totalQty} item · Lihat keranjang</span>
            <span className="text-base font-bold">{formatRupiah(total)}</span>
          </button>
        </div>
      )}

      {done && (
        <div className="fixed inset-0 z-10 flex overflow-y-auto bg-black/40 p-3 sm:p-4">
          <div className="m-auto w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 text-center shadow-xl sm:p-6 dark:bg-slate-900">
            <div className="text-4xl">✅</div>
            <h3 className="text-lg font-bold">Transaksi berhasil</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">{done.invoiceNo}</p>
            {method === "tunai" && (
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">Kembalian {formatRupiah(done.change)}</p>
            )}
            {autoNote && (
              <p className={`text-sm ${autoNote.ok ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`} role="status">
                {autoNote.text}
              </p>
            )}
            {canPrint && <PrintDirectButton getLines={() => getReceiptLines(done.id)} label="Cetak langsung" />}
            <div className="flex gap-2">
              <Link
                href={`/riwayat/${done.id}`}
                target="_blank"
                className="flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium hover:bg-slate-100 sm:py-2 dark:hover:bg-slate-800"
              >
                Lihat struk
              </Link>
              <Button
                className="flex-1"
                onClick={() => {
                  setDone(null);
                  reset();
                }}
              >
                Transaksi baru
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
