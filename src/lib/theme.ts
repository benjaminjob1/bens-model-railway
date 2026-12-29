"use client";

import { useSyncExternalStore } from "react";
import { usePreference } from "./preferences";
import { THEME_KEY } from "./theme-script";

export { THEME_KEY };

const query = (media: string) => {
  const subscribe = (changed: () => void) => {
    const m = window.matchMedia(media);
    m.addEventListener("change", changed);
    return () => m.removeEventListener("change", changed);
  };
  return () => useSyncExternalStore(subscribe, () => window.matchMedia(media).matches, () => false);
};

const usePrefersDark = query("(prefers-color-scheme: dark)");
export const usePrefersLessMotion = query("(prefers-reduced-motion: reduce)");

/** Day or night: the visitor's own choice first, then their device's setting. */
export function useNight() {
  const chosen = usePreference(THEME_KEY), dark = usePrefersDark();
  return chosen ? chosen === "night" : dark;
}
