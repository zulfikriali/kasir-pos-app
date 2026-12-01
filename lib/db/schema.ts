import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "kasir"] }).notNull().default("kasir"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Daftar jenis kategori produk (dipilih lewat dropdown). Nama unik tanpa membedakan huruf besar/kecil.
export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("categories_name_lower_idx").on(sql`lower(${t.name})`)],
);

// Semua nilai uang disimpan sebagai integer Rupiah (tanpa desimal).
export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    sku: text("sku").unique(), // kode / barcode (opsional)
    name: text("name").notNull(),
    category: text("category").notNull().default("Umum"),
    price: integer("price").notNull(), // harga jual (pembeli umum)
    // Harga khusus tengkulak; null = sama dengan harga jual
    tengkulakPrice: integer("tengkulak_price"),
    cost: integer("cost").notNull().default(0), // harga modal
    stock: integer("stock").notNull().default(0),
    trackStock: boolean("track_stock").notNull().default(true),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("products_name_idx").on(t.name)],
);

export const sales = pgTable(
  "sales",
  {
    id: serial("id").primaryKey(),
    invoiceNo: text("invoice_no").unique(),
    userId: integer("user_id").references(() => users.id),
    subtotal: integer("subtotal").notNull(),
    discount: integer("discount").notNull().default(0), // potongan dalam rupiah
    discountPercent: numeric("discount_percent", { precision: 5, scale: 2 }), // persen yang diketik; null = diskon nominal/tanpa diskon
    // Jenis pembeli: tengkulak otomatis memakai products.tengkulak_price (bila ada)
    buyerType: text("buyer_type", { enum: ["umum", "tengkulak"] }).notNull().default("umum"),
    // Pengiriman: diantar pegawai toko; biaya antar masuk ke toko (ikut omzet dan laba)
    delivery: boolean("delivery").notNull().default(false),
    deliveryFee: integer("delivery_fee").notNull().default(0), // total biaya antar
    // Bila biaya antar dihitung per item (tengkulak): tarif per item; null = biaya tetap per pesanan
    deliveryUnitFee: integer("delivery_unit_fee"),
    total: integer("total").notNull(), // = subtotal - discount + deliveryFee
    paid: integer("paid").notNull(),
    change: integer("change").notNull().default(0),
    paymentMethod: text("payment_method", { enum: ["tunai", "qris", "transfer"] })
      .notNull()
      .default("tunai"),
    status: text("status", { enum: ["selesai", "batal"] }).notNull().default("selesai"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: integer("voided_by").references(() => users.id),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sales_created_idx").on(t.createdAt)],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: serial("id").primaryKey(),
    saleId: integer("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    name: text("name").notNull(), // snapshot nama saat transaksi
    price: integer("price").notNull(), // snapshot harga jual
    cost: integer("cost").notNull().default(0), // snapshot modal (untuk laba)
    qty: integer("qty").notNull(),
    subtotal: integer("subtotal").notNull(),
  },
  (t) => [index("sale_items_sale_idx").on(t.saleId)],
);

export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type SaleItem = typeof saleItems.$inferSelect;
