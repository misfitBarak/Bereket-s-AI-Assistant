import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForTokens } from "@/lib/services/googleCalendarService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const errorParam = req.nextUrl.searchParams.get("error");

  if (errorParam) {
    return NextResponse.redirect(`${origin}/?tab=settings&calendar_error=${encodeURIComponent(errorParam)}`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/?tab=settings&calendar_error=${encodeURIComponent("Missing authorization code")}`);
  }

  const result = await exchangeCodeForTokens(code, origin);
  if (!result.ok) {
    return NextResponse.redirect(
      `${origin}/?tab=settings&calendar_error=${encodeURIComponent(result.error || "OAuth failed")}`
    );
  }

  return NextResponse.redirect(`${origin}/?tab=schedule&calendar_connected=1`);
}
