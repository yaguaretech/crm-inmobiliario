import type { ReactNode } from "react";

/** Remounts on every route change (not on query-string changes), so each screen arrives once. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="anim-page">{children}</div>;
}
