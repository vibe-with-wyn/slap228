import type { Metadata } from "next";
import { DieCutClient } from "@/components/DieCutClient";

export const metadata: Metadata = {
  title: "Die-Cut Anything | Slap228",
  description:
    "Upload any PNG or artwork and wrap it in smooth vinyl die-cut borders, holographic foil, or Label 228 stock locally in your browser.",
};

export default function DieCutPage() {
  return <DieCutClient />;
}
