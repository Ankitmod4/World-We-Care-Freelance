/**
 * Education: courses, classes and teachers. Contract: the Education namespace
 * in @/types/api-types. Rules: worldwecare.com/src/lib/courses.ts and teachers.ts.
 *
 * Public (signed-in members get their own state):
 *   GET    /api/user/education                                   → HomeResponse
 *   GET    /api/user/education/courses?category=&language=&level=&audience=&teacherId=&q=&sort=&cursor=
 *                                                                → CourseListResponse
 *   GET    /api/user/education/courses/[slugOrId]                → CourseResponse
 *   GET    /api/user/education/teachers?q=&cursor=               → TeachersResponse
 *   GET    /api/user/education/teachers/[userId]                 → TeacherResponse
 *   GET    /api/public/course-categories                         → CategoriesResponse
 *
 * Members:
 *   POST   /api/user/education/courses/[id]/enroll { learner, parentConsent } → CourseResponse (enrol)
 *   DELETE /api/user/education/courses/[id]/enroll?learner=self|<child id>  → CourseResponse (leave)
 *   GET    /api/user/education/learning                          → LearningResponse
 *   POST   /api/user/education/courses/[id]/sessions/[sid]/join { learner? } → JoinResponse
 *          (enrolled learners from 15 minutes before to 15 minutes after; the teacher any time)
 *
 * Parents (accounts are 18+, so children are profiles on the parent's account):
 *   GET    /api/user/education/students                          → ChildrenResponse
 *   POST   /api/user/education/students { name, birthYear }      → ChildrenResponse
 *   PATCH  /api/user/education/students/[id] { name?, birthYear? } → ChildrenResponse
 *   DELETE /api/user/education/students/[id]                     → ChildrenResponse (their enrolments end)
 *
 * Verified teachers (others get 403 pointing to Settings → Verification):
 *   GET    /api/user/education/teaching                          → TeachingResponse
 *   GET    /api/user/education/teacher-profile                   → MyTeacherProfile
 *   PUT    /api/user/education/teacher-profile                   → MyTeacherProfile
 *   POST   /api/user/education/courses                           → CourseResponse
 *   PATCH  /api/user/education/courses/[id]                      → CourseResponse
 *   DELETE /api/user/education/courses/[id]                      → { ok }
 *   POST   /api/user/education/courses/[id]/submit               → CourseResponse
 *   POST   /api/user/education/courses/[id]/archive { archived } → CourseResponse
 *   POST   /api/user/education/courses/[id]/sessions             → CourseResponse
 *   PATCH  /api/user/education/courses/[id]/sessions/[sid]       → CourseResponse
 *   POST   /api/user/education/courses/[id]/sessions/[sid] { action: "cancel", reason? } → CourseResponse
 *   GET    /api/user/education/courses/[id]/roster               → RosterResponse
 *   GET    /api/user/education/courses/[id]/sessions/[sid]/attendance → AttendanceResponse
 *   POST   /api/user/education/courses/[id]/roster/[eid] { reason? } → RosterResponse
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Education as Ed } from "@/types/api-types";

const e = encodeURIComponent;
const BASE = "/api/user/education";

/** Catalogue filters. Empty strings mean "no filter". */
export interface CourseFilters {
  category: string;
  language: string;
  level: Ed.CourseLevel | "";
  audience: Ed.CourseAudience | "";
  teacherId: string;
  q: string;
  sort: "new" | "soon" | "popular";
}

export const EMPTY_COURSE_FILTERS: CourseFilters = { category: "", language: "", level: "", audience: "", teacherId: "", q: "", sort: "new" };

/** Query keys for the module. ["education"] refreshes everything. */
export const educationKeys = {
  all: ["education"] as const,
  home: ["education", "home"] as const,
  categories: ["education", "categories"] as const,
  courses: ["education", "courses"] as const,
  courseList: (f: CourseFilters) => ["education", "courses", "list", f.category, f.language, f.level, f.audience, f.teacherId, f.q, f.sort] as const,
  course: (slugOrId: string) => ["education", "course", slugOrId] as const,
  teachers: ["education", "teachers"] as const,
  teacherList: (q: string) => ["education", "teachers", "list", q] as const,
  teacher: (userId: string) => ["education", "teacher", userId] as const,
  learning: ["education", "learning"] as const,
  teaching: ["education", "teaching"] as const,
  profile: ["education", "teacher-profile"] as const,
  roster: (id: string) => ["education", "roster", id] as const,
  children: ["education", "children"] as const,
  attendance: (courseId: string, sessionId: string) => ["education", "attendance", courseId, sessionId] as const,
};

export const educationApi = {
  home: (signal?: AbortSignal) => api.get<Ed.HomeResponse>(BASE, undefined, signal),
  categories: (signal?: AbortSignal) => api.get<Ed.CategoriesResponse>("/api/public/course-categories", undefined, signal),
  courses: (f: Partial<CourseFilters> & { cursor?: string }, signal?: AbortSignal) =>
    api.get<Ed.CourseListResponse>(
      `${BASE}/courses`,
      {
        category: f.category || undefined,
        language: f.language || undefined,
        level: f.level || undefined,
        audience: f.audience || undefined,
        teacherId: f.teacherId || undefined,
        q: f.q || undefined,
        sort: f.sort && f.sort !== "new" ? f.sort : undefined,
        cursor: f.cursor,
      },
      signal,
    ),
  course: (slugOrId: string, signal?: AbortSignal) => api.get<Ed.CourseResponse>(`${BASE}/courses/${e(slugOrId)}`, undefined, signal),
  teachers: (q: string, cursor?: string, signal?: AbortSignal) => api.get<Ed.TeachersResponse>(`${BASE}/teachers`, { q: q || undefined, cursor }, signal),
  teacher: (userId: string, signal?: AbortSignal) => api.get<Ed.TeacherResponse>(`${BASE}/teachers/${e(userId)}`, undefined, signal),
  learning: (signal?: AbortSignal) => api.get<Ed.LearningResponse>(`${BASE}/learning`, undefined, signal),
  enroll: (id: string, b: Ed.EnrollRequest) => api.post<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/enroll`, b),
  leave: (id: string, learner: string) => api.delete<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/enroll?learner=${e(learner)}`),
  children: (signal?: AbortSignal) => api.get<Ed.ChildrenResponse>(`${BASE}/students`, undefined, signal),
  addChild: (b: Ed.ChildInput) => api.post<Ed.ChildrenResponse>(`${BASE}/students`, b),
  updateChild: (id: string, b: Partial<Ed.ChildInput>) => api.patch<Ed.ChildrenResponse>(`${BASE}/students/${e(id)}`, b),
  removeChild: (id: string) => api.delete<Ed.ChildrenResponse>(`${BASE}/students/${e(id)}`),
  teaching: (signal?: AbortSignal) => api.get<Ed.TeachingResponse>(`${BASE}/teaching`, undefined, signal),
  profile: (signal?: AbortSignal) => api.get<Ed.MyTeacherProfile>(`${BASE}/teacher-profile`, undefined, signal),
  saveProfile: (b: Ed.TeacherProfileInput) => api.put<Ed.MyTeacherProfile>(`${BASE}/teacher-profile`, b),
  create: (b: Ed.CourseInput) => api.post<Ed.CourseResponse>(`${BASE}/courses`, b),
  update: (id: string, b: Partial<Ed.CourseInput>) => api.patch<Ed.CourseResponse>(`${BASE}/courses/${e(id)}`, b),
  remove: (id: string) => api.delete<{ ok: true }>(`${BASE}/courses/${e(id)}`),
  submit: (id: string) => api.post<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/submit`),
  archive: (id: string, b: Ed.ArchiveRequest) => api.post<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/archive`, b),
  addSession: (id: string, b: Ed.SessionInput) => api.post<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/sessions`, b),
  updateSession: (id: string, sessionId: string, b: Partial<Ed.SessionInput>) => api.patch<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sessionId)}`, b),
  cancelSession: (id: string, sessionId: string, b: Ed.SessionCancelRequest) => api.post<Ed.CourseResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sessionId)}`, b),
  roster: (id: string, signal?: AbortSignal) => api.get<Ed.RosterResponse>(`${BASE}/courses/${e(id)}/roster`, undefined, signal),
  removeStudent: (id: string, enrollmentId: string, b: { reason?: string }) => api.post<Ed.RosterResponse>(`${BASE}/courses/${e(id)}/roster/${e(enrollmentId)}`, b),
  join: (id: string, sessionId: string, b: Ed.JoinRequest) => api.post<Ed.JoinResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sessionId)}/join`, b),
  attendance: (id: string, sessionId: string, signal?: AbortSignal) =>
    api.get<Ed.AttendanceResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sessionId)}/attendance`, undefined, signal),
};

const FIVE_MIN = 5 * 60_000;

/** Puts a fresh course in the cache under its id and slug; lists, home, learning and teaching refetch. */
function storeCourse(qc: QueryClient, item: Ed.CourseDetail) {
  qc.setQueryData(educationKeys.course(item.id), item);
  qc.setQueryData(educationKeys.course(item.slug), item);
  void qc.invalidateQueries({ queryKey: educationKeys.courses });
  void qc.invalidateQueries({ queryKey: educationKeys.home });
  void qc.invalidateQueries({ queryKey: educationKeys.learning });
  void qc.invalidateQueries({ queryKey: educationKeys.teaching });
}

/* ── catalogue ─────────────────────────────────────────────── */

/** Categories, Starting soon, New courses, the teacher count and your own state. */
export const useEducationHome = () => useQuery({ queryKey: educationKeys.home, queryFn: ({ signal }) => educationApi.home(signal) });

/** Course categories (public list, rarely changes). */
export const useCourseCategories = () =>
  useQuery({ queryKey: educationKeys.categories, queryFn: async ({ signal }) => (await educationApi.categories(signal)).categories, staleTime: FIVE_MIN });

/** The catalogue, a cursor page at a time. */
export function useCourses(f: CourseFilters) {
  const q = useInfiniteQuery({
    queryKey: educationKeys.courseList(f),
    queryFn: ({ pageParam, signal }) => educationApi.courses({ ...f, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [], unknownCategory: !!q.data?.pages[0]?.unknownCategory };
}

/** One course with its classes and what you may do (`me`). Takes the slug or the id. */
export const useCourse = (slugOrId: string) =>
  useQuery({ queryKey: educationKeys.course(slugOrId), queryFn: async ({ signal }) => (await educationApi.course(slugOrId, signal)).item, enabled: !!slugOrId });

/** Verified teachers, a cursor page at a time. */
export function useTeachers(q: string) {
  const r = useInfiniteQuery({
    queryKey: educationKeys.teacherList(q),
    queryFn: ({ pageParam, signal }) => educationApi.teachers(q, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...r, items: r.data?.pages.flatMap((p) => p.items) ?? [] };
}

/** A teacher's public profile and published courses. */
export const useTeacher = (userId: string) =>
  useQuery({ queryKey: educationKeys.teacher(userId), queryFn: ({ signal }) => educationApi.teacher(userId, signal), enabled: !!userId });

/** Your courses and upcoming classes. */
export const useLearning = () => useQuery({ queryKey: educationKeys.learning, queryFn: ({ signal }) => educationApi.learning(signal) });

/* ── course actions ────────────────────────────────────────── */

/** Every course action returns the course; this keeps the cache in step. */
function useCourseAction<V>(fn: (v: V) => Promise<Ed.CourseResponse>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: ({ item }) => storeCourse(qc, item) });
}

/** The learner key for the member themself. */
export const SELF_LEARNER = "self";

/** Enrol yourself or a child (`learner` = "self" or the child's id; a child needs `parentConsent: true`). */
export const useEnroll = (id: string) =>
  useCourseAction((v: { learner: string; parentConsent?: boolean }) => educationApi.enroll(id, v.learner === SELF_LEARNER ? { learner: v.learner } : { learner: v.learner, parentConsent: !!v.parentConsent }));
/** Take yourself or a child off a course. */
export const useLeaveCourse = (id: string) => useCourseAction((learner: string) => educationApi.leave(id, learner));

/* ── family ────────────────────────────────────────────────── */

/** Your children's profiles (first name and birth year). */
export const useChildren = (enabled = true) =>
  useQuery({ queryKey: educationKeys.children, queryFn: async ({ signal }) => (await educationApi.children(signal)).children, enabled });

/** Every family change returns the list; courses and My learning refetch (learners and enrolments move). */
function useFamilyAction<V>(fn: (v: V) => Promise<Ed.ChildrenResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: ({ children }) => {
      qc.setQueryData(educationKeys.children, children);
      void qc.invalidateQueries({ queryKey: ["education", "course"] });
      void qc.invalidateQueries({ queryKey: educationKeys.courses });
      void qc.invalidateQueries({ queryKey: educationKeys.learning });
      void qc.invalidateQueries({ queryKey: educationKeys.home });
    },
  });
}

/** Add a child (ages 3–17, up to 10). */
export const useAddChild = () => useFamilyAction((b: Ed.ChildInput) => educationApi.addChild(b));
/** Change a child's first name or birth year. */
export const useUpdateChild = () => useFamilyAction((v: { id: string; body: Partial<Ed.ChildInput> }) => educationApi.updateChild(v.id, v.body));
/** Remove a child's profile; their enrolments end. */
export const useRemoveChild = () => useFamilyAction((id: string) => educationApi.removeChild(id));

/* ── teaching ──────────────────────────────────────────────── */

/** Your own courses (any status) and your teacher status. */
export const useTeaching = () => useQuery({ queryKey: educationKeys.teaching, queryFn: ({ signal }) => educationApi.teaching(signal) });

/** Your teacher profile, for editing. */
export const useMyTeacherProfile = () => useQuery({ queryKey: educationKeys.profile, queryFn: ({ signal }) => educationApi.profile(signal) });

/** Save your teacher profile (PUT replaces every field). */
export function useSaveTeacherProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Ed.TeacherProfileInput) => educationApi.saveProfile(b),
    onSuccess: (data) => {
      qc.setQueryData(educationKeys.profile, data);
      void qc.invalidateQueries({ queryKey: educationKeys.teachers });
      void qc.invalidateQueries({ queryKey: ["education", "teacher"] });
    },
  });
}

/** Start a course (a DRAFT). */
export function useCreateCourse() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: Ed.CourseInput) => educationApi.create(b), onSuccess: ({ item }) => storeCourse(qc, item) });
}

/** Change your course (only the fields you send). */
export const useUpdateCourse = (id: string) => useCourseAction((b: Partial<Ed.CourseInput>) => educationApi.update(id, b));
/** Send a DRAFT or REJECTED course for review. */
export const useSubmitCourse = (id: string) => useCourseAction((_: void) => educationApi.submit(id));
/** Archive a published course, or put it back. */
export const useArchiveCourse = (id: string) => useCourseAction((archived: boolean) => educationApi.archive(id, { archived }));
/** Add a class. */
export const useAddSession = (id: string) => useCourseAction((b: Ed.SessionInput) => educationApi.addSession(id, b));
/** Change a class. */
export const useUpdateSession = (id: string) => useCourseAction((v: { sessionId: string; body: Partial<Ed.SessionInput> }) => educationApi.updateSession(id, v.sessionId, v.body));
/** Cancel a class; enrolled students are told. */
export const useCancelSession = (id: string) =>
  useCourseAction((v: { sessionId: string; reason?: string }) => educationApi.cancelSession(id, v.sessionId, { action: "cancel", ...(v.reason ? { reason: v.reason } : {}) }));

/** Delete a course that was never published and has no students. */
export function useDeleteCourse(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => educationApi.remove(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: educationKeys.course(id) });
      void qc.invalidateQueries({ queryKey: educationKeys.teaching });
      void qc.invalidateQueries({ queryKey: educationKeys.courses });
      void qc.invalidateQueries({ queryKey: educationKeys.home });
    },
  });
}

/** The students on your course. */
export const useRoster = (id: string, enabled = true) =>
  useQuery({ queryKey: educationKeys.roster(id), queryFn: async ({ signal }) => (await educationApi.roster(id, signal)).students, enabled: !!id && enabled });

/** Remove a student, with an optional reason they are told. */
export function useRemoveStudent(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { enrollmentId: string; reason?: string }) => educationApi.removeStudent(id, v.enrollmentId, v.reason ? { reason: v.reason } : {}),
    onSuccess: ({ students }) => {
      qc.setQueryData(educationKeys.roster(id), students);
      // The enrolment count on the course moves.
      void qc.invalidateQueries({ queryKey: educationKeys.course(id) });
      void qc.invalidateQueries({ queryKey: educationKeys.teaching });
    },
  });
}

/* ── joining classes ───────────────────────────────────────── */

/**
 * Join a class (records attendance once) → where to go: "/live/<slug>" or
 * the meeting link. `learner` is "self" or a child's id; the teacher sends none.
 */
export function useJoinClass(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { sessionId: string; learner?: string }) => educationApi.join(courseId, v.sessionId, v.learner ? { learner: v.learner } : {}),
    onSuccess: (_, v) => void qc.invalidateQueries({ queryKey: educationKeys.attendance(courseId, v.sessionId) }),
  });
}

/** Who joined one of your classes, out of how many are enrolled (the teacher). */
export const useAttendance = (courseId: string, sessionId: string, enabled = true) =>
  useQuery({
    queryKey: educationKeys.attendance(courseId, sessionId),
    queryFn: ({ signal }) => educationApi.attendance(courseId, sessionId, signal),
    enabled: !!courseId && !!sessionId && enabled,
  });
