import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const newsreader = localFont({
  src: [
    { path: "../../public/fonts/newsreader.woff2", weight: "400 600", style: "normal" },
    { path: "../../public/fonts/newsreader-italic.woff2", weight: "400 600", style: "italic" },
  ],
  variable: "--font-serif",
  display: "swap",
});

const instrumentSans = localFont({
  src: "../../public/fonts/instrument-sans.woff2",
  weight: "400 700",
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Juriscope | Perubahan regulasi",
  description:
    "Cari rancangan peraturan dan bandingkan perubahan pasalnya.",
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
