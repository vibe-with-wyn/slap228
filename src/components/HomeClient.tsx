"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CATEGORY_META,
  SAMPLE_WORDS,
  STYLE_PRESETS,
} from "@/presets/catalog";
import type { StyleCategory } from "@/presets/types";
import { useSlapStore } from "@/store/useSlapStore";
import { runViewTransition } from "@/lib/viewTransition";
import { SpecimenCard } from "./SpecimenCard";
import { GuidanceIcon } from "./GuidanceIcon";
import { Footer } from "./Footer";

export function HomeClient() {
  const router = useRouter();
  const previewText = useSlapStore((s) => s.previewText);
  const setPreviewText = useSlapStore((s) => s.setPreviewText);
  const setPendingUpload = useSlapStore((s) => s.setPendingUpload);
  const pushToast = useSlapStore((s) => s.pushToast);

  const [category, setCategory] = useState<StyleCategory | "all">("all");
  const [sampleIdx, setSampleIdx] = useState(0);
  const [debouncedText, setDebouncedText] = useState(previewText);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const handleUploadToCanvas = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) {
      if (file) pushToast("Drop a PNG, WebP, SVG, or JPG image");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src) return;
      const label = file.name.replace(/\.[^.]+$/, "").slice(0, 22) || "Upload";
      setPendingUpload({ label, src });
      runViewTransition(() => router.push("/studio/blank"));
    };
    reader.readAsDataURL(file);
  };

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
        {/* Monumental Spray-Black Dirtyline Hero on Whitewashed Wall */}
        <section className="pt-8 sm:pt-11 pb-6">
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
              className="w-full bg-transparent py-2 font-display lowercase text-[40px] sm:text-[56px] lg:text-[68px] leading-[1.12] tracking-[0.015em] text-spray placeholder:text-ash/45 focus:outline-none focus-visible:outline-none"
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

          {/* Clean Editorial Category Navigation + Free Canvas Creation Actions */}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div
              role="tablist"
              aria-label="Filter sticker styles"
              className="snap-rail flex items-center gap-6 sm:gap-8"
            >
              {CATEGORY_META.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setCategory(cat.id)}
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

            <div className="flex shrink-0 items-center gap-2 pb-1.5">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/webp,image/svg+xml,image/jpeg"
                onChange={handleUploadToCanvas}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="press-btn inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-mortar-line bg-brick px-3 text-[12px] font-medium text-spray hover:border-spray hover:bg-mortar/40"
              >
                <GuidanceIcon name="up-arrow" size={13} />
                <span>Upload to Canvas</span>
              </button>
              <Link
                href="/studio/blank"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey) return;
                  e.preventDefault();
                  setPendingUpload(null);
                  runViewTransition(() => router.push("/studio/blank"));
                }}
                className="press-btn inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-pink-228 px-3 text-[12px] font-medium text-white hover:bg-pink-vivid"
              >
                <GuidanceIcon name="more-add-plus" size={13} />
                <span>Blank Canvas</span>
              </Link>
            </div>
          </div>
        </section>

        {/* High-Contrast Street Sticker Wall */}
        <section aria-label="Sticker styles" className="mt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredPresets.map((preset, index) => {
              const featured =
                category === "all" &&
                (index === 0 || index === filteredPresets.length - 1);
              return (
                <SpecimenCard
                  key={preset.id}
                  preset={preset}
                  liveText={debouncedText}
                  featured={featured}
                  priority={index < 5}
                />
              );
            })}
          </div>
        </section>
      </div>

      <Footer />
    </div>
  );
}
