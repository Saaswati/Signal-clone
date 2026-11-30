"use client";
import { useUI } from "@/store/ui";
import s from "./common.module.css";

export function Toaster() {
  const toasts = useUI((st) => st.toasts);
  const dismiss = useUI((st) => st.dismissToast);
  return (
    <div className={s.toastWrap} aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          className={s.toast}
          onClick={() => {
            t.onClick?.();
            dismiss(t.id);
          }}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}
