"use client";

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
    </div>
  );
}
