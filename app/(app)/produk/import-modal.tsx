"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui";
import { formatRupiah } from "@/lib/format";

type Row = {
  row: number;
  status: "ok" | "skip" | "error";
  message?: string;
  name: string;
  sku: string;
  category: string;
  price: string;
  newCategory?: boolean;
};
type Preview = {
  rows: Row[];
  newCategories: string[];
  counts: { total: number; ok: number; skip: number; error: number };
};
type Result = { added: number; skipped: number; errors: number; categoriesAdded: number };

const MAX_SHOWN_OK = 50;

export function ImportModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(f: File, mode: "preview" | "commit") {
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", f);
      body.set("mode", mode);
      const res = await fetch("/api/produk/impor", { method: "POST", body });
      const data = await res.json().catch(() => ({ error: "Respons server tidak dapat dibaca." }));
      if (!res.ok) {
        setError(data.error ?? "Gagal memproses file.");
        return;
      }
      if (mode === "preview") setPreview(data.preview);
      else {
        setResult(data.result);
        router.refresh(); // muat ulang daftar produk
      }
    } catch {
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function pick(f: File | null) {
    setFile(f);
    setPreview(null);
    setResult(null);
    setError(null);
    if (f) void send(f, "preview");
  }

  const shown = preview
    ? [
        ...preview.rows.filter((r) => r.status === "error"),
        ...preview.rows.filter((r) => r.status === "skip"),
        ...preview.rows.filter((r) => r.status === "ok").slice(0, MAX_SHOWN_OK),
      ]
    : [];
  const hiddenOk = preview ? Math.max(preview.counts.ok - MAX_SHOWN_OK, 0) : 0;

  return (
    <div className="fixed inset-0 z-10 flex overflow-y-auto bg-black/40 p-3 sm:p-4">
      <div className="m-auto flex max-h-[90dvh] w-full max-w-3xl flex-col gap-3 rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-slate-900">
        <h3 className="text-lg font-bold">Impor produk dari Excel</h3>

        {!result && (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Isi template Excel, lalu pilih file-nya di sini. Anda akan melihat pratinjau sebelum data disimpan.{" "}
              <a href="/api/produk/template" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                Unduh template
              </a>
            </p>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx"
                disabled={busy}
                onChange={(e) => pick(e.target.files?.[0] ?? null)}
                aria-label="File Excel"
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:text-sm hover:file:bg-slate-100 dark:file:border-slate-600 dark:file:bg-slate-900 dark:hover:file:bg-slate-800"
              />
            </div>
          </>
        )}

        {busy && <p className="text-sm text-slate-500 dark:text-slate-400">Memproses file…</p>}
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-400">{error}</p>}

        {preview && !result && (
          <>
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge tone="ok">{preview.counts.ok} siap diimpor</Badge>
              {preview.counts.skip > 0 && <Badge tone="skip">{preview.counts.skip} dilewati (sudah ada)</Badge>}
              {preview.counts.error > 0 && <Badge tone="error">{preview.counts.error} bermasalah</Badge>}
            </div>
            {preview.newCategories.length > 0 && (
              <p className="text-sm">
                <span className="font-medium">Kategori baru yang akan dibuat ({preview.newCategories.length}):</span>{" "}
                {preview.newCategories.join(", ")}
              </p>
            )}
            {preview.counts.error > 0 && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Baris bermasalah tidak akan diimpor. Perbaiki di Excel lalu impor lagi: produk yang sudah masuk akan
                dilewati, bukan digandakan.
              </p>
            )}
            <div className="overflow-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="p-2">Baris</th>
                    <th className="p-2">Produk</th>
                    <th className="p-2">Kategori</th>
                    <th className="p-2 text-right">Harga jual</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shown.map((r) => (
                    <tr key={r.row}>
                      <td className="p-2 text-slate-500 dark:text-slate-400">{r.row}</td>
                      <td className="p-2">
                        <div className="font-medium">{r.name || "—"}</div>
                        {r.sku && <div className="text-xs text-slate-500 dark:text-slate-400">{r.sku}</div>}
                      </td>
                      <td className="p-2">
                        {r.category || "—"}
                        {r.status === "ok" && r.newCategory && (
                          <span className="ml-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">baru</span>
                        )}
                      </td>
                      <td className="p-2 text-right">{/^\d+$/.test(r.price) ? formatRupiah(Number(r.price)) : r.price || "—"}</td>
                      <td className="p-2">
                        {r.status === "ok" && <span className="text-emerald-700 dark:text-emerald-400">Siap</span>}
                        {r.status === "skip" && <span className="text-slate-500 dark:text-slate-400">Dilewati: {r.message}</span>}
                        {r.status === "error" && <span className="text-red-600 dark:text-red-400">{r.message}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {hiddenOk > 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Menampilkan {MAX_SHOWN_OK} produk siap pertama; {hiddenOk} lainnya juga akan diimpor.
              </p>
            )}
          </>
        )}

        {result && (
          <div className="space-y-2 text-sm">
            <p className="text-base font-semibold text-emerald-700 dark:text-emerald-400">Impor selesai</p>
            <ul className="list-inside list-disc">
              <li>{result.added} produk ditambahkan</li>
              {result.categoriesAdded > 0 && <li>{result.categoriesAdded} kategori baru dibuat</li>}
              {result.skipped > 0 && <li>{result.skipped} dilewati (sudah ada)</li>}
              {result.errors > 0 && <li>{result.errors} baris bermasalah tidak diimpor</li>}
            </ul>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          {!result && (
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Batal
            </Button>
          )}
          {preview && !result && (
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setFile(null);
                  setPreview(null);
                  setError(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
              >
                Pilih file lain
              </Button>
              <Button disabled={busy || preview.counts.ok === 0 || !file} onClick={() => file && void send(file, "commit")}>
                {busy ? "Mengimpor…" : `Impor ${preview.counts.ok} produk`}
              </Button>
            </>
          )}
          {result && <Button onClick={onClose}>Selesai</Button>}
        </div>
      </div>
    </div>
  );
}

function Badge({ tone, children }: { tone: "ok" | "skip" | "error"; children: React.ReactNode }) {
  const cls = {
    ok: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400",
    skip: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    error: "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400",
  }[tone];
  return <span className={`rounded-full px-3 py-1 font-medium ${cls}`}>{children}</span>;
}
