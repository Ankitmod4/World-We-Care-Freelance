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
 *
 * Learning material (the teacher and enrolled learners; [id] may be the slug):
 *   GET    /api/user/education/courses/[id]/materials            → MaterialsResponse (403 for anyone else)
 *   POST   /api/user/education/courses/[id]/materials            → { item } (teacher; multipart { file, title?, note?, sessionId? }
 *                                                                  or JSON MaterialLinkInput)
 *   PATCH  /api/user/education/courses/[id]/materials/[mid]      → { item } (teacher)
 *   DELETE /api/user/education/courses/[id]/materials/[mid]      → { ok } (teacher)
 *   POST   /api/user/education/courses/[id]/materials/[mid]/link → MaterialFileLink (a five-minute relative url)
 *
 * Module 4 completion (parts 7–10):
 *   GET/POST/DELETE …/courses/[id]/reviews                     → ReviewsResponse; POST …/reviews/[rid]/reply { reply }
 *   GET/POST …/courses/[id]/assignments; PATCH/DELETE …/assignments/[aid]
 *   POST …/assignments/[aid]/submit (JSON or multipart)        → { item: Assignment }
 *   GET  …/assignments/[aid]/submissions; POST …/submissions/[sid]/review → SubmissionsResponse (teacher)
 *   POST …/submissions/[sid]/link                              → MaterialFileLink
 *   GET  …/sessions/[sid]/classroom                            → ClassroomResponse
 *   GET/POST …/sessions/[sid]/messages; POST …/moderate        → ClassMessagesResponse
 *   GET  /api/user/education/learning/history                  → HistoryResponse
 *   GET  /api/user/education/students/[id]/report; PUT …/plan  → ChildReport
 *   GET  …/courses/[id]/performance                            → PerformanceResponse (teacher)
 */
import { useCallback, useState } from "react";
import { Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { xhrUpload } from "@/features/media/api/xhr-upload";
import { api, buildUrl, isApiError } from "@/lib/api";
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
  sort: "new" | "soon" | "popular" | "rating";
  /** "one-to-one" (a single place) or "group"; "" = any. */
  format: "" | "one-to-one" | "group";
  /** Only free courses. */
  free: boolean;
}

export const EMPTY_COURSE_FILTERS: CourseFilters = { category: "", language: "", level: "", audience: "", teacherId: "", q: "", sort: "new", format: "", free: false };

/** Teachers directory filters. Empty strings mean "no filter". */
export interface TeacherFilters {
  q: string;
  subject: string;
  /** ISO country code. */
  country: string;
  language: string;
  /** Only teachers verified to work with children. */
  children: boolean;
}

export const EMPTY_TEACHER_FILTERS: TeacherFilters = { q: "", subject: "", country: "", language: "", children: false };

/** Query keys for the module. ["education"] refreshes everything. */
export const educationKeys = {
  all: ["education"] as const,
  home: ["education", "home"] as const,
  categories: ["education", "categories"] as const,
  courses: ["education", "courses"] as const,
  courseList: (f: CourseFilters) => ["education", "courses", "list", f.category, f.language, f.level, f.audience, f.teacherId, f.q, f.sort, f.format, f.free] as const,
  course: (slugOrId: string) => ["education", "course", slugOrId] as const,
  teachers: ["education", "teachers"] as const,
  teacherList: (f: TeacherFilters) => ["education", "teachers", "list", f.q, f.subject, f.country, f.language, f.children] as const,
  teacher: (userId: string) => ["education", "teacher", userId] as const,
  learning: ["education", "learning"] as const,
  teaching: ["education", "teaching"] as const,
  profile: ["education", "teacher-profile"] as const,
  roster: (id: string) => ["education", "roster", id] as const,
  children: ["education", "children"] as const,
  attendance: (courseId: string, sessionId: string) => ["education", "attendance", courseId, sessionId] as const,
  materials: ["education", "materials"] as const,
  /** A course's learning material, under the slug or id the screen was opened with. */
  materialList: (slugOrId: string) => ["education", "materials", slugOrId] as const,
  reviews: (slugOrId: string) => ["education", "reviews", slugOrId] as const,
  assignments: ["education", "assignments"] as const,
  assignmentList: (slugOrId: string) => ["education", "assignments", slugOrId] as const,
  submissions: (slugOrId: string, assignmentId: string) => ["education", "assignments", slugOrId, "submissions", assignmentId] as const,
  classroom: (slugOrId: string, sessionId: string) => ["education", "classroom", slugOrId, sessionId] as const,
  classMessages: (slugOrId: string, sessionId: string) => ["education", "class-messages", slugOrId, sessionId] as const,
  history: ["education", "history"] as const,
  report: (childId: string) => ["education", "report", childId] as const,
  performance: (slugOrId: string) => ["education", "performance", slugOrId] as const,
};

/** A file picked for learning material. */
export interface PickedMaterialFile {
  uri: string;
  name: string;
  mimeType: string;
  /** Bytes, when the picker knows it. */
  size: number | null;
  /** The browser File (web document picker only). */
  file?: File;
}

export interface UploadMaterialInput {
  file: PickedMaterialFile;
  title?: string;
  note?: string;
  sessionId?: string;
  /** The recording of its class (a class marked recorded that has started). */
  isRecording?: boolean;
  onProgress?: (fraction: number) => void;
}

export interface SubmitWorkInput {
  learner?: string;
  text?: string;
  /** A new file to attach (replaces the one handed in before). */
  file?: PickedMaterialFile | null;
  /** Take the earlier file off. */
  removeFile?: boolean;
  onProgress?: (fraction: number) => void;
}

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
        format: f.format || undefined,
        free: f.free ? "1" : undefined,
        cursor: f.cursor,
      },
      signal,
    ),
  course: (slugOrId: string, signal?: AbortSignal) => api.get<Ed.CourseResponse>(`${BASE}/courses/${e(slugOrId)}`, undefined, signal),
  teachers: (f: TeacherFilters, cursor?: string, signal?: AbortSignal) =>
    api.get<Ed.TeachersResponse>(
      `${BASE}/teachers`,
      {
        q: f.q || undefined,
        subject: f.subject || undefined,
        country: f.country || undefined,
        language: f.language || undefined,
        children: f.children ? "1" : undefined,
        cursor,
      },
      signal,
    ),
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
  materials: (id: string, signal?: AbortSignal) => api.get<Ed.MaterialsResponse>(`${BASE}/courses/${e(id)}/materials`, undefined, signal),
  addMaterialLink: (id: string, b: Ed.MaterialLinkInput) => api.post<{ item: Ed.Material }>(`${BASE}/courses/${e(id)}/materials`, b),
  updateMaterial: (id: string, materialId: string, b: Ed.MaterialUpdateInput) => api.patch<{ item: Ed.Material }>(`${BASE}/courses/${e(id)}/materials/${e(materialId)}`, b),
  removeMaterial: (id: string, materialId: string) => api.delete<{ ok: true }>(`${BASE}/courses/${e(id)}/materials/${e(materialId)}`),
  materialLink: (id: string, materialId: string) => api.post<Ed.MaterialFileLink>(`${BASE}/courses/${e(id)}/materials/${e(materialId)}/link`),

  reviews: (id: string, cursor?: string, signal?: AbortSignal) => api.get<Ed.ReviewsResponse>(`${BASE}/courses/${e(id)}/reviews`, { cursor }, signal),
  saveReview: (id: string, b: Ed.ReviewInput) => api.post<Ed.ReviewsResponse>(`${BASE}/courses/${e(id)}/reviews`, b),
  deleteReview: (id: string) => api.delete<Ed.ReviewsResponse>(`${BASE}/courses/${e(id)}/reviews`),
  replyReview: (id: string, reviewId: string, reply: string) => api.post<Ed.ReviewsResponse>(`${BASE}/courses/${e(id)}/reviews/${e(reviewId)}/reply`, { reply }),

  assignments: (id: string, signal?: AbortSignal) => api.get<Ed.AssignmentsResponse>(`${BASE}/courses/${e(id)}/assignments`, undefined, signal),
  createAssignment: (id: string, b: Ed.AssignmentInput) => api.post<{ item: Ed.Assignment }>(`${BASE}/courses/${e(id)}/assignments`, b),
  updateAssignment: (id: string, aid: string, b: Partial<Ed.AssignmentInput>) => api.patch<{ item: Ed.Assignment }>(`${BASE}/courses/${e(id)}/assignments/${e(aid)}`, b),
  deleteAssignment: (id: string, aid: string) => api.delete<{ ok: true }>(`${BASE}/courses/${e(id)}/assignments/${e(aid)}`),
  submitJson: (id: string, aid: string, b: Ed.SubmitInput) => api.post<{ item: Ed.Assignment }>(`${BASE}/courses/${e(id)}/assignments/${e(aid)}/submit`, b),
  submissions: (id: string, aid: string, signal?: AbortSignal) =>
    api.get<Ed.SubmissionsResponse>(`${BASE}/courses/${e(id)}/assignments/${e(aid)}/submissions`, undefined, signal),
  reviewSubmission: (id: string, submissionId: string, b: Ed.ReviewSubmissionInput) =>
    api.post<Ed.SubmissionsResponse>(`${BASE}/courses/${e(id)}/submissions/${e(submissionId)}/review`, b),
  submissionLink: (id: string, submissionId: string) => api.post<Ed.MaterialFileLink>(`${BASE}/courses/${e(id)}/submissions/${e(submissionId)}/link`),

  classroom: (id: string, sid: string, signal?: AbortSignal) => api.get<Ed.ClassroomResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sid)}/classroom`, undefined, signal),
  classMessages: (id: string, sid: string, signal?: AbortSignal) =>
    api.get<Ed.ClassMessagesResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sid)}/messages`, undefined, signal),
  postClassMessage: (id: string, sid: string, b: Ed.ClassMessageInput) => api.post<Ed.ClassMessagesResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sid)}/messages`, b),
  moderateClass: (id: string, sid: string, b: Ed.ModerateClassInput) => api.post<Ed.ClassMessagesResponse>(`${BASE}/courses/${e(id)}/sessions/${e(sid)}/moderate`, b),

  history: (signal?: AbortSignal) => api.get<Ed.HistoryResponse>(`${BASE}/learning/history`, undefined, signal),
  report: (childId: string, signal?: AbortSignal) => api.get<Ed.ChildReport>(`${BASE}/students/${e(childId)}/report`, undefined, signal),
  savePlan: (childId: string, b: Ed.LearningPlanInput) => api.put<Ed.ChildReport>(`${BASE}/students/${e(childId)}/plan`, b),
  performance: (id: string, signal?: AbortSignal) => api.get<Ed.PerformanceResponse>(`${BASE}/courses/${e(id)}/performance`, undefined, signal),

  /** Hands in written work with a file (multipart, XHR like material uploads). */
  async submitWithFile(id: string, aid: string, { learner, text, file, removeFile, onProgress }: SubmitWorkInput): Promise<{ item: Ed.Assignment }> {
    const form = new FormData();
    if (learner) form.append("learner", learner);
    if (text !== undefined) form.append("text", text);
    if (removeFile) form.append("removeFile", "1");
    if (file) {
      if (Platform.OS === "web") {
        const blob = file.file ?? (await (await fetch(file.uri)).blob());
        form.append("file", blob, file.name);
      } else {
        form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
      }
    }
    return xhrUpload<{ item: Ed.Assignment }>(`${BASE}/courses/${e(id)}/assignments/${e(aid)}/submit`, form, { onProgress });
  },

  /** Sends one file (XHR: Expo's fetch can't stream local files). */
  async uploadMaterial(id: string, { file, title, note, sessionId, isRecording, onProgress }: UploadMaterialInput): Promise<{ item: Ed.Material }> {
    const form = new FormData();
    if (title?.trim()) form.append("title", title.trim());
    if (note?.trim()) form.append("note", note.trim());
    if (sessionId) form.append("sessionId", sessionId);
    if (isRecording) form.append("isRecording", "1");
    if (Platform.OS === "web") {
      const blob = file.file ?? (await (await fetch(file.uri)).blob());
      form.append("file", blob, file.name);
    } else {
      // React Native's FormData takes { uri, name, type } for files.
      form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    }
    return xhrUpload<{ item: Ed.Material }>(`${BASE}/courses/${e(id)}/materials`, form, { onProgress });
  },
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

/** Verified teachers, a cursor page at a time, with the countries that have teachers (first page). */
export function useTeachers(f: TeacherFilters) {
  const r = useInfiniteQuery({
    queryKey: educationKeys.teacherList(f),
    queryFn: ({ pageParam, signal }) => educationApi.teachers(f, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...r, items: r.data?.pages.flatMap((p) => p.items) ?? [], countries: r.data?.pages[0]?.countries ?? [] };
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
    mutationFn: (v: { sessionId: string; learner?: string; recordingConsent?: boolean }) =>
      educationApi.join(courseId, v.sessionId, { ...(v.learner ? { learner: v.learner } : {}), ...(v.recordingConsent ? { recordingConsent: true } : {}) }),
    onSuccess: (_, v) => {
      void qc.invalidateQueries({ queryKey: educationKeys.attendance(courseId, v.sessionId) });
      void qc.invalidateQueries({ queryKey: ["education", "classroom"] });
    },
  });
}

/** A recorded class answers 409 { code: "RECORDING_CONSENT" } until the learner agrees. */
export const needsRecordingConsent = (err: unknown) => isApiError(err) && err.status === 409 && err.code === "RECORDING_CONSENT";

/** Who joined one of your classes, out of how many are enrolled (the teacher). */
export const useAttendance = (courseId: string, sessionId: string, enabled = true) =>
  useQuery({
    queryKey: educationKeys.attendance(courseId, sessionId),
    queryFn: ({ signal }) => educationApi.attendance(courseId, sessionId, signal),
    enabled: !!courseId && !!sessionId && enabled,
  });

/* ── learning material ─────────────────────────────────────── */

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** What the server takes (it checks the bytes too): PDF, photos, Word, PowerPoint, Excel. */
export const MATERIAL_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", DOCX, PPTX, XLSX] as const;

const MATERIAL_EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  docx: DOCX,
  pptx: PPTX,
  xlsx: XLSX,
};

function materialMime(name: string, given: string | null | undefined): string {
  const g = (given ?? "").toLowerCase();
  if (g && g !== "application/octet-stream") return g;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return MATERIAL_EXT_MIME[ext] ?? (g || "application/octet-stream");
}

/** Opens the files picker (PDF, photo, Word, PowerPoint, Excel). Null when cancelled. */
export async function pickMaterialFile(): Promise<PickedMaterialFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: [...MATERIAL_MIME_TYPES], copyToCacheDirectory: true, multiple: false });
  if (res.canceled) return null;
  const a = res.assets[0];
  if (!a) return null;
  return { uri: a.uri, name: a.name || "file", mimeType: materialMime(a.name, a.mimeType), size: typeof a.size === "number" ? a.size : null, file: a.file };
}

/** Opens the photo library. Asks for a JPEG rendition so iPhone HEIC photos are accepted. Null when cancelled. */
export async function pickMaterialPhoto(): Promise<PickedMaterialFile | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 0.9,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (res.canceled) return null;
  const a = res.assets[0];
  if (!a) return null;
  const mimeType = a.mimeType && a.mimeType !== "image/heic" && a.mimeType !== "image/heif" ? a.mimeType : "image/jpeg";
  const ext = mimeType === "image/jpeg" ? "jpg" : (mimeType.split("/")[1] ?? "jpg");
  const name = a.fileName && !/\.hei[cf]$/i.test(a.fileName) ? a.fileName : `photo.${ext}`;
  return { uri: a.uri, name, mimeType, size: typeof a.fileSize === "number" ? a.fileSize : null };
}

/** Opens an address in the system browser; a relative one (a five-minute file link) goes to the API host. */
export async function openInBrowser(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(/^https?:\/\//i.test(url) ? url : buildUrl(url));
}

/** Opens a piece of learning material: a link as it is, a file through a five-minute link (no cookie needed). */
export async function openMaterial(courseId: string, m: Ed.Material): Promise<void> {
  if (m.kind === "LINK") {
    if (m.url) await openInBrowser(m.url);
    return;
  }
  const { url } = await educationApi.materialLink(courseId, m.id);
  await openInBrowser(url);
}

/** A course's learning material (the teacher and enrolled learners; 403 for anyone else). Takes the slug or the id. */
export const useMaterials = (slugOrId: string) =>
  useQuery({
    queryKey: educationKeys.materialList(slugOrId),
    queryFn: ({ signal }) => educationApi.materials(slugOrId, signal),
    enabled: !!slugOrId,
    // A lesson video still being prepared: look again every few seconds.
    refetchInterval: (q) => (q.state.data?.items.some((m) => m.video && ["UPLOADING", "QUEUED", "PROCESSING"].includes(m.video.status)) ? 4000 : false),
  });

/** Material changed: every material list, the course (its count) and My learning refetch. */
function refreshMaterials(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: educationKeys.materials });
  void qc.invalidateQueries({ queryKey: ["education", "course"] });
  void qc.invalidateQueries({ queryKey: educationKeys.learning });
}

function useMaterialAction<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => refreshMaterials(qc) });
}

/** Add a file (the teacher). */
export const useUploadMaterial = (courseId: string) => useMaterialAction((v: UploadMaterialInput) => educationApi.uploadMaterial(courseId, v));
/** Add a link (the teacher). */
export const useAddMaterialLink = (courseId: string) => useMaterialAction((b: Ed.MaterialLinkInput) => educationApi.addMaterialLink(courseId, b));
/** Change a material's title, note, class or (links) address. */
export const useUpdateMaterial = (courseId: string) =>
  useMaterialAction((v: { materialId: string; body: Ed.MaterialUpdateInput }) => educationApi.updateMaterial(courseId, v.materialId, v.body));
/** Remove a material for good. */
export const useRemoveMaterial = (courseId: string) => useMaterialAction((materialId: string) => educationApi.removeMaterial(courseId, materialId));

/* ── reviews (part 7) ──────────────────────────────────────── */

/** A course's reviews: the summary, your own and whether you can write one, then pages of reviews. Public. */
export function useReviews(slugOrId: string) {
  const r = useInfiniteQuery({
    queryKey: educationKeys.reviews(slugOrId),
    queryFn: ({ pageParam, signal }) => educationApi.reviews(slugOrId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!slugOrId,
  });
  return { ...r, first: r.data?.pages[0] ?? null, items: r.data?.pages.flatMap((p) => p.items) ?? [] };
}

/** Every review action returns the first page: the list starts over and the course's rating refreshes. */
function useReviewAction<V>(slugOrId: string, fn: (v: V) => Promise<Ed.ReviewsResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      qc.setQueryData(educationKeys.reviews(slugOrId), { pages: [data], pageParams: [undefined] });
      void qc.invalidateQueries({ queryKey: ["education", "course"] });
      void qc.invalidateQueries({ queryKey: educationKeys.courses });
      void qc.invalidateQueries({ queryKey: educationKeys.teachers });
      void qc.invalidateQueries({ queryKey: ["education", "teacher"] });
    },
  });
}

/** Write or change your review (1–5 stars, optional words). */
export const useSaveReview = (slugOrId: string) => useReviewAction(slugOrId, (b: Ed.ReviewInput) => educationApi.saveReview(slugOrId, b));
/** Remove your review. */
export const useDeleteReview = (slugOrId: string) => useReviewAction(slugOrId, (_: void) => educationApi.deleteReview(slugOrId));
/** The teacher's public reply ("" removes it). */
export const useReplyReview = (slugOrId: string) =>
  useReviewAction(slugOrId, (v: { reviewId: string; reply: string }) => educationApi.replyReview(slugOrId, v.reviewId, v.reply));

/* ── assignments and quizzes (part 8) ─────────────────────── */

/** A course's assignments and quizzes (the teacher and enrolled learners). */
export const useAssignments = (slugOrId: string) =>
  useQuery({ queryKey: educationKeys.assignmentList(slugOrId), queryFn: ({ signal }) => educationApi.assignments(slugOrId, signal), enabled: !!slugOrId });

function useAssignmentAction<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: educationKeys.assignments });
      void qc.invalidateQueries({ queryKey: educationKeys.learning });
      void qc.invalidateQueries({ queryKey: ["education", "report"] });
      void qc.invalidateQueries({ queryKey: ["education", "performance"] });
    },
  });
}

/** Set an assignment or a quiz (the teacher); enrolled learners are told. */
export const useCreateAssignment = (slugOrId: string) => useAssignmentAction((b: Ed.AssignmentInput) => educationApi.createAssignment(slugOrId, b));
/** Change one (a quiz's questions lock once someone has answered). */
export const useUpdateAssignment = (slugOrId: string) =>
  useAssignmentAction((v: { id: string; body: Partial<Ed.AssignmentInput> }) => educationApi.updateAssignment(slugOrId, v.id, v.body));
/** Delete one, with the work handed in. */
export const useDeleteAssignment = (slugOrId: string) => useAssignmentAction((id: string) => educationApi.deleteAssignment(slugOrId, id));
/** Answer a quiz or hand in written work (with or without a file). */
export const useSubmitWork = (slugOrId: string) =>
  useAssignmentAction((v: { id: string; answers?: number[] } & SubmitWorkInput) =>
    v.file || v.removeFile
      ? educationApi.submitWithFile(slugOrId, v.id, v)
      : educationApi.submitJson(slugOrId, v.id, { ...(v.learner ? { learner: v.learner } : {}), ...(v.text !== undefined ? { text: v.text } : {}), ...(v.answers ? { answers: v.answers } : {}) }),
  );

/** Every enrolled learner and their work on one assignment (the teacher). */
export const useSubmissions = (slugOrId: string, assignmentId: string, enabled = true) =>
  useQuery({
    queryKey: educationKeys.submissions(slugOrId, assignmentId),
    queryFn: ({ signal }) => educationApi.submissions(slugOrId, assignmentId, signal),
    enabled: !!slugOrId && !!assignmentId && enabled,
  });

/** Mark work: points and/or feedback. The learner is told. */
export function useReviewSubmission(slugOrId: string, assignmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { submissionId: string; body: Ed.ReviewSubmissionInput }) => educationApi.reviewSubmission(slugOrId, v.submissionId, v.body),
    onSuccess: (data) => {
      qc.setQueryData(educationKeys.submissions(slugOrId, assignmentId), data);
      void qc.invalidateQueries({ queryKey: educationKeys.assignmentList(slugOrId) });
      void qc.invalidateQueries({ queryKey: ["education", "performance"] });
    },
  });
}

/** Opens a handed-in file through a five-minute link. */
export async function openSubmissionFile(slugOrId: string, submissionId: string): Promise<void> {
  const { url } = await educationApi.submissionLink(slugOrId, submissionId);
  await openInBrowser(url);
}

/* ── the class page (part 9) ──────────────────────────────── */

/** True while this screen is the focused route (polling stops behind other screens). */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}

/** One class: where to join, recordings, the viewer's learners; attendance for the teacher. */
export const useClassroom = (slugOrId: string, sessionId: string) =>
  useQuery({
    queryKey: educationKeys.classroom(slugOrId, sessionId),
    queryFn: ({ signal }) => educationApi.classroom(slugOrId, sessionId, signal),
    enabled: !!slugOrId && !!sessionId,
  });

const CLASS_POLL_MS = 4000;

/** The class chat, polled every 4 seconds while the screen is open (the whole page: answered/hidden change too). */
export function useClassMessages(slugOrId: string, sessionId: string, enabled = true) {
  const focused = useScreenFocused();
  return useQuery({
    queryKey: educationKeys.classMessages(slugOrId, sessionId),
    queryFn: ({ signal }) => educationApi.classMessages(slugOrId, sessionId, signal),
    enabled: !!slugOrId && !!sessionId && enabled,
    refetchInterval: focused ? CLASS_POLL_MS : false,
  });
}

function useClassChatAction<V>(slugOrId: string, sessionId: string, fn: (v: V) => Promise<Ed.ClassMessagesResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      qc.setQueryData(educationKeys.classMessages(slugOrId, sessionId), data);
      void qc.invalidateQueries({ queryKey: educationKeys.classroom(slugOrId, sessionId) });
    },
  });
}

/** Post in the class chat (learners may ask a question; a parent posts for their child). */
export const usePostClassMessage = (slugOrId: string, sessionId: string) =>
  useClassChatAction(slugOrId, sessionId, (b: Ed.ClassMessageInput) => educationApi.postClassMessage(slugOrId, sessionId, b));
/** The teacher: close/open the chat, hide/show a message, mark a question answered. */
export const useModerateClass = (slugOrId: string, sessionId: string) =>
  useClassChatAction(slugOrId, sessionId, (b: Ed.ModerateClassInput) => educationApi.moderateClass(slugOrId, sessionId, b));

/* ── progress, history, children (part 10) ────────────────── */

/** Every place you or your children ever had, and every course payment. */
export const useLearningHistory = (enabled = true) => useQuery({ queryKey: educationKeys.history, queryFn: ({ signal }) => educationApi.history(signal), enabled });

/** One child's plan, courses with progress, classes, attendance and work (their parent). */
export const useChildReport = (childId: string, enabled = true) =>
  useQuery({ queryKey: educationKeys.report(childId), queryFn: ({ signal }) => educationApi.report(childId, signal), enabled: !!childId && enabled });

/** Save a child's learning plan; returns the report. */
export function useSavePlan(childId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Ed.LearningPlanInput) => educationApi.savePlan(childId, b),
    onSuccess: (data) => qc.setQueryData(educationKeys.report(childId), data),
  });
}

/** Your course's students, classes, attendance, work, rating and money (the teacher). */
export const useCoursePerformance = (slugOrId: string, enabled = true) =>
  useQuery({ queryKey: educationKeys.performance(slugOrId), queryFn: ({ signal }) => educationApi.performance(slugOrId, signal), enabled: !!slugOrId && enabled });
