import type { ReactNode } from "react";
import { AppShell } from "./AppShell";
import { Wordmark } from "./BrandMark";

// Full-screen state (offline, error, page not found): wordmark, round icon, title, text and actions.
export function StatusScreen({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <AppShell>
      <main className="status-screen">
        <Wordmark className="status-brand" />
        <div className="status-body">
          <span className="status-icon" aria-hidden="true">{icon}</span>
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
        <div className="status-actions">{children}</div>
      </main>
    </AppShell>
  );
}
