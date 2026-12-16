/**
 * One-to-one booking (flexible schedules). Contract: the Education namespace
 * in @/types/api-types (AvailabilityResponse, CourseBookingsResponse,
 * BookingInboxResponse, Booking). Rules: worldwecare.com/src/lib/course-booking.ts.
 *
 *   GET  /api/user/education/availability                 → AvailabilityResponse (verified teachers)
 *   PUT  /api/user/education/availability { ranges, timezone? } → AvailabilityResponse
 *   GET  /api/user/education/courses/[id]/bookings        → CourseBookingsResponse (enrolled learners, the teacher)
 *   POST /api/user/education/courses/[id]/bookings { learner?, startsAt, note? } → CourseBookingsResponse
 *   GET  /api/user/education/bookings                     → BookingInboxResponse (the teacher)
 *   POST /api/user/education/bookings/[bookingId] { action: accept | decline | cancel, … } → { item }
 *
 * Accepting creates a private class for that learner, so the course (and
 * Learning) refetch after every answer.
 */
import { router, type Href } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Education as Ed } from "@/types/api-types";

const e = encodeURIComponent;
const BASE = "/api/user/education";

export const bookingKeys = {
  all: ["education", "booking"] as const,
  availability: ["education", "booking", "availability"] as const,
  inbox: ["education", "booking", "inbox"] as const,
  course: (slugOrId: string) => ["education", "booking", "course", slugOrId] as const,
};

export const bookingApi = {
  availability: (signal?: AbortSignal) => api.get<Ed.AvailabilityResponse>(`${BASE}/availability`, undefined, signal),
  saveAvailability: (b: Ed.AvailabilityInput) => api.put<Ed.AvailabilityResponse>(`${BASE}/availability`, b),
  course: (id: string, signal?: AbortSignal) => api.get<Ed.CourseBookingsResponse>(`${BASE}/courses/${e(id)}/bookings`, undefined, signal),
  request: (id: string, b: Ed.BookingRequestInput) => api.post<Ed.CourseBookingsResponse>(`${BASE}/courses/${e(id)}/bookings`, b),
  inbox: (signal?: AbortSignal) => api.get<Ed.BookingInboxResponse>(`${BASE}/bookings`, undefined, signal),
  act: (bookingId: string, b: Ed.BookingAction) => api.post<Ed.BookingResponse>(`${BASE}/bookings/${e(bookingId)}`, b),
};

/** Screens for booking (static routes beside /education/teach/[id]). */
export const bookingRoutes = {
  /** The teacher's requests. */
  inbox: () => router.push("/education/teach/bookings" as Href),
  /** The teacher's weekly availability. */
  availability: () => router.push("/education/teach/availability" as Href),
  /** A learner picks a time on a bookable course. */
  book: (slug: string) => router.push({ pathname: "/education/courses/book/[slug]", params: { slug } } as Href),
};

/** Your weekly availability (verified teachers). */
export const useAvailability = () => useQuery({ queryKey: bookingKeys.availability, queryFn: ({ signal }) => bookingApi.availability(signal) });

export function useSaveAvailability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Ed.AvailabilityInput) => bookingApi.saveAvailability(b),
    onSuccess: (data) => {
      qc.setQueryData(bookingKeys.availability, data);
      void qc.invalidateQueries({ queryKey: ["education", "booking", "course"] });
    },
  });
}

/** Free times and your requests on one course. */
export const useCourseBookings = (slugOrId: string, enabled = true) =>
  useQuery({ queryKey: bookingKeys.course(slugOrId), queryFn: ({ signal }) => bookingApi.course(slugOrId, signal), enabled: !!slugOrId && enabled });

/** Ask for a time. */
export function useRequestBooking(slugOrId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Ed.BookingRequestInput) => bookingApi.request(slugOrId, b),
    onSuccess: (data) => {
      qc.setQueryData(bookingKeys.course(slugOrId), data);
      void qc.invalidateQueries({ queryKey: bookingKeys.inbox });
    },
  });
}

/** The teacher's inbox. */
export const useBookingInbox = (enabled = true) => useQuery({ queryKey: bookingKeys.inbox, queryFn: ({ signal }) => bookingApi.inbox(signal), enabled });

/** Accept, decline or cancel; the course, Learning and every booking list refetch. */
export function useBookingAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: Ed.BookingAction }) => bookingApi.act(v.id, v.body),
    onSuccess: ({ item }) => {
      void qc.invalidateQueries({ queryKey: bookingKeys.all });
      void qc.invalidateQueries({ queryKey: ["education", "course", item.course.id] });
      void qc.invalidateQueries({ queryKey: ["education", "course", item.course.slug] });
      void qc.invalidateQueries({ queryKey: ["education", "learning"] });
    },
  });
}
