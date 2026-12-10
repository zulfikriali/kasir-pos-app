import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { loadSaleReceipt } from "@/lib/sale-receipt";
import { DirectPrintButton, VoidButton } from "./actions";
import { RECEIPT_COLS } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function StrukPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const loaded = await loadSaleReceipt(id, session);
  if (!loaded) notFound();
  const { sale, lines: receipt } = loaded;

  return (
    <div className="mx-auto max-w-xs space-y-3">
      <div className="flex gap-2 sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
        {session.role === "admin" && sale.status === "selesai" && <VoidButton saleId={sale.id} />}
        <DirectPrintButton lines={receipt} />
      </div>
      {sale.status === "batal" && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-700 dark:text-red-300">
          <div className="font-bold">TRANSAKSI DIBATALKAN</div>
          <div>{sale.voidedAt ? formatDateTime(sale.voidedAt) : ""}</div>
          <div>Alasan: {sale.voidReason}</div>
        </div>
      )}
      {/* Struk dirender dari baris teks berlebar tetap (lib/receipt.ts): sama persis dengan yang dikirim ke printer */}
      <div
        className={`receipt mx-auto rounded-lg border bg-white p-4 font-mono text-xs leading-snug text-slate-900 dark:bg-slate-900 dark:text-slate-100 ${sale.status === "batal" ? "opacity-60" : ""}`}
        style={{ width: `calc(${RECEIPT_COLS}ch + 2rem + 2px)`, maxWidth: "100%" }} /* isi 32 kolom + padding kiri-kanan + garis tepi */
      >
        {receipt.map((l, i) => (
          <div key={i} className={`whitespace-pre ${l.bold ? "font-bold" : ""}`}>
            {l.text || " "}
          </div>
        ))}
      </div>
    </div>
  );
}
