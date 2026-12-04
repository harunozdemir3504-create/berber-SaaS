import {
  GET as runRemindersGet,
  POST as runRemindersPost,
} from "../sms-reminders/route";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * /api/cron/sms endpoint'i eski VatanSMS kalıntısı yerine
 * doğrudan Evolution API tabanlı /api/cron/sms-reminders motorunu çalıştırır.
 * Böylece hem /api/cron/sms hem /api/cron/sms-reminders aynı çift gönderim kilidini
 * (in-memory + Supabase reminderSent: true) ve aynı TR saat penceresini paylaşır.
 */
export async function GET() {
  return runRemindersGet();
}

export async function POST() {
  return runRemindersPost();
}
