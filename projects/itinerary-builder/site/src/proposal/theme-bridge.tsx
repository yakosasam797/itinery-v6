import { createContext, useContext } from "react";
export type ThemeMode = "light" | "dark" | "system";
export const ThemeModeContext = createContext<{ mode: ThemeMode; onModeChange: (mode: ThemeMode) => void }>({ mode: "system", onModeChange: () => undefined });
export const useThemeMode = () => useContext(ThemeModeContext);
export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}
