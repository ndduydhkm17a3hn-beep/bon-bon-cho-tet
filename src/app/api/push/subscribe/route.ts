import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const PushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: z
      .url({ error: "Endpoint thông báo không hợp lệ." })
      .refine((value) => value.startsWith("https://"), {
        error: "Endpoint thông báo phải sử dụng giao thức HTTPS.",
      }),
    keys: z.object({
      p256dh: z.string().min(1, { error: "Thiếu khóa p256dh." }).max(512),
      auth: z.string().min(1, { error: "Thiếu khóa auth." }).max(256),
    }),
  }),
  recapSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,40}$/, { error: "Slug Recap không hợp lệ." })
    .optional()
    .default("home"),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Nội dung yêu cầu không phải JSON hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = PushSubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Thông tin đăng ký thông báo không hợp lệ.",
        details: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "Máy chủ chưa cấu hình Supabase để lưu lịch hẹn chuông Giao thừa.",
      },
      { status: 503 }
    );
  }

  const { subscription, recapSlug } = parsed.data;

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      recap_slug: recapSlug,
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    return NextResponse.json(
      { error: "Không thể lưu đăng ký thông báo vào cơ sở dữ liệu." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      recapSlug,
    },
    { status: 200 }
  );
}
