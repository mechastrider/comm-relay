import { useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "../app/locale";

export function Tabs<T extends string>({
  items,
  selected,
  onSelect,
  label,
  idPrefix,
  className = "dialog-tabs",
}: {
  items: ReadonlyArray<{ id: T; label: string }>;
  selected: T;
  onSelect: (value: T) => void;
  label: string;
  idPrefix: string;
  className?: string;
}) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const { t } = useLocale();
  const adaptive = className.includes("console-tabs");
  const focusTab = useRef<T | null>(null);
  useLayoutEffect(() => {
    if (focusTab.current !== selected) return;
    focusTab.current = null;
    buttons.current.get(selected)?.focus();
  }, [selected]);
  const rail = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<T[]>([]);
  useLayoutEffect(() => {
    const node = rail.current;
    if (!node || !adaptive) return;
    function fit() {
      if (!node?.clientWidth) return;
      const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
      const widths = items.map(
        ({ id }) => buttons.current.get(id)?.offsetWidth ?? 0,
      );
      const total = widths.reduce((sum, w) => sum + w + gap, 0) - gap;
      const active = items.findIndex((item) => item.id === selected);
      let free = node.clientWidth - (widths[active] ?? 0) - gap - 78;
      const hidden =
        total <= node.clientWidth
          ? []
          : items
              .filter((_, i) => {
                if (i === active) return false;
                if (widths[i] + gap > free) return true;
                free -= widths[i] + gap;
                return false;
              })
              .map((item) => item.id);
      setOverflow((prev) => (prev.join() === hidden.join() ? prev : hidden));
    }
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    fit();
    return () => observer.disconnect();
  }, [adaptive, items, selected]);
  return (
    <div
      className={className}
      ref={rail}
      role={adaptive ? undefined : "tablist"}
      aria-label={adaptive ? undefined : label}
    >
      <div
        className="pult-tab-strip"
        role={adaptive ? "tablist" : undefined}
        aria-label={adaptive ? label : undefined}
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            ref={(node) => {
              if (node) buttons.current.set(item.id, node);
              else buttons.current.delete(item.id);
            }}
            id={`${idPrefix}-${item.id}-tab`}
            type="button"
            role="tab"
            className="dialog-tab"
            data-overflow={
              (adaptive &&
                overflow.includes(item.id) &&
                selected !== item.id) ||
              undefined
            }
            aria-selected={selected === item.id}
            aria-controls={`${idPrefix}-${item.id}-panel`}
            tabIndex={selected === item.id ? 0 : -1}
            onClick={() => {
              if (!adaptive || item.id !== selected) onSelect(item.id);
            }}
            onKeyDown={(event) => {
              const delta =
                event.key === "ArrowRight"
                  ? 1
                  : event.key === "ArrowLeft"
                    ? -1
                    : 0;
              if (!delta && event.key !== "Home" && event.key !== "End") return;
              event.preventDefault();
              const next =
                items[
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? items.length - 1
                      : (index + delta + items.length) % items.length
                ].id;
              if (next !== selected) focusTab.current = next;
              onSelect(next);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {adaptive && overflow.length > 0 && (
        <select
          className="pult-more"
          value=""
          aria-label={t("pult.more")}
          onChange={(event) => {
            const next = items.find((item) => item.id === event.target.value);
            if (next) {
              focusTab.current = next.id;
              onSelect(next.id);
            }
          }}
        >
          <option disabled value="">
            {t("pult.more")}
          </option>
          {items
            .filter((item) => overflow.includes(item.id))
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
        </select>
      )}
    </div>
  );
}
