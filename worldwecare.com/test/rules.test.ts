/** Rules that are easy to break and hard to notice. `npm test`; needs no database. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { canOpenPage, apiRule, allows, ESCALATION_TEAMS } from "../src/lib/admin-permissions";
import { bannedWordsRegex } from "../src/lib/banned-words";
import { keptCents } from "../src/lib/donations";
import { dueReminder } from "../src/lib/event-reminders";
import { parseAmountToCents, splitFee } from "../src/lib/money";
import { publicError } from "../src/lib/public-error";
import { pageParam, sizeParam } from "../src/lib/query-params";
import { utcToZonedInput, zonedToUtc } from "../src/lib/timezone";
import { productionConfigProblems } from "../src/lib/startup-check";
import { buildConvertArgs, ffmpegTimeLimitMs, type ProbeResult } from "../src/lib/video";

test("banned words match whole words, in any language", () => {
  const hide = (text: string) => text.replace(bannedWordsRegex(["rude", "грубо", "坏"])!, "*");
  assert.equal(hide("That's RUDE."), "That's *.");
  assert.equal(hide("rudely prudent"), "rudely prudent");
  assert.equal(hide("это грубо!"), "это *!");
  assert.equal(hide("грубость"), "грубость");
  assert.equal(hide("很坏的"), "很*的");
  assert.equal(bannedWordsRegex([" "]), null);
});

test("event reminders go out once, a day and an hour before", () => {
  const now = new Date("2030-01-01T12:00:00Z");
  const due = (hours: number, sent: { day?: boolean; hour?: boolean } = {}) =>
    dueReminder({ startsAt: new Date(now.getTime() + hours * 3_600_000), dayReminderAt: sent.day ? now : null, hourReminderAt: sent.hour ? now : null }, now);
  assert.equal(due(30), null);
  assert.equal(due(23), "day");
  assert.equal(due(23, { day: true }), null);
  assert.equal(due(1), "hour");
  assert.equal(due(1, { hour: true }), null);
  assert.equal(due(-1), null);
});

test("people never see our own errors", () => {
  assert.equal(publicError(new Error("Post can't be empty.")), "Post can't be empty.");
  assert.equal(publicError(new TypeError("x is undefined"), "Try again."), "Try again.");
  assert.equal(publicError(Object.assign(new Error("ENOENT /srv/app"), { errno: -2 }), "Try again."), "Try again.");
  assert.equal(publicError("boom", "Try again."), "Try again.");
});

test("odd page numbers count as not given", () => {
  const sp = new URLSearchParams("page=-3&limit=abc&take=9999");
  assert.equal(pageParam(sp), undefined);
  assert.equal(sizeParam(sp, "limit"), undefined);
  assert.equal(sizeParam(sp, "take"), 500);
});

test("a refund comes off what a campaign raised", () => {
  const gift = { grossCents: 10_100, netCents: 10_000 };
  assert.equal(keptCents({ ...gift, refundedCents: 0 }), 10_100);
  assert.equal(keptCents({ ...gift, refundedCents: 5_000 }), 5_050);
  assert.equal(keptCents({ ...gift, refundedCents: 10_000 }), 0);
});

test("amounts and fees", () => {
  assert.equal(parseAmountToCents("12.50"), 1250);
  assert.equal(parseAmountToCents("abc"), null);
  const parts = Object.values(splitFee(1001, 250)).filter((v): v is number => typeof v === "number");
  assert.ok(parts.length > 0 && parts.every(Number.isInteger));
});

test("an event's local time survives the round trip", () => {
  const utc = zonedToUtc("2030-07-01T18:30", "America/New_York")!;
  assert.equal(utc.toISOString(), "2030-07-01T22:30:00.000Z");
  assert.equal(utcToZonedInput(utc, "America/New_York"), "2030-07-01T18:30");
});

test("uploaded videos lose their location and device details", () => {
  const phoneClip: ProbeResult = { hasVideo: true, container: "mov", videoCodec: "h264", pixFmt: "yuv420p", audioCodec: "aac", width: 1080, height: 1920, durationSec: 12 };
  const otherClip: ProbeResult = { ...phoneClip, videoCodec: "hevc" };
  for (const probe of [phoneClip, otherClip]) {
    const args = buildConvertArgs(probe, "in", "out");
    assert.equal(args[args.indexOf("-map_metadata") + 1], "-1");
  }
  assert.equal(ffmpegTimeLimitMs(0), 600_000);
  assert.equal(ffmpegTimeLimitMs(30 * 60), 30 * 60 * 8 * 1000);
});

test("a live server won't start on development secrets", () => {
  const good = { USER_SESSION_SECRET: "u".repeat(40), ADMIN_SESSION_SECRET: "a".repeat(40), DATABASE_URL: "mysql://db", APP_URL: "https://worldwecare.com" };
  assert.deepEqual(productionConfigProblems(good), []);
  assert.equal(productionConfigProblems({ ...good, USER_SESSION_SECRET: "dev-user-fallback-do-not-use-in-production" }).length, 1);
  assert.equal(productionConfigProblems({ ...good, ADMIN_SESSION_SECRET: good.USER_SESSION_SECRET }).length, 1);
  assert.equal(productionConfigProblems({ ...good, PAYMENTS_SECRET: "short" }).length, 1);
  assert.equal(productionConfigProblems({ ...good, APP_URL: "http://worldwecare.com" }).length, 1);
});

test("every team a support ticket can go to can open it", () => {
  for (const { key } of ESCALATION_TEAMS) {
    const admin = { isSuperAdmin: false, permissions: [key] };
    assert.ok(canOpenPage(admin, "/admin/support/some-ticket"), `${key}: page`);
    for (const method of ["GET", "PATCH"]) assert.ok(allows(admin, apiRule("/api/admin/support/some-ticket", method)), `${key}: ${method}`);
  }
  assert.equal(canOpenPage({ isSuperAdmin: false, permissions: ["members.view"] }, "/admin/support/some-ticket"), false);
});
