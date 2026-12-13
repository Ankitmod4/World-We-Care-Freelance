import { redirect } from "next/navigation";

/** /admin/education/courses has no page of its own: the queue is /admin/education. */
export default function CoursesIndexPage() {
  redirect("/admin/education");
}
