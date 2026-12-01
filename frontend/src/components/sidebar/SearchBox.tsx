"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { Icon } from "@/components/common/Icon";
import s from "./sidebar.module.css";

/** The sidebar search field (Chats, Calls, Stories, New chat, New call).
 * Ctrl/⌘+F focuses whichever one is on screen. */
export const SearchBox = forwardRef<
  HTMLInputElement,
  { value: string; onChange: (v: string) => void; placeholder: string; label: string; autoFocus?: boolean }
>(function SearchBox({ value, onChange, placeholder, label, autoFocus }, outer) {
  const ref = useRef<HTMLInputElement>(null);
  useImperativeHandle(outer, () => ref.current!);

  useEffect(() => {
    const focus = () => {
      ref.current?.focus();
      ref.current?.select();
    };
    window.addEventListener("signal:focus-search", focus);
    return () => window.removeEventListener("signal:focus-search", focus);
  }, []);

  return (
    <label className={s.search}>
      <Icon name="search" size={18} strokeWidth={1.7} />
      <input
        ref={ref}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            onChange("");
          }
        }}
        aria-label={label}
      />
      {value && (
        <button className={s.clearBtn} onClick={() => onChange("")} aria-label="Clear search" type="button">
          <Icon name="close" size={14} />
        </button>
      )}
    </label>
  );
});
