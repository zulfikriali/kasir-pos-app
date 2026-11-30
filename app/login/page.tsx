"use client";

import { useActionState } from "react";
import { login } from "@/actions/auth";
import { Button, Field } from "@/components/ui";
import { STORE_NAME } from "@/lib/config";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form action={action} className="w-full max-w-sm space-y-4 rounded-2xl border bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-emerald-700">{STORE_NAME}</h1>
          <p className="text-sm text-slate-500">Masuk untuk memulai transaksi</p>
        </div>
        <Field label="Username" name="username" autoComplete="username" required autoFocus />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        <Button disabled={pending} className="w-full">
          {pending ? "Memproses…" : "Masuk"}
        </Button>
      </form>
    </div>
  );
}
