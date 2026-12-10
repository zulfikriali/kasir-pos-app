import Image from "next/image";
import Link from "next/link";
import { logout } from "@/actions/auth";
import { NavLinks } from "@/components/NavLinks";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { SessionPayload } from "@/lib/session";
import { STORE_NAME } from "@/lib/config";

export function Nav({ session }: { session: SessionPayload }) {
  const links = [
    ...(session.role === "admin" ? [{ href: "/", label: "Dashboard" }] : []),
    { href: "/kasir", label: "Kasir" },
    { href: "/riwayat", label: "Riwayat" },
    ...(session.role === "admin"
      ? [
          { href: "/produk", label: "Produk" },
          { href: "/laporan", label: "Laporan" },
          { href: "/pengguna", label: "Pengguna" },
        ]
      : []),
    // Di HP nama akun di kanan atas disembunyikan, jadi ganti password lewat menu ini
    { href: "/akun", label: "Akun", phoneOnly: true },
  ];
  return (
    <header className="no-print border-b bg-white dark:bg-slate-900">
      {/* Layar lebar (>= 1024 px): satu baris. Tablet tegak dan HP: menu pindah ke baris kedua dan bisa digeser. */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2 sm:py-3 lg:gap-x-6">
        <Link href="/" className="flex min-w-0 items-center gap-2 text-base font-bold text-emerald-700 sm:text-lg dark:text-emerald-400">
          <Image src="/icons8-plant-coin.png" alt="" width={28} height={28} priority className="shrink-0" />
          <span className="truncate">{STORE_NAME}</span>
        </Link>
        <NavLinks links={links} />
        <div className="ml-auto flex items-center gap-2 text-sm sm:gap-3">
          <Link href="/akun" className="hidden whitespace-nowrap text-slate-500 hover:underline sm:inline dark:text-slate-400" title="Ganti password">
            {session.name} · {session.role}
          </Link>
          <ThemeToggle />
          <form action={logout}>
            <button className="rounded-md border px-3 py-2 whitespace-nowrap hover:bg-slate-100 sm:py-1.5 dark:hover:bg-slate-800">Keluar</button>
          </form>
        </div>
      </div>
    </header>
  );
}
