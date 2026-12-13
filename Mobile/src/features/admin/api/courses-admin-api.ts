/**
 * Education course review (education.manage). Every new course waits for a
 * reviewer before it is published; an admin can publish it, send it back
 * with a note, take a published course down (students are told) or restore it.
 * Contract: the Education namespace in @/types/api-types (the AdminCourse*
 * types) and worldwecare.com/src/lib/courses-admin.ts.
 * Course categories go through categoriesAdmin with the "course" kind.
 * The decision answers with the whole course (AdminCourseDetail).
 */
import { api } from "@/lib/api";
import type { Education as Ed } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

export interface CourseAdminListQuery {
  /** Default PENDING. */
  filter?: Ed.CourseAdminFilter;
  q?: string;
  page?: number;
  perPage?: number;
}

export const coursesAdmin = {
  list: (q: CourseAdminListQuery) => api.get<Ed.AdminCourseListResponse>("/api/admin/education/courses", { ...q }),
  get: (id: string) => api.get<Ed.AdminCourseDetail>(`/api/admin/education/courses/${id$(id)}`),
  /** `reject` and `remove` need a reason (≥5 characters); the teacher reads it. */
  decide: (id: string, b: Ed.CourseDecisionRequest) => api.post<Ed.AdminCourseDetail>(`/api/admin/education/courses/${id$(id)}/decision`, b),
};
