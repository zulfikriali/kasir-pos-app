import Image from "next/image";
import Link from "next/link";
import { logout } from "@/actions/auth";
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
  ];
  return (
    <header className="no-print border-b bg-white dark:bg-slate-900">
      {/* Layar lebar (>= 1024 px): satu baris. Tablet tegak dan HP: menu pindah ke baris kedua dan bisa digeser. */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:gap-x-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold whitespace-nowrap text-emerald-700 dark:text-emerald-400">
          <Image src="/icons8-dollar-bag.png" alt="" width={28} height={28} priority />
          {STORE_NAME}
        </Link>
        <nav className="order-last -mx-1 flex w-full gap-1 overflow-x-auto text-sm lg:order-none lg:mx-0 lg:w-auto">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-800">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-sm sm:gap-3">
          <Link href="/akun" className="hidden whitespace-nowrap text-slate-500 hover:underline sm:inline dark:text-slate-400" title="Ganti password">
            {session.name} · {session.role}
          </Link>
          <ThemeToggle />
          <form action={logout}>
            <button className="rounded-md border px-3 py-1.5 whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-800">Keluar</button>
          </form>
        </div>
      </div>
    </header>
  );
}
