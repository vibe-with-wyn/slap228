"use client";

import { useEffect } from "react";
import { GuidanceIcon } from "./GuidanceIcon";

const STORAGE_KEY = "color-scheme";

type Scheme = "light" | "dark";

function getSystemScheme(): Scheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getStoredScheme(): Scheme | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "dark" || val === "light" ? val : null;
  } catch {
    return null;
  }
}

function setMetaScheme(content: "light dark" | Scheme) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (meta) {
    meta.content = content;
  }
}

/**
 * Two-state color-scheme preference toggle:
 * - Defaults to the user's OS preference (<meta content="light dark">).
 * - Toggling switches to the opposite of the currently rendered scheme and
 *   only stores an override when diverging from the system setting.
 * - Toggling back to match the system setting clears storage so the site
 *   resumes following OS preference automatically.
 */
export function ThemeToggle() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY && e.key !== null) return;
      const next =
        e.newValue === "dark" || e.newValue === "light"
          ? e.newValue
          : "light dark";
      setMetaScheme(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleToggle = () => {
    const system = getSystemScheme();
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="color-scheme"]'
    );
    const metaVal = meta?.content;
    const current: Scheme =
      metaVal === "dark" || metaVal === "light"
        ? metaVal
        : (getStoredScheme() ?? system);

    const target: Scheme = current === "dark" ? "light" : "dark";

    if (target === system) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors in restricted contexts
      }
      setMetaScheme("light dark");
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {
        // Still apply theme in memory if persistence is blocked
      }
      setMetaScheme(target);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title="Flip light / dark wall"
      className="press-btn flex h-8 w-8 items-center justify-center rounded-[8px] text-ash hover:bg-mortar hover:text-spray transition-colors duration-150"
    >
      <span className="theme-when-light items-center justify-center">
        <GuidanceIcon name="moon" size={16} />
        <span className="sr-only">Switch to dark mode</span>
      </span>
      <span className="theme-when-dark items-center justify-center">
        <GuidanceIcon name="sun" size={16} />
        <span className="sr-only">Switch to light mode</span>
      </span>
    </button>
  );
}
