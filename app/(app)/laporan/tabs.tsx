"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/laporan/keseluruhan", label: "Margin keseluruhan" },
  { href: "/laporan/margin", label: "Margin per barang" },
  { href: "/laporan/terlaris", label: "Barang Fast Moving & Slow Moving" },
];

export function LaporanTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b text-sm" aria-label="Jenis laporan">
      {TABS.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 ${
              active
                ? "border-emerald-600 font-semibold text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
