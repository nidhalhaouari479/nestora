"use client";

import { useState } from "react";

// Détail du logement: "À proximité · Équipements · Conditions" jump chips.
export function PdSectionNav({ label, sections }: { label: string; sections: [string, string][] }) {
  const [active, setActive] = useState(sections[0]?.[0]);
  return (
    <nav className="dc-pd-nav" aria-label={label}>
      {sections.map(([id, text]) => (
        <a key={id} href={`#pd-${id}`} aria-current={id === active ? "true" : undefined}
          onClick={(event) => {
            event.preventDefault();
            setActive(id);
            const section = document.getElementById(`pd-${id}`);
            if (section instanceof HTMLDetailsElement) section.open = true;
            section?.scrollIntoView({ block: "start" });
          }}>
          {text}
        </a>
      ))}
    </nav>
  );
}
