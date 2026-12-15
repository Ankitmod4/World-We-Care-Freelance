import { router, type Href } from "expo-router";

export * from "./api";
export { AUDIENCE, AUDIENCES, CLASSES_LIVE_CATEGORY, COURSE_LIMITS, FAMILY_LIMITS, COURSE_FORMATS, COURSE_SORTS, COURSE_STATUS, DURATIONS, LEVEL, LEVELS, SESSION_STATUS, childBirthYears } from "./labels";
export { classDay, classWhen, clock, coursePrice, courseWebPath, dayLabel, deviceTimeZone, differentZone, durationLabel, timeZones, zoneCity, zoneWithOffset } from "./format";
export { CourseCard, type CourseCardProps } from "./components/CourseCard";
export { SessionRow, type SessionRowProps } from "./components/SessionRow";
export { TeacherCard, teacherCountry } from "./components/TeacherCard";
export { TimeZoneField, type TimeZoneFieldProps } from "./components/TimeZoneField";
export { SessionForm, type SessionFormProps } from "./components/SessionForm";
export { TeacherOnProfile } from "./components/TeacherOnProfile";
export { ClassActionBar, ClassroomPanel, hasClassroom, useTeacherStart, type ClassBarAction, openClassroom, useJoinWithConsent, type ClassLearner, type ClassroomPanelProps } from "./components/Classroom";
export { AttendancePanel, type AttendancePanelProps } from "./components/Attendance";
export { COMPLETION, ENROLLMENT_STATUS, ProgressBlock, RatingLine, StarPicker, Stars } from "./components/Progress";
export { CourseReviews } from "./components/Reviews";
export { TeacherFilterSheet } from "./components/TeacherFilterSheet";
export { ChildReportCard } from "./components/ChildReport";
export { PerformanceCard } from "./components/Performance";
export { AssignmentForm, AssignmentHead, Instructions, LearnerWork, SubmissionsPanel, dueLine, type AssignmentFormProps } from "./components/Assignments";
export {
  MaterialForm,
  MaterialRow,
  fileType,
  linkHost,
  materialLook,
  materialType,
  useMaterialSize,
  type MaterialFormProps,
  type MaterialRowProps,
  type MaterialType,
} from "./components/Materials";

/** Routes, so screens and notifications agree on the paths. */
export const eduRoutes = {
  home: () => router.push("/education" as Href),
  courses: (params?: Record<string, string>) => router.push((params ? { pathname: "/education/courses", params } : "/education/courses") as Href),
  course: (slug: string) => router.push({ pathname: "/education/courses/[slug]", params: { slug } } as Href),
  teachers: () => router.push("/education/teachers" as Href),
  teacher: (userId: string) => router.push({ pathname: "/education/teachers/[userId]", params: { userId } } as Href),
  learning: () => router.push("/education/learning" as Href),
  /** Your children's profiles (parents enrol them). */
  family: () => router.push("/education/family" as Href),
  teach: () => router.push("/education/teach" as Href),
  manage: (id: string) => router.push({ pathname: "/education/teach/[id]", params: { id } } as Href),
  /** A course's learning material (the teacher and enrolled learners). Takes the slug or the id. */
  materials: (slug: string) => router.push({ pathname: "/education/courses/materials/[slug]", params: { slug } } as Href),
  /** A course's assignments and quizzes (the teacher and enrolled learners). */
  assignments: (slug: string) => router.push({ pathname: "/education/courses/assignments/[slug]", params: { slug } } as Href),
  /** One class's page: join, chat and questions, recordings (the teacher and enrolled learners). */
  classPage: (slug: string, sessionId: string) => router.push({ pathname: "/education/classes/[slug]/[sessionId]", params: { slug, sessionId } } as Href),
  newCourse: () => router.push("/education/teach/new" as Href),
  editCourse: (id: string) => router.push({ pathname: "/education/teach/new", params: { id } } as Href),
  profile: () => router.push("/education/teach/profile" as Href),
  /** Settings → Verification → Teacher. */
  verify: () => router.push("/settings/verification/teacher" as Href),
};
