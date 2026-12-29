"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CATEGORY_META,
  SAMPLE_WORDS,
  STYLE_PRESETS,
} from "@/presets/catalog";
import type { StyleCategory } from "@/presets/types";
import { useSlapStore } from "@/store/useSlapStore";
import { SpecimenCard } from "./SpecimenCard";
import { GuidanceIcon } from "./GuidanceIcon";
import { Footer } from "./Footer";

const STYLES_PER_PAGE = 9;

export function HomeClient() {
  const previewText = useSlapStore((s) => s.previewText);
  const setPreviewText = useSlapStore((s) => s.setPreviewText);

  const [category, setCategory] = useState<StyleCategory | "all">("all");
  const [page, setPage] = useState(1);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [debouncedText, setDebouncedText] = useState(previewText);

  // Debounce canvas updates slightly so typing stays instant at 120fps
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedText(previewText);
    }, 120);
    return () => window.clearTimeout(id);
  }, [previewText]);

  const filteredPresets = useMemo(() => {
    if (category === "all") return STYLE_PRESETS;
    return STYLE_PRESETS.filter((p) => p.category === category);
  }, [category]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPresets.length / STYLES_PER_PAGE)
  );
  const safePage = Math.min(page, totalPages);

  const pagedPresets = useMemo(() => {
    const start = (safePage - 1) * STYLES_PER_PAGE;
    return filteredPresets.slice(start, start + STYLES_PER_PAGE);
  }, [filteredPresets, safePage]);

  const rangeStart =
    filteredPresets.length === 0 ? 0 : (safePage - 1) * STYLES_PER_PAGE + 1;
  const rangeEnd = Math.min(
    filteredPresets.length,
    safePage * STYLES_PER_PAGE
  );

  const handleCategoryChange = (nextCategory: StyleCategory | "all") => {
    setCategory(nextCategory);
    setPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === safePage) return;
    setPage(clamped);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleShuffle = () => {
    const next = (sampleIdx + 1) % SAMPLE_WORDS.length;
    const word = SAMPLE_WORDS[next];
    setSampleIdx(next);
    setPreviewText(word);
    setDebouncedText(word);
  };

  return (
    <div className="flex flex-1 flex-col bg-wall">
      <div className="mx-auto w-full max-w-[1480px] flex-1 px-5 sm:px-8">
        {/* Centered Slap228 Mark + Humanized Intro + Spray-Black Dirtyline Hero */}
        <section className="pt-8 sm:pt-11 pb-6">
          <div className="mb-7 flex flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/slap228-sticker.webp"
              alt="Slap228 sticker mark"
              width={520}
              height={403}
              decoding="async"
              fetchPriority="high"
              className="mb-4 h-[96px] sm:h-[118px] w-auto select-none object-contain drop-shadow-[0_8px_18px_rgba(9,8,9,0.16)] transition-transform duration-200 hover:-rotate-2 hover:scale-[1.03]"
            />
            <p className="mx-auto max-w-[60ch] text-balance text-[14px] sm:text-[15px] leading-relaxed text-ash">
              <span className="font-medium text-spray">
                This is not AI, so yeah, you actually have to type your own tag.
              </span>{" "}
              Drop a word below to see it pressed live across every cut, or grab
              a blank canvas and put in the work yourself.
            </p>
          </div>

          <div className="group relative flex items-end justify-between gap-4 border-b border-mortar-line focus-within:border-pink-vivid pb-3 transition-colors duration-200">
            <label htmlFor="live-specimen-input" className="sr-only">
              Type text to preview all sticker styles live
            </label>
            <input
              id="live-specimen-input"
              type="text"
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              maxLength={24}
              placeholder="type your tag..."
              className="w-full bg-transparent py-2 font-display lowercase text-[32px] min-[430px]:text-[40px] sm:text-[56px] lg:text-[68px] leading-[1.12] tracking-[0.015em] text-spray placeholder:text-ash/45 focus:outline-none focus-visible:outline-none"
            />

            <div className="flex shrink-0 items-center gap-1.5 pb-1">
              {previewText.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewText("");
                    setDebouncedText("");
                  }}
                  aria-label="Clear text"
                  className="press-btn flex h-9 w-9 items-center justify-center rounded-[8px] text-ash hover:bg-mortar hover:text-spray"
                >
                  <GuidanceIcon name="remove-x-cross" size={16} />
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleShuffle}
                aria-label="Shuffle sample word"
                className="press-btn inline-flex h-9 items-center gap-2 rounded-[8px] bg-spray px-3.5 text-[13px] font-medium text-wall hover:bg-pink-228 hover:text-white"
              >
                <GuidanceIcon name="recycling" size={16} />
                <span className="hidden sm:inline">Shuffle</span>
              </button>
            </div>
          </div>

          {/* Clean Editorial Category Navigation */}
          <div
            role="tablist"
            aria-label="Filter sticker styles"
            className="snap-rail mt-5 flex items-center gap-6 sm:gap-8"
          >
            {CATEGORY_META.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`relative shrink-0 pb-2.5 text-[13px] font-medium transition-colors duration-150 ${
                    active ? "text-spray" : "text-ash hover:text-spray"
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`absolute inset-x-0 bottom-0 h-[2px] bg-pink-vivid origin-left transition-transform duration-200 ease-out ${
                      active ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* High-Contrast Street Sticker Wall (Balanced 3x3 Paginated Grid) */}
        <section aria-label="Sticker styles" className="mt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {pagedPresets.map((preset, index) => (
              <SpecimenCard
                key={preset.id}
                preset={preset}
                liveText={debouncedText}
                priority={index < 6}
              />
            ))}
          </div>

          {totalPages > 1 ? (
            <nav
              aria-label="Style pages"
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-mortar-line pt-5"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ash">
                Cuts {String(rangeStart).padStart(2, "0")}-
                {String(rangeEnd).padStart(2, "0")} of {filteredPresets.length}{" "}
                / pick one or keep scrolling
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => handlePageChange(safePage - 1)}
                  aria-label="Previous page"
                  className="press-btn inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-mortar-line bg-brick px-3 text-[12px] font-medium text-spray hover:border-spray disabled:opacity-35 disabled:pointer-events-none"
                >
                  <GuidanceIcon name="right-arrow" size={14} />
                  <span>Prev</span>
                </button>

                {Array.from({ length: totalPages }, (_, idx) => {
                  const num = idx + 1;
                  const active = num === safePage;
                  return (
                    <button
                      key={num}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => handlePageChange(num)}
                      className={`press-btn flex h-9 w-9 items-center justify-center rounded-[8px] font-mono text-[12px] font-medium transition-colors duration-150 ${
                        active
                          ? "bg-pink-228 text-white"
                          : "border border-mortar-line bg-brick text-ash hover:border-spray hover:text-spray"
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => handlePageChange(safePage + 1)}
                  aria-label="Next page"
                  className="press-btn inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-mortar-line bg-brick px-3 text-[12px] font-medium text-spray hover:border-spray disabled:opacity-35 disabled:pointer-events-none"
                >
                  <span>Next</span>
                  <GuidanceIcon
                    name="right-arrow"
                    size={14}
                    className="-scale-x-100"
                  />
                </button>
              </div>
            </nav>
          ) : null}
        </section>
      </div>

      <Footer />
    </div>
  );
}
