import type { Metadata, Viewport } from "next";
import "./globals.css";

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
  themeColor: "#eaf2fb",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* hide reveal targets before first paint only when JS will reveal them */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('has-js')" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
