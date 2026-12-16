/**
 * Education moderation (education.manage) beyond course review:
 *
 *   Course reviews. Every course's reviews, hidden ones included: one course
 *   (`courseReviews`) or the newest across all courses (`recentReviews`). Hide
 *   with a reason (3+ characters; the writer is told) or show again. Mirrors
 *   the website admin's Reviews card on a course.
 *
 *   Teacher profile changes. A verified teacher's edits to their public
 *   profile go live at once; the team then marks them fine ("approve") or puts
 *   them back ("revert", reason 5+ characters, the teacher is told).
 *
 * Contract: the Education namespace in @/types/api-types and
 * worldwecare.com/src/lib/course-reviews-admin.ts, course-reviews.ts and
 * teacher-profile-review.ts.
 */
import { api } from "@/lib/api";
import type { Education as Ed } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

export interface RecentReviewsQuery {
  filter?: Ed.RecentReviewFilter;
  q?: string;
  page?: number;
  perPage?: number;
}

export const eduModerationAdmin = {
  recentReviews: (q: RecentReviewsQuery) => api.get<Ed.AdminRecentReviewsResponse>("/api/admin/education/reviews", { ...q }),
  courseReviews: (courseId: string) => api.get<Ed.AdminReviewsResponse>(`/api/admin/education/courses/${id$(courseId)}/reviews`),
  /** Answers with that course's reviews. */
  moderateReview: (courseId: string, reviewId: string, b: Ed.ReviewModerationRequest) =>
    api.post<Ed.AdminReviewsResponse>(`/api/admin/education/courses/${id$(courseId)}/reviews/${id$(reviewId)}`, b),

  teacherChanges: (page = 1, perPage = 20) => api.get<Ed.TeacherProfileChangesResponse>("/api/admin/education/teacher-profiles", { page, perPage }),
  teacherChangeCount: () => api.get<Ed.TeacherProfileChangeCount>("/api/admin/education/teacher-profiles/count"),
  teacherProfile: (userId: string) => api.get<Ed.TeacherProfileReview>(`/api/admin/education/teacher-profiles/${id$(userId)}`),
  decideTeacherProfile: (userId: string, b: Ed.TeacherProfileDecisionRequest) =>
    api.post<Ed.TeacherProfileReview>(`/api/admin/education/teacher-profiles/${id$(userId)}`, b),
};
