import { ViewTransition, type ReactNode } from "react";

// Soft enter / exit between screens (styles: .page-enter / .page-exit in globals.css). Used as the
// default export of the route templates: a template remounts when its child segment changes, which is
// what fires the enter and exit animations. Browsers without View Transitions simply skip the animation.
export default function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      {children}
    </ViewTransition>
  );
}
