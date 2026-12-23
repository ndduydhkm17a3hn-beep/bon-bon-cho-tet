import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

function sanitizeRedirectPath(nextParam: string | null): string {
  if (!nextParam) return "/create";
  if (nextParam.startsWith("/") && !nextParam.startsWith("//")) {
    return nextParam;
  }
  return "/create";
}

export async function middleware(request: NextRequest) {
  const { response, user, configured } = await updateSession(request);

  // In local dev without Supabase env vars, allow routes to render cleanly
  // so /create can show its setup notice instead of looping redirects.
  if (!configured) {
    return response;
  }

  const { pathname, search } = request.nextUrl;
  const method = request.method.toUpperCase();

  if (!user) {
    if (pathname === "/create" || pathname.startsWith("/create/")) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }

    if (pathname === "/api/locket/sync" || pathname.startsWith("/api/locket/")) {
      return NextResponse.json(
        {
          error: "Vui lòng đăng nhập Google trước khi đồng bộ ảnh Locket.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      );
    }

    if (
      (pathname === "/api/recaps" || pathname.startsWith("/api/recaps/")) &&
      (method === "POST" || method === "PUT" || method === "DELETE")
    ) {
      return NextResponse.json(
        {
          error: "Vui lòng đăng nhập để lưu hoặc chỉnh sửa Recap.",
          code: "UNAUTHORIZED",
        },
        { status: 401 }
      );
    }
  } else if (pathname === "/login" && !request.nextUrl.searchParams.has("error")) {
    const targetPath = sanitizeRedirectPath(
      request.nextUrl.searchParams.get("next")
    );
    const redirectUrl = new URL(targetPath, request.url);
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/create/:path*",
    "/login",
    "/api/locket/:path*",
    "/api/recaps/:path*",
  ],
};
