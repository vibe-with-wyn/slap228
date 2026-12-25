import type { Metadata } from "next";
import { DieCutClient } from "@/components/DieCutClient";

export const metadata: Metadata = {
  title: "Die-Cut Drop | Slap228",
  description:
    "Drop any PNG, WebP, or SVG artwork and wrap it in a thick vinyl cutline, holo foil, or a 4x6 Label 228 postal slap.",
};

export default function DieCutPage() {
  return <DieCutClient />;
}
