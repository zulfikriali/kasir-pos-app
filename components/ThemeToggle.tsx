"use client";

import { useEffect, useSyncExternalStore } from "react";

type Theme = "system" | "light" | "dark";
const KEY = "theme";
const EVENT = "themechange";

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);

  // Terapkan pilihan, dan ikuti perubahan tema perangkat saat memilih "Sistem"
  useEffect(() => {
    apply(theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  // Cetak struk selalu terang agar hemat tinta dan terbaca
  useEffect(() => {
    const before = () => document.documentElement.classList.remove("dark");
    const after = () => apply(read());
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  return (
    <select
      value={theme}
      onChange={(e) => {
        try {
          localStorage.setItem(KEY, e.target.value);
        } catch {
          /* penyimpanan diblokir: tema tetap berlaku untuk sesi ini */
        }
        window.dispatchEvent(new Event(EVENT));
      }}
      aria-label="Tema tampilan"
      title="Tema tampilan"
      className={`rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900 ${className}`}
    >
      <option value="system">Tema: Sistem</option>
      <option value="light">Tema: Terang</option>
      <option value="dark">Tema: Gelap</option>
    </select>
  );
}
