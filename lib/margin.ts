// Perhitungan margin barang. Murni (tanpa database) agar mudah diuji.
// Margin = (harga jual - modal) / harga jual. Contoh: jual 19.000, modal 15.000 -> margin 4.000 = 21,05%.

export type MarginStatus = "kosong" | "rugi" | "tipis" | "aman";

export const marginRp = (price: number, cost: number) => price - cost;

/** Persen margin terhadap harga jual; null bila harga jual 0 (tidak bisa dihitung). */
export function marginPct(price: number, cost: number): number | null {
  return price > 0 ? ((price - cost) / price) * 100 : null;
}

/**
 * kosong: modal belum diisi (Rp 0) - margin tidak bisa dipercaya
 * rugi:   harga jual di bawah modal
 * tipis:  margin di bawah target
 * aman:   margin mencapai target
 */
export function marginStatus(price: number, cost: number, targetPct: number): MarginStatus {
  if (cost <= 0) return "kosong";
  if (price < cost) return "rugi";
  const pct = marginPct(price, cost);
  return pct === null || pct < targetPct ? "tipis" : "aman";
}

/**
 * Harga jual minimal agar margin mencapai target: modal / (1 - target), dibulatkan ke atas
 * ke kelipatan `step` (bawaan Rp 100). Null bila modal kosong atau target tidak masuk akal.
 */
export function suggestPrice(cost: number, targetPct: number, step = 100): number | null {
  if (cost <= 0 || !(targetPct >= 0) || targetPct >= 100) return null;
  const raw = (cost * 100) / (100 - targetPct);
  return Math.ceil(raw / step - 1e-9) * step; // 1e-9: cegah pembulatan ke atas akibat galat desimal
}

/** Selisih dua persentase dalam "poin" (mis. 12,5% -> 13,3% = +0,8 poin); null bila salah satunya tidak ada. */
export function pointsDelta(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : current - previous;
}
