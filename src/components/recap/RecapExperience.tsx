"use client";

import type { RecapData } from "@/types/recap";
import { LanternLakeExperience } from "@/components/lantern-lake/LanternLakeExperience";

export interface RecapExperienceProps {
  data: RecapData;
  slug?: string;
  isPreview?: boolean;
}

export function RecapExperience({
  data,
  slug = "home",
  isPreview = false,
}: RecapExperienceProps) {
  return (
    <LanternLakeExperience data={data} slug={slug} isPreview={isPreview} />
  );
}
