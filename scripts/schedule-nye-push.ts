/**
 * Schedule the one-time Đinh Mùi 2027 NYE Web Push broadcast via Upstash QStash.
 *
 * Target time: 00:00:00 Thứ Bảy 06/02/2027 (UTC+7) === 2027-02-05T17:00:00Z
 *
 * Prerequisites:
 *   Set QSTASH_TOKEN and NEXT_PUBLIC_SITE_URL (public HTTPS production URL)
 *   in .env.local or your shell environment.
 *
 * Run command:
 *   npx tsx --env-file=.env.local scripts/schedule-nye-push.ts
 */

import { Client } from "@upstash/qstash";

const NYE_UTC_ISO = "2027-02-05T17:00:00Z";
const NYE_VN_LABEL = "00:00:00 06/02/2027 (UTC+7)";
const DEDUPLICATION_ID = "tet-dinh-mui-2027-nye-push";

async function main(): Promise<void> {
  const qstashToken = process.env.QSTASH_TOKEN?.trim();
  const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  if (!qstashToken) {
    console.error("Missing QSTASH_TOKEN environment variable.");
    process.exit(1);
  }

  if (!rawSiteUrl) {
    console.error("Missing NEXT_PUBLIC_SITE_URL environment variable.");
    process.exit(1);
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(rawSiteUrl);
  } catch {
    console.error(`Invalid NEXT_PUBLIC_SITE_URL: ${rawSiteUrl}`);
    process.exit(1);
  }

  if (
    baseUrl.hostname === "localhost" ||
    baseUrl.hostname === "127.0.0.1"
  ) {
    console.error(
      "NEXT_PUBLIC_SITE_URL points to localhost. Upstash QStash requires a publicly reachable HTTPS production URL."
    );
    process.exit(1);
  }

  const endpointUrl = new URL("/api/push/send", baseUrl).toString();
  const notBeforeUnixSeconds = Math.floor(Date.parse(NYE_UTC_ISO) / 1000);

  if (!Number.isFinite(notBeforeUnixSeconds)) {
    console.error("Failed to compute Unix timestamp for NYE target.");
    process.exit(1);
  }

  const client = new Client({
    token: qstashToken,
  });

  const result = await client.publishJSON({
    url: endpointUrl,
    body: {
      event: "tet-2027-nye",
      scheduledForUtc: NYE_UTC_ISO,
      scheduledForVn: "2027-02-06T00:00:00+07:00",
    },
    notBefore: notBeforeUnixSeconds,
    retries: 3,
    deduplicationId: DEDUPLICATION_ID,
  });

  console.log("Scheduled Đinh Mùi 2027 NYE Push successfully!");
  console.log(`  Target URL : ${endpointUrl}`);
  console.log(`  Fire Time  : ${NYE_VN_LABEL} (${NYE_UTC_ISO})`);
  console.log(`  notBefore  : ${notBeforeUnixSeconds}`);
  console.log(`  Message ID : ${result.messageId}`);
}

main().catch((error: unknown) => {
  console.error("Failed to schedule NYE push via QStash:", error);
  process.exit(1);
});
