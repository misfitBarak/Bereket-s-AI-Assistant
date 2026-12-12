import { NextRequest, NextResponse } from "next/server";
import { getGoogleAuthUrl } from "@/lib/services/googleCalendarService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const origin = req.nextUrl.origin;
    const authUrl = await getGoogleAuthUrl(origin);

    if (!authUrl) {
      return NextResponse.json(
        {
          success: false,
          error: "Google OAuth Client ID and Client Secret must be configured in Settings first.",
        },
        { status: 400 }
      );
    }

    return NextResponse.redirect(authUrl);
  } catch (error: any) {
    console.error("GET /api/calendar/auth error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
