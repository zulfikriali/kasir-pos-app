import { redirect } from "next/navigation";

// Dashboard kini menjadi halaman utama. Tautan lama tetap berfungsi.
export default function DashboardPage() {
  redirect("/");
}
