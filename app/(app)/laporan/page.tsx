import { redirect } from "next/navigation";

// Laporan pertama yang tersedia: margin keseluruhan.
export default function LaporanPage() {
  redirect("/laporan/keseluruhan");
}
