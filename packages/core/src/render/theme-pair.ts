import type { ThemeId, ThemeTokens } from "../contracts/index.js";

/** The theme used for `prefers-color-scheme: dark` when none is passed: paper (when light) pairs with ink, other light themes with dark, dark themes have none. */
export function darkPairOf(theme: ThemeTokens): ThemeId | undefined {
  if (theme.id === "paper" && theme.colorScheme === "light") return "ink";
  return theme.colorScheme === "light" ? "dark" : undefined;
}
