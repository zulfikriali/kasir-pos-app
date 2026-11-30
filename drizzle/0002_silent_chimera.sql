CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "categories_name_lower_idx" ON "categories" USING btree (lower("name"));
--> statement-breakpoint
INSERT INTO "categories" ("name") VALUES
  ('Air Isi Ulang'), ('Air Mineral'), ('Beras'), ('Bumbu Dapur'), ('Garam'), ('Gula'),
  ('Kertas'), ('Kopi'), ('LPG'), ('Margarin'), ('Penyedap'), ('Mie Instan'), ('Minuman'),
  ('Minyak Goreng'), ('Pasta Gigi'), ('Pemutih'), ('Pewarna'), ('Plastik'), ('Plester'),
  ('Sabun Cuci'), ('Santan'), ('Saos Kecap'), ('Susu'), ('Teh'), ('Tepung')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Pertahankan kategori yang sudah dipakai produk lama
INSERT INTO "categories" ("name")
SELECT DISTINCT btrim("category") FROM "products" WHERE btrim("category") <> ''
ON CONFLICT DO NOTHING;
