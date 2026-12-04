/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startEventReminders } = await import("./lib/event-reminders");
    startEventReminders();
  }
}
