"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { addCategory, deleteCategory, renameCategory } from "@/actions/categories";
import { saveProduct, setProductActive } from "@/actions/products";
import { Button, Field, inputCls } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { ImportModal } from "./import-modal";
import type { Product } from "@/lib/db/schema";

type CategoryRow = { id: number; name: string; count: number };

export function ProductManager({ products, categories }: { products: Product[]; categories: CategoryRow[] }) {
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [query, setQuery] = useState("");
  const [, startTransition] = useTransition();

  const list = products.filter((p) =>
    `${p.name} ${p.sku ?? ""} ${p.category}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 sm:gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari produk…"
          className={`${inputCls} sm:max-w-sm sm:flex-1`}
        />
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto sm:gap-3">
          <Button variant="ghost" className="flex-1 sm:flex-none" onClick={() => setShowImport(true)}>
            Impor Excel
          </Button>
          <Button variant="ghost" className="flex-1 sm:flex-none" onClick={() => setShowCategories(true)}>
            Kategori
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={() => setEditing("new")}>
            + Tambah
          </Button>
        </div>
      </div>

      {/* HP: satu kartu per produk */}
      <ul className="space-y-2 md:hidden">
        {list.map((p) => (
          <li key={p.id} className={`rounded-xl border bg-white p-3 dark:bg-slate-900 ${p.active ? "" : "opacity-50"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{p.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {p.category} · {p.sku ?? "tanpa kode"}
                </div>
              </div>
              <div
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  p.trackStock && p.stock <= 5
                    ? "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {p.trackStock ? `Stok ${p.stock}` : "Tanpa stok"}
              </div>
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Harga jual</dt>
                <dd className="font-semibold">{formatRupiah(p.price)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Tengkulak</dt>
                <dd>{p.tengkulakPrice != null ? formatRupiah(p.tengkulakPrice) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Modal</dt>
                <dd>{p.cost > 0 ? formatRupiah(p.cost) : <span className="text-amber-700 dark:text-amber-400">kosong</span>}</dd>
              </div>
            </dl>
            <div className="mt-3 flex gap-2">
              <Button variant="ghost" className="flex-1" onClick={() => setEditing(p)}>
                Edit
              </Button>
              <Button
                variant={p.active ? "danger" : "ghost"}
                className="flex-1"
                onClick={() => startTransition(() => setProductActive(p.id, !p.active))}
              >
                {p.active ? "Nonaktifkan" : "Aktifkan"}
              </Button>
            </div>
          </li>
        ))}
        {list.length === 0 && (
          <li className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            Belum ada produk.
          </li>
        )}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border bg-white md:block dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-left text-slate-500 dark:text-slate-400">
            <tr>
              <th className="p-3">Produk</th>
              <th className="p-3">Kategori</th>
              <th className="p-3 text-right">Harga jual</th>
              <th className="p-3 text-right">Tengkulak</th>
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
                  <div className="text-xs text-slate-500 dark:text-slate-400">{p.sku ?? "—"}</div>
                </td>
                <td className="p-3">{p.category}</td>
                <td className="p-3 text-right">{formatRupiah(p.price)}</td>
                <td className="p-3 text-right">{p.tengkulakPrice != null ? formatRupiah(p.tengkulakPrice) : "—"}</td>
                <td className="p-3 text-right">{formatRupiah(p.cost)}</td>
                <td className={`p-3 text-right ${p.trackStock && p.stock <= 5 ? "font-semibold text-red-600 dark:text-red-400" : ""}`}>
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
                <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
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
          categories={categories.map((c) => c.name)}
          onClose={() => setEditing(null)}
        />
      )}
      {showImport && <ImportModal onClose={() => setShowImport(false)} />}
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
  const v = state?.values; // isian terakhir bila server menolak, supaya tidak hilang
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
    <div className="fixed inset-0 z-10 flex overflow-y-auto bg-black/40 p-3 sm:p-4">
      <form action={action} className="m-auto w-full max-w-md space-y-3 rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-slate-900">
        <h3 className="text-lg font-bold">{product ? "Edit produk" : "Tambah produk"}</h3>
        {product && <input type="hidden" name="id" value={product.id} />}
        <Field label="Nama produk" name="name" defaultValue={v?.name ?? product?.name} required />
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU / barcode" name="sku" defaultValue={v?.sku ?? product?.sku ?? ""} />
          <div className="col-span-2 space-y-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">Kategori</span>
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
                className="text-sm text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                + Tambah jenis kategori baru
              </button>
            )}
          </div>
          <Field label="Harga jual (Rp)" name="price" type="number" min={0} defaultValue={v?.price ?? product?.price} required />
          <Field label="Harga tengkulak (Rp)" name="tengkulakPrice" type="number" min={0} defaultValue={v?.tengkulakPrice ?? product?.tengkulakPrice ?? ""} placeholder="Sama dengan harga jual" />
          <Field label="Harga modal (Rp)" name="cost" type="number" min={0} defaultValue={v?.cost ?? product?.cost ?? 0} />
          <Field label="Stok" name="stock" type="number" min={0} defaultValue={v?.stock ?? product?.stock ?? 0} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="trackStock" defaultChecked={v ? v.trackStock === "on" : (product?.trackStock ?? true)} />
          Lacak stok (stok berkurang otomatis saat terjual)
        </label>
        {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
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
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

function CategoryModal({ categories, onClose }: { categories: CategoryRow[]; onClose: () => void }) {
  const [added, setAdded] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-10 flex overflow-y-auto bg-black/40 p-3 sm:p-4">
      <div className="m-auto flex max-h-[90dvh] w-full max-w-lg flex-col gap-3 rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-slate-900">
        <h3 className="text-lg font-bold">Jenis kategori</h3>
        <CategoryAdd onAdded={setAdded} />
        {added && <p className="text-sm text-emerald-700 dark:text-emerald-400">Kategori &ldquo;{added}&rdquo; ditambahkan.</p>}
        <p className="text-sm text-slate-500 dark:text-slate-400">{categories.length} kategori</p>
        <ul className="divide-y overflow-auto rounded-xl border">
          {categories.map((c) => (
            <CategoryItem key={c.id} category={c} />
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

function CategoryItem({ category }: { category: CategoryRow }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [name, setName] = useState(category.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await renameCategory(category.id, name);
      if (res.ok) {
        setMode("view");
        if (res.name) setName(res.name);
      } else {
        setError(res.error);
      }
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const res = await deleteCategory(category.id);
      if (!res.ok) {
        setError(res.error);
        setMode("view");
      }
    });
  }

  return (
    <li className="space-y-1 px-3 py-2 text-sm">
      <div className="flex items-center gap-2">
        {mode === "edit" ? (
          <>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") {
                  setName(category.name);
                  setMode("view");
                }
              }}
              maxLength={40}
              autoFocus
              aria-label={`Nama baru untuk ${category.name}`}
              className={inputCls}
            />
            <Button onClick={save} disabled={pending || name.trim().length < 2}>
              {pending ? "…" : "Simpan"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setName(category.name);
                setError(null);
                setMode("view");
              }}
            >
              Batal
            </Button>
          </>
        ) : mode === "delete" ? (
          <>
            <span className="flex-1 text-red-600 dark:text-red-400">Hapus &ldquo;{category.name}&rdquo;?</span>
            <Button variant="danger" onClick={remove} disabled={pending}>
              {pending ? "…" : "Ya, hapus"}
            </Button>
            <Button variant="ghost" onClick={() => setMode("view")} disabled={pending}>
              Batal
            </Button>
          </>
        ) : (
          <>
            <span className="flex-1 font-medium">{category.name}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{category.count} produk</span>
            <Button variant="ghost" onClick={() => setMode("edit")} aria-label={`Ubah ${category.name}`}>
              Ubah
            </Button>
            <Button variant="danger" onClick={() => setMode("delete")} aria-label={`Hapus ${category.name}`}>
              Hapus
            </Button>
          </>
        )}
      </div>
      {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
    </li>
  );
}
