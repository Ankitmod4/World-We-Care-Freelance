/**
 * GET /api/admin/dashboard — the counters behind /admin.
 *
 * Same queries as the web dashboard page (src/app/admin/(dashboard)/
 * page.tsx) plus the review-queue counts each area's list endpoint
 * reports, so the mobile console can render its home screen in one
 * request instead of nine. Any admin role.
 */
import { NextRequest, NextResponse } from "next/server";
import { ReportStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { openCommentReportCount } from "@/lib/comment-reports";
import { pendingVerificationCount } from "@/lib/verifications";
import { pendingConfessionCount } from "@/lib/confessions-admin";
import { openConfessionReportCount } from "@/lib/confession-reports";
import { aidAttentionCounts } from "@/lib/aid-admin";
import { pendingCourseCount } from "@/lib/courses-admin";
import { teacherProfileChangeCount } from "@/lib/teacher-profile-review";
import { supportQueueCounts } from "@/lib/support";
import { allows } from "@/lib/admin-permissions";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * DAY);
  const threeDaysAgo = new Date(now.getTime() - 3 * DAY);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const [
    total,
    last7Days,
    previous7Days,
    unverifiedOver3Days,
    activeAdmins,
    publishedPosts,
    postsToday,
    publishedComments,
    openReports,
    resolvedLast7Days,
    activeCountries,
    activeStates,
    pendingEvents,
    pendingPlaces,
    openPlaceReports,
    openCommentReports,
    pendingGratitude,
    pendingHeroes,
    pendingCampaigns,
    pendingPetitions,
    recentSignups,
    recentPosts,
    recentReports,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
    prisma.user.count({ where: { createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } } }),
    prisma.user.count({ where: { emailVerifiedAt: null, createdAt: { lt: threeDaysAgo } } }),
    prisma.adminUser.count({ where: { isActive: true } }),
    prisma.post.count({ where: { status: "PUBLISHED" } }),
    prisma.post.count({ where: { status: "PUBLISHED", createdAt: { gte: startOfToday } } }),
    prisma.postComment.count({ where: { status: "PUBLISHED" } }),
    prisma.postReport.count({ where: { status: ReportStatus.OPEN } }),
    prisma.postReport.count({
      where: {
        status: { in: [ReportStatus.RESOLVED, ReportStatus.DISMISSED] },
        resolvedAt: { gte: sevenDaysAgo },
      },
    }),
    prisma.country.count({ where: { isActive: true } }),
    prisma.state.count({ where: { isActive: true } }),
    prisma.event.count({ where: { status: "PENDING" } }),
    prisma.place.count({ where: { status: "PENDING" } }),
    prisma.placeReport.count({ where: { status: "OPEN" } }),
    openCommentReportCount(),
    prisma.gratitudeEntry.count({ where: { status: "PENDING" } }),
    prisma.townHero.count({ where: { status: "PENDING" } }),
    prisma.campaign.count({ where: { status: "PENDING" } }),
    prisma.petition.count({ where: { status: "PENDING" } }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, displayName: true, email: true, createdAt: true, emailVerifiedAt: true },
    }),
    prisma.post.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, body: true, authorNameSnapshot: true, isAnonymous: true, createdAt: true },
    }),
    prisma.postReport.findMany({
      where: { status: ReportStatus.OPEN },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        postId: true,
        reason: true,
        createdAt: true,
        reporter: { select: { displayName: true } },
        post: { select: { body: true } },
      },
    }),
  ]);

  const verifiedRate =
    total === 0 ? 0 : Math.round(((total - unverifiedOver3Days) / total) * 100);

  return NextResponse.json(
    {
      users: { total, last7Days, previous7Days, unverifiedOver3Days, verifiedRate },
      admins: { active: activeAdmins },
      posts: { published: publishedPosts, today: postsToday, publishedComments },
      reports: { open: openReports, resolvedLast7Days },
      geography: { activeCountries, activeStates },
      queues: {
        postReports: openReports,
        events: pendingEvents,
        places: pendingPlaces,
        placeReports: openPlaceReports,
        commentReports: openCommentReports,
        gratitude: pendingGratitude,
        heroes: pendingHeroes,
        campaigns: pendingCampaigns,
        petitions: pendingPetitions,
        // Only the kinds this admin's roles review.
        verifications: await pendingVerificationCount(auth),
        // The Confession Wall: held confessions, and open reports on it.
        confessions: await pendingConfessionCount(),
        confessionReports: await openConfessionReportCount(),
        // Cavalry help requests and incidents, in the sections this admin moderates.
        ...(await aidAttentionCounts(auth).then((c) => ({ cavalryPending: c.pending, cavalryReported: c.reported }))),
        // Courses waiting for review; 0 for admins who don't review them.
        coursesPending: allows(auth, "education.manage") ? await pendingCourseCount() : 0,
        // Verified teachers' profile edits the Education team hasn't looked at yet.
        teacherProfileChanges: allows(auth, "education.manage") ? await teacherProfileChangeCount() : 0,
        // Support tickets waiting for the team, in what this admin may see.
        ...(await supportQueueCounts(auth).then((c) => ({ supportOpen: c.open, supportMine: c.mine }))),
      },
      recent: {
        // Members' emails and post text only for the roles that look after them (the page filters the same way).
        signups: !allows(auth, "members.view") ? [] : recentSignups.map((u) => ({
          id: u.id,
          displayName: u.displayName,
          email: u.email,
          createdAt: u.createdAt.toISOString(),
          verified: u.emailVerifiedAt !== null,
        })),
        posts: !allows(auth, "community.posts") ? [] : recentPosts.map((p) => ({
          id: p.id,
          // Anonymous posts never expose the author, even to the dashboard list.
          author: p.isAnonymous ? null : p.authorNameSnapshot,
          isAnonymous: p.isAnonymous,
          snippet: p.body.slice(0, 200),
          createdAt: p.createdAt.toISOString(),
        })),
        reports: !allows(auth, "community.posts") ? [] : recentReports.map((r) => ({
          id: r.id,
          postId: r.postId,
          reason: r.reason,
          reporter: r.reporter?.displayName ?? null,
          snippet: r.post.body.slice(0, 200),
          createdAt: r.createdAt.toISOString(),
        })),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
