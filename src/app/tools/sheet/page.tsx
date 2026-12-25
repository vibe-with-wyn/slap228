import type { Metadata } from "next";
import { SheetClient } from "@/components/SheetClient";

export const metadata: Metadata = {
  title: "Slap Sheet Packager | Slap228",
  description:
    "Pack saved stickers from your local browser tray onto printable A4, US Letter, or 4x6 Label 228 PDF sheets.",
};

export default function SheetPage() {
  return <SheetClient />;
}
