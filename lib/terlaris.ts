// Berapa hari stok masih cukup, bila laku dengan kecepatan rata-rata periode.
// qty = jumlah terjual dalam `hari` hari terakhir. Null bila tidak bisa diperkirakan (belum ada penjualan).
export function daysOfStock(stock: number, qty: number, hari: number): number | null {
  if (stock <= 0) return 0;
  if (qty <= 0 || hari <= 0) return null;
  return Math.floor(stock / (qty / hari));
}

// Selisih hari kalender antara dua tanggal "YYYY-MM-DD" (a - b)
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
}
