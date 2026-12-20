import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./globals.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "IdentCloud — Identifikasi Jenis dan Tipe Awan",
  description: "Kenali sepuluh genus awan dari foto langit dan bandingkan cirinya di katalog IdentCloud.",
};
export default function Layout({children}: {children: React.ReactNode}) {
  const roboflowEnabled = !!process.env.ROBOFLOW_API_KEY?.trim();
  return <html lang="id"><body data-roboflow={roboflowEnabled ? "yes" : "no"}>{children}</body></html>
}
