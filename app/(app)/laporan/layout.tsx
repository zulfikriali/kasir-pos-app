import { requireAdmin } from "@/lib/auth";
import { LaporanTabs } from "./tabs";

export default async function LaporanLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Laporan</h1>
      <LaporanTabs />
      {children}
    </div>
  );
}
