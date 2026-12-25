import type { Settings } from "../model";

const KEY = "theme";

/** Light or dark, and how much moves, as the person has chosen. */
export function paint({ theme, motion }: Pick<Settings, "theme" | "motion">): void {
  const root = document.documentElement;
  root.style.colorScheme = theme === "auto" ? "" : theme;
  root.dataset["motion"] = motion;
  try {
    localStorage.setItem(KEY, root.style.colorScheme);
  } catch {
    // Without storage the next visit begins with the colours of the system.
  }
}

/** The settings arrive after the first picture: a dark room must not see a white flash. */
export function paintAgain(): void {
  try {
    document.documentElement.style.colorScheme = localStorage.getItem(KEY) ?? "";
  } catch {
    // Nothing was kept.
  }
}
