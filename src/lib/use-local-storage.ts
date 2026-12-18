"use client";

import { useSyncExternalStore } from "react";

const STORAGE_EVENT = "app:local-storage";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
}

/**
 * Read a localStorage string without a mount effect.
 *
 * The server snapshot is the fallback, so SSR and hydration agree; the client
 * snapshot picks up the stored value on the first post-hydration render.
 * Writes must go through `writeStoredString` so same-tab subscribers update.
 */
export function useStoredString(key: string, fallback = ""): string {
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback
  );
}

export function writeStoredString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode / quota: the current session still works without storage.
  }
  window.dispatchEvent(new Event(STORAGE_EVENT));
}
