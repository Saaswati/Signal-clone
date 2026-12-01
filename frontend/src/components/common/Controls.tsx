/** Small reusable controls: Button, IconButton, Toggle, Checkbox, Spinner,
 * ComingSoon placeholder and a popover Menu. */
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import s from "./common.module.css";
import { Icon, type IconName } from "./Icon";

type Variant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  variant = "primary",
  block,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return <button className={[s.btn, s[variant], block && s.block, className].filter(Boolean).join(" ")} {...rest} />;
}

export function IconButton({
  icon,
  label,
  size = 20,
  pressed,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: number; pressed?: boolean }) {
  return (
    <button
      className={[s.iconBtn, className].filter(Boolean).join(" ")}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={s.toggle}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

export function RoundCheck({ checked }: { checked: boolean }) {
  return (
    <span className={`${s.check} ${checked ? s.checkOn : ""}`}>
      {checked && <Icon name="check" size={14} strokeWidth={2.4} />}
    </span>
  );
}

export const Spinner = () => <div className={s.spinner} role="status" aria-label="Loading" />;

export function ComingSoon({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <div className={s.comingSoon}>
      <div className={s.comingSoonIcon}>
        <Icon name={icon} size={40} strokeWidth={1.3} />
      </div>
      <span className={s.badge}>Coming soon</span>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

export interface MenuItem {
  label: string;
  icon?: IconName;
  danger?: boolean;
  onSelect: () => void;
  divider?: boolean;
}

/** Popover menu positioned next to an anchor rect, kept inside the viewport. */
export function Menu({ anchor, items, onClose }: { anchor: DOMRect; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: anchor.bottom + 4, left: anchor.left });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    let left = anchor.right - width;
    if (left < 8) left = anchor.left;
    let top = anchor.bottom + 4;
    if (top + height > window.innerHeight - 8) top = anchor.top - height - 4;
    setPos({ top: Math.max(8, top), left: Math.min(left, window.innerWidth - width - 8) });
  }, [anchor]);

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  return (
    <div ref={ref} className={s.menu} style={pos} role="menu">
      {items.map((it, i) =>
        it.divider ? (
          <div key={i} className={s.menuDivider} />
        ) : (
          <button
            key={i}
            role="menuitem"
            className={`${s.menuItem} ${it.danger ? s.menuDanger : ""}`}
            onClick={() => {
              onClose();
              it.onSelect();
            }}
          >
            {it.icon && <Icon name={it.icon} size={18} />}
            {it.label}
          </button>
        ),
      )}
    </div>
  );
}

/** Hook: open a Menu anchored to the clicked element. */
export function useMenu() {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  return {
    anchor,
    open: (e: React.MouseEvent) => setAnchor((e.currentTarget as HTMLElement).getBoundingClientRect()),
    openAt: (x: number, y: number) => setAnchor(new DOMRect(x, y, 0, 0)),
    close: () => setAnchor(null),
  };
}

export const fieldStyles = s;
