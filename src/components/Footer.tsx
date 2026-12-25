"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { runViewTransition } from "@/lib/viewTransition";
import { GuidanceIcon } from "./GuidanceIcon";

export function Footer() {
  const router = useRouter();

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    runViewTransition(() => router.push(href));
  };

  return (
    <footer className="mt-16 border-t border-hairline bg-titanium">
      <div className="mx-auto max-w-[1480px] px-5 sm:px-8 py-12">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand & About */}
          <div className="lg:col-span-2 max-w-md space-y-3">
            <Link
              href="/"
              onClick={(e) => handleNav(e, "/")}
              className="inline-flex items-baseline gap-1 font-display text-[26px] leading-none tracking-[-0.02em] text-alloy"
            >
              <span>slap</span>
              <span className="text-cobalt">228</span>
            </Link>
            <p className="text-[13px] leading-relaxed text-pewter">
              Free browser sticker studio for street, hip-hop, gothic, Y2K, and
              handwritten typography. Every render and export runs locally on
              your device with zero sign-up.
            </p>
          </div>

          {/* Navigation */}
          <div className="space-y-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-alloy">
              Tools
            </h2>
            <ul className="space-y-2 text-[13px] text-pewter">
              <li>
                <Link
                  href="/"
                  onClick={(e) => handleNav(e, "/")}
                  className="hover:text-alloy transition-colors duration-150"
                >
                  Typography Styles
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/diecut"
                  onClick={(e) => handleNav(e, "/tools/diecut")}
                  className="hover:text-alloy transition-colors duration-150"
                >
                  Die-Cut Upload
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/sheet"
                  onClick={(e) => handleNav(e, "/tools/sheet")}
                  className="hover:text-alloy transition-colors duration-150"
                >
                  Print Sheet Packager
                </Link>
              </li>
            </ul>
          </div>

          {/* Formats & Credits */}
          <div className="space-y-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-alloy">
              Credits
            </h2>
            <ul className="space-y-2 text-[13px] text-pewter">
              <li>
                <a
                  href="https://www.streamlinehq.com/icons/guidance"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-alloy transition-colors duration-150"
                >
                  <span>Streamline Guidance (CC BY 4.0)</span>
                  <GuidanceIcon name="up-right-arrow" size={12} />
                </a>
              </li>
              <li>UI Display: Dirtyline 36daysoftype 2022</li>
              <li>Exports: 300 DPI PNG, 512px WebP, SVG, PDF</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-hairline pt-6 text-[12px] text-pewter sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Slap228. Built for print and digital slaps.</p>
          <p className="font-mono text-[11px]">
            Client-side only / Local browser tray
          </p>
        </div>
      </div>
    </footer>
  );
}
