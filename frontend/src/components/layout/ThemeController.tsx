"use client";
import { useEffect } from "react";
import { resolveChatColor, usePrefs } from "@/store/prefs";

/** Applies theme + message font size to <html>, following the OS theme
 * live when the preference is "system". */
export function ThemeController() {
  const theme = usePrefs((s) => s.theme);
  const fontSize = usePrefs((s) => s.fontSize);

  useEffect(() => {
    const root = document.documentElement;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      root.dataset.theme = theme === "system" ? (mql.matches ? "dark" : "light") : theme;
    };
    apply();
    mql.addEventListener("change", apply);
    return () => mql.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
  }, [fontSize]);

  // Settings → Appearance → Chat color: recolours outgoing bubbles.
  const chatColor = usePrefs((s) => s.chatColor);
  useEffect(() => {
    const c = resolveChatColor(chatColor);
    document.documentElement.style.setProperty("--ultramarine", c.solid);
    document.documentElement.style.setProperty("--bubble-out-bg", c.background);
  }, [chatColor]);

  // Settings → Appearance → Zoom level (CSS zoom scales the whole UI).
  const zoom = usePrefs((s) => s.zoom);
  useEffect(() => {
    (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = zoom === 1 ? "" : String(zoom);
  }, [zoom]);

  return null;
}
