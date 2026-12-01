"use client";
/**
 * Signal-style tooltips. Any element with `data-tip="…"` gets a small pill
 * with an arrow, shown after a short hover delay. One global listener keeps
 * this cheap and lets every button opt in with a single attribute.
 * `data-tip-pos="right"` places it beside the element (used by the nav rail).
 * Tooltips only appear for a real mouse; touch screens never see them.
 */
import { useEffect, useRef, useState } from "react";
import s from "./common.module.css";

interface Tip {
  text: string;
  x: number;
  y: number;
  place: "below" | "above" | "right";
}

export function Tooltip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hide = () => {
      window.clearTimeout(timer.current);
      current.current = null;
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-tip]");
      if (el === current.current) return;
      hide();
      if (!el || !el.dataset.tip) return;
      current.current = el;
      timer.current = window.setTimeout(() => {
        if (!el.isConnected || !el.dataset.tip) return;
        const r = el.getBoundingClientRect();
        if (el.dataset.tipPos === "right") {
          setTip({ text: el.dataset.tip, x: r.right + 8, y: r.top + r.height / 2, place: "right" });
        } else {
          const below = r.bottom + 44 < window.innerHeight;
          setTip({ text: el.dataset.tip, x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, place: below ? "below" : "above" });
        }
      }, 450);
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerdown", hide, true);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerdown", hide, true);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, []);

  if (!tip) return null;
  return (
    <div className={`${s.tooltip} ${s[`tip_${tip.place}`]}`} style={{ left: tip.x, top: tip.y }} role="tooltip">
      {tip.text}
    </div>
  );
}
