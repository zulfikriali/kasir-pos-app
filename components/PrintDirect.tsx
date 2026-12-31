"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui";
import type { ReceiptLine } from "@/lib/receipt";
import { autoConnectPrinter, connectPrinter, disconnectPrinter, getPrinterState, printerSupported, printLines, subscribePrinter, type PrinterState } from "@/lib/printer";

const SERVER_STATE: PrinterState = { status: "none", name: null, error: null, remembers: null };

export function usePrinter() {
  return useSyncExternalStore(subscribePrinter, getPrinterState, () => SERVER_STATE);
}

/** Tombol "Cetak": kirim struk ke printer Bluetooth. Pertama kali membuka daftar printer. */
export function PrintDirectButton({
  getLines,
  label = "Cetak",
  variant = "primary",
  className = "",
}: {
  getLines: () => Promise<ReceiptLine[] | null> | ReceiptLine[] | null;
  label?: string;
  variant?: "primary" | "ghost";
  className?: string;
}) {
  const printer = usePrinter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function click() {
    setBusy(true);
    setNote(null);
    try {
      const lines = await getLines();
      if (!lines) {
        setNote({ ok: false, text: "Struk tidak ditemukan." });
        return;
      }
      const ok = await printLines(lines, true);
      setNote(ok ? { ok: true, text: "Terkirim ke printer." } : { ok: false, text: getPrinterState().error ?? "Printer tidak tersambung." });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Gagal mencetak." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <Button type="button" variant={variant} onClick={click} disabled={busy || printer.status === "connecting"} className="w-full">
        {busy ? "Mencetak…" : label}
      </Button>
      {note && (
        <p className={`mt-1 text-xs ${note.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`} role="status">
          {note.text}
        </p>
      )}
    </div>
  );
}

/** Keterangan printer + tombol sambung/putuskan (untuk layar Kasir). Tersembunyi bila browser tidak mendukung. */
export function PrinterStatus() {
  const printer = usePrinter();
  const supported = useSyncExternalStore(
    () => () => {},
    printerSupported,
    () => false,
  );
  // Sambung otomatis ke printer yang pernah dipilih saat layar dibuka dan saat tab kembali aktif
  useEffect(() => {
    if (!supported) return;
    autoConnectPrinter();
    const onVisible = () => document.visibilityState === "visible" && autoConnectPrinter();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [supported]);
  if (!supported) return null;
  const ready = printer.status === "ready";
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm dark:bg-slate-900">
      <span aria-hidden>🖨️</span>
      <span className="min-w-0 flex-1">
        {ready ? (
          <>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">Printer tersambung</span>
            {printer.name ? <span className="text-slate-500 dark:text-slate-400"> · {printer.name}</span> : null}
          </>
        ) : printer.status === "connecting" ? (
          <span className="text-slate-500 dark:text-slate-400">Menyambung printer…</span>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">Printer belum tersambung</span>
        )}
        {printer.error && !ready && <span className="block text-xs text-red-600 dark:text-red-400">{printer.error}</span>}
      </span>
      {ready ? (
        <button type="button" onClick={disconnectPrinter} className="rounded-md border px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800">
          Putuskan
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void connectPrinter(true)}
          disabled={printer.status === "connecting"}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          Sambung printer
        </button>
      )}
      {printer.remembers === false && (
        <details className="w-full text-xs text-slate-500 dark:text-slate-400">
          <summary className="cursor-pointer">Kenapa printer harus dipilih lagi setelah halaman dimuat ulang?</summary>
          <p className="mt-1">
            Chrome di perangkat ini belum menyimpan izin Bluetooth untuk situs. Aktifkan sekali: ketik <b>chrome://flags</b> di kolom alamat, cari
            &ldquo;<b>Use the new permissions backend for Web Bluetooth</b>&rdquo; (atau &ldquo;enable-web-bluetooth-new-permissions-backend&rdquo;),
            ubah ke <b>Enabled</b>, lalu tekan Relaunch. Sesudah itu printer cukup dipilih satu kali.
          </p>
        </details>
      )}
    </div>
  );
}
