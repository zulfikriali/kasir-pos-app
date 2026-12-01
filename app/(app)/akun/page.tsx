"use client";

import { useActionState } from "react";
import { changeOwnPassword } from "@/actions/users";
import { Button, Field } from "@/components/ui";

export default function AkunPage() {
  const [state, action, pending] = useActionState(changeOwnPassword, undefined);
  return (
    <form action={action} className="mx-auto max-w-sm space-y-3 rounded-2xl border bg-white dark:bg-slate-900 p-6">
      <h1 className="text-xl font-bold">Ganti password</h1>
      <Field label="Password saat ini" name="current" type="password" autoComplete="current-password" required />
      <Field label="Password baru (min. 8 karakter)" name="next" type="password" autoComplete="new-password" minLength={8} required />
      <Field label="Ulangi password baru" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.message}</p>}
      <Button disabled={pending} className="w-full">{pending ? "Menyimpan…" : "Simpan"}</Button>
    </form>
  );
}
