import { useEffect, useRef, type ReactNode } from "react";
import s from "./common.module.css";
import { Icon } from "./Icon";

interface Props {
  title?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

/** Accessible dialog: closes on overlay click / Esc (handled globally),
 * focuses the first input on open. */
export function Modal({ title, onClose, children, footer, width }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>("input, textarea, button[data-autofocus]");
    el?.focus();
  }, []);

  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={s.modal} style={width ? { maxWidth: width } : undefined} role="dialog" aria-modal="true" aria-label={title}>
        {title && (
          <div className={s.modalHeader}>
            <h2 className={s.modalTitle}>{title}</h2>
            <button className={s.iconBtn} onClick={onClose} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        <div className={s.modalBody}>{children}</div>
        {footer && <div className={s.modalFooter}>{footer}</div>}
      </div>
    </div>
  );
}
