import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { readPreference, useLocale, writePreference } from "../app/locale";

export function SplitPane({
  name,
  list,
  children,
  detail,
  onBack,
  onListScroll,
  scrollTop = 0,
}: {
  name: string;
  list: ReactNode;
  children: ReactNode;
  detail: boolean;
  onBack: () => void;
  scrollTop?: number;
  onListScroll?: (top: number) => void;
}) {
  const { t } = useLocale();
  const pref = "commRelay.split." + name;
  const initial = name === "settings" ? 0.3 : 0.34;
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ratio, setRatio] = useState(() => {
    const saved = Number(readPreference(pref, ""));
    return saved > 0 && saved < 1 ? saved : initial;
  });
  const min = 224;
  const max = Math.max(min, width - 406);
  const clamp = (x: number) => Math.min(max, Math.max(min, Math.round(x)));
  const left = clamp(width * ratio);
  const single = width < 660;
  useLayoutEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!single || !detail) scroller.current!.scrollTop = scrollTop;
  }, [single, detail, scrollTop]);
  function resize(value: number) {
    setRatio(value);
    writePreference(pref, String(value));
  }
  return (
    <div
      ref={ref}
      className="pult-split"
      data-pane={single ? (detail ? "detail" : "list") : "both"}
      style={{
        gridTemplateColumns: single
          ? "minmax(0,1fr)"
          : left + "px 10px minmax(0,1fr)",
      }}
    >
      <div
        className="pult-list"
        ref={scroller}
        hidden={single && detail}
        onScroll={(e) => {
          if (e.currentTarget.clientWidth)
            onListScroll?.(e.currentTarget.scrollTop);
        }}
      >
        {list}
      </div>
      {!single && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t("pult.resize")}
          aria-valuenow={left}
          aria-valuemin={min}
          aria-valuemax={max}
          tabIndex={0}
          className="pult-resize"
          onDoubleClick={() => resize(initial)}
          onPointerDown={(e) => {
            if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              setRatio(
                clamp(
                  e.clientX - ref.current!.getBoundingClientRect().left - 5,
                ) / width,
              );
          }}
          onLostPointerCapture={() => writePreference(pref, String(ratio))}
          onKeyDown={(e) => {
            if (e.key === "Enter") resize(initial);
            else if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              resize(clamp(left + (e.key === "ArrowLeft" ? -16 : 16)) / width);
            else return;
            e.preventDefault();
          }}
        />
      )}
      <div className="pult-detail" hidden={single && !detail}>
        {single && (
          <button
            className="pult-back btn-physical"
            type="button"
            onClick={onBack}
          >
            ← {t("pult.backList")}
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
