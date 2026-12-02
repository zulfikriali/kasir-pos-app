import { revalidatePath } from "next/cache";
import { getAdminUser } from "@/lib/auth";
import { commitImport, ImportError, MAX_BYTES, parseProductWorkbook } from "@/lib/product-import";

export const maxDuration = 60;

// POST multipart: file (.xlsx) + mode ("preview" | "commit").
// "commit" membaca ulang dan memvalidasi ulang file di server; data dari pratinjau tidak dipercaya.
export async function POST(req: Request) {
  const admin = await getAdminUser();
  if (!admin) return Response.json({ error: "Hanya admin yang boleh mengimpor produk." }, { status: 403 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
  const file = form.get("file");
  const mode = form.get("mode") === "commit" ? "commit" : "preview";
  if (!(file instanceof File)) return Response.json({ error: "Pilih file Excel (.xlsx) dulu." }, { status: 400 });
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return Response.json({ error: "Gunakan file .xlsx (bukan .xls atau .csv)." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "File terlalu besar (maksimal 4 MB)." }, { status: 413 });
  }

  try {
    const preview = await parseProductWorkbook(Buffer.from(await file.arrayBuffer()));
    if (mode === "preview") return Response.json({ mode, preview });

    if (preview.counts.ok === 0) {
      return Response.json({ error: "Tidak ada produk valid untuk diimpor." }, { status: 422 });
    }
    const result = await commitImport(preview);
    revalidatePath("/produk");
    revalidatePath("/kasir");
    return Response.json({ mode, result });
  } catch (e) {
    if (e instanceof ImportError) return Response.json({ error: e.message }, { status: 422 });
    console.error("impor produk gagal", e);
    return Response.json({ error: "Terjadi kesalahan saat memproses file." }, { status: 500 });
  }
}
