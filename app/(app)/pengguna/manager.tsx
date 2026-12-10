"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { createUser, resetPassword, setUserActive, updateUser } from "@/actions/users";
import { Button, Field, inputCls } from "@/components/ui";

type U = { id: number; username: string; name: string; role: "admin" | "kasir"; active: boolean };
type Modal = { kind: "new" } | { kind: "edit"; user: U } | { kind: "password"; user: U } | null;

export function UserManager({ users, meId }: { users: U[]; meId: number }) {
  const [modal, setModal] = useState<Modal>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function toggle(u: U) {
    setError(null);
    startTransition(async () => {
      const res = await setUserActive(u.id, !u.active);
      if (res.error) setError(res.error);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <h1 className="text-xl font-bold">Pengguna</h1>
        <Button className="ml-auto" onClick={() => setModal({ kind: "new" })}>
          + Tambah akun
        </Button>
      </div>
      {error && <p className="rounded-lg bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {/* HP: satu kartu per akun */}
      <ul className="space-y-2 md:hidden">
        {users.map((u) => (
          <li key={u.id} className={`rounded-xl border bg-white p-3 dark:bg-slate-900 ${u.active ? "" : "opacity-50"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">
                  {u.name} {u.id === meId && <span className="text-xs font-normal text-slate-400">(Anda)</span>}
                </div>
                <div className="text-sm text-slate-500 dark:text-slate-400">{u.username}</div>
              </div>
              <div className="flex shrink-0 gap-1.5 text-xs font-medium">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">{u.role}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    u.active
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                      : "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400"
                  }`}
                >
                  {u.active ? "Aktif" : "Nonaktif"}
                </span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setModal({ kind: "edit", user: u })}>Edit</Button>
              <Button variant="ghost" className="flex-1" onClick={() => setModal({ kind: "password", user: u })}>Reset password</Button>
              {u.id !== meId && (
                <Button variant={u.active ? "danger" : "ghost"} className="w-full" onClick={() => toggle(u)}>
                  {u.active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border bg-white md:block dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-left text-slate-500 dark:text-slate-400">
            <tr>
              <th className="p-3">Nama</th>
              <th className="p-3">Username</th>
              <th className="p-3">Role</th>
              <th className="p-3">Status</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                <td className="p-3 font-medium">
                  {u.name} {u.id === meId && <span className="text-xs text-slate-400">(Anda)</span>}
                </td>
                <td className="p-3">{u.username}</td>
                <td className="p-3 capitalize">{u.role}</td>
                <td className="p-3">{u.active ? "Aktif" : "Nonaktif"}</td>
                <td className="space-x-2 p-3 text-right whitespace-nowrap">
                  <Button variant="ghost" onClick={() => setModal({ kind: "edit", user: u })}>Edit</Button>
                  <Button variant="ghost" onClick={() => setModal({ kind: "password", user: u })}>Reset password</Button>
                  {u.id !== meId && (
                    <Button variant={u.active ? "danger" : "ghost"} onClick={() => toggle(u)}>
                      {u.active ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal?.kind === "new" && <NewUser onClose={() => setModal(null)} />}
      {modal?.kind === "edit" && <EditUser user={modal.user} onClose={() => setModal(null)} />}
      {modal?.kind === "password" && <ResetPassword user={modal.user} onClose={() => setModal(null)} />}
    </div>
  );
}

function Modal({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-10 flex overflow-y-auto bg-black/40 p-3 sm:p-4">
      <div className="m-auto w-full max-w-sm space-y-3 rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-slate-900">
        <h3 className="text-lg font-bold">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function RoleSelect({ defaultValue }: { defaultValue: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Role</span>
      <select name="role" defaultValue={defaultValue} className={inputCls}>
        <option value="kasir">Kasir</option>
        <option value="admin">Admin</option>
      </select>
    </label>
  );
}

function Actions({ pending, onClose }: { pending: boolean; onClose: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <Button type="button" variant="ghost" onClick={onClose}>Batal</Button>
      <Button disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
    </div>
  );
}

function NewUser({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(createUser, undefined);
  useEffect(() => { if (state?.ok) onClose(); }, [state, onClose]);
  return (
    <Modal title="Tambah akun">
      <form action={action} className="space-y-3">
        <Field label="Nama" name="name" required />
        <Field label="Username" name="username" autoComplete="off" required />
        <RoleSelect defaultValue="kasir" />
        <Field label="Password (min. 8 karakter)" name="password" type="password" autoComplete="new-password" minLength={8} required />
        {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
        <Actions pending={pending} onClose={onClose} />
      </form>
    </Modal>
  );
}

function EditUser({ user, onClose }: { user: U; onClose: () => void }) {
  const [state, action, pending] = useActionState(updateUser, undefined);
  useEffect(() => { if (state?.ok) onClose(); }, [state, onClose]);
  return (
    <Modal title={`Edit ${user.username}`}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={user.id} />
        <Field label="Nama" name="name" defaultValue={user.name} required />
        <RoleSelect defaultValue={user.role} />
        {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
        <Actions pending={pending} onClose={onClose} />
      </form>
    </Modal>
  );
}

function ResetPassword({ user, onClose }: { user: U; onClose: () => void }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <Modal title={`Reset password ${user.username}`}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={user.id} />
        <Field label="Password baru (min. 8 karakter)" name="password" type="password" autoComplete="new-password" minLength={8} required />
        {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
        {state?.ok && <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.message}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>{state?.ok ? "Tutup" : "Batal"}</Button>
          {!state?.ok && <Button disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>}
        </div>
      </form>
    </Modal>
  );
}
