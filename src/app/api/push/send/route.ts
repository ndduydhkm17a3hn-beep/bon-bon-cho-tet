import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import webpush from "web-push";
import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const BATCH_SIZE = 50;
const PUSH_TTL_SECONDS = 86400;
const NYE_TITLE = "🎆 Chúc Mừng Năm Mới Đinh Mùi 2027!";
const NYE_BODY =
  "Đã sang 00:00! Chạm vào đây để xem pháo hoa và mở lời chúc đầu năm nhé.";

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  recap_slug: string | null;
}

function getHttpStatusCode(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof (error as { statusCode?: unknown }).statusCode === "number"
  ) {
    return (error as { statusCode: number }).statusCode;
  }
  return undefined;
}

function isValidCronSecret(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }

  const provided = authHeader.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(secret, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

async function handleBroadcast(): Promise<NextResponse> {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidSubject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:admin@bonbonchotet.vn";

  if (!vapidPublicKey || !vapidPrivateKey) {
    return NextResponse.json(
      { error: "Missing VAPID keys configuration on server." },
      { status: 503 }
    );
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase service role is not configured on server." },
      { status: 503 }
    );
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, recap_slug");

  if (error) {
    return NextResponse.json(
      { error: "Failed to load push subscriptions from database." },
      { status: 500 }
    );
  }

  const subscriptions = (data ?? []) as PushSubscriptionRow[];
  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  for (let i = 0; i < subscriptions.length; i += BATCH_SIZE) {
    const batch = subscriptions.slice(i, i + BATCH_SIZE);

    const results = await Promise.allSettled(
      batch.map(async (sub) => {
        const slug = sub.recap_slug?.trim();
        const url = slug && slug !== "home" ? `/r/${slug}` : "/";

        const payload = JSON.stringify({
          title: NYE_TITLE,
          body: NYE_BODY,
          url,
          icon: "/icons/icon-192.png",
        });

        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          { TTL: PUSH_TTL_SECONDS }
        );
      })
    );

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        sent += 1;
        return;
      }

      failed += 1;
      const statusCode = getHttpStatusCode(result.reason);
      if (statusCode === 404 || statusCode === 410) {
        const expiredSub = batch[index];
        if (expiredSub?.id) {
          expiredIds.push(expiredSub.id);
        }
      }
    });
  }

  let removed = 0;
  for (let i = 0; i < expiredIds.length; i += 100) {
    const chunk = expiredIds.slice(i, i + 100);
    const { error: deleteError } = await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", chunk);

    if (!deleteError) {
      removed += chunk.length;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      total: subscriptions.length,
      sent,
      failed,
      removed,
    },
    { status: 200 }
  );
}

export async function POST(req: NextRequest): Promise<Response> {
  // Allow manual pre-NYE testing via Authorization: Bearer ${CRON_SECRET}
  if (isValidCronSecret(req)) {
    return handleBroadcast();
  }

  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY?.trim();
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY?.trim();

  if (!currentSigningKey || !nextSigningKey) {
    return NextResponse.json(
      {
        error:
          "Unauthorized: invalid CRON_SECRET and QStash signing keys are not configured.",
      },
      { status: 401 }
    );
  }

  const verifiedHandler = verifySignatureAppRouter(
    async () => handleBroadcast(),
    {
      currentSigningKey,
      nextSigningKey,
    }
  );

  return verifiedHandler(req);
}
