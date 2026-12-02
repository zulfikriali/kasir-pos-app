// Nama toko yang tampil di menu, halaman login, judul tab, dan struk.
// Bisa ditimpa lewat environment variable NEXT_PUBLIC_STORE_NAME.
export const STORE_NAME = process.env.NEXT_PUBLIC_STORE_NAME || "Toko Barokah Abadi";

// Alamat dan nomor HP toko yang tampil di kepala struk.
// Bisa ditimpa lewat NEXT_PUBLIC_STORE_ADDRESS dan NEXT_PUBLIC_STORE_PHONE.
export const STORE_ADDRESS = process.env.NEXT_PUBLIC_STORE_ADDRESS || "Jl Pahlawan, Suko Damarsi";
export const STORE_PHONE = process.env.NEXT_PUBLIC_STORE_PHONE || "0877 0336 8194";

// Kertas struk. 58 mm = 32 kolom teks (area cetak efektif sekitar 48 mm); 80 mm = 48 kolom (area cetak 72 mm).
export const RECEIPT_COLS = 32;
export const RECEIPT_PAPER_MM = 58;
export const RECEIPT_PRINT_AREA_MM = 48;
// Tinggi cetak per baris (mm) dan ruang kosong atas + bawah (mm) pada struk; dipakai menghitung tinggi halaman.
export const RECEIPT_LINE_MM = 3.25;
export const RECEIPT_PAD_MM = 12;
