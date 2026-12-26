"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SavedSlap, StickerConfig } from "@/presets/types";

export interface ToastItem {
  id: string;
  title: string;
  detail?: string;
}

export interface PendingCanvasUpload {
  label: string;
  src: string;
}

interface SlapStoreState {
  /** Shared live specimen word typed on the homepage */
  previewText: string;
  setPreviewText: (text: string) => void;

  /** Local Slap Tray persisted in browser storage (zero account needed) */
  tray: SavedSlap[];
  addToTray: (slap: SavedSlap) => void;
  removeFromTray: (id: string) => void;
  clearTray: () => void;

  /** Transient upload handoff from Styles page into Blank Canvas Studio */
  pendingUpload: PendingCanvasUpload | null;
  setPendingUpload: (item: PendingCanvasUpload | null) => void;

  /** Transient toast stack (not persisted) */
  toasts: ToastItem[];
  pushToast: (title: string, detail?: string) => void;
  dismissToast: (id: string) => void;
}

export const useSlapStore = create<SlapStoreState>()(
  persist(
    (set, get) => ({
      previewText: "ALL CITY",
      setPreviewText: (text) => set({ previewText: text }),

      tray: [],
      addToTray: (slap) =>
        set((state) => ({
          tray: [slap, ...state.tray].slice(0, 16),
        })),
      removeFromTray: (id) =>
        set((state) => ({
          tray: state.tray.filter((item) => item.id !== id),
        })),
      clearTray: () => set({ tray: [] }),

      pendingUpload: null,
      setPendingUpload: (item) => set({ pendingUpload: item }),

      toasts: [],
      pushToast: (title, detail) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        set((state) => ({
          toasts: [...state.toasts.slice(-2), { id, title, detail }],
        }));
        setTimeout(() => {
          get().dismissToast(id);
        }, 3200);
      },
      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),
    }),
    {
      name: "slap228-local-v1",
      partialize: (state) => ({
        previewText: state.previewText,
        tray: state.tray,
      }),
    }
  )
);

/**
 * Encodes a StickerConfig into a compact URL-safe string for zero-backend remix links.
 */
export function encodeConfigToParam(config: StickerConfig): string {
  try {
    const json = JSON.stringify(config);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  } catch {
    return "";
  }
}

export function decodeConfigFromParam(
  param: string | null
): Partial<StickerConfig> | null {
  if (!param) return null;
  try {
    const padded = param
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(param.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
