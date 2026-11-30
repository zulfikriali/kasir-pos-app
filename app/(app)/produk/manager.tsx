"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { addCategory } from "@/actions/categories";
import { saveProduct, setProductActive } from "@/actions/products";
import { Button, Field, inputCls } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import type { Product } from "@/lib/db/schema";

export function ProductManager({ products, categories }: { products: Product[]; categories: string[] }) {
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  const [query, setQuery] = useState("");
  const [, startTransition] = useTransition();

  const list = products.filter((p) =>
    `${p.name} ${p.sku ?? ""} ${p.category}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari produk…"
          className={`${inputCls} max-w-sm`}
        />
        <Button variant="ghost" className="ml-auto" onClick={() => setShowCategories(true)}>
          Kategori
        </Button>
        <Button onClick={() => setEditing("new")}>+ Tambah produk</Button>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="p-3">Produk</th>
              <th className="p-3">Kategori</th>
              <th className="p-3 text-right">Harga jual</th>
              <th className="p-3 text-right">Modal</th>
              <th className="p-3 text-right">Stok</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.map((p) => (
              <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                <td className="p-3">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.sku ?? "—"}</div>
                </td>
                <td className="p-3">{p.category}</td>
                <td className="p-3 text-right">{formatRupiah(p.price)}</td>
                <td className="p-3 text-right">{formatRupiah(p.cost)}</td>
                <td className={`p-3 text-right ${p.trackStock && p.stock <= 5 ? "font-semibold text-red-600" : ""}`}>
                  {p.trackStock ? p.stock : "—"}
                </td>
                <td className="space-x-2 p-3 text-right whitespace-nowrap">
                  <Button variant="ghost" onClick={() => setEditing(p)}>Edit</Button>
                  <Button
                    variant={p.active ? "danger" : "ghost"}
                    onClick={() => startTransition(() => setProductActive(p.id, !p.active))}
                  >
                    {p.active ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
                  Belum ada produk.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <ProductForm
          key={editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
        />
      )}
      {showCategories && <CategoryModal categories={categories} onClose={() => setShowCategories(false)} />}
    </div>
  );
}

function ProductForm({
  product,
  categories,
  onClose,
}: {
  product: Product | null;
  categories: string[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveProduct, undefined);
  const [category, setCategory] = useState(product?.category ?? "");
  const [adding, setAdding] = useState(false);
  // Pastikan kategori produk yang sedang diedit tetap muncul walau tidak ada di daftar
  const options = category && !categories.some((c) => c.toLowerCase() === category.toLowerCase())
    ? [...categories, category]
    : categories;
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <form action={action} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-bold">{product ? "Edit produk" : "Tambah produk"}</h3>
        {product && <input type="hidden" name="id" value={product.id} />}
        <Field label="Nama produk" name="name" defaultValue={product?.name} required />
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU / barcode" name="sku" defaultValue={product?.sku ?? ""} />
          <div className="col-span-2 space-y-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Kategori</span>
              <select
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                className={inputCls}
              >
                <option value="" disabled>
                  Pilih kategori…
                </option>
                {options.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {adding ? (
              <CategoryAdd
                autoFocus
                onAdded={(name) => {
                  setCategory(name);
                  setAdding(false);
                }}
                onCancel={() => setAdding(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="text-sm text-emerald-700 hover:underline"
              >
                + Tambah jenis kategori baru
              </button>
            )}
          </div>
          <Field label="Harga jual (Rp)" name="price" type="number" min={0} defaultValue={product?.price} required />
          <Field label="Harga modal (Rp)" name="cost" type="number" min={0} defaultValue={product?.cost ?? 0} />
          <Field label="Stok" name="stock" type="number" min={0} defaultValue={product?.stock ?? 0} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="trackStock" defaultChecked={product?.trackStock ?? true} />
          Lacak stok (stok berkurang otomatis saat terjual)
        </label>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Batal</Button>
          <Button disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
        </div>
      </form>
    </div>
  );
}

// Input + tombol untuk menambah kategori. Dipakai di form produk dan di jendela Kategori.
// Bukan <form> sendiri karena dipakai di dalam form produk; Enter ditangani manual.
function CategoryAdd({
  onAdded,
  onCancel,
  autoFocus,
}: {
  onAdded: (name: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await addCategory(name);
      if (res.ok) {
        setName("");
        onAdded(res.name);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Nama kategori baru"
          maxLength={40}
          autoFocus={autoFocus}
          className={inputCls}
        />
        <Button type="button" onClick={submit} disabled={pending || name.trim().length < 2}>
          {pending ? "…" : "Tambah"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Batal
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

function CategoryModal({ categories, onClose }: { categories: string[]; onClose: () => void }) {
  const [added, setAdded] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-md flex-col gap-3 rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-bold">Jenis kategori</h3>
        <CategoryAdd onAdded={setAdded} />
        {added && <p className="text-sm text-emerald-700">Kategori &ldquo;{added}&rdquo; ditambahkan.</p>}
        <p className="text-sm text-slate-500">{categories.length} kategori</p>
        <ul className="flex flex-wrap gap-2 overflow-auto">
          {categories.map((c) => (
            <li key={c} className="rounded-full border bg-slate-50 px-3 py-1 text-sm">
              {c}
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <Button variant="ghost" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
