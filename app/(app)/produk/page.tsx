import { asc } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { ProductManager } from "./manager";

export const dynamic = "force-dynamic";

export default async function ProdukPage() {
  await requireAdmin();
  const [products, categories] = await Promise.all([
    db.select().from(schema.products).orderBy(asc(schema.products.name)),
    db.select().from(schema.categories).orderBy(asc(schema.categories.name)),
  ]);
  return <ProductManager products={products} categories={categories.map((c) => c.name)} />;
}
