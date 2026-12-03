// Pembantu grafik Dashboard (murni, bisa diuji)

/** Angka ringkas untuk sumbu: 1.200.000 -> "1,2 jt", 500.000 -> "500 rb" */
export function compactRupiah(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const fmt = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  if (a >= 1e9) return `${sign}${fmt(a / 1e9)} M`;
  if (a >= 1e6) return `${sign}${fmt(a / 1e6)} jt`;
  if (a >= 1e3) return `${sign}${fmt(a / 1e3)} rb`;
  return `${sign}${a}`;
}

/** Garis bantu sumbu Y dengan angka "bulat" (1, 2, 2,5, 5 × 10^k); selalu memuat 0 */
export function niceTicks(minVal: number, maxVal: number, count = 4): number[] {
  const lo0 = Math.min(0, minVal);
  const hi0 = Math.max(0, maxVal);
  if (hi0 === 0 && lo0 === 0) return [0, 10000];
  const raw = (hi0 - lo0) / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const lo = Math.floor(lo0 / step) * step;
  const hi = Math.ceil(hi0 / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

/** Daftar tanggal "YYYY-MM-DD" dari (hari) hari terakhir sampai todayIso, urut lama -> baru */
export function lastDays(todayIso: string, hari: number): string[] {
  const base = Date.parse(todayIso + "T00:00:00Z");
  return Array.from({ length: hari }, (_, i) =>
    new Date(base - (hari - 1 - i) * 86400000).toISOString().slice(0, 10),
  );
}
