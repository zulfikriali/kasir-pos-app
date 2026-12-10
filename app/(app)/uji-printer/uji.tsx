"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, inputCls } from "@/components/ui";
import { buildReceipt, toEscPos, type ReceiptData } from "@/lib/receipt";
import { STORE_ADDRESS, STORE_NAME, STORE_PHONE } from "@/lib/config";

// Tipe minimal untuk API browser yang belum ada di lib.dom
type BtChar = {
  uuid: string;
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue(d: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(d: Uint8Array): Promise<void>;
};
type BtService = { uuid: string; getCharacteristics(): Promise<BtChar[]> };
type BtDevice = {
  name?: string;
  gatt?: { connect(): Promise<{ getPrimaryServices(): Promise<BtService[]>; disconnect(): void }> };
};
type UsbEndpoint = { endpointNumber: number; direction: "in" | "out"; type: string };
type UsbDev = {
  productName?: string;
  manufacturerName?: string;
  vendorId: number;
  productId: number;
  configuration: { interfaces: { interfaceNumber: number; alternates: { interfaceClass: number; endpoints: UsbEndpoint[] }[] }[] } | null;
  open(): Promise<void>;
  selectConfiguration(n: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  transferOut(ep: number, data: Uint8Array): Promise<{ status: string }>;
};
type Nav = { bluetooth?: { requestDevice(o: unknown): Promise<BtDevice> }; usb?: { requestDevice(o: unknown): Promise<UsbDev> } };

const uuid16 = (n: number) => `0000${n.toString(16).padStart(4, "0")}-0000-1000-8000-00805f9b34fb`;
// Layanan yang lazim dipakai printer thermal BLE (Chrome hanya menampilkan layanan yang didaftarkan di sini)
const SERVICES = [
  ...[0xff00, 0xffe0, 0xfff0, 0x18f0, 0xfee7, 0xae30, 0xffe5, 0xff12, 0xffb0].map(uuid16),
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
];

const SAMPLE: ReceiptData = {
  storeName: STORE_NAME,
  address: STORE_ADDRESS,
  phone: STORE_PHONE,
  createdAt: new Date(),
  invoiceNo: "INV-CONTOH-00001",
  buyerType: "umum",
  status: "selesai",
  items: [
    { name: "Galon Isi Ulang", qty: 2, price: 19000, subtotal: 38000 },
    { name: "Indomie Goreng", qty: 5, price: 3500, subtotal: 17500 },
  ],
  subtotal: 55500, discount: 0, discountPercent: null,
  delivery: false, deliveryFee: 0, deliveryUnitFee: null,
  total: 55500, paid: 60000, change: 4500, paymentMethod: "tunai",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const env = () => {
  const n = navigator as unknown as Nav;
  return `bt:${n.bluetooth ? 1 : 0}|usb:${n.usb ? 1 : 0}|aman:${window.isSecureContext ? 1 : 0}`;
};

type Cfg = { mode: "resp" | "noresp"; chunk: number; delay: number; dark: boolean };
type BtTarget = { label: string; chars: { name: string; c: BtChar }[] };
type UsbTarget = { label: string; send: (d: Uint8Array) => Promise<void> };

export function UjiPrinter() {
  const support = useSyncExternalStore(() => () => {}, env, () => "");
  const [log, setLog] = useState<string[]>([]);
  const [bt, setBt] = useState<BtTarget | null>(null);
  const [usb, setUsb] = useState<UsbTarget | null>(null);
  const [charIdx, setCharIdx] = useState(0);
  // Bawaan: tulis dengan konfirmasi (printer tidak kebanjiran data), potongan kecil, jeda pendek
  const [cfg, setCfg] = useState<Cfg>({ mode: "resp", chunk: 20, delay: 30, dark: false });
  const writerLabel = bt?.label ?? usb?.label ?? null;
  const [busy, setBusy] = useState(false);

  const say = (s: string) => setLog((l) => [...l, `${new Date().toLocaleTimeString("id-ID")}  ${s}`]);
  const fail = (e: unknown) => say(`GAGAL: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
  const sup = (k: string) => support.includes(`${k}:1`);

  async function viaBluetooth() {
    const nav = navigator as unknown as Nav;
    if (!nav.bluetooth) return say("Web Bluetooth tidak tersedia di browser ini. Pakai Chrome di Android.");
    setBusy(true);
    try {
      say("Membuka daftar perangkat Bluetooth. Pilih printer Anda…");
      const dev = await nav.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
      say(`Dipilih: ${dev.name ?? "(tanpa nama)"}. Menyambung…`);
      const server = await dev.gatt!.connect();
      const services = await server.getPrimaryServices();
      say(`Layanan ditemukan: ${services.length}`);
      const writable: { name: string; c: BtChar }[] = [];
      for (const sv of services) {
        for (const c of await sv.getCharacteristics()) {
          const p = [c.properties.write && "write", c.properties.writeWithoutResponse && "writeWithoutResponse"].filter(Boolean).join("+");
          say(`  layanan ${sv.uuid.slice(0, 8)} / karakteristik ${c.uuid.slice(0, 8)} ${p ? `[${p}]` : ""}`);
          if (p) writable.push({ name: `${sv.uuid.slice(0, 8)} / ${c.uuid.slice(0, 8)}`, c });
        }
      }
      if (!writable.length) {
        server.disconnect();
        return say("Tersambung, tetapi tidak ada tempat menulis yang dikenali. Salin log ini dan kirim ke saya.");
      }
      setUsb(null);
      setCharIdx(0);
      setBt({ label: `Bluetooth: ${dev.name ?? "printer"}`, chars: writable });
      say("SIAP. Tekan tombol cetak di bawah.");
    } catch (e) {
      fail(e);
      if (e instanceof Error && e.name === "NotFoundError") say("(Bila printer tidak ada di daftar, kemungkinan printer Bluetooth Classic, bukan BLE.)");
    } finally {
      setBusy(false);
    }
  }

  async function viaUsb() {
    const nav = navigator as unknown as Nav;
    if (!nav.usb) return say("WebUSB tidak tersedia di browser ini. Pakai Chrome di Android.");
    setBusy(true);
    try {
      say("Membuka daftar perangkat USB. Pilih printer Anda…");
      const dev = await nav.usb.requestDevice({ filters: [] });
      say(`Dipilih: ${dev.manufacturerName ?? ""} ${dev.productName ?? ""} (vendor ${dev.vendorId.toString(16)}, produk ${dev.productId.toString(16)})`);
      await dev.open();
      if (!dev.configuration) await dev.selectConfiguration(1);
      let pick: { iface: number; ep: number; cls: number } | null = null;
      for (const i of dev.configuration?.interfaces ?? []) {
        const a = i.alternates[0];
        const out = a.endpoints.find((e) => e.direction === "out" && e.type === "bulk");
        say(`  antarmuka ${i.interfaceNumber}: kelas ${a.interfaceClass}, endpoint keluar ${out ? out.endpointNumber : "-"}`);
        if (out && (!pick || a.interfaceClass === 7)) pick = { iface: i.interfaceNumber, ep: out.endpointNumber, cls: a.interfaceClass };
      }
      if (!pick) return say("Tidak ada jalur kirim (bulk OUT). Salin log ini dan kirim ke saya.");
      await dev.claimInterface(pick.iface);
      const p = pick;
      setBt(null);
      setUsb({ label: `USB: ${dev.productName ?? "printer"}`, send: async (d) => void (await dev.transferOut(p.ep, d)) });
      say("SIAP. Tekan tombol cetak di bawah.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // Kirim byte ke printer sesuai pengaturan di layar
  async function sendBytes(data: Uint8Array) {
    const out = cfg.dark ? Uint8Array.from([0x1b, 0x37, 0x0b, 0x78, 0x02, ...data]) : data; // ESC 7: pemanasan lebih lama (lebih gelap)
    if (usb) return usb.send(out);
    if (!bt) throw new Error("Belum tersambung");
    const c = bt.chars[charIdx].c;
    const canResp = c.properties.write;
    const canNoResp = c.properties.writeWithoutResponse && !!c.writeValueWithoutResponse;
    const useResp = (cfg.mode === "resp" && canResp) || !canNoResp;
    for (let i = 0; i < out.length; i += cfg.chunk) {
      const part = out.slice(i, i + cfg.chunk);
      if (useResp) await c.writeValue(part);
      else await c.writeValueWithoutResponse!(part);
      if (cfg.delay > 0) await sleep(cfg.delay);
    }
  }

  async function cetak(kind: "singkat" | "struk" | "blok") {
    if (!bt && !usb) return;
    setBusy(true);
    try {
      let data: Uint8Array;
      if (kind === "blok") {
        // Blok hitam penuh 384 x 24 titik (GS v 0): menguji apakah kepala cetak memanas penuh tanpa tergantung huruf
        const rows = 24;
        const img = new Uint8Array(48 * rows).fill(0xff);
        data = Uint8Array.from([0x1b, 0x40, 0x1d, 0x76, 0x30, 0x00, 48, 0x00, rows, 0x00, ...img, 0x0a, 0x0a, 0x0a]);
      } else {
        const lines =
          kind === "singkat"
            ? [
                { text: "TES PRINTER", bold: true },
                { text: STORE_NAME },
                { text: "12345678901234567890123456789012" },
                { text: "Bila baris angka di atas pas" },
                { text: "satu baris, printer siap." },
                { text: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" },
                { text: "abcdefghijklmnopqrstuvwxyz" },
              ]
            : buildReceipt(SAMPLE);
        data = toEscPos(lines, { feed: kind === "singkat" ? 3 : 4 });
      }
      say(`Mencetak (${kind}), ${data.length} byte, ${bt ? `${cfg.mode === "resp" ? "dengan" : "tanpa"} konfirmasi, potongan ${cfg.chunk}, jeda ${cfg.delay} ms` : "USB"}${cfg.dark ? ", lebih gelap" : ""}…`);
      const t0 = performance.now();
      await sendBytes(data);
      say(`Terkirim semua dalam ${Math.round(performance.now() - t0)} ms. Cek kertas printer.`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold">Uji cetak langsung</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Halaman uji sementara: mencoba mengirim struk ke printer langsung dari browser, tanpa aplikasi lain. Buka halaman ini di
          Chrome pada tablet, lalu hidupkan printer dan dekatkan.
        </p>
      </div>

      <div className="rounded-xl border bg-white p-4 text-sm dark:bg-slate-900">
        <div className="font-semibold">Dukungan browser ini</div>
        {support === "" ? (
          <div className="text-slate-500">Memeriksa…</div>
        ) : (
          <ul className="mt-1 space-y-0.5">
            <li>Web Bluetooth (BLE): {sup("bt") ? "tersedia" : "tidak tersedia"}</li>
            <li>WebUSB (kabel): {sup("usb") ? "tersedia" : "tidak tersedia"}</li>
            <li>Sambungan aman (HTTPS): {sup("aman") ? "ya" : "tidak"}</li>
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <div className="font-semibold">1. Pilih cara sambung</div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={viaBluetooth} disabled={busy}>
            Cari printer Bluetooth
          </Button>
          <Button type="button" onClick={viaUsb} disabled={busy}>
            Sambung lewat USB
          </Button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Bluetooth: pilih printer di daftar yang muncul. Bila printer tidak muncul sama sekali, berarti printer jenis Bluetooth
          Classic. USB: sambungkan kabel (USB-C OTG) dari tablet ke printer lebih dulu.
        </p>
      </div>

      <div className="space-y-2">
        <div className="font-semibold">2. Cetak {writerLabel && <span className="font-normal text-emerald-700 dark:text-emerald-400">({writerLabel})</span>}</div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => cetak("singkat")} disabled={!writerLabel || busy}>
            Cetak tes singkat
          </Button>
          <Button type="button" onClick={() => cetak("struk")} disabled={!writerLabel || busy}>
            Cetak struk contoh
          </Button>
          <Button type="button" variant="ghost" onClick={() => cetak("blok")} disabled={!writerLabel || busy}>
            Cetak blok hitam
          </Button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Blok hitam = kotak hitam penuh tanpa huruf. Kalau kotaknya pudar atau berlubang, masalahnya daya atau kepala cetak printer, bukan data.
        </p>
      </div>

      <details className="rounded-xl border bg-white p-4 text-sm dark:bg-slate-900">
        <summary className="cursor-pointer font-semibold">Pengaturan kirim (bila hasil cetak terpotong atau pudar)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {bt && bt.chars.length > 1 && (
            <label className="block sm:col-span-2">
              <span className="mb-1 block font-medium">Jalur tulis ({bt.chars.length} ditemukan)</span>
              <select className={inputCls} value={charIdx} onChange={(e) => setCharIdx(Number(e.target.value))}>
                {bt.chars.map((c, i) => (
                  <option key={c.name} value={i}>
                    {i + 1}. {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className="mb-1 block font-medium">Cara kirim</span>
            <select className={inputCls} value={cfg.mode} onChange={(e) => setCfg({ ...cfg, mode: e.target.value as Cfg["mode"] })}>
              <option value="resp">Dengan konfirmasi (lebih andal)</option>
              <option value="noresp">Tanpa konfirmasi (lebih cepat)</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-medium">Ukuran potongan</span>
            <select className={inputCls} value={cfg.chunk} onChange={(e) => setCfg({ ...cfg, chunk: Number(e.target.value) })}>
              {[20, 100, 180].map((n) => (
                <option key={n} value={n}>
                  {n} byte
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-medium">Jeda antar potongan</span>
            <select className={inputCls} value={cfg.delay} onChange={(e) => setCfg({ ...cfg, delay: Number(e.target.value) })}>
              {[0, 20, 30, 60, 120].map((n) => (
                <option key={n} value={n}>
                  {n} ms
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 py-1">
            <input type="checkbox" className="size-5 accent-emerald-600" checked={cfg.dark} onChange={(e) => setCfg({ ...cfg, dark: e.target.checked })} />
            <span>Cetak lebih gelap (eksperimen)</span>
          </label>
        </div>
      </details>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="font-semibold">Catatan hasil</div>
          <button
            type="button"
            className="rounded-md border px-3 py-1 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${support}\n${log.join("\n")}`);
                say("Log disalin.");
              } catch {
                say("Tidak bisa menyalin otomatis; tahan dan salin teks di kotak ini.");
              }
            }}
          >
            Salin
          </button>
        </div>
        <pre className="min-h-24 overflow-x-auto whitespace-pre-wrap rounded-xl border bg-slate-50 p-3 text-xs dark:bg-slate-900">
          {log.length ? log.join("\n") : "Belum ada kegiatan."}
        </pre>
      </div>
    </div>
  );
}
