import { Button } from "./Button";
import { useLocale } from "../app/locale";

export function JournalNav({
  entries,
  current,
  select,
  busy,
}: {
  entries: { id: string }[];
  current: string;
  select: (id: string) => void;
  busy: boolean;
}) {
  const { t } = useLocale();
  const index = entries.findIndex((entry) => entry.id === current);
  return (
    <div className="journal-nav">
      {[-1, 1].map((offset) => {
        const entry = entries[index + offset],
          label = t(offset === -1 ? "pult.previous" : "pult.next");
        return (
          <Button
            key={offset}
            type="button"
            aria-label={label}
            title={label}
            disabled={busy || index < 0 || !entry}
            onClick={() => select(entry.id)}
          >
            {offset === -1 ? "↑" : "↓"}
          </Button>
        );
      })}
    </div>
  );
}
