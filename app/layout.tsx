import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { STORE_NAME } from "@/lib/config";
import { THEME_INIT_SCRIPT } from "@/components/theme-script";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: STORE_NAME,
  description: "Aplikasi point of sale untuk toko",
};

export const viewport: Viewport = {
  themeColor: "#059669",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: skrip tema menambahkan class "dark" sebelum React hidrasi
    <html lang="id" className={`${geistSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Terapkan tema sebelum halaman dicat agar tidak berkedip terang lalu gelap */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">{children}</body>
    </html>
  );
}
