import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Signal",
  description: "A Signal messenger clone — private messaging, built with Next.js and FastAPI.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  // Draw under notches / home indicator (we pad with safe-area insets) and
  // let the on-screen keyboard shrink the layout so the composer stays visible.
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
};

/** Runs before paint so the saved theme applies without a light/dark flash. */
const themeBootstrap = `
try {
  var p = JSON.parse(localStorage.getItem("signal.prefs") || "{}").state || {};
  var t = p.theme || "system";
  if (t === "system") t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = t;
  document.documentElement.dataset.fontSize = p.fontSize || "normal";
  if (p.zoom && p.zoom !== 1) document.documentElement.style.zoom = String(p.zoom);
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
