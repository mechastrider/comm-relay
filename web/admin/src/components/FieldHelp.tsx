import { useLocale } from "../app/locale";
import { useEffect, useLayoutEffect, useId, useRef, useState } from "react";

export function FieldHelp({ label, text }: { label: string; text: string }) {
  const { t } = useLocale();
  const id = useId();
  const host = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const tip = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!open || !tip.current || !host.current) return;
    const rect = host.current.getBoundingClientRect();
    const box = tip.current.getBoundingClientRect();
    tip.current.style.left = Math.min(0, window.innerWidth - 8 - rect.left - box.width) + "px";
    if (rect.bottom + box.height > window.innerHeight && rect.top >= box.height) {
      tip.current.style.top = "auto";
      tip.current.style.bottom = "100%";
    }
  }, [open, text]);
  const pinned = useRef(false);
  useEffect(() => {
    if (!open) return;
    const close = () => {
      pinned.current = false;
      setOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (!host.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  return (
    <span
      ref={host}
      className="settings-field-help"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned.current) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={t("ai.settingHelp")}
        aria-description={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          pinned.current = false;
          setOpen(false);
        }}
        onClick={() => {
          pinned.current = true;
          setOpen(true);
        }}
      >
        <span aria-hidden="true">?</span>
      </button>
      {open && (
        <span ref={tip} id={id} role="tooltip" className="field-hint">
          {text}
        </span>
      )}
    </span>
  );
}
