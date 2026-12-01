// Dipakai bersama oleh kasir (tampilan) dan server (perhitungan resmi), agar angkanya selalu sama.
export type DiscountType = "nominal" | "persen";

/** Potongan dalam rupiah. Persen dihitung dari harga barang (bukan biaya antar), dibulatkan ke rupiah. */
export function computeDiscount(subtotal: number, type: DiscountType, value: number): number {
  if (!(value > 0) || subtotal <= 0) return 0;
  const raw = type === "persen" ? Math.round((subtotal * value) / 100) : Math.round(value);
  return Math.min(raw, subtotal);
}
