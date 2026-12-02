// Membuat gambar struk (PNG) selebar kertas printer thermal 58 mm.
// 58 mm = area cetak 48 mm x 8 titik/mm (203 dpi) = 384 titik; 32 kolom x 12 titik.
// Dijalankan di browser (memakai canvas), sehingga gambar dibuat di perangkat kasir.
import type { ReceiptLine } from "@/lib/receipt";

export const CELL_W = 12; // lebar satu karakter (titik)
export const LINE_H = 28; // tinggi satu baris (titik)
export const PAD_TOP = 12;
export const PAD_BOTTOM = 56; // ruang kosong di bawah agar struk mudah disobek

export function receiptImageSize(lineCount: number, cols = 32) {
  return { width: cols * CELL_W, height: PAD_TOP + lineCount * LINE_H + PAD_BOTTOM };
}

const FAMILY = 'ui-monospace, "DejaVu Sans Mono", "Roboto Mono", Menlo, Consolas, monospace';

export async function renderReceiptBlob(lines: ReceiptLine[], cols = 32): Promise<Blob> {
  const { width, height } = receiptImageSize(lines.length, cols);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Browser tidak mendukung pembuatan gambar");

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000";
  ctx.textBaseline = "top";
  ctx.textAlign = "center";

  // Ukuran huruf dihitung agar lebar satu karakter = CELL_W titik pada font monospace perangkat ini
  ctx.font = `100px ${FAMILY}`;
  const ratio = ctx.measureText("M").width / 100 || 0.6;
  const size = CELL_W / ratio;

  lines.forEach((line, row) => {
    ctx.font = `${line.bold ? "bold " : ""}${size}px ${FAMILY}`;
    const y = PAD_TOP + row * LINE_H + (LINE_H - size) / 2;
    // Tiap karakter digambar di kisinya sendiri, jadi kolom selalu lurus walau font perangkat berbeda
    [...line.text].forEach((ch, col) => {
      if (ch !== " ") ctx.fillText(ch, col * CELL_W + CELL_W / 2, y);
    });
  });

  // Hitam-putih murni: printer thermal tidak mengenal abu-abu, dan hasilnya jadi lebih tegas
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] < 170 ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal membuat gambar"))), "image/png"),
  );
}
