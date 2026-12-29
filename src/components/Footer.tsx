"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { runViewTransition } from "@/lib/viewTransition";
import {
  applyAppUpdateAndReload,
  checkForAppUpdateNow,
  isIosDevice,
  useInstallPrompt,
} from "@/lib/pwaClient";
import { useSlapStore } from "@/store/useSlapStore";
import { GuidanceIcon } from "./GuidanceIcon";

export function Footer() {
  const router = useRouter();
  const pushToast = useSlapStore((s) => s.pushToast);
  const { canPromptNatively, isInstalled, triggerInstall } = useInstallPrompt();
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleInstallApp = async () => {
    const outcome = await triggerInstall();
    if (outcome === "accepted") {
      pushToast("Installed on your rig", "Launch Slap228 straight from your home screen.");
    } else if (outcome === "unavailable") {
      pushToast(
        isIosDevice() ? "Install on iOS" : "Install from browser bar",
        isIosDevice()
          ? "Tap Share in Safari, then choose Add to Home Screen."
          : "Use your browser menu or address-bar Install icon to add Slap228."
      );
    }
  };

  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const { hasUpdate } = await checkForAppUpdateNow();
      if (hasUpdate) {
        pushToast(
          "Fresh cut found",
          "New Slap228 build is ready. Refresh to clear old cache and load it.",
          {
            duration: 60000,
            action: {
              label: "Refresh now",
              onClick: () => {
                void applyAppUpdateAndReload();
              },
            },
          }
        );
      } else {
        pushToast(
          "Already on the latest cut",
          "Still want a clean slate? Flush cached assets without touching your saved slaps.",
          {
            duration: 9000,
            action: {
              label: "Flush cache & reload",
              onClick: () => {
                void applyAppUpdateAndReload();
              },
            },
          }
        );
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    runViewTransition(() => router.push(href));
  };

  return (
    <footer className="mt-16 border-t border-hairline bg-brick">
      <div className="mx-auto max-w-[1480px] px-5 sm:px-8 py-12">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand & About */}
          <div className="lg:col-span-2 max-w-md space-y-3">
            <Link
              href="/"
              onClick={(e) => handleNav(e, "/")}
              aria-label="Slap228 home"
              className="group inline-block"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/slap228-sticker.webp"
                alt="Slap228"
                width={520}
                height={403}
                loading="lazy"
                decoding="async"
                className="h-14 w-auto select-none object-contain drop-shadow-[0_4px_10px_rgba(9,8,9,0.16)] transition-transform duration-150 group-hover:-rotate-2 group-hover:scale-105"
              />
            </Link>
            <p className="text-[13px] leading-relaxed text-ash">
              Made for people who still press their own 228 slaps instead of
              begging a prompt box to fake a handstyle. Everything runs straight
              on your machine, exports clean, and skips the mandatory login wall
              everybody else loves.
            </p>
          </div>

          {/* Navigation */}
          <div className="space-y-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-spray">
              Tools
            </h2>
            <ul className="space-y-2 text-[13px] text-ash">
              <li>
                <Link
                  href="/"
                  onClick={(e) => handleNav(e, "/")}
                  className="hover:text-pink-228 transition-colors duration-150"
                >
                  Slap Styles
                </Link>
              </li>
              <li>
                <Link
                  href="/studio/blank"
                  onClick={(e) => handleNav(e, "/studio/blank")}
                  className="hover:text-pink-228 transition-colors duration-150"
                >
                  Blank Canvas
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/sheet"
                  onClick={(e) => handleNav(e, "/tools/sheet")}
                  className="hover:text-pink-228 transition-colors duration-150"
                >
                  Slap Sheet
                </Link>
              </li>
              {!isInstalled ? (
                <li>
                  <button
                    type="button"
                    onClick={() => void handleInstallApp()}
                    className="inline-flex items-center gap-1.5 text-left hover:text-pink-228 transition-colors duration-150 cursor-pointer"
                  >
                    <GuidanceIcon name="down-arrow" size={12} />
                    <span>
                      {canPromptNatively ? "Install App" : "Install PWA"}
                    </span>
                  </button>
                </li>
              ) : null}
              <li>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={() => void handleCheckUpdate()}
                  className="inline-flex items-center gap-1.5 text-left hover:text-pink-228 transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                >
                  <GuidanceIcon name="recycling" size={12} />
                  <span>
                    {checkingUpdate ? "Checking build..." : "Check for updates"}
                  </span>
                </button>
              </li>
            </ul>
          </div>

          {/* Formats & Credits */}
          <div className="space-y-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-spray">
              Credits
            </h2>
            <ul className="space-y-2 text-[13px] text-ash">
              <li>
                <a
                  href="https://www.streamlinehq.com/icons/guidance"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-pink-228 transition-colors duration-150"
                >
                  <span>Streamline Guidance (CC BY 4.0)</span>
                  <GuidanceIcon name="up-right-arrow" size={12} />
                </a>
              </li>
              <li>Typeface: Dirtyline 36daysoftype 2022</li>
              <li>Formats: 300 DPI PNG, 512px WebP, SVG, PDF</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-hairline pt-6 text-[12px] text-ash sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/slap228-nav-kid.webp"
              alt="Slap228 Beanie Kid"
              width={223}
              height={240}
              loading="lazy"
              decoding="async"
              className="h-7 w-auto shrink-0 select-none object-contain -rotate-3 drop-shadow-[0_2px_4px_rgba(9,8,9,0.18)] transition-transform duration-150 hover:-rotate-8 hover:scale-110"
            />
            <p>© 2026 Slap228. Stay up. Buff squad hates this.</p>
          </div>
          <p className="font-mono text-[11px]">
            No AI touches your slaps and everything runs right on your rig.
          </p>
        </div>
      </div>
    </footer>
  );
}
