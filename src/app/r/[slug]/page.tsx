import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecapExperience } from "@/components/recap/RecapExperience";
import {
  createClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { RecapDataSchema, type RecapData } from "@/types/recap";

export const dynamic = "force-dynamic";

const SLUG_REGEX = /^[a-z0-9-]{3,40}$/;

const getRecapBySlug = cache(
  async (slug: string): Promise<{ slug: string; data: RecapData } | null> => {
    if (!SLUG_REGEX.test(slug)) {
      return null;
    }

    if (!isSupabaseServerConfigured()) {
      return null;
    }

    const supabase = await createClient();
    if (!supabase) {
      return null;
    }

    const { data: row, error } = await supabase
      .from("recaps")
      .select("slug, data")
      .eq("slug", slug)
      .maybeSingle();

    if (error || !row) {
      return null;
    }

    const parsed = RecapDataSchema.safeParse(row.data);
    if (!parsed.success) {
      return null;
    }

    return {
      slug: row.slug,
      data: parsed.data,
    };
  }
);

interface RecapPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: RecapPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getRecapBySlug(slug);

  if (!result) {
    return {
      title: "Không tìm thấy chuyến xe Tết — Bon Bon Chở Tết",
      description:
        "Chuyến xe Recap Bính Ngọ 2026 này không tồn tại hoặc đã hết hạn lưu trữ.",
    };
  }

  const title = `Chuyến xe Tết 2026 của ${result.data.ownerName} — Bon Bon Chở Tết`;
  const description = result.data.introMessage;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      locale: "vi_VN",
      url: `/r/${result.slug}`,
      siteName: "Bon Bon Chở Tết",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
  };
}

export default async function PublicRecapPage({ params }: RecapPageProps) {
  const { slug } = await params;
  const result = await getRecapBySlug(slug);

  if (!result) {
    notFound();
  }

  return <RecapExperience data={result.data} slug={result.slug} />;
}
