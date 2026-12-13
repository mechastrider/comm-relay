import {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useReportSaveStatus } from "./save-status";
export type Period = "session" | "day" | "all";
interface ContractDraft {
  title: string;
  objective: string;
  rewardID: string;
  points: string;
}
interface Navigation {
  contractDraft: ContractDraft;
  setContractDraft: Dispatch<SetStateAction<ContractDraft>>;
  period: Period;
  setPeriod: Dispatch<SetStateAction<Period>>;
  views: Map<string, unknown>;
  lists: Map<string, { selection?: string; query?: string; top?: number }>;
}
const Context = createContext<Navigation | null>(null);
export function NavigationProvider({ children }: { children: ReactNode }) {
  const [contractDraft, setContractDraft] = useState<ContractDraft>({
    title: "",
    objective: "",
    rewardID: "",
    points: "30",
  });
  // A task stays in memory across routes, including when its form unmounts.
  const pending = !!(
    contractDraft.title ||
    contractDraft.objective ||
    contractDraft.rewardID ||
    contractDraft.points !== "30"
  );
  useReportSaveStatus(pending);
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  const [period, setPeriod] = useState<Period>("session");
  const [views] = useState(() => new Map<string, unknown>());
  const [lists] = useState<Navigation["lists"]>(() => new Map());
  return (
    <Context.Provider
      value={{
        contractDraft,
        setContractDraft,
        period,
        setPeriod,
        views,
        lists,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useNavigation() {
  const context = useContext(Context);
  if (!context) throw new Error("NavigationProvider is missing");
  return context;
}

// Remember navigation context only until the shell is closed. Never store drafts here.
export function useViewState<T>(key: string, initial: T) {
  const context = useContext(Context);
  const [value, setValue] = useState<T>(() =>
    context?.views.has(key) ? (context.views.get(key) as T) : initial,
  );
  const views = context?.views;
  const update = useCallback(
    (next: T) => {
      views?.set(key, next);
      setValue(next);
    },
    [views, key],
  );
  return [value, update] as const;
}
