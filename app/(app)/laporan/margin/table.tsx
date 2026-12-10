"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { updateProductPricing } from "@/actions/products";
import { Button, inputCls } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { marginPct, marginRp, marginStatus, suggestPrice, type MarginStatus } from "@/lib/margin";

export type FilterKey = "semua" | "perhatian" | MarginStatus;
type SortKey = "perhatian" | "margin" | "keuntungan" | "terjual" | "nama";

type Pricing = { price: number; tengkulakPrice: number | null; cost: number };

export type Row = {
  id: number;
  name: string;
  sku: string | null;
  category: string;
  price: number;
  tengkulakPrice: number | null;
  cost: number;
  qty: number; // terjual dalam periode
  revenue: number;
  profit: number; // (harga jual - modal) x jumlah, saat transaksi
};

const TARGET_KEY = "margin-target";
const DEFAULT_TARGET = 10;

// Target margin disimpan di browser (per perangkat) agar tidak perlu diatur ulang setiap kali
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("margin-target", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("margin-target", cb);
  };
}
function readTarget(): number {
  try {
    const n = Number(localStorage.getItem(TARGET_KEY));
    return Number.isFinite(n) && n >= 0 && n < 100 && localStorage.getItem(TARGET_KEY) !== null ? n : DEFAULT_TARGET;
  } catch {
    return DEFAULT_TARGET;
  }
}

// Urutan "perlu perhatian": rugi dulu, lalu tipis (butuh keputusan harga), lalu modal kosong (butuh isian data)
const SEVERITY: Record<MarginStatus, number> = { rugi: 0, tipis: 1, kosong: 2, aman: 3 };
const STATUS_LABEL: Record<MarginStatus, string> = {
  kosong: "Modal kosong",
  rugi: "Rugi",
  tipis: "Tipis",
  aman: "Aman",
};
const STATUS_CLS: Record<MarginStatus, string> = {
  kosong: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  rugi: "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400",
  tipis: "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
  aman: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400",
};

const pct = (n: number | null) =>
  n === null ? "—" : `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const digits = (s: string) => s.replace(/\D/g, "");

export function MarginTable({ rows, hari, initialFilter }: { rows: Row[]; hari: number; initialFilter: FilterKey }) {
  const target = useSyncExternalStore(subscribe, readTarget, () => DEFAULT_TARGET);
  const [targetText, setTargetText] = useState<string | null>(null); // isian yang sedang diketik
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [sort, setSort] = useState<SortKey>("perhatian");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  // Nilai yang baru disimpan langsung ditampilkan, tanpa menunggu data terbaru dari server.
  // Berlaku hanya untuk data (rows) yang sedang tampil; begitu data baru tiba, nilai server yang dipakai.
  const [saved, setSaved] = useState<{ base: Row[]; map: Record<number, Pricing> } | null>(null);
  const effective = useMemo(
    () => (saved && saved.base === rows ? rows.map((r) => (saved.map[r.id] ? { ...r, ...saved.map[r.id] } : r)) : rows),
    [rows, saved],
  );

  function applyTarget(text: string) {
    setTargetText(text);
    const n = Number(text.replace(",", "."));
    if (text.trim() !== "" && Number.isFinite(n) && n >= 0 && n < 100) {
      try {
        localStorage.setItem(TARGET_KEY, String(n));
      } catch {
        /* penyimpanan diblokir: nilai tetap berlaku untuk sesi ini lewat state di bawah */
      }
      window.dispatchEvent(new Event("margin-target"));
    }
  }

  const enriched = useMemo(
    () =>
      effective.map((r) => {
        const status = marginStatus(r.price, r.cost, target);
        const pc = r.cost > 0 ? marginPct(r.price, r.cost) : null;
        const tPrice = r.tengkulakPrice;
        return {
          ...r,
          status,
          pct: pc,
          rp: r.cost > 0 ? marginRp(r.price, r.cost) : null,
          suggest: status === "tipis" || status === "rugi" ? suggestPrice(r.cost, target) : null,
          tStatus: tPrice !== null ? marginStatus(tPrice, r.cost, target) : null,
          tPct: tPrice !== null && r.cost > 0 ? marginPct(tPrice, r.cost) : null,
        };
      }),
    [effective, target],
  );

  const counts = useMemo(() => {
    const c = { semua: enriched.length, perhatian: 0, kosong: 0, rugi: 0, tipis: 0, aman: 0 };
    for (const r of enriched) {
      c[r.status]++;
      if (r.status !== "aman") c.perhatian++;
    }
    return c;
  }, [enriched]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = enriched.filter((r) => {
      if (filter === "perhatian" ? r.status === "aman" : filter !== "semua" && r.status !== filter) return false;
      return !q || `${r.name} ${r.sku ?? ""} ${r.category}`.toLowerCase().includes(q);
    });
    const byName = (a: (typeof list)[number], b: (typeof list)[number]) => a.name.localeCompare(b.name, "id");
    const margin = (r: (typeof list)[number]) => (r.pct === null ? Infinity : r.pct); // modal kosong di akhir
    list.sort((a, b) => {
      switch (sort) {
        case "perhatian":
          return SEVERITY[a.status] - SEVERITY[b.status] || margin(a) - margin(b) || byName(a, b);
        case "margin":
          return margin(a) - margin(b) || byName(a, b);
        case "keuntungan":
          return b.profit - a.profit || byName(a, b);
        case "terjual":
          return b.qty - a.qty || byName(a, b);
        default:
          return byName(a, b);
      }
    });
    return list;
  }, [enriched, filter, sort, query]);

  const chips: { key: FilterKey; label: string }[] = [
    { key: "semua", label: "Semua" },
    { key: "perhatian", label: "Perlu perhatian" },
    { key: "kosong", label: "Modal kosong" },
    { key: "rugi", label: "Rugi" },
    { key: "tipis", label: "Tipis" },
    { key: "aman", label: "Aman" },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Margin = (harga jual − modal) ÷ harga jual. Barang yang marginnya di bawah target ditandai &ldquo;Tipis&rdquo;,
        dan diberi saran harga jual supaya mencapai target.
      </p>

      {counts.kosong > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <b>{counts.kosong} produk belum punya harga modal</b>, jadi marginnya belum bisa dihitung.{" "}
          <button className="font-medium underline" onClick={() => setFilter("kosong")}>
            Tampilkan dan isi sekarang
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Target margin minimal (%)</span>
          <input
            inputMode="decimal"
            value={targetText ?? String(target)}
            onChange={(e) => applyTarget(e.target.value)}
            onBlur={() => setTargetText(null)}
            className={`${inputCls} w-28 text-right`}
            aria-label="Target margin minimal dalam persen"
          />
        </label>
        <label className="min-w-48 flex-1 text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Cari barang</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nama, SKU, atau kategori" className={inputCls} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Urutkan</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className={inputCls}>
            <option value="perhatian">Perlu perhatian dulu</option>
            <option value="margin">Margin terendah</option>
            <option value="keuntungan">Keuntungan terbesar</option>
            <option value="terjual">Terjual terbanyak</option>
            <option value="nama">Nama (A-Z)</option>
          </select>
        </label>
        <div className="text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Periode penjualan</span>
          <div className="flex gap-1" role="group" aria-label="Periode">
            {[7, 30, 90].map((d) => (
              <Link
                key={d}
                href={`/laporan/margin?hari=${d}&f=${filter}`}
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

      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <button
            key={c.key}
            onClick={() => setFilter(c.key)}
            aria-pressed={filter === c.key}
            className={`rounded-full border px-3 py-1 text-sm ${
              filter === c.key
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800"
            }`}
          >
            {c.label} <span className="opacity-70">{counts[c.key]}</span>
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <tr>
              <th className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-slate-50 dark:bg-slate-800">Barang</th>
              <th className="p-3 text-right">Harga jual</th>
              <th className="p-3 text-right">Modal</th>
              <th className="p-3 text-right">Margin</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Saran harga</th>
              <th className="p-3 text-right">Tengkulak</th>
              <th className="p-3 text-right">Terjual ({hari} hari)</th>
              <th className="p-3 text-right">Keuntungan ({hari} hari)</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r) =>
              editingId === r.id ? (
                <EditRow
                  key={r.id}
                  row={r}
                  target={target}
                  onSaved={(v) =>
                    setSaved((prev) => ({ base: rows, map: { ...(prev && prev.base === rows ? prev.map : {}), [r.id]: v } }))
                  }
                  onDone={() => setEditingId(null)}
                />
              ) : (
                <tr key={r.id}>
                  <td className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-white dark:bg-slate-900">
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{[r.category, r.sku].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">{formatRupiah(r.price)}</td>
                  <td className="p-3 text-right whitespace-nowrap">{r.cost > 0 ? formatRupiah(r.cost) : "—"}</td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {r.rp === null ? (
                      "—"
                    ) : (
                      <>
                        <div className={r.rp < 0 ? "text-red-600 dark:text-red-400" : ""}>{formatRupiah(r.rp)}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{pct(r.pct)}</div>
                      </>
                    )}
                  </td>
                  <td className="p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_CLS[r.status]}`}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {r.suggest !== null ? <b>{formatRupiah(r.suggest)}</b> : r.status === "kosong" ? <span className="text-xs text-slate-500 dark:text-slate-400">isi modal dulu</span> : "—"}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {r.tengkulakPrice === null ? (
                      "—"
                    ) : (
                      <>
                        <div>{formatRupiah(r.tengkulakPrice)}</div>
                        {r.tStatus && r.tStatus !== "kosong" && (
                          <div className={`text-xs ${r.tStatus === "rugi" ? "text-red-600 dark:text-red-400" : r.tStatus === "tipis" ? "text-orange-700 dark:text-orange-300" : "text-slate-500 dark:text-slate-400"}`}>
                            margin {pct(r.tPct)}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td className="p-3 text-right">{r.qty > 0 ? r.qty : "—"}</td>
                  <td className="p-3 text-right whitespace-nowrap">{r.qty > 0 ? formatRupiah(r.profit) : "—"}</td>
                  <td className="p-3 text-right">
                    <Button variant="ghost" onClick={() => setEditingId(r.id)} aria-label={`Ubah harga ${r.name}`}>
                      Ubah
                    </Button>
                  </td>
                </tr>
              ),
            )}
            {shown.length === 0 && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-500 dark:text-slate-400">
                  Tidak ada barang yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Saran harga = modal ÷ (1 − target margin), dibulatkan ke atas ke Rp 100. Keuntungan per barang dihitung dari
        harga dan modal saat transaksi terjadi, belum dikurangi diskon dan biaya antar (yang melekat pada transaksi).
        Perubahan harga di sini hanya berlaku untuk penjualan berikutnya.
      </p>
    </div>
  );
}

function EditRow({
  row,
  target,
  onSaved,
  onDone,
}: {
  row: Row;
  target: number;
  onSaved: (v: Pricing) => void;
  onDone: () => void;
}) {
  const [price, setPrice] = useState(String(row.price));
  const [tengkulak, setTengkulak] = useState(row.tengkulakPrice === null ? "" : String(row.tengkulakPrice));
  const [cost, setCost] = useState(row.cost > 0 ? String(row.cost) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    if (price === "") return setError("Harga jual wajib diisi");
    const values: Pricing = {
      price: Number(price),
      tengkulakPrice: tengkulak === "" ? null : Number(tengkulak),
      cost: cost === "" ? 0 : Number(cost),
    };
    startTransition(async () => {
      const res = await updateProductPricing({ id: row.id, ...values });
      if (res.ok) {
        onSaved(values);
        onDone();
      } else {
        setError(res.error);
      }
    });
  }

  const field = (label: string, value: string, set: (v: string) => void, placeholder?: string) => (
    <td className="p-2 align-top">
      <input
        value={value}
        onChange={(e) => set(digits(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") onDone();
        }}
        inputMode="numeric"
        maxLength={9}
        placeholder={placeholder}
        aria-label={`${label} ${row.name}`}
        className={`${inputCls} w-28 text-right`}
      />
    </td>
  );

  return (
    <tr className="bg-emerald-50/40 dark:bg-emerald-950/30">
      <td className="p-3 align-top">
        <div className="font-medium">{row.name}</div>
        <div className="text-xs text-slate-500 dark:text-slate-400">{[row.category, row.sku].filter(Boolean).join(" · ")}</div>
        {error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
      </td>
      {field("Harga jual", price, setPrice)}
      {field("Modal", cost, setCost, "0")}
      <td className="p-3 align-top text-xs" colSpan={3}>
        <Preview price={Number(price) || 0} cost={Number(cost) || 0} target={target} />
      </td>
      {field("Harga tengkulak", tengkulak, setTengkulak, "sama")}
      <td className="p-3" colSpan={2} />
      <td className="p-2 text-right align-top whitespace-nowrap">
        <Button onClick={save} disabled={pending}>
          {pending ? "…" : "Simpan"}
        </Button>{" "}
        <Button variant="ghost" onClick={onDone} disabled={pending}>
          Batal
        </Button>
      </td>
    </tr>
  );
}

// Margin baru langsung terlihat saat harga atau modal diketik
function Preview({ price, cost, target }: { price: number; cost: number; target: number }) {
  if (cost <= 0) return <span className="text-slate-500 dark:text-slate-400">Isi modal untuk melihat margin</span>;
  const status = marginStatus(price, cost, target);
  const suggest = status === "tipis" || status === "rugi" ? suggestPrice(cost, target) : null;
  return (
    <div className="space-y-1">
      <div>
        Margin baru: <b>{formatRupiah(marginRp(price, cost))}</b> · <b>{pct(marginPct(price, cost))}</b>{" "}
        <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_CLS[status]}`}>{STATUS_LABEL[status]}</span>
      </div>
      {suggest !== null && <div className="text-slate-500 dark:text-slate-400">Saran harga jual: {formatRupiah(suggest)}</div>}
    </div>
  );
}
