"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSlapStore } from "@/store/useSlapStore";
import { runViewTransition } from "@/lib/viewTransition";
import { GuidanceIcon, type GuidanceIconName } from "./GuidanceIcon";
import { ThemeToggle } from "./ThemeToggle";

const NAV_LINKS: { href: string; label: string; icon: GuidanceIconName }[] = [
  { href: "/", label: "Styles", icon: "gallery" },
  { href: "/studio/blank", label: "Canvas", icon: "pen" },
  { href: "/tools/diecut", label: "Die-Cut", icon: "image" },
  { href: "/tools/sheet", label: "Sheet", icon: "printer" },
];

export function Navbar() {
  const pathname = usePathname();
  const cleanPath =
    pathname && pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const router = useRouter();
  const trayCount = useSlapStore((s) => s.tray.length);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || cleanPath === href) {
      return;
    }
    e.preventDefault();
    runViewTransition(() => {
      router.push(href);
    });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-wall/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1480px] items-center justify-between px-5 sm:px-8">
        {/* Die-Cut Sticker Character Home Mark */}
        <Link
          href="/"
          onClick={(e) => handleNav(e, "/")}
          aria-label="Slap228 home"
          title="Slap228 / Back to the wall"
          className="group flex items-center py-1"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/slap228-nav-kid.webp"
            alt="Slap228 home mark"
            width={223}
            height={240}
            decoding="async"
            fetchPriority="high"
            className="h-10 w-auto select-none object-contain -rotate-3 drop-shadow-[0_2px_5px_rgba(9,8,9,0.22)] transition-transform duration-150 group-hover:-rotate-8 group-hover:scale-110"
          />
        </Link>

        {/* Quiet Wayfinding Nav */}
        <nav
          aria-label="Primary"
          className="flex items-center gap-6 sm:gap-9 h-full"
        >
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? cleanPath === "/" ||
                  (cleanPath.startsWith("/studio") &&
                    cleanPath !== "/studio/blank")
                : item.href === "/studio/blank"
                ? cleanPath === "/studio/blank"
                : cleanPath.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNav(e, item.href)}
                className={`relative flex h-full items-center gap-2 text-[13px] font-medium transition-colors duration-150 ${
                  active ? "text-spray" : "text-ash hover:text-spray"
                }`}
              >
                <GuidanceIcon
                  name={item.icon}
                  size={16}
                  className={active ? "text-pink-228" : "text-ash"}
                />
                <span className="hidden sm:inline">{item.label}</span>
                {active ? (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-pink-vivid" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls: Theme Preference + Tray Link */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <span
            aria-hidden="true"
            className="h-4 w-[1px] bg-hairline"
          />
          <Link
            href="/tools/sheet"
            onClick={(e) => handleNav(e, "/tools/sheet")}
            aria-label={`Saved tray, ${trayCount} items`}
            className="press-btn flex items-center gap-2 px-2.5 py-1.5 text-[13px] font-medium text-ash hover:text-spray transition-colors duration-150"
          >
            <GuidanceIcon name="folder" size={16} />
            <span className="hidden sm:inline">Tray</span>
            <span
              className={`font-mono text-[11px] ${
                trayCount > 0 ? "text-pink-228 font-semibold" : "text-ash"
              }`}
            >
              {trayCount}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
