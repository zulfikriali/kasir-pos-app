"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { voidSale } from "@/actions/sales";
import { PrintDirectButton } from "@/components/PrintDirect";
import { Button, inputCls } from "@/components/ui";
import type { ReceiptLine } from "@/lib/receipt";

export function DirectPrintButton({ lines }: { lines: ReceiptLine[] }) {
  return <PrintDirectButton getLines={() => lines} label="Cetak langsung" />;
}

export function PrintButton() {
  return <Button onClick={() => window.print()}>Cetak biasa</Button>;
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
        <div className="fixed inset-0 z-10 flex overflow-y-auto bg-black/40 p-3 sm:p-4">
          <div className="m-auto w-full max-w-sm space-y-3 rounded-2xl bg-white p-4 shadow-xl sm:p-6 dark:bg-slate-900">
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
