import { NextResponse } from "next/server";

import { guard } from "@/lib/guard";
import { mapGatewayError, resolveMedia } from "@/lib/nah-api";

/** POST /api/media/resolve { url } → gateway /v1/media (JSON only, small payload). */
export async function POST(request: Request) {
  const refused = guard(request, "resolve", 20);
  if (refused) return refused;

  let url: string;
  try {
    const body = (await request.json()) as { url?: unknown };
    url = typeof body.url === "string" ? body.url.trim() : "";
  } catch {
    return NextResponse.json({ code: "bad_request", detail: "Expected a JSON body." }, { status: 400 });
  }
  if (!url || url.length > 2048) {
    return NextResponse.json({ code: "bad_request", detail: "A media URL is required." }, { status: 400 });
  }

  try {
    const media = await resolveMedia(url);
    return NextResponse.json({ data: media });
  } catch (error) {
    const mapped = mapGatewayError(error);
    if (mapped) {
      return NextResponse.json(
        { code: mapped.code, detail: mapped.detail },
        { status: mapped.status },
      );
    }
    return NextResponse.json({ code: "upstream_error", detail: "Could not reach the downloader backend." }, { status: 502 });
  }
}
