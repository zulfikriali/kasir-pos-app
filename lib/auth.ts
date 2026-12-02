import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema } from "./db";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session";

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

// Token JWT hanya membuktikan identitas. Status aktif, nama, dan role selalu
// dibaca ulang dari database, sehingga akun yang dinonaktifkan atau diubah
// rolenya langsung berlaku tanpa menunggu token kedaluwarsa.
export async function requireSession(): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) redirect("/login");
  const [user] = await db
    .select({
      id: schema.users.id,
      username: schema.users.username,
      name: schema.users.name,
      role: schema.users.role,
      active: schema.users.active,
    })
    .from(schema.users)
    .where(eq(schema.users.id, s.userId))
    .limit(1);
  if (!user || !user.active) redirect("/logout");
  return { userId: user.id, username: user.username, name: user.name, role: user.role };
}

export async function requireAdmin(): Promise<SessionPayload> {
  const s = await requireSession();
  if (s.role !== "admin") redirect("/kasir");
  return s;
}

// Untuk route handler (API): kembalikan null alih-alih redirect bila bukan admin aktif.
export async function getAdminUser(): Promise<SessionPayload | null> {
  const s = await getSession();
  if (!s) return null;
  const [user] = await db
    .select({
      id: schema.users.id,
      username: schema.users.username,
      name: schema.users.name,
      role: schema.users.role,
      active: schema.users.active,
    })
    .from(schema.users)
    .where(eq(schema.users.id, s.userId))
    .limit(1);
  if (!user || !user.active || user.role !== "admin") return null;
  return { userId: user.id, username: user.username, name: user.name, role: user.role };
}
