import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getClassroom, listClassMessages } from "@/lib/classroom";
import { EducationError } from "@/lib/teachers";
import { EduFrame } from "@/components/site/edu-frame";
import { EduClassroomClient, EduMembersOnly } from "@/components/site/edu-classroom-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("edu.classroom.pageTitle", "Class") };
}
export const dynamic = "force-dynamic";

/**
 * One class's page (part 9): how to join, the chat and questions, the
 * recording, and for the teacher who joined. The same rule as
 * GET …/sessions/[sessionId]/classroom: the teacher and accounts with
 * an active enrolment.
 */
export default async function ClassPage({ params }: { params: Promise<{ slug: string; sessionId: string }> }) {
  const { slug: raw, sessionId } = await params;
  const slug = decodeURIComponent(raw);
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/education/courses/${slug}/classes/${sessionId}`)}`);

  let room: Awaited<ReturnType<typeof getClassroom>> | null = null;
  let messages: Awaited<ReturnType<typeof listClassMessages>> | null = null;
  try {
    [room, messages] = await Promise.all([
      getClassroom(slug, sessionId, viewer.id),
      // A learner the teacher removed from this class can't read its chat: the page says so instead.
      listClassMessages(slug, sessionId, viewer.id).catch((err) => {
        if (err instanceof EducationError && err.code === "REMOVED_FROM_CLASS") return { chatClosed: true, items: [] };
        throw err;
      }),
    ]);
  } catch (err) {
    if (err instanceof EducationError && err.status === 404) notFound();
    if (!(err instanceof EducationError && err.status === 403)) throw err;
  }
  if (!room || !messages) {
    return (
      <EduFrame viewer={viewer} narrow>
        <EduMembersOnly slug={slug} what="class" />
      </EduFrame>
    );
  }
  return (
    <EduFrame viewer={viewer} narrow>
      <EduClassroomClient initial={room} initialMessages={messages} />
    </EduFrame>
  );
}
