import type { Metadata } from "next";
import { SheetClient } from "@/components/SheetClient";

export const metadata: Metadata = {
  title: "Slap Sheet | Slap228",
  description:
    "Pack your stashed slaps onto printable A4, Letter, or 4x6 thermal Label 228 PDF sheets so you stop wasting sticker paper.",
};

export default function SheetPage() {
  return <SheetClient />;
}
