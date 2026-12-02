"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { voidSale } from "@/actions/sales";
import { Button, inputCls } from "@/components/ui";
import { renderReceiptBlob } from "@/lib/receipt-image";
import type { ReceiptLine } from "@/lib/receipt";

export function PrintButton() {
  return <Button onClick={() => window.print()}>Cetak</Button>;
}

/**
 * Struk sebagai gambar 58 mm untuk aplikasi pencetak Bluetooth (mis. OpenLabel, RawBT).
 * "Bagikan" membuka menu Bagikan Android; "Unduh" menyimpan gambar sebagai cadangan.
 */
export function ShareImageButtons({ lines, cols, fileName }: { lines: ReceiptLine[]; cols: number; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function makeFile() {
    const blob = await renderReceiptBlob(lines, cols);
    return new File([blob], fileName, { type: "image/png" });
  }

  function download(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function onShare() {
    setBusy(true);
    setMessage(null);
    try {
      const file = await makeFile();
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Struk" });
      } else {
        download(file);
        setMessage("Perangkat ini tidak mendukung menu Bagikan, jadi gambar diunduh. Buka lewat aplikasi pencetak.");
      }
    } catch (e) {
      // Menutup menu Bagikan tanpa memilih bukan kesalahan
      if (!(e instanceof DOMException && e.name === "AbortError")) setMessage("Gagal membagikan struk. Coba tombol Unduh gambar.");
    } finally {
      setBusy(false);
    }
  }

  async function onDownload() {
    setBusy(true);
    setMessage(null);
    try {
      download(await makeFile());
      setMessage("Gambar tersimpan. Buka lewat aplikasi pencetak (mis. OpenLabel > Pencetakan gambar).");
    } catch {
      setMessage("Gagal membuat gambar struk.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button onClick={onShare} disabled={busy}>
        Bagikan ke printer
      </Button>
      <Button variant="ghost" onClick={onDownload} disabled={busy}>
        Unduh gambar
      </Button>
      {message && <p className="basis-full text-right text-xs text-slate-500 dark:text-slate-400">{message}</p>}
    </>
  );
}

export function VoidButton({ saleId }: { saleId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await voidSale(saleId, reason);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Batalkan transaksi
      </Button>
      {open && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl">
            <h3 className="text-lg font-bold">Batalkan transaksi?</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Stok barang akan dikembalikan dan transaksi tidak dihitung di laporan. Tindakan ini tidak bisa
              diurungkan.
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Alasan pembatalan (wajib)"
              maxLength={200}
              rows={3}
              className={inputCls}
              autoFocus
            />
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
                Kembali
              </Button>
              <Button variant="danger" onClick={submit} disabled={pending || reason.trim().length < 3}>
                {pending ? "Memproses…" : "Ya, batalkan"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
