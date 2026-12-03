import type { MetadataRoute } from "next";
import { STORE_NAME } from "@/lib/config";

// Dipakai saat "Tambahkan ke layar utama" di HP/tablet: tampil seperti aplikasi tanpa bilah alamat
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: STORE_NAME,
    short_name: "Kasir",
    description: "Aplikasi point of sale untuk toko",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#059669",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
