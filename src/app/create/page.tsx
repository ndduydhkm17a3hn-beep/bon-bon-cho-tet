import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  CreateStudio,
  type SavedRecapRow,
  type StudioUserInfo,
} from "@/components/creator/CreateStudio";
import {
  createClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { RecapDataSchema } from "@/types/recap";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tạo chuyến xe Tết của riêng bạn — Bon Bon Chở Tết",
  description:
    "Xưởng tạo Recap Bính Ngọ 2026 & thiệp đếm ngược Giao thừa Đinh Mùi 2027 với Locket hoặc ảnh từ máy.",
};

export default async function CreatePage() {
  const configured = isSupabaseServerConfigured();

  if (!configured) {
    return (
      <CreateStudio
        supabaseConfigured={false}
        user={null}
        initialRecaps={[]}
      />
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return (
      <CreateStudio
        supabaseConfigured={false}
        user={null}
        initialRecaps={[]}
      />
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/create");
  }

  const metadataName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : null;

  const metadataAvatar =
    typeof user.user_metadata?.avatar_url === "string"
      ? user.user_metadata.avatar_url
      : typeof user.user_metadata?.picture === "string"
        ? user.user_metadata.picture
        : null;

  const userInfo: StudioUserInfo = {
    id: user.id,
    email: user.email ?? "",
    name: metadataName,
    avatarUrl: metadataAvatar,
  };

  const { data: rows } = await supabase
    .from("recaps")
    .select("id, slug, data, created_at, updated_at, expires_at")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(2);

  const initialRecaps: SavedRecapRow[] = [];
  for (const row of rows ?? []) {
    const parsed = RecapDataSchema.safeParse(row.data);
    if (parsed.success) {
      initialRecaps.push({
        id: row.id,
        slug: row.slug,
        data: parsed.data,
        created_at: row.created_at,
        updated_at: row.updated_at,
        expires_at: row.expires_at ?? null,
      });
    }
  }

  return (
    <CreateStudio
      supabaseConfigured={true}
      user={userInfo}
      initialRecaps={initialRecaps}
    />
  );
}
