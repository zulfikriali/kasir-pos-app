"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";

export type FormState = { error?: string; ok?: boolean; message?: string };

const passwordSchema = z.string().min(8, "Password minimal 8 karakter").max(100);

const createSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "Username 3-30 karakter: huruf, angka, titik, strip, garis bawah"),
  name: z.string().trim().min(1, "Nama wajib diisi").max(80),
  role: z.enum(["admin", "kasir"]),
  password: passwordSchema,
});

// Pastikan selalu ada minimal satu admin aktif selain user yang akan diubah/dinonaktifkan.
async function otherActiveAdminExists(exceptUserId: number) {
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.role, "admin"),
        eq(schema.users.active, true),
        ne(schema.users.id, exceptUserId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function createUser(_prev: FormState | undefined, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = createSchema.safeParse({
    username: formData.get("username"),
    name: formData.get("name"),
    role: formData.get("role"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await db.insert(schema.users).values({
      username: parsed.data.username,
      name: parsed.data.name,
      role: parsed.data.role,
      passwordHash: await hashPassword(parsed.data.password),
    });
  } catch (e) {
    const msg = e instanceof Error ? `${e.message} ${(e as { cause?: Error }).cause?.message ?? ""}` : "";
    if (msg.includes("users_username_unique")) return { error: "Username sudah dipakai" };
    console.error("createUser gagal", e);
    return { error: "Gagal membuat akun" };
  }
  revalidatePath("/pengguna");
  return { ok: true };
}

export async function updateUser(_prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id"));
  const parsed = z
    .object({ name: createSchema.shape.name, role: createSchema.shape.role })
    .safeParse({ name: formData.get("name"), role: formData.get("role") });
  if (!Number.isInteger(id) || !parsed.success) {
    return { error: parsed.success ? "Akun tidak valid" : parsed.error.issues[0].message };
  }

  const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id));
  if (!target) return { error: "Akun tidak ditemukan" };
  if (target.role === "admin" && parsed.data.role !== "admin") {
    if (id === admin.userId) return { error: "Anda tidak bisa menurunkan role akun Anda sendiri" };
    if (!(await otherActiveAdminExists(id))) return { error: "Harus ada minimal satu admin aktif" };
  }
  await db.update(schema.users).set(parsed.data).where(eq(schema.users.id, id));
  revalidatePath("/pengguna");
  return { ok: true };
}

export async function resetPassword(_prev: FormState | undefined, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!Number.isInteger(id)) return { error: "Akun tidak valid" };
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const res = await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(parsed.data) })
    .where(eq(schema.users.id, id))
    .returning({ id: schema.users.id });
  if (res.length === 0) return { error: "Akun tidak ditemukan" };
  return { ok: true, message: "Password diperbarui" };
}

export async function setUserActive(id: number, active: boolean): Promise<FormState> {
  const admin = await requireAdmin();
  if (!active) {
    if (id === admin.userId) return { error: "Anda tidak bisa menonaktifkan akun Anda sendiri" };
    const [target] = await db.select().from(schema.users).where(eq(schema.users.id, id));
    if (target?.role === "admin" && !(await otherActiveAdminExists(id))) {
      return { error: "Harus ada minimal satu admin aktif" };
    }
  }
  await db.update(schema.users).set({ active }).where(eq(schema.users.id, id));
  revalidatePath("/pengguna");
  return { ok: true };
}

// Semua pengguna (kasir maupun admin) dapat mengganti password sendiri.
export async function changeOwnPassword(
  _prev: FormState | undefined,
  formData: FormData,
): Promise<FormState> {
  const session = await requireSession();
  const current = String(formData.get("current") ?? "");
  const next = passwordSchema.safeParse(formData.get("next"));
  if (!next.success) return { error: next.error.issues[0].message };
  if (next.data !== String(formData.get("confirm") ?? "")) return { error: "Konfirmasi password tidak sama" };

  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.userId));
  if (!user || !(await verifyPassword(current, user.passwordHash))) {
    return { error: "Password saat ini salah" };
  }
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(next.data) })
    .where(eq(schema.users.id, user.id));
  return { ok: true, message: "Password berhasil diganti" };
}
