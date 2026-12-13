import { useEffect, useRef } from "react";
import { durationEditor } from "../../../shared/stream-time.js";
import { useLocale } from "../app/locale";

export function TimerDuration({
  initial,
  onChange,
}: {
  initial: number;
  onChange: (minutes: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const { t } = useLocale();
  useEffect(() => {
    const editor = durationEditor(t, initial, null, onChange);
    host.current?.append(editor.root);
    return editor.destroy;
  }, [initial, onChange, t]);
  return <div ref={host} />;
}
