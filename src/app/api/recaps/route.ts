import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  createClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { RecapDataSchema } from "@/types/recap";

export const dynamic = "force-dynamic";

const SLUG_REGEX = /^[a-z0-9-]{3,40}$/;

const SaveRecapBodySchema = z.object({
  id: z.uuid({ error: "ID bản Recap không hợp lệ." }).optional(),
  slug: z.string().regex(SLUG_REGEX, {
    error:
      "Đường dẫn (slug) dài 3–40 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch ngang (-).",
  }),
  data: RecapDataSchema,
});

const DeleteIdSchema = z.uuid({ error: "ID bản Recap cần xóa không hợp lệ." });

function supabaseNotConfiguredResponse() {
  return NextResponse.json(
    {
      error:
        "Supabase chưa được cấu hình trong môi trường cục bộ. Hãy điền NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY vào .env.local.",
      code: "SUPABASE_NOT_CONFIGURED",
    },
    { status: 503 }
  );
}

async function requireAuthenticatedClient() {
  if (!isSupabaseServerConfigured()) {
    return { errorResponse: supabaseNotConfiguredResponse(), supabase: null, user: null };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { errorResponse: supabaseNotConfiguredResponse(), supabase: null, user: null };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      errorResponse: NextResponse.json(
        {
          error: "Vui lòng đăng nhập Google để quản lý bản Recap của bạn.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      ),
      supabase: null,
      user: null,
    };
  }

  return { errorResponse: null, supabase, user };
}

export async function GET() {
  const { errorResponse, supabase, user } = await requireAuthenticatedClient();
  if (errorResponse || !supabase || !user) {
    return errorResponse!;
  }

  const { data, error } = await supabase
    .from("recaps")
    .select("id, slug, data, created_at, updated_at, expires_at")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(2);

  if (error) {
    return NextResponse.json(
      {
        error: "Không thể tải danh sách Recap của bạn lúc này.",
        code: "DB_ERROR",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { recaps: data ?? [] },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const { errorResponse, supabase, user } = await requireAuthenticatedClient();
  if (errorResponse || !supabase || !user) {
    return errorResponse!;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu gửi lên không đúng định dạng JSON.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = SaveRecapBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Thông tin bản Recap chưa đầy đủ hoặc không hợp lệ.",
        code: "VALIDATION_ERROR",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  const { id, slug, data: recapData } = parsed.data;

  // Update existing recap owned by user
  if (id) {
    const { data: updated, error: updateError } = await supabase
      .from("recaps")
      .update({
        slug,
        data: recapData,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, slug")
      .maybeSingle();

    if (updateError) {
      if (updateError.code === "23505") {
        return NextResponse.json(
          {
            error:
              "Đường dẫn (slug) này đã có người sử dụng. Bạn hãy chọn tên khác nhé!",
            code: "SLUG_TAKEN",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          error: "Không thể cập nhật bản Recap lúc này. Vui lòng thử lại.",
          code: "DB_ERROR",
        },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        {
          error: "Không tìm thấy bản Recap này hoặc bạn không có quyền chỉnh sửa.",
          code: "NOT_FOUND",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        id: updated.id,
        slug: updated.slug,
        url: `/r/${updated.slug}`,
      },
      { status: 200 }
    );
  }

  // Insert new recap (DB trigger enforces max 2 recaps per user)
  const { data: inserted, error: insertError } = await supabase
    .from("recaps")
    .insert({
      user_id: user.id,
      slug,
      data: recapData,
    })
    .select("id, slug")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json(
        {
          error:
            "Đường dẫn (slug) này đã có người sử dụng. Bạn hãy thêm số hoặc tên riêng nhé!",
          code: "SLUG_TAKEN",
        },
        { status: 409 }
      );
    }

    const msg = insertError.message ?? "";
    if (
      insertError.code === "P0001" ||
      msg.includes("tối đa 2") ||
      msg.toLowerCase().includes("max_two_recaps")
    ) {
      return NextResponse.json(
        {
          error:
            "Mỗi tài khoản chỉ tạo tối đa 2 bản Recap. Hãy chọn chỉnh sửa hoặc xóa bớt 1 bản cũ nhé!",
          code: "MAX_RECAPS_REACHED",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        error: "Không thể xuất bản Recap lúc này. Vui lòng thử lại sau.",
        code: "DB_ERROR",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      id: inserted.id,
      slug: inserted.slug,
      url: `/r/${inserted.slug}`,
    },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
  const { errorResponse, supabase, user } = await requireAuthenticatedClient();
  if (errorResponse || !supabase || !user) {
    return errorResponse!;
  }

  let candidateId: unknown = request.nextUrl.searchParams.get("id");
  if (!candidateId) {
    try {
      const body = (await request.json()) as Record<string, unknown>;
      candidateId = body?.id;
    } catch {
      candidateId = null;
    }
  }

  const parsedId = DeleteIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return NextResponse.json(
      {
        error: parsedId.error.issues[0]?.message || "Thiếu ID bản Recap cần xóa.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const { data: deleted, error } = await supabase
    .from("recaps")
    .delete()
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Không thể xóa bản Recap lúc này.", code: "DB_ERROR" },
      { status: 500 }
    );
  }

  if (!deleted) {
    return NextResponse.json(
      {
        error: "Không tìm thấy bản Recap cần xóa hoặc bạn không có quyền sở hữu.",
        code: "NOT_FOUND",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ deletedId: deleted.id }, { status: 200 });
}
