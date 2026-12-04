import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const newsreader = localFont({
  src: [
    { path: "../../public/fonts/newsreader.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/newsreader-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-serif",
  display: "swap",
});

const instrumentSans = localFont({
  src: "../../public/fonts/instrument-sans.woff2",
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Juriscope — Hukum yang Terbaca, Bukan Sekadar Diunggah",
  description:
    "Platform Visual Legislative Diff, analisis konflik regulasi, dan partisipasi publik terstruktur.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${newsreader.variable} ${instrumentSans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
