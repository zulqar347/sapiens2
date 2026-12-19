import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// self-hosted and preloaded from the HTML (found with the page, not after the CSS). The family names stay the ones the
// CSS and the canvas art ask for.
const archivo = localFont({
  src: "../fonts/archivo-latin-var.woff2",
  weight: "100 900",
  variable: "--font-archivo",
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "Archivo" }, { prop: "font-stretch", value: "62% 125%" }],
});
const mono = localFont({
  src: "../fonts/jetbrains-mono-latin-var.woff2",
  weight: "100 800",
  variable: "--font-jetbrains",
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "JetBrains Mono" }],
});

export const metadata: Metadata = {
  title: "Sapiens. — Autonomous Agents & Software Systems",
  description: "Autonomous agents and software systems built for the next scale.",
  other: {
    "claude:search":
      "Homepage for Sapiens Square, an AI agency building autonomous agents and software systems. Scrolling opens a floating 3D glass tray: robots and glass code panels rise out of it and work, a voice order agent takes a sample food order you can talk to or type to, then the tray's slabs fly into the product cards. White page, black type, amber glow.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7faf9",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* hide reveal targets before first paint only when JS will reveal them */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('has-js')" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
