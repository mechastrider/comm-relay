import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useLocale } from "../app/locale";

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

type Notice = { message: string; updated: number };
export function Toasts({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Notice[]>([]);
  const show = useCallback(
    (message: string) =>
      setItems((list) =>
        [
          ...list.filter((item) => item.message !== message),
          { message, updated: Date.now() },
        ].slice(-3),
      ),
    [],
  );
  const close = useCallback(
    (message: string) =>
      setItems((list) => list.filter((item) => item.message !== message)),
    [],
  );
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pult-toasts" aria-live="polite">
        {items.map((item) => (
          <Toast key={item.message} {...item} close={close} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
function Toast({
  message,
  updated,
  close,
}: Notice & { close: (message: string) => void }) {
  const { t } = useLocale();
  const [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false);
  useEffect(() => {
    if (hover || focus) return;
    const timer = setTimeout(() => close(message), 4000);
    return () => clearTimeout(timer);
  }, [message, updated, hover, focus, close]);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
    >
      {message}
      <button
        type="button"
        aria-label={t("ai.close")}
        onClick={() => close(message)}
      >
        ×
      </button>
    </div>
  );
}
