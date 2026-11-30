import Link from "next/link";
import { logout } from "@/actions/auth";
import type { SessionPayload } from "@/lib/session";
import { STORE_NAME } from "@/lib/config";

export function Nav({ session }: { session: SessionPayload }) {
  const links = [
    { href: "/", label: "Kasir" },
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
    <header className="no-print border-b bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
        <span className="text-lg font-bold text-emerald-700">{STORE_NAME}</span>
        <nav className="flex gap-1 text-sm">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 hover:bg-slate-100">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <Link href="/akun" className="text-slate-500 hover:underline" title="Ganti password">
            {session.name} · {session.role}
          </Link>
          <form action={logout}>
            <button className="rounded-md border px-3 py-1.5 hover:bg-slate-100">Keluar</button>
          </form>
        </div>
      </div>
    </header>
  );
}
