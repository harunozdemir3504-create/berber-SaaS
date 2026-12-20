/**
 * Next.js Sunucu Başlangıç Kancası (PM2 / Node.js Runtime)
 * Tüm iPhone / tarayıcı ekranları kilitli veya kapalı olsa dahi sunucu tarafında
 * her 2 dakikada bir WhatsApp randevu hatırlatma tarayıcısını güvenli şekilde çalıştırır.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const globalForCron = globalThis as unknown as {
    __vipBarberServerReminderTimerStarted?: boolean;
  };

  if (globalForCron.__vipBarberServerReminderTimerStarted) {
    return;
  }
  globalForCron.__vipBarberServerReminderTimerStarted = true;

  const SERVER_REMINDER_INTERVAL_MS = 2 * 60 * 1000; // 2 dakika

  const runTick = async () => {
    try {
      const mod = await import("@/app/api/cron/sms-reminders/route");
      await mod.POST();
    } catch (err) {
      console.warn("[Server Reminder Scheduler Tick Warning]:", err);
    }
  };

  const initialTimer = setTimeout(() => {
    void runTick();
  }, 15_000);
  if (typeof initialTimer.unref === "function") {
    initialTimer.unref();
  }

  const interval = setInterval(() => {
    void runTick();
  }, SERVER_REMINDER_INTERVAL_MS);
  if (typeof interval.unref === "function") {
    interval.unref();
  }
}
