"use client";

import { AnimatePresence, motion } from "motion/react";
import { useSlapStore } from "@/store/useSlapStore";
import { GuidanceIcon } from "./GuidanceIcon";

export function ToastStack() {
  const toasts = useSlapStore((s) => s.toasts);
  const dismissToast = useSlapStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      className="fixed top-18 right-5 z-50 flex flex-col gap-2 w-[280px] max-w-[calc(100vw-2.5rem)] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto spray-dock flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[10px]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-2 w-2 shrink-0 rounded-full bg-pink-vivid" />
              <div className="min-w-0">
                <p className="text-[13px] font-medium leading-tight text-wall truncate">
                  {toast.title}
                </p>
                {toast.detail ? (
                  <p className="mt-0.5 text-[11px] text-ash-dark truncate">
                    {toast.detail}
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss"
              className="text-ash-dark hover:text-wall p-0.5 press-btn"
            >
              <GuidanceIcon name="remove-x-cross" size={13} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
