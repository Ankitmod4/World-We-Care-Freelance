/**
 * Learning plans, per-student progress, a parent's consents and calendar
 * files. Contract: the Education namespace in @/types/api-types.
 *
 *   GET  /api/user/education/learning/plan                     → MyPlanResponse
 *   PUT  /api/user/education/learning/plan (MyPlanInput)       → MyPlanResponse
 *   GET  /api/user/education/courses/[id]/student-progress     → StudentProgressResponse (the teacher)
 *   GET  /api/user/education/consents                          → ConsentsResponse (a parent)
 *   POST /api/user/education/consents/[enrollmentId] { action } → ConsentsResponse
 *   POST /api/user/education/calendar                          → CalendarLinkResponse (every upcoming class)
 *   POST /api/user/education/courses/[id]/sessions/[sid]/calendar → CalendarLinkResponse (one class)
 *
 * Calendar files open in the phone's browser through a ten-minute link
 * (the browser has no session), the same way "Download your data" does;
 * the phone then offers to add the classes to its calendar.
 */
import { useState } from "react";
import { Linking } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const e = encodeURIComponent;
const BASE = "/api/user/education";

export const learnerApi = {
  myPlan: (signal?: AbortSignal) => api.get<Ed.MyPlanResponse>(`${BASE}/learning/plan`, undefined, signal),
  saveMyPlan: (b: Ed.MyPlanInput) => api.put<Ed.MyPlanResponse>(`${BASE}/learning/plan`, b),
  studentProgress: (courseId: string, signal?: AbortSignal) =>
    api.get<Ed.StudentProgressResponse>(`${BASE}/courses/${e(courseId)}/student-progress`, undefined, signal),
  consents: (signal?: AbortSignal) => api.get<Ed.ConsentsResponse>(`${BASE}/consents`, undefined, signal),
  consentAction: (enrollmentId: string, b: Ed.ConsentActionRequest) => api.post<Ed.ConsentsResponse>(`${BASE}/consents/${e(enrollmentId)}`, b),
  myClassesLink: () => api.post<Ed.CalendarLinkResponse>(`${BASE}/calendar`, {}),
  classLink: (courseId: string, sessionId: string) =>
    api.post<Ed.CalendarLinkResponse>(`${BASE}/courses/${e(courseId)}/sessions/${e(sessionId)}/calendar`, {}),
};

export const learnerKeys = {
  myPlan: ["education", "my-plan"] as const,
  studentProgress: (courseId: string) => ["education", "student-progress", courseId] as const,
  consents: ["education", "consents"] as const,
};

export const useMyPlan = () => useQuery({ queryKey: learnerKeys.myPlan, queryFn: ({ signal }) => learnerApi.myPlan(signal) });

export function useSaveMyPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Ed.MyPlanInput) => learnerApi.saveMyPlan(b),
    onSuccess: (data) => qc.setQueryData(learnerKeys.myPlan, data),
  });
}

export const useStudentProgress = (courseId: string, enabled = true) =>
  useQuery({ queryKey: learnerKeys.studentProgress(courseId), queryFn: ({ signal }) => learnerApi.studentProgress(courseId, signal), enabled: !!courseId && enabled });

export const useConsents = (enabled = true) => useQuery({ queryKey: learnerKeys.consents, queryFn: ({ signal }) => learnerApi.consents(signal), enabled });

/** Withdraw consent (the child leaves the course) or stop agreeing to recordings. */
export function useConsentAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { enrollmentId: string; action: Ed.ConsentActionRequest["action"] }) => learnerApi.consentAction(v.enrollmentId, { action: v.action }),
    onSuccess: (data, v) => {
      qc.setQueryData(learnerKeys.consents, data);
      // A withdrawal changes the child's courses, reports and the learning page.
      if (v.action === "withdraw") void qc.invalidateQueries({ queryKey: ["education"] });
    },
  });
}

/** Open a calendar file: a short link from the server, opened in the phone's browser. */
export function useOpenCalendar() {
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (key: string, getLink: () => Promise<Ed.CalendarLinkResponse>) => {
    if (busy) return;
    setBusy(key);
    const t = getT();
    try {
      const { url } = await getLink();
      await Linking.openURL(url);
      toast(t("mobile.edu.cal.opened", "Your calendar file is opening in your browser."), "info");
    } catch (err) {
      toast(errorMessage(err, t("mobile.edu.cal.failed", "Couldn't make the calendar file. Try again.")), "error");
    } finally {
      setBusy(null);
    }
  };
  return {
    busy,
    myClasses: () => open("all", learnerApi.myClassesLink),
    oneClass: (courseId: string, sessionId: string) => open(sessionId, () => learnerApi.classLink(courseId, sessionId)),
  };
}
