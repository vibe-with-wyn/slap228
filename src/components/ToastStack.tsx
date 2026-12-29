"use client";

import { useSlapStore } from "@/store/useSlapStore";
import { GuidanceIcon } from "./GuidanceIcon";

export function ToastStack() {
  const toasts = useSlapStore((s) => s.toasts);
  const dismissToast = useSlapStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-[68px] left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 w-[min(340px,calc(100vw-2rem))] pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="anim-pop-up pointer-events-auto spray-dock flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-[10px] w-full"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-pink-vivid" />
            <div className="min-w-0">
              <p className="text-[13px] font-medium leading-snug text-wall">
                {toast.title}
              </p>
              {toast.detail ? (
                <p className="mt-0.5 text-[11px] leading-snug text-ash-dark">
                  {toast.detail}
                </p>
              ) : null}
              {toast.action ? (
                <button
                  type="button"
                  onClick={() => {
                    const fn = toast.action?.onClick;
                    dismissToast(toast.id);
                    fn?.();
                  }}
                  className="press-btn mt-2 inline-flex h-7 items-center rounded-[7px] bg-pink-228 px-2.5 text-[11px] font-semibold text-white hover:bg-pink-vivid"
                >
                  {toast.action.label}
                </button>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss"
            className="mt-0.5 shrink-0 text-ash-dark hover:text-wall p-0.5 press-btn"
          >
            <GuidanceIcon name="remove-x-cross" size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
