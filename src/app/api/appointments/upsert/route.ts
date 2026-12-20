import { NextResponse } from "next/server";
import { ensureAppointmentMergedOnServer } from "@/lib/appStateSync";
import type { AdminAlert, Appointment } from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * POST /api/appointments/upsert
 * İstemciden `keepalive: true` ile çağrılan hafif (~1 KB) uç nokta.
 * iOS Safari'de berber veya müşteri randevuyu kaydettiği salise ekranı kilitlese veya
 * uygulamayı arka plana atsa dahi sunucu tarafında randevunun `app_state` içine
 * diğer randevuları ezmeden güvenli şekilde birleştirilmesini garanti eder.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const shopSlug = String(body?.shopSlug || "").trim();
    const appointment = body?.appointment as Appointment | undefined;
    const alert = (body?.alert as AdminAlert | undefined) || null;
    const depositStatDelta =
      (body?.depositStatDelta as
        | { savedRevenue: number; preventedNoShows: number }
        | undefined) || null;

    if (!shopSlug || !appointment || !appointment.id) {
      return NextResponse.json(
        { ok: false, error: "shopSlug ve appointment zorunludur." },
        { status: 400 }
      );
    }

    const res = await ensureAppointmentMergedOnServer({
      shopSlug,
      appointment,
      alert,
      depositStatDelta,
    });

    return NextResponse.json(res, { status: res.ok ? 200 : 500 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Beklenmeyen sunucu hatası",
      },
      { status: 500 }
    );
  }
}
