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

/** Props for a control whose feature isn't built yet: the not-allowed
 * cursor says so, there's no tooltip, and clicking does nothing. */
export const soonProps = { "aria-disabled": true, "data-soon": "" } as const;

export function IconButton({
  icon,
  label,
  size = 20,
  pressed,
  className,
  soon,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  label: string;
  size?: number;
  pressed?: boolean;
  /** Not built yet: shows a not-allowed cursor, no tooltip, does nothing. */
  soon?: boolean;
}) {
  if (soon) {
    return (
      <button className={[s.iconBtn, className].filter(Boolean).join(" ")} aria-label={label} {...soonProps}>
        <Icon name={icon} size={size} />
      </button>
    );
  }
  return (
    <button
      className={[s.iconBtn, className].filter(Boolean).join(" ")}
      aria-label={label}
      data-tip={label}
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
  onSelect?: () => void;
  divider?: boolean;
  /** Non-clickable small heading inside the menu. */
  header?: boolean;
  /** Opens a nested menu to the side (desktop) or inline (phones). */
  submenu?: MenuItem[];
  /** Not built yet: shown faded with a not-allowed cursor; does nothing. */
  soon?: boolean;
}

/** Popover menu positioned next to an anchor rect, kept inside the viewport.
 * On phones the same menu is shown as a bottom sheet (see CSS). */
export function Menu({
  anchor,
  items,
  onClose,
  align = "end",
}: {
  anchor: DOMRect;
  items: MenuItem[];
  onClose: () => void;
  /** "end": right edges line up (default). "start": left edges line up. "center": centered under the anchor. */
  align?: "start" | "end" | "center";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: anchor.bottom + 4, left: anchor.left });
  const [sub, setSub] = useState<{ index: number; rect: DOMRect } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    let left =
      align === "start" ? anchor.left : align === "center" ? anchor.left + anchor.width / 2 - width / 2 : anchor.right - width;
    if (left < 8) left = anchor.left;
    let top = anchor.bottom + 4;
    if (top + height > window.innerHeight - 8) top = anchor.top - height - 4;
    setPos({ top: Math.max(8, top), left: Math.max(8, Math.min(left, window.innerWidth - width - 8)) });
  }, [anchor, align]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest?.("[data-submenu]")) onClose();
    };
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

  const subItems = sub ? items[sub.index]?.submenu : undefined;

  return (
    <>
      <div className={s.menuBackdrop} onClick={onClose} />
      <div ref={ref} className={s.menu} style={pos} role="menu">
        <MenuItems
          items={items}
          onClose={onClose}
          activeSub={sub?.index ?? null}
          onSub={(index, rect) => setSub(index === null ? null : { index, rect: rect! })}
        />
      </div>
      {sub && subItems && <SubMenu rect={sub.rect} items={subItems} onClose={onClose} />}
    </>
  );
}

function MenuItems({
  items,
  onClose,
  activeSub,
  onSub,
}: {
  items: MenuItem[];
  onClose: () => void;
  activeSub: number | null;
  onSub?: (index: number | null, rect?: DOMRect) => void;
}) {
  return (
    <>
      {items.map((it, i) =>
        it.divider ? (
          <div key={i} className={s.menuDivider} />
        ) : it.header ? (
          <div key={i} className={s.menuHeader}>
            {it.label}
          </div>
        ) : it.soon ? (
          <div key={i} role="menuitem" className={`${s.menuItem} ${s.menuItemSoon}`} {...soonProps}>
            {it.icon && <Icon name={it.icon} size={18} />}
            <span className={s.menuLabel}>{it.label}</span>
          </div>
        ) : (
          <button
            key={i}
            role="menuitem"
            aria-haspopup={it.submenu ? "menu" : undefined}
            aria-expanded={it.submenu ? activeSub === i : undefined}
            className={`${s.menuItem} ${it.danger ? s.menuDanger : ""} ${activeSub === i ? s.menuItemActive : ""}`}
            onMouseEnter={(e) => onSub?.(it.submenu ? i : null, e.currentTarget.getBoundingClientRect())}
            onClick={(e) => {
              if (it.submenu) {
                onSub?.(activeSub === i ? null : i, e.currentTarget.getBoundingClientRect());
                return;
              }
              onClose();
              it.onSelect?.();
            }}
          >
            {it.icon && <Icon name={it.icon} size={18} />}
            <span className={s.menuLabel}>{it.label}</span>
            {it.submenu && <Icon name="chevronRight" size={16} className={s.menuChevron} />}
          </button>
        ),
      )}
    </>
  );
}

function SubMenu({ rect, items, onClose }: { rect: DOMRect; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: rect.top - 6, left: rect.right + 2 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    let left = rect.right + 2;
    if (left + width > window.innerWidth - 8) left = rect.left - width - 2;
    const top = Math.min(rect.top - 6, window.innerHeight - height - 8);
    setPos({ top: Math.max(8, top), left: Math.max(8, left) });
  }, [rect]);
  return (
    <div ref={ref} className={`${s.menu} ${s.submenu}`} style={pos} role="menu" data-submenu>
      <MenuItems items={items} onClose={onClose} activeSub={null} />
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
