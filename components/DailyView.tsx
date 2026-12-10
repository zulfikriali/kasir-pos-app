"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { compactRupiah, niceTicks } from "@/lib/chart";
import { formatRupiah } from "@/lib/format";

export type DayPoint = { day: string; trx: number; revenue: number; deliveryFee: number; profit: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const long = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const short = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

// Pilihan tampilan disimpan di browser perangkat ini saja (kenyamanan, bukan data penting)
const KEY = "dashboard-view";
const listeners = new Set<() => void>();
type View = "tabel" | "grafik";
function getView(): View {
  try {
    return localStorage.getItem(KEY) === "grafik" ? "grafik" : "tabel";
  } catch {
    return "tabel";
  }
}
function setView(v: View) {
  try {
    localStorage.setItem(KEY, v);
  } catch {}
  listeners.forEach((l) => l());
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function DailyView({ series, hari }: { series: DayPoint[]; hari: number }) {
  const view = useSyncExternalStore(subscribe, getView, () => "tabel" as View);
  const withSales = series.filter((d) => d.trx > 0).reverse();

  return (
    <section className="min-w-0 space-y-2 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{hari} hari terakhir</h2>
        <div className="flex flex-wrap gap-2">
          <Seg
            label="Periode"
            items={[7, 30].map((d) => ({ text: `${d} hari`, on: d === hari, href: `/?hari=${d}` }))}
          />
          <Seg
            label="Tampilan"
            items={(["tabel", "grafik"] as const).map((v) => ({
              text: v === "tabel" ? "Tabel" : "Grafik",
              on: v === view,
              onClick: () => setView(v),
            }))}
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white dark:bg-slate-900">
        {view === "grafik" ? (
          <Chart series={series} />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                {["Tanggal", "Transaksi", "Pendapatan", "Biaya antar", "Keuntungan"].map((h, i) => (
                  <th key={h} className={`p-3 ${i > 0 ? "text-right" : "sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-slate-50 dark:bg-slate-800"}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {withSales.map((d) => (
                <tr key={d.day}>
                  <td className="p-3 sticky left-0 z-[1] shadow-[1px_0_0_0_rgb(226_232_240)] dark:shadow-[1px_0_0_0_rgb(51_65_85)] bg-white dark:bg-slate-900">{long(d.day)}</td>
                  <td className="p-3 text-right">{d.trx}</td>
                  <td className="p-3 text-right">{formatRupiah(d.revenue)}</td>
                  <td className="p-3 text-right">{formatRupiah(d.deliveryFee)}</td>
                  <td className="p-3 text-right">{formatRupiah(d.profit)}</td>
                </tr>
              ))}
              {withSales.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500 dark:text-slate-400">
                    Belum ada data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function Seg({
  label,
  items,
}: {
  label: string;
  items: { text: string; on: boolean; href?: string; onClick?: () => void }[];
}) {
  const cls = (on: boolean) =>
    `px-3 py-1 text-sm ${
      on
        ? "bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
        : "hover:bg-slate-50 dark:hover:bg-slate-800"
    }`;
  return (
    <div role="group" aria-label={label} className="flex divide-x overflow-hidden rounded-lg border">
      {items.map((it) =>
        it.href ? (
          <Link key={it.text} href={it.href} aria-current={it.on ? "true" : undefined} className={cls(it.on)}>
            {it.text}
          </Link>
        ) : (
          <button key={it.text} type="button" aria-pressed={it.on} onClick={it.onClick} className={cls(it.on)}>
            {it.text}
          </button>
        ),
      )}
    </div>
  );
}

// ---- Grafik batang berdampingan: Pendapatan & Keuntungan per hari
const H = 260;
const MIN_GROUP = 15; // lebar minimal per hari (px); lebih sempit dari ini grafik digeser ke samping
const M = { l: 52, r: 8, t: 12, b: 28 };

function Chart({ series }: { series: DayPoint[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    setBoxW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const n = series.length;
  const W = Math.max(boxW, n * MIN_GROUP + M.l + M.r);
  // Di layar sempit grafik bisa digeser; mulai dari hari terbaru (kanan)
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth;
  }, [W]);
  const ticks = niceTicks(
    Math.min(0, ...series.map((d) => d.profit)),
    Math.max(0, ...series.map((d) => Math.max(d.revenue, d.profit))),
  );
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const y = (v: number) => M.t + ph - ((v - lo) / (hi - lo)) * ph;
  const gw = pw / n;
  const bw = Math.max(2, Math.min(22, gw * 0.36));
  const sel = series.find((d) => d.day === picked) ?? [...series].reverse().find((d) => d.trx > 0) ?? series[n - 1];
  const every = n <= 7 ? 1 : 5;

  return (
    <div className="p-3">
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
        <Legend color="bg-sky-500 dark:bg-sky-400" text="Pendapatan" />
        <Legend color="bg-emerald-500 dark:bg-emerald-400" text="Keuntungan" />
      </div>
      <div ref={box} className="overflow-x-auto">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-none" role="img" aria-label="Grafik pendapatan dan keuntungan per hari">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-slate-400 dark:stroke-slate-500" : "stroke-slate-200 dark:stroke-slate-800"} />
            <text x={M.l - 6} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px] dark:fill-slate-400">
              {compactRupiah(t)}
            </text>
          </g>
        ))}
        {series.map((d, i) => {
          const x0 = M.l + i * gw;
          const cx = x0 + gw / 2;
          const bar = (v: number) => ({ y: Math.min(y(v), y(0)), h: Math.max(Math.abs(y(v) - y(0)), v !== 0 ? 1 : 0) });
          const r = bar(d.revenue);
          const p = bar(d.profit);
          const on = sel.day === d.day;
          return (
            <g key={d.day}>
              {on && <rect x={x0} y={M.t} width={gw} height={ph} className="fill-slate-100 dark:fill-slate-800" />}
              <rect x={cx - bw - 1} y={r.y} width={bw} height={r.h} rx={1.5} className="fill-sky-500 dark:fill-sky-400" />
              <rect x={cx + 1} y={p.y} width={bw} height={p.h} rx={1.5} className={d.profit < 0 ? "fill-red-500 dark:fill-red-400" : "fill-emerald-500 dark:fill-emerald-400"} />
              {(n - 1 - i) % every === 0 && (
                <text x={cx} y={H - 9} textAnchor="middle" className="fill-slate-500 text-[11px] dark:fill-slate-400">
                  {short(d.day)}
                </text>
              )}
              <rect
                x={x0}
                y={M.t}
                width={gw}
                height={ph}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${long(d.day)}: pendapatan ${formatRupiah(d.revenue)}, keuntungan ${formatRupiah(d.profit)}`}
                className="cursor-pointer outline-none focus-visible:stroke-emerald-600"
                onClick={() => setPicked(d.day)}
                onMouseEnter={() => setPicked(d.day)}
                onFocus={() => setPicked(d.day)}
              />
            </g>
          );
        })}
      </svg>
      </div>
      <div className="mt-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800" aria-live="polite">
        <div className="font-semibold">{long(sel.day)}</div>
        {sel.trx === 0 ? (
          <div className="text-slate-500 dark:text-slate-400">Tidak ada penjualan.</div>
        ) : (
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            <Stat label="Transaksi" value={String(sel.trx)} />
            <Stat label="Pendapatan" value={formatRupiah(sel.revenue)} />
            <Stat label="Biaya antar" value={formatRupiah(sel.deliveryFee)} />
            <Stat label="Keuntungan" value={formatRupiah(sel.profit)} />
          </div>
        )}
      </div>
    </div>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color}`} />
      {text}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
