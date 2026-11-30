import { asc } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { UserManager } from "./manager";

export const dynamic = "force-dynamic";

export default async function PenggunaPage() {
  const me = await requireAdmin();
  const users = await db
    .select({
      id: schema.users.id,
      username: schema.users.username,
      name: schema.users.name,
      role: schema.users.role,
      active: schema.users.active,
    })
    .from(schema.users)
    .orderBy(asc(schema.users.name));
  return <UserManager users={users} meId={me.userId} />;
}
