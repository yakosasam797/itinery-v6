import { createContext, useContext } from "react";
import type { ReactNode } from "react";

/** Level for section headings (h2–h6) in the current surface. */
export type HeadingLevel = 2 | 3 | 4 | 5 | 6;

const HeadingLevelContext = createContext<HeadingLevel | null>(null);

export interface HeadingLevelProviderProps {
  /** Level that section headings inside should use, e.g. 3 inside a dialog whose title is an h2. */
  level: HeadingLevel;
  children: ReactNode;
}

/**
 * Sets the heading level for section-level components (FormSection, …) rendered inside.
 * Modal and Sheet provide 3 because their title is the h2. Rarely needed in product code.
 */
export function HeadingLevelProvider({ level, children }: HeadingLevelProviderProps) {
  return <HeadingLevelContext.Provider value={level}>{children}</HeadingLevelContext.Provider>;
}

/** The section heading level for this surface: the nearest provider, else `fallback` (2). */
export function useHeadingLevel(fallback: HeadingLevel = 2): HeadingLevel {
  return useContext(HeadingLevelContext) ?? fallback;
}
