"use client";

import Image from "next/image";
import { useActionState } from "react";
import { login } from "@/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, Field } from "@/components/ui";
import { STORE_NAME } from "@/lib/config";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <ThemeToggle className="absolute right-4 top-4" />
      <form action={action} className="w-full max-w-sm space-y-4 rounded-2xl border bg-white dark:bg-slate-900 p-6 shadow-sm">
        <div>
          <Image src="/icons8-dollar-bag.png" alt="" width={56} height={56} priority className="mb-2" />
          <h1 className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{STORE_NAME}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Masuk untuk memulai transaksi</p>
        </div>
        <Field label="Username" name="username" autoComplete="username" required autoFocus />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
        <Button disabled={pending} className="w-full">
          {pending ? "Memproses…" : "Masuk"}
        </Button>
      </form>
      {/* Atribusi ikon (syarat lisensi gratis Icons8) */}
      <p className="absolute bottom-3 left-0 right-0 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        <a target="_blank" rel="noopener noreferrer" href="https://icons8.com/icon/h3USDbkfsNWM/dollar-bag" className="underline">
          Dollar Bag
        </a>{" "}
        icon by{" "}
        <a target="_blank" rel="noopener noreferrer" href="https://icons8.com" className="underline">
          Icons8
        </a>
      </p>
    </div>
  );
}
