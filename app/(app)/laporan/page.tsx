import { redirect } from "next/navigation";

// Halaman Laporan lama kini menjadi Dashboard (halaman utama). Tautan lama tetap berfungsi.
export default function LaporanPage() {
  redirect("/");
}
