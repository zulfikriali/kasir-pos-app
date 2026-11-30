import { asc, sql } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { ProductManager } from "./manager";

export const dynamic = "force-dynamic";

export default async function ProdukPage() {
  await requireAdmin();
  const [products, categories] = await Promise.all([
    db.select().from(schema.products).orderBy(asc(schema.products.name)),
    db
      .select({
        id: schema.categories.id,
        name: schema.categories.name,
        count: sql<number>`count(${schema.products.id})::int`,
      })
      .from(schema.categories)
      .leftJoin(schema.products, sql`lower(${schema.products.category}) = lower(${schema.categories.name})`)
      .groupBy(schema.categories.id)
      .orderBy(asc(schema.categories.name)),
  ]);
  return <ProductManager products={products} categories={categories} />;
}
