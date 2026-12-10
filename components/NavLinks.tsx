"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function NavLinks({ links }: { links: { href: string; label: string; phoneOnly?: boolean }[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  const box = useRef<HTMLElement>(null);

  // Di layar sempit menu bisa digeser: bawa menu yang aktif ke tengah supaya selalu terlihat
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav ref={box} className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 pb-0.5 text-sm [scrollbar-width:none] lg:order-none lg:mx-0 lg:w-auto lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={active(l.href) ? "page" : undefined}
          className={`rounded-lg px-3.5 py-2 whitespace-nowrap sm:px-3 sm:py-1.5 ${l.phoneOnly ? "sm:hidden" : ""} ${
            active(l.href)
              ? "bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
              : "hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
