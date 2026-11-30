import { asc } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { ProductManager } from "./manager";

export const dynamic = "force-dynamic";

export default async function ProdukPage() {
  await requireAdmin();
  const products = await db.select().from(schema.products).orderBy(asc(schema.products.name));
  return <ProductManager products={products} />;
}
