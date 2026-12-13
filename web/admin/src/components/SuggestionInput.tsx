import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type RefObject,
} from "react";

type Props = Omit<ComponentPropsWithoutRef<"input">, "value" | "onChange"> & {
  value: string;
  suggestions: string[];
  onValue: (value: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
};

export function SuggestionInput({
  value,
  suggestions,
  onValue,
  inputRef,
  type = "text",
  ...props
}: Props) {
  const local = useRef<HTMLInputElement>(null);
  const input = inputRef ?? local;
  const popup = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const [index, highlight] = useState(-1);
  const query = value.trim().toLocaleLowerCase();
  const matches =
    !expanded || !query || suggestions.includes(value)
      ? suggestions
      : suggestions.filter((s) => s.toLocaleLowerCase().includes(query));
  const visible = expanded && matches.length > 0;
  const active = expanded && matches[index] !== undefined ? index : -1;
  function dismiss() {
    setExpanded(false);
    highlight(-1);
  }
  function choose(label: string) {
    dismiss();
    onValue(label);
  }

  useLayoutEffect(() => {
    const field = input.current,
      menu = popup.current;
    if (!field || !menu || !visible) return;
    // Use the top layer so panel overflow cannot clip the list.
    const position = () => {
      const rect = field.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const up = below < 220 && above > below;
      Object.assign(menu.style, {
        left: rect.left + "px",
        width: rect.width + "px",
        maxHeight: Math.max(0, Math.min(256, up ? above : below)) + "px",
        top: up ? "auto" : rect.bottom + 4 + "px",
        bottom: up ? window.innerHeight - rect.top + 4 + "px" : "auto",
      });
    };
    position();
    menu.showPopover?.();
    const observer = new ResizeObserver(position);
    observer.observe(field);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      menu.hidePopover?.();
    };
  }, [visible, input]);

  useLayoutEffect(() => {
    if (active >= 0)
      popup.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <>
      <input
        {...props}
        type={type}
        ref={input}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-activedescendant={active >= 0 ? listId + "-" + active : undefined}
        autoComplete="off"
        onFocus={() => setExpanded(true)}
        onClick={() => setExpanded(true)}
        onBlur={dismiss}
        onChange={(e) => {
          highlight(-1);
          setExpanded(true);
          onValue(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && visible) {
            e.preventDefault();
            e.stopPropagation();
            dismiss();
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            choose(matches[active]);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const count = matches.length;
            if (!count) return;
            setExpanded(true);
            highlight(
              e.key === "ArrowDown"
                ? (active + 1) % count
                : active <= 0
                  ? count - 1
                  : active - 1,
            );
          }
        }}
      />
      {visible && (
        <div
          popover="manual"
          ref={popup}
          className="pult-suggestions"
          role="listbox"
          id={listId}
          onMouseDown={(e) => e.preventDefault()}
        >
          {matches.map((label, i) => (
            <div
              key={label}
              id={listId + "-" + i}
              role="option"
              aria-selected={i === active}
              onClick={() => choose(label)}
            >
              {label}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
