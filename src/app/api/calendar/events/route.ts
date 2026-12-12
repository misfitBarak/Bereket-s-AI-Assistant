import { NextRequest, NextResponse } from "next/server";
import {
  listCalendarEvents,
  createCalendarEvent,
  getCalendarStatus,
  disconnectGoogleCalendar,
} from "@/lib/services/googleCalendarService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const timeMin = searchParams.get("timeMin") || undefined;
    const timeMax = searchParams.get("timeMax") || undefined;
    const maxResults = searchParams.get("maxResults") ? Number(searchParams.get("maxResults")) : 30;

    const status = await getCalendarStatus();
    if (!status.connected) {
      return NextResponse.json({
        success: true,
        status,
        events: [],
      });
    }

    const res = await listCalendarEvents({ timeMin, timeMax, maxResults });
    return NextResponse.json({
      success: true,
      status,
      events: res.events,
      error: res.error,
    });
  } catch (error: any) {
    console.error("GET /api/calendar/events error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { summary, startTime, endTime, description, location, recurrenceRule } = body;

    if (!summary || !startTime) {
      return NextResponse.json(
        { success: false, error: "Event summary and startTime are required." },
        { status: 400 }
      );
    }

    const result = await createCalendarEvent({
      summary,
      startTime,
      endTime,
      description,
      location,
      recurrenceRule,
    });

    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true, event: result.event });
  } catch (error: any) {
    console.error("POST /api/calendar/events error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await disconnectGoogleCalendar();
    return NextResponse.json({ success: true, message: "Google Calendar disconnected." });
  } catch (error: any) {
    console.error("DELETE /api/calendar/events error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
