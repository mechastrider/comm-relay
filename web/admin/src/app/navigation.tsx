import {
  createContext,
  useContext,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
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
  lists: Map<string, {selection?: string; query?: string; top?: number}>;
}
const Context = createContext<Navigation | null>(null);
export function NavigationProvider({ children }: { children: ReactNode }) {
  const [contractDraft, setContractDraft] = useState<ContractDraft>({
    title: "",
    objective: "",
    rewardID: "",
    points: "30",
  });
  const [period, setPeriod] = useState<Period>("session");
  const [lists] = useState<Navigation["lists"]>(() => new Map());
  return (
    <Context.Provider
      value={{
        contractDraft,
        setContractDraft,
        period,
        setPeriod,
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
