"use client";
import { useEffect } from "react";
import { usePrefs } from "@/store/prefs";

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

  return null;
}
