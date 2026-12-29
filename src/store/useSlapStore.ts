"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  ClipShapeType,
  InkEffectType,
  SavedSlap,
  StickerConfig,
} from "@/presets/types";
import { indexedDbStateStorage } from "@/lib/indexedDbStorage";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  title: string;
  detail?: string;
  action?: ToastAction;
}

export interface PendingCanvasUpload {
  label: string;
  src: string;
  originalSrc?: string;
  clipShape?: ClipShapeType;
  inkEffect?: InkEffectType;
  borderWidth?: number;
  borderColor?: string;
  shadow?: boolean;
}

export interface StoredUploadItem {
  id: string;
  label: string;
  src: string;
}

interface SlapStoreState {
  /** Shared live specimen word typed on the homepage */
  previewText: string;
  setPreviewText: (text: string) => void;

  /** Local Slap Tray persisted in IndexedDB (zero account needed, 100+ MB headroom) */
  tray: SavedSlap[];
  addToTray: (slap: SavedSlap) => void;
  removeFromTray: (id: string) => void;
  clearTray: () => void;

  /** User-uploaded custom PNG/WebP/SVG stickers persisted locally in IndexedDB */
  uploads: StoredUploadItem[];
  addUpload: (item: StoredUploadItem) => void;
  removeUpload: (id: string) => void;

  /** Auto-saved editable canvas drafts persisted locally in IndexedDB (keyed by preset slug) */
  drafts: Record<string, StickerConfig>;
  saveDraft: (slug: string, config: StickerConfig) => void;
  clearDraft: (slug: string) => void;
  hydrated: boolean;
  setHydrated: (v: boolean) => void;

  /** Transient upload handoff from Styles page into Blank Canvas Studio */
  pendingUpload: PendingCanvasUpload | null;
  setPendingUpload: (item: PendingCanvasUpload | null) => void;

  /** Transient toast stack (not persisted) */
  toasts: ToastItem[];
  pushToast: (
    title: string,
    detail?: string,
    opts?: { duration?: number; action?: ToastAction }
  ) => void;
  dismissToast: (id: string) => void;
}

export const useSlapStore = create<SlapStoreState>()(
  persist(
    (set, get) => ({
      previewText: "",
      setPreviewText: (text) => set({ previewText: text }),

      tray: [],
      addToTray: (slap) =>
        set((state) => ({
          tray: [slap, ...state.tray].slice(0, 48),
        })),
      removeFromTray: (id) =>
        set((state) => ({
          tray: state.tray.filter((item) => item.id !== id),
        })),
      clearTray: () => set({ tray: [] }),

      uploads: [],
      addUpload: (item) =>
        set((state) => ({
          uploads: [
            item,
            ...state.uploads.filter((u) => u.id !== item.id),
          ].slice(0, 36),
        })),
      removeUpload: (id) =>
        set((state) => ({
          uploads: state.uploads.filter((u) => u.id !== id),
        })),

      drafts: {},
      saveDraft: (slug, config) =>
        set((state) => {
          const next = { ...state.drafts, [slug]: config };
          const keys = Object.keys(next);
          if (keys.length > 12) {
            delete next[keys[0]];
          }
          return { drafts: next };
        }),
      clearDraft: (slug) =>
        set((state) => {
          if (!(slug in state.drafts)) return state;
          const next = { ...state.drafts };
          delete next[slug];
          return { drafts: next };
        }),
      hydrated: false,
      setHydrated: (v) => set({ hydrated: v }),

      pendingUpload: null,
      setPendingUpload: (item) => set({ pendingUpload: item }),

      toasts: [],
      pushToast: (title, detail, opts) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const duration = opts?.duration ?? 3200;
        set((state) => ({
          toasts: [
            ...state.toasts.filter((t) => t.title !== title).slice(-2),
            { id, title, detail, action: opts?.action },
          ],
        }));
        setTimeout(() => {
          get().dismissToast(id);
        }, duration);
      },
      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),
    }),
    {
      name: "slap228-local-v1",
      storage: createJSONStorage(() => indexedDbStateStorage),
      partialize: (state) => ({
        tray: state.tray,
        uploads: state.uploads,
        drafts: state.drafts,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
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
