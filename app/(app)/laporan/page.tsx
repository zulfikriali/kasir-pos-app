import { redirect } from "next/navigation";

// Laporan pertama yang tersedia: margin per barang.
export default function LaporanPage() {
  redirect("/laporan/margin");
}
