"use client";

import { Icon, addCollection } from "@iconify/react";
import guidanceData from "@iconify-json/guidance/icons.json";

// Register Streamline Guidance offline collection once (zero external CDN calls)
addCollection(guidanceData);

export type GuidanceIconName =
  | "gallery"
  | "image"
  | "printer"
  | "folder"
  | "pen"
  | "tools"
  | "card"
  | "high-voltage"
  | "eye"
  | "up-right-arrow"
  | "right-arrow"
  | "left-angle-arrow"
  | "down-arrow"
  | "up-arrow"
  | "share"
  | "send"
  | "more-add-plus"
  | "remove-x-cross"
  | "bin"
  | "recycling"
  | "paper"
  | "settings";

interface GuidanceIconProps {
  name: GuidanceIconName;
  size?: number;
  className?: string;
}

export function GuidanceIcon({
  name,
  size = 18,
  className,
}: GuidanceIconProps) {
  return (
    <Icon
      icon={`guidance:${name}`}
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
    />
  );
}
