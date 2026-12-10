// Cetak langsung ke printer thermal lewat Web Bluetooth (BLE), tanpa aplikasi lain.
// Hanya jalan di Chrome (Android/desktop) dan hanya untuk printer BLE. Dipakai dari komponen klien.
import { toEscPos, type ReceiptLine } from "@/lib/receipt";

// ---- tipe minimal untuk API browser yang belum ada di lib.dom
type BtChar = {
  uuid: string;
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue(d: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(d: Uint8Array): Promise<void>;
};
type BtService = { uuid: string; getCharacteristics(): Promise<BtChar[]> };
type BtServer = { connected: boolean; getPrimaryServices(): Promise<BtService[]>; disconnect(): void };
type BtDevice = {
  id: string;
  name?: string;
  gatt?: { connected: boolean; connect(): Promise<BtServer> };
  addEventListener(type: string, cb: () => void): void;
};
type BtApi = { requestDevice(o: unknown): Promise<BtDevice>; getDevices?: () => Promise<BtDevice[]> };

const uuid16 = (n: number) => `0000${n.toString(16).padStart(4, "0")}-0000-1000-8000-00805f9b34fb`;
// Layanan yang lazim dipakai printer thermal BLE (Chrome hanya menampilkan layanan yang didaftarkan di sini)
const SERVICES = [
  ...[0xff00, 0xffe0, 0xfff0, 0x18f0, 0xfee7, 0xae30, 0xffe5, 0xff12, 0xffb0].map(uuid16),
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
];
// Jalur tulis yang terbukti berhasil di RPP02N: layanan e7810a71 (dicoba lebih dulu)
const PREFERRED_SERVICE = "e7810a71-73ae-499d-8c15-faa9aef0c3f2";

// Pengaturan kirim yang terbukti andal di uji cetak: dengan konfirmasi, potongan kecil, jeda pendek
const CHUNK = 20;
const DELAY_MS = 30;
const FEED_LINES = 4;

const KEY_ID = "printer-id";
const KEY_NAME = "printer-name";

export type PrinterState = { status: "none" | "connecting" | "ready"; name: string | null; error: string | null };

export function splitChunks(data: Uint8Array, size = CHUNK): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < data.length; i += size) out.push(data.slice(i, i + size));
  return out;
}

// ---- keadaan bersama (bertahan selama halaman tidak dimuat ulang)
let state: PrinterState = { status: "none", name: null, error: null };
let device: BtDevice | null = null;
let target: BtChar | null = null;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const set = (s: Partial<PrinterState>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
};
export const getPrinterState = () => state;
export function subscribePrinter(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export const printerSupported = () => typeof navigator !== "undefined" && !!(navigator as unknown as { bluetooth?: BtApi }).bluetooth;

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* penyimpanan diblokir: tidak masalah, hanya tidak diingat */
    }
  },
};

async function pickChar(server: BtServer): Promise<BtChar> {
  const services = await server.getPrimaryServices();
  const found: { service: string; c: BtChar }[] = [];
  for (const sv of services) {
    for (const c of await sv.getCharacteristics()) {
      if (c.properties.write || c.properties.writeWithoutResponse) found.push({ service: sv.uuid, c });
    }
  }
  if (!found.length) throw new Error("Printer tersambung tetapi tidak punya jalur tulis yang dikenali");
  return (found.find((f) => f.service === PREFERRED_SERVICE) ?? found[0]).c;
}

const watched = new WeakSet<object>();
async function open(d: BtDevice): Promise<void> {
  if (!d.gatt) throw new Error("Perangkat tidak mendukung GATT");
  if (!watched.has(d)) {
    watched.add(d);
    d.addEventListener("gattserverdisconnected", () => {
      target = null;
      set({ status: "none" });
    });
  }
  const server = await d.gatt.connect();
  target = await pickChar(server);
  device = d;
  set({ status: "ready", name: d.name ?? store.get(KEY_NAME), error: null });
}

/**
 * Pastikan tersambung. interactive=true boleh membuka daftar perangkat (harus dari ketukan pengguna).
 * Mengembalikan true bila siap mencetak.
 */
export async function connectPrinter(interactive: boolean): Promise<boolean> {
  const bt = (navigator as unknown as { bluetooth?: BtApi }).bluetooth;
  if (!bt) {
    set({ status: "none", error: "Browser ini tidak mendukung Bluetooth. Pakai Chrome." });
    return false;
  }
  if (target && device?.gatt?.connected) return true;
  set({ status: "connecting", error: null });
  try {
    // 1) perangkat yang pernah dipilih (izin diingat Chrome): sambung tanpa membuka daftar
    const savedId = store.get(KEY_ID);
    if (savedId && bt.getDevices) {
      const known = (await bt.getDevices()).find((d) => d.id === savedId);
      if (known) {
        try {
          await open(known);
          return true;
        } catch {
          /* printer mati / di luar jangkauan: lanjut ke pilihan manual bila boleh */
        }
      }
    }
    if (!interactive) {
      set({ status: "none" });
      return false;
    }
    // 2) pilih manual dari daftar
    const d = await bt.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
    store.set(KEY_ID, d.id);
    store.set(KEY_NAME, d.name ?? "");
    await open(d);
    return true;
  } catch (e) {
    const msg =
      e instanceof Error && e.name === "NotFoundError"
        ? "Pemilihan printer dibatalkan atau printer tidak ditemukan."
        : e instanceof Error
          ? e.message
          : String(e);
    set({ status: "none", error: msg });
    return false;
  }
}

export function disconnectPrinter() {
  try {
    (device?.gatt as unknown as { disconnect?: () => void } | undefined)?.disconnect?.();
  } catch {
    /* sudah putus */
  }
  target = null;
  device = null;
  set({ status: "none" });
}

// Pilihan "cetak struk otomatis setelah bayar" (disimpan di perangkat ini)
const KEY_AUTO = "printer-auto";
export const getAutoPrint = () => store.get(KEY_AUTO) === "1";
export function setAutoPrint(on: boolean) {
  store.set(KEY_AUTO, on ? "1" : "0");
  listeners.forEach((l) => l());
}

/** Cetak baris struk. interactive=true: boleh membuka daftar printer bila belum tersambung. Mengembalikan false bila tidak bisa tersambung. */
export function printLines(lines: ReceiptLine[], interactive: boolean): Promise<boolean> {
  const job = queue.then(async () => {
    if (!(await connectPrinter(interactive))) return false;
    const c = target!;
    const data = toEscPos(lines, { feed: FEED_LINES });
    const resp = c.properties.write || !c.writeValueWithoutResponse;
    for (const part of splitChunks(data)) {
      if (resp) await c.writeValue(part);
      else await c.writeValueWithoutResponse!(part);
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
    return true;
  });
  queue = job.catch(() => undefined);
  return job;
}
