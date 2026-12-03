import type { ReactNode } from "react";
import { Icon } from "../../components/Icon";

export function EntryAlert({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--error)]/40 bg-[var(--error-container)] px-3 py-2 text-[14px] leading-[21px] text-[var(--on-error-container)]">
      <Icon name="error" className="mt-0.5 text-[18px]" />
      <p role="alert" className="player-entry__text">
        {children}
      </p>
    </div>
  );
}
