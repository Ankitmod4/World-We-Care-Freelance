/**
 * Start-up work for the Node server. Loaded only from instrumentation.ts
 * when running on Node, so the edge build never sees these imports.
 */
import { productionConfigProblems } from "./lib/startup-check";
import { startEventReminders } from "./lib/event-reminders";
import { startLiveSweeper } from "./lib/live-streams";
import { recoverVideoQueue } from "./lib/video";
import { startRetention } from "./lib/retention";

// `next build` loads this too; the checks and jobs are for a running server.
if (process.env.NEXT_PHASE !== "phase-production-build") {
  if (process.env.NODE_ENV === "production") {
    const problems = productionConfigProblems();
    if (problems.length) {
      console.error(`\n[startup] The server can't start safely. Fix .env and restart:\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
      process.exit(1);
    }
  }

  startEventReminders();
  startLiveSweeper();
  startRetention();
  void recoverVideoQueue().catch((err) => console.warn("[video] recovery at start-up failed:", err));
}
