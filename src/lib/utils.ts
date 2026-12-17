import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge must know ThinkPhil's own font sizes (tailwind.config.ts),
// or it reads "text-h4" as a colour and drops it next to "text-ink".
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["meta", "ui", "lead", "read", "h4", "h3", "h2", "h1", "hero", "hand"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
