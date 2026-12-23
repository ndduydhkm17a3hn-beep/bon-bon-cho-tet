import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  createClient,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import { checkLocketRateLimit } from "@/lib/ratelimit";
import {
  fetchLocketMoments,
  fetchLocketMomentsByToken,
  LocketClientError,
} from "@/lib/locket-client";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ScopeSchema = z.enum(["all", "2026"]).default("all");

const TokenSyncSchema = z.object({
  mode: z.literal("token"),
  idToken: z
    .string()
    .trim()
    .min(20, { error: "Token Locket phải có ít nhất 20 ký tự." })
    .max(8192, { error: "Token Locket không hợp lệ." }),
  scope: ScopeSchema,
});

const CredentialsSyncSchema = z.object({
  mode: z.literal("credentials"),
  email: z.email({ error: "Email Locket không đúng định dạng." }),
  password: z
    .string()
    .min(1, { error: "Vui lòng nhập mật khẩu Locket." })
    .max(256, { error: "Mật khẩu không hợp lệ." }),
  scope: ScopeSchema,
});

const LocketSyncSchema = z.discriminatedUnion("mode", [
  TokenSyncSchema,
  CredentialsSyncSchema,
]);

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local-dev";
}

export async function POST(request: NextRequest) {
  // Verify authenticated user when Supabase is configured
  let userId: string | null = null;
  if (isSupabaseServerConfigured()) {
    const supabase = await createClient();
    const userResult = supabase ? await supabase.auth.getUser() : null;
    const user = userResult?.data.user ?? null;

    if (!user) {
      return NextResponse.json(
        {
          error: "Vui lòng đăng nhập Google trước khi đồng bộ ảnh Locket.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      );
    }
    userId = user.id;
  }

  // Sliding-window rate limit (5 requests / 15 min)
  const identifier = userId ?? getClientIp(request);
  const rateLimit = await checkLocketRateLimit(identifier);

  if (!rateLimit.success) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((rateLimit.reset - Date.now()) / 1000)
    );
    return NextResponse.json(
      {
        error:
          "Bạn đã thử đồng bộ Locket quá 5 lần trong 15 phút. Vui lòng đợi ít phút hoặc dùng tab Tải ảnh từ máy!",
        code: "RATE_LIMITED",
        fallbackRecommended: true,
        retryAfter: retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Remaining": "0",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  // Parse request body strictly in RAM — NEVER log credentials, tokens, or request payload
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "Dữ liệu gửi lên không hợp lệ.",
        code: "INVALID_BODY",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let normalizedBody: unknown = rawBody;
  if (rawBody && typeof rawBody === "object") {
    const rec = rawBody as Record<string, unknown>;
    const resolvedMode =
      rec.mode === "token" || rec.mode === "credentials"
        ? rec.mode
        : typeof rec.mode === "undefined"
          ? "credentials"
          : rec.mode;

    if (resolvedMode === "token") {
      normalizedBody = {
        mode: "token",
        idToken: typeof rec.idToken === "string" ? rec.idToken.trim() : rec.idToken,
        scope: rec.scope,
      };
    } else {
      normalizedBody = {
        mode: resolvedMode,
        email: typeof rec.email === "string" ? rec.email.trim() : rec.email,
        password: rec.password,
        scope: rec.scope,
      };
    }
  }

  const parsed = LocketSyncSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return NextResponse.json(
      {
        error:
          firstIssue || "Vui lòng kiểm tra lại thông tin đăng nhập Locket.",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const moments =
      parsed.data.mode === "token"
        ? await fetchLocketMomentsByToken(parsed.data.idToken, {
            scope: parsed.data.scope,
          })
        : await fetchLocketMoments(parsed.data.email, parsed.data.password, {
            scope: parsed.data.scope,
          });

    return NextResponse.json(
      {
        moments,
        totalFetched: moments.length,
        count: moments.length,
        scope: parsed.data.scope,
        remaining: rateLimit.remaining,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-RateLimit-Remaining": String(rateLimit.remaining),
        },
      }
    );
  } catch (err) {
    if (err instanceof LocketClientError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          fallbackRecommended: true,
        },
        {
          status: err.statusCode,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    return NextResponse.json(
      {
        error:
          "Không thể đồng bộ ảnh từ Locket lúc này. Bạn hãy chuyển sang tab Tải ảnh từ máy để tiếp tục nhé!",
        code: "NETWORK_ERROR",
        fallbackRecommended: true,
      },
      {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
