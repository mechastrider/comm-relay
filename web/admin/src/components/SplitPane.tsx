import { useNavigation } from "../app/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { readPreference, useLocale, writePreference } from "../app/locale";

export function SplitPane({
  name,
  list,
  children,
  detail,
  onBack,
  onListScroll,
  initial = name === "settings" ? 0.3 : 0.34,
  scrollTop,
  ready = true,
}: {
  name: string;
  list: ReactNode;
  children: ReactNode;
  detail: boolean;
  onBack: () => void;
  initial?: number;
  scrollTop?: number;
  ready?: boolean;
  onListScroll?: (top: number) => void;
}) {
  const { t } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const { left, divider } = useDivider(name, width, initial, 224, 406);
  const single = width < 660;
  useLayoutEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const scroller = useRef<HTMLDivElement>(null);
  const { lists } = useNavigation();
  const memoryKey = "split." + name;
  const listHidden = single && detail;
  useLayoutEffect(() => {
    if (!listHidden && ready)
      scroller.current!.scrollTop = scrollTop ?? lists.get(memoryKey)?.top ?? 0;
  }, [listHidden, scrollTop, ready, lists, memoryKey]);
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
          if (!ready || !e.currentTarget.clientWidth) return;
          const top = e.currentTarget.scrollTop;
          if (onListScroll) onListScroll(top);
          else lists.set(memoryKey, { top });
        }}
      >
        {list}
      </div>
      {!single && divider}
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

function useDivider(
  name: string,
  width: number,
  initial: number,
  min: number,
  right: number,
) {
  const { t } = useLocale();
  const drag = useRef(0);
  const pref = "commRelay.split." + name;
  const [ratio, setRatio] = useState(() => {
    const saved = Number(readPreference(pref, ""));
    return saved > 0 && saved < 1 ? saved : initial;
  });

  const max = Math.max(min, width - right);
  const clamp = (x: number) => Math.min(max, Math.max(min, Math.round(x)));
  const left = clamp(width * ratio);

  function resize(value: number) {
    setRatio(value);
    writePreference(pref, String(value));
  }
  return {
    left,
    divider: (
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
          drag.current = left - e.clientX;
          if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            setRatio(clamp(e.clientX + drag.current) / width);
        }}
        onLostPointerCapture={() => writePreference(pref, String(ratio))}
        onKeyDown={(e) => {
          if (e.altKey) return;
          if (e.key === "Enter") resize(initial);
          else if (e.key === "ArrowLeft" || e.key === "ArrowRight")
            resize(clamp(left + (e.key === "ArrowLeft" ? -16 : 16)) / width);
          else return;
          e.preventDefault();
        }}
      />
    ),
  };
}

// Studio and the viewer table have their own compact layouts. Measure only
// the two adjacent columns so a third rail never counts towards the ratio.
export function PaneDivider({
  name,
  initial,
  min,
  right,
}: {
  name: string;
  initial: number;
  min: number;
  right: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const { left, divider } = useDivider(name, width, initial, min, right);
  useLayoutEffect(() => {
    const el = ref.current!;
    const a = el.previousElementSibling!,
      b = el.nextElementSibling!;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth)
        setWidth(
          Math.round(
            el.parentElement!.clientWidth -
              (a.getBoundingClientRect().left -
                el.parentElement!.getBoundingClientRect().left -
                el.parentElement!.clientLeft) -
              el.offsetWidth,
          ),
        );
    });
    observer.observe(el.parentElement!);
    observer.observe(a);
    observer.observe(b);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const parent = ref.current!.parentElement!;
    if (width)
      parent.style.setProperty(
        "--pult-right",
        Math.max(0, width - left) + "px",
      );
    return () => {
      parent.style.removeProperty("--pult-right");
    };
  }, [width, left]);
  return (
    <div ref={ref} className="pult-divider">
      {divider}
    </div>
  );
}
