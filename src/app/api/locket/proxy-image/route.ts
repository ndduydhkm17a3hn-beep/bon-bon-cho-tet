import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  createClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { isAllowedLocketImageUrl } from "@/lib/locket-client";

export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT_MS = 10_000;

const UrlQuerySchema = z.url({ error: "URL ảnh không hợp lệ." });

export async function GET(request: NextRequest) {
  if (isSupabaseServerConfigured()) {
    const supabase = await createClient();
    const userResult = supabase ? await supabase.auth.getUser() : null;
    if (!userResult?.data.user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập trước khi tải ảnh.", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }
  }

  const rawUrl = request.nextUrl.searchParams.get("url");
  const parsed = UrlQuerySchema.safeParse(rawUrl);

  if (!parsed.success || !isAllowedLocketImageUrl(parsed.data)) {
    return NextResponse.json(
      {
        error: "URL ảnh không nằm trong danh sách máy chủ Locket/Firebase được phép.",
        code: "FORBIDDEN_HOST",
      },
      { status: 400 }
    );
  }

  let targetUrl = parsed.data;
  let upstream: Response;

  try {
    // Follow at most 1 redirect, validating the redirect target against the allowlist (SSRF guard)
    upstream = await fetch(targetUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (
      upstream.status >= 300 &&
      upstream.status < 400 &&
      upstream.headers.has("location")
    ) {
      const redirectedUrl = new URL(
        upstream.headers.get("location") ?? "",
        targetUrl
      ).toString();
      if (!isAllowedLocketImageUrl(redirectedUrl)) {
        return NextResponse.json(
          { error: "Chuyển hướng ảnh không hợp lệ.", code: "FORBIDDEN_REDIRECT" },
          { status: 400 }
        );
      }
      targetUrl = redirectedUrl;
      upstream = await fetch(targetUrl, {
        method: "GET",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    }
  } catch {
    return NextResponse.json(
      { error: "Không thể tải ảnh từ máy chủ lưu trữ Locket.", code: "UPSTREAM_ERROR" },
      { status: 502 }
    );
  }

  if (!upstream.ok) {
    return NextResponse.json(
      { error: "Ảnh Locket đã hết hạn hoặc không tồn tại.", code: "UPSTREAM_STATUS" },
      { status: 502 }
    );
  }

  const contentType = upstream.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("image/")) {
    return NextResponse.json(
      { error: "Tài nguyên trả về không phải hình ảnh hợp lệ.", code: "INVALID_CONTENT_TYPE" },
      { status: 415 }
    );
  }

  const declaredLength = Number(upstream.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Dung lượng ảnh vượt quá giới hạn 10MB.", code: "PAYLOAD_TOO_LARGE" },
      { status: 413 }
    );
  }

  const buffer = await upstream.arrayBuffer();
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Dung lượng ảnh vượt quá giới hạn 10MB.", code: "PAYLOAD_TOO_LARGE" },
      { status: 413 }
    );
  }

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
