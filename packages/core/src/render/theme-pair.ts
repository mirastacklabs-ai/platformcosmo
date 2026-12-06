import type { ThemeId, ThemeTokens } from "../contracts/index.js";

/** The theme used for `prefers-color-scheme: dark` when none is passed: paper pairs with ink, other light themes with dark. */
export function darkPairOf(theme: ThemeTokens): ThemeId | undefined {
  if (theme.id === "paper") return "ink";
  return theme.colorScheme === "light" ? "dark" : undefined;
}
