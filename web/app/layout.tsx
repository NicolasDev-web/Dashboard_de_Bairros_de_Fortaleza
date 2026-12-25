import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { SITE } from "@/lib/meta";
import "leaflet/dist/leaflet.css";
import "@/estilos/base.css";

// baixadas no build e servidas pelo próprio site, só com os caracteres latinos
const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = { metadataBase: new URL(SITE) };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function Raiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${sans.variable} ${mono.variable}`} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
