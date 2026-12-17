import { db } from "../db";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  isAllDay: boolean;
  htmlLink?: string;
  status?: string;
}

export interface GoogleCalendarStatus {
  hasOAuthApp: boolean;
  connected: boolean;
  email: string | null;
  error?: string;
}

async function getSetting(key: string): Promise<string | null> {
  const row = await db.appSetting.findUnique({ where: { key } });
  return row?.value || process.env[key] || null;
}

async function setSetting(key: string, value: string): Promise<void> {
  await db.appSetting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

async function deleteSetting(key: string): Promise<void> {
  await db.appSetting.deleteMany({ where: { key } });
}

export async function getGoogleOAuthCredentials() {
  const clientId = await getSetting("GOOGLE_CLIENT_ID");
  const clientSecret = await getSetting("GOOGLE_CLIENT_SECRET");
  return {
    clientId: clientId?.trim() || null,
    clientSecret: clientSecret?.trim() || null,
  };
}

export function getRedirectUri(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/api/calendar/callback`;
}

export async function getGoogleAuthUrl(origin: string): Promise<string | null> {
  const { clientId } = await getGoogleOAuthCredentials();
  if (!clientId) return null;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(origin),
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string, origin: string): Promise<{ ok: boolean; email?: string; error?: string }> {
  const { clientId, clientSecret } = await getGoogleOAuthCredentials();
  if (!clientId || !clientSecret) {
    return { ok: false, error: "Google OAuth Client ID / Secret are not configured." };
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: getRedirectUri(origin),
    grant_type: "authorization_code",
  });

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    return { ok: false, error: tokenData.error_description || tokenData.error || "Failed to exchange OAuth code." };
  }

  const expiryMs = Date.now() + (Number(tokenData.expires_in || 3600) - 60) * 1000;
  await setSetting("GOOGLE_CALENDAR_ACCESS_TOKEN", tokenData.access_token);
  await setSetting("GOOGLE_CALENDAR_TOKEN_EXPIRY", String(expiryMs));
  if (tokenData.refresh_token) {
    await setSetting("GOOGLE_CALENDAR_REFRESH_TOKEN", tokenData.refresh_token);
  }

  let email: string | undefined;
  try {
    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (userRes.ok) {
      const userData = await userRes.json();
      if (userData.email) {
        email = userData.email;
        await setSetting("GOOGLE_CALENDAR_EMAIL", userData.email);
      }
    }
  } catch {
    // Non-fatal if userinfo fails
  }

  return { ok: true, email };
}

async function getValidAccessToken(): Promise<string | null> {
  const accessToken = await getSetting("GOOGLE_CALENDAR_ACCESS_TOKEN");
  const refreshToken = await getSetting("GOOGLE_CALENDAR_REFRESH_TOKEN");
  const expiryRaw = await getSetting("GOOGLE_CALENDAR_TOKEN_EXPIRY");

  if (!accessToken && !refreshToken) {
    return null;
  }

  const expiryMs = expiryRaw ? Number(expiryRaw) : 0;
  if (accessToken && expiryMs > Date.now()) {
    return accessToken;
  }

  if (!refreshToken) {
    return accessToken;
  }

  const { clientId, clientSecret } = await getGoogleOAuthCredentials();
  if (!clientId || !clientSecret) {
    return null;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const refreshRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = await refreshRes.json();
  if (!refreshRes.ok || !data.access_token) {
    return null;
  }

  const newExpiry = Date.now() + (Number(data.expires_in || 3600) - 60) * 1000;
  await setSetting("GOOGLE_CALENDAR_ACCESS_TOKEN", data.access_token);
  await setSetting("GOOGLE_CALENDAR_TOKEN_EXPIRY", String(newExpiry));
  return data.access_token;
}

export async function getCalendarStatus(): Promise<GoogleCalendarStatus> {
  const { clientId, clientSecret } = await getGoogleOAuthCredentials();
  const hasOAuthApp = Boolean(clientId && clientSecret);
  const refreshToken = await getSetting("GOOGLE_CALENDAR_REFRESH_TOKEN");
  const accessToken = await getSetting("GOOGLE_CALENDAR_ACCESS_TOKEN");
  const email = await getSetting("GOOGLE_CALENDAR_EMAIL");

  return {
    hasOAuthApp,
    connected: Boolean(hasOAuthApp && (refreshToken || accessToken)),
    email,
  };
}

export async function disconnectGoogleCalendar(): Promise<void> {
  await deleteSetting("GOOGLE_CALENDAR_ACCESS_TOKEN");
  await deleteSetting("GOOGLE_CALENDAR_REFRESH_TOKEN");
  await deleteSetting("GOOGLE_CALENDAR_TOKEN_EXPIRY");
  await deleteSetting("GOOGLE_CALENDAR_EMAIL");
}

export async function listCalendarEvents(options?: {
  timeMin?: string;
  timeMax?: string;
  maxResults?: number;
}): Promise<{ connected: boolean; events: CalendarEventItem[]; error?: string }> {
  const token = await getValidAccessToken();
  if (!token) {
    return {
      connected: false,
      events: [],
      error: "Google Calendar is not connected. Connect it in Settings & Calendar.",
    };
  }

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const defaultEnd = new Date(startOfDay);
  defaultEnd.setDate(defaultEnd.getDate() + 7);

  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeMin: options?.timeMin || startOfDay.toISOString(),
    timeMax: options?.timeMax || defaultEnd.toISOString(),
    maxResults: String(options?.maxResults || 30),
  });

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return {
      connected: true,
      events: [],
      error: err?.error?.message || `Google Calendar API error (${res.status})`,
    };
  }

  const data = await res.json();
  const items = Array.isArray(data.items) ? data.items : [];
  const events: CalendarEventItem[] = items.map((ev: any) => ({
    id: ev.id,
    summary: ev.summary || "(Untitled Event)",
    description: ev.description || undefined,
    location: ev.location || undefined,
    start: ev.start?.dateTime || ev.start?.date || "",
    end: ev.end?.dateTime || ev.end?.date || "",
    isAllDay: Boolean(ev.start?.date && !ev.start?.dateTime),
    htmlLink: ev.htmlLink || undefined,
    status: ev.status || undefined,
  }));

  return { connected: true, events };
}

export async function createCalendarEvent(input: {
  summary: string;
  startTime: string;
  endTime?: string;
  description?: string;
  location?: string;
  recurrenceRule?: string;
}): Promise<{ ok: boolean; event?: CalendarEventItem; error?: string }> {
  const token = await getValidAccessToken();
  if (!token) {
    return {
      ok: false,
      error: "Google Calendar is not connected. Connect it in Settings & Calendar first.",
    };
  }

  const startDate = new Date(input.startTime);
  if (isNaN(startDate.getTime())) {
    return { ok: false, error: `Invalid startTime "${input.startTime}". Use ISO 8601 format (e.g. 2026-12-12T16:00:00).` };
  }

  let endDate = input.endTime ? new Date(input.endTime) : new Date(startDate.getTime() + 60 * 60 * 1000);
  if (isNaN(endDate.getTime())) {
    endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  }

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(input.startTime.trim());
  const payload: any = {
    summary: input.summary,
    description: input.description || undefined,
    location: input.location || undefined,
    start: isDateOnly ? { date: input.startTime.trim() } : { dateTime: startDate.toISOString() },
    end: isDateOnly
      ? { date: input.endTime && /^\d{4}-\d{2}-\d{2}$/.test(input.endTime.trim()) ? input.endTime.trim() : input.startTime.trim() }
      : { dateTime: endDate.toISOString() },
  };

  if (input.recurrenceRule) {
    const rrule = input.recurrenceRule.startsWith("RRULE:") ? input.recurrenceRule : `RRULE:${input.recurrenceRule}`;
    payload.recurrence = [rrule];
  }

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data?.error?.message || `Failed to create calendar event (${res.status})` };
  }

  return {
    ok: true,
    event: {
      id: data.id,
      summary: data.summary || input.summary,
      description: data.description,
      location: data.location,
      start: data.start?.dateTime || data.start?.date || "",
      end: data.end?.dateTime || data.end?.date || "",
      isAllDay: Boolean(data.start?.date && !data.start?.dateTime),
      htmlLink: data.htmlLink,
      status: data.status,
    },
  };
}

export async function deleteCalendarEvents(input: {
  eventIds?: string[];
  titlesOrQueries?: string[];
  daysAhead?: number;
  deleteAllUpcoming?: boolean;
}): Promise<{ ok: boolean; deletedCount: number; deletedSummaries: string[]; error?: string }> {
  const token = await getValidAccessToken();
  if (!token) {
    return {
      ok: false,
      deletedCount: 0,
      deletedSummaries: [],
      error: "Google Calendar is not connected.",
    };
  }

  const targets: Array<{ id: string; summary: string }> = [];
  const seen = new Set<string>();

  if (Array.isArray(input.eventIds)) {
    for (const id of input.eventIds) {
      const cleanId = String(id).trim();
      if (cleanId && !seen.has(cleanId)) {
        seen.add(cleanId);
        targets.push({ id: cleanId, summary: cleanId });
      }
    }
  }

  const queries = Array.isArray(input.titlesOrQueries)
    ? input.titlesOrQueries.map((q) => String(q).trim().toLowerCase()).filter(Boolean)
    : [];

  if (input.deleteAllUpcoming || queries.length > 0) {
    const now = new Date();
    const minDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const maxDate = new Date(now.getTime() + (input.daysAhead || 60) * 24 * 60 * 60 * 1000);
    const listed = await listCalendarEvents({
      timeMin: minDate.toISOString(),
      timeMax: maxDate.toISOString(),
      maxResults: 100,
    });
    if (!listed.connected || listed.error) {
      return {
        ok: false,
        deletedCount: 0,
        deletedSummaries: [],
        error: listed.error || "Google Calendar is not connected.",
      };
    }
    for (const ev of listed.events) {
      if (!ev.id || seen.has(ev.id)) continue;
      const summaryLower = (ev.summary || "").toLowerCase();
      const matches =
        input.deleteAllUpcoming || queries.some((q) => summaryLower.includes(q));
      if (matches) {
        seen.add(ev.id);
        targets.push({ id: ev.id, summary: ev.summary || ev.id });
      }
    }
  }

  if (targets.length === 0) {
    return { ok: true, deletedCount: 0, deletedSummaries: [] };
  }

  const deletedSummaries: string[] = [];
  let lastError = "";
  for (const target of targets) {
    try {
      const res = await fetch(
        `${GOOGLE_CALENDAR_API}/calendars/primary/events/${encodeURIComponent(target.id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok || res.status === 204 || res.status === 404 || res.status === 410) {
        deletedSummaries.push(target.summary);
      } else {
        const errData = await res.json().catch(() => ({}));
        lastError = errData?.error?.message || `Google Calendar DELETE failed (${res.status})`;
      }
    } catch (err: any) {
      lastError = err?.message || "Network error deleting Google Calendar event";
    }
  }

  if (deletedSummaries.length === 0 && lastError) {
    return {
      ok: false,
      deletedCount: 0,
      deletedSummaries: [],
      error: lastError,
    };
  }

  return {
    ok: true,
    deletedCount: deletedSummaries.length,
    deletedSummaries,
  };
}
