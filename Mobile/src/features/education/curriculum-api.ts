/**
 * Curriculum (modules, lessons, self-paced courses) and lesson videos.
 * Contract: Education.Curriculum* / LessonDetail / LessonVideo in @/types/api-types.
 * Rules: worldwecare.com/src/lib/course-curriculum.ts and lesson-video.ts.
 *
 *   GET    /api/user/education/courses/[id]/curriculum?learner=          → CurriculumResponse (public outline; ticks for learners)
 *   PUT    …/curriculum { modules } | { moduleId, lessons }             → { curriculum } (teacher: new order)
 *   POST   …/curriculum/modules · PATCH/DELETE …/modules/[moduleId]     → { curriculum }
 *   POST   …/curriculum/lessons · PATCH/DELETE …/lessons/[lessonId]     → { curriculum }
 *   PATCH  …/curriculum/classes/[sessionId] { moduleId }                → { curriculum }
 *   GET    …/curriculum/lessons/[lessonId]?learner=                     → LessonDetail (teacher and enrolled learners)
 *   POST   …/curriculum/lessons/[lessonId]/done { learner?, done? }     → LessonDoneResponse
 *   POST   …/materials/video?title=&note=&sessionId= (raw video body)   → { item: Material } (teacher; ≤500 MB)
 *   POST   …/materials/[materialId]/link                                → MaterialFileLink (a VIDEO: signed address for the player)
 */
import { Platform } from "react-native";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { pickMemberVideo, type PickedVideo } from "@/features/media/api/video-api";
import { xhrUpload, type XhrUploadOptions } from "@/features/media/api/xhr-upload";
import { ApiError, api } from "@/lib/api";
import type { Education as Ed } from "@/types/api-types";
import { educationKeys } from "./api";

const e = encodeURIComponent;
const BASE = "/api/user/education/courses";

export const curriculumKeys = {
  all: ["education", "curriculum"] as const,
  curriculum: (slugOrId: string, learner: string | null) => ["education", "curriculum", slugOrId, learner ?? ""] as const,
  lesson: (slugOrId: string, lessonId: string, learner: string | null) => ["education", "curriculum", "lesson", slugOrId, lessonId, learner ?? ""] as const,
  videoLink: (courseId: string, materialId: string) => ["education", "lesson-video-link", courseId, materialId] as const,
};

export const curriculumApi = {
  get: (id: string, learner: string | null, signal?: AbortSignal) =>
    api.get<Ed.CurriculumResponse>(`${BASE}/${e(id)}/curriculum`, { learner: learner ?? undefined }, signal),
  lesson: (id: string, lessonId: string, learner: string | null, signal?: AbortSignal) =>
    api.get<Ed.LessonDetail>(`${BASE}/${e(id)}/curriculum/lessons/${e(lessonId)}`, { learner: learner ?? undefined }, signal),
  done: (id: string, lessonId: string, b: Ed.LessonDoneRequest) => api.post<Ed.LessonDoneResponse>(`${BASE}/${e(id)}/curriculum/lessons/${e(lessonId)}/done`, b),
  order: (id: string, b: Ed.CurriculumOrderInput) => api.put<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum`, b),
  addModule: (id: string, b: Ed.ModuleInput) => api.post<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/modules`, b),
  updateModule: (id: string, moduleId: string, b: Partial<Ed.ModuleInput>) => api.patch<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/modules/${e(moduleId)}`, b),
  removeModule: (id: string, moduleId: string) => api.delete<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/modules/${e(moduleId)}`),
  addLesson: (id: string, b: Ed.LessonInput) => api.post<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/lessons`, b),
  updateLesson: (id: string, lessonId: string, b: Partial<Ed.LessonInput>) => api.patch<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/lessons/${e(lessonId)}`, b),
  removeLesson: (id: string, lessonId: string) => api.delete<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/lessons/${e(lessonId)}`),
  classModule: (id: string, sessionId: string, moduleId: string | null) =>
    api.patch<Ed.CurriculumMutationResponse>(`${BASE}/${e(id)}/curriculum/classes/${e(sessionId)}`, { moduleId }),
  videoLink: (id: string, materialId: string) => api.post<Ed.MaterialFileLink>(`${BASE}/${e(id)}/materials/${e(materialId)}/link`),
};

/* ── reading ─────────────────────────────────────────────────── */

/** The course's curriculum; `learner` picks whose ticks a parent sees. */
export const useCurriculum = (slugOrId: string, learner: string | null = null, enabled = true) =>
  useQuery({
    queryKey: curriculumKeys.curriculum(slugOrId, learner),
    queryFn: ({ signal }) => curriculumApi.get(slugOrId, learner, signal),
    enabled: !!slugOrId && enabled,
    // Switching learners keeps the outline on screen while their ticks load.
    placeholderData: keepPreviousData,
  });

export const useLesson = (slugOrId: string, lessonId: string, learner: string | null = null) =>
  useQuery({
    queryKey: curriculumKeys.lesson(slugOrId, lessonId, learner),
    queryFn: ({ signal }) => curriculumApi.lesson(slugOrId, lessonId, learner, signal),
    enabled: !!slugOrId && !!lessonId,
    placeholderData: keepPreviousData,
    // A lesson video that is still converting: look again every few seconds.
    refetchInterval: (q) => (isConverting(q.state.data?.lesson.material?.video) ? 5000 : false),
  });

/** Ticks changed: curricula, lessons, progress on My learning and children's reports refetch. */
function refreshProgress(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: curriculumKeys.all });
  void qc.invalidateQueries({ queryKey: educationKeys.learning });
  void qc.invalidateQueries({ queryKey: educationKeys.history });
  void qc.invalidateQueries({ queryKey: ["education", "report"] });
}

export function useMarkLessonDone(slugOrId: string, lessonId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: Ed.LessonDoneRequest) => curriculumApi.done(slugOrId, lessonId, b), onSuccess: () => refreshProgress(qc) });
}

/* ── the teacher ─────────────────────────────────────────────── */

/** Every write answers with the whole curriculum: store it, and let other views refetch. */
export function useCurriculumAction<V>(slugOrId: string, fn: (v: V) => Promise<Ed.CurriculumMutationResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: ({ curriculum }) => {
      qc.setQueryData(curriculumKeys.curriculum(slugOrId, null), curriculum);
      void qc.invalidateQueries({ queryKey: curriculumKeys.all });
      void qc.invalidateQueries({ queryKey: ["education", "course"] });
    },
  });
}

/* ── lesson videos ───────────────────────────────────────────── */

export const isConverting = (v: Ed.LessonVideo | null | undefined) => !!v && (v.status === "UPLOADING" || v.status === "QUEUED" || v.status === "PROCESSING");

/**
 * A signed address for the native player (and its poster), minted for this
 * member and valid for a few hours. Only once the video is READY.
 */
export const useLessonVideoLink = (courseId: string, material: Ed.Material | null | undefined) =>
  useQuery({
    queryKey: curriculumKeys.videoLink(courseId, material?.id ?? ""),
    queryFn: () => curriculumApi.videoLink(courseId, material!.id),
    enabled: !!courseId && !!material && material.kind === "VIDEO" && material.video?.status === "READY",
    // Well inside the link's lifetime, so a paused lesson can still seek.
    staleTime: 60 * 60_000,
    gcTime: 2 * 60 * 60_000,
  });

export { pickMemberVideo as pickLessonVideo, type PickedVideo };

/** Sends the video as the raw request body (like member videos) and returns the new material. */
export async function uploadLessonVideo(
  courseId: string,
  v: PickedVideo,
  meta: { title?: string; sessionId?: string },
  opts: Pick<XhrUploadOptions, "onProgress" | "signal"> = {},
): Promise<Ed.Material> {
  const body = Platform.OS === "web" ? await (await fetch(v.uri)).blob() : { uri: v.uri };
  const q = [meta.title?.trim() ? `title=${e(meta.title.trim())}` : "", meta.sessionId ? `sessionId=${e(meta.sessionId)}` : ""].filter(Boolean).join("&");
  const res = await xhrUpload<{ item?: Ed.Material; error?: string }>(`${BASE}/${e(courseId)}/materials/video${q ? `?${q}` : ""}`, body, {
    ...opts,
    headers: {
      "Content-Type": v.mimeType || "application/octet-stream",
      "x-filename": encodeURIComponent(v.name.slice(0, 200)),
    },
  });
  if (!res.item) throw new ApiError(500, res.error ?? "Upload failed");
  return res.item;
}

/** After an upload: material lists and the course's count refetch. */
export function refreshAfterVideo(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: educationKeys.materials });
  void qc.invalidateQueries({ queryKey: ["education", "course"] });
  void qc.invalidateQueries({ queryKey: curriculumKeys.all });
}
