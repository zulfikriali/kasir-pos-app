import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Pos } from "./pos";

export const dynamic = "force-dynamic";

export default async function KasirPage() {
  const products = await db
    .select({
      id: schema.products.id,
      sku: schema.products.sku,
      name: schema.products.name,
      category: schema.products.category,
      price: schema.products.price,
      tengkulakPrice: schema.products.tengkulakPrice,
      stock: schema.products.stock,
      trackStock: schema.products.trackStock,
    })
    .from(schema.products)
    .where(eq(schema.products.active, true))
    .orderBy(asc(schema.products.name));

  return <Pos products={products} />;
}
