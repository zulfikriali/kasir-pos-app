import { redirect } from "next/navigation";

// Halaman Laporan lama kini menjadi Dashboard. Tautan lama tetap berfungsi.
export default function LaporanPage() {
  redirect("/dashboard");
}
