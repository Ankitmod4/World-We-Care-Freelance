/** GET list / POST add a comment on an article. */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { addArticleComment, listArticleComments } from "@/lib/articles";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  // Signed-in readers get their own liked-state on each comment;
  // signed-out readers still see the thread.
  const viewer = await getCurrentUser();
  const comments = await listArticleComments(id, viewer?.id ?? null);
  // Anonymous comments are masked here: the author's id, name and photo
  // never leave the server unless the viewer wrote the comment. `isOwn`
  // replaces the authorId comparison clients used to do. (The web page
  // renders from the lib directly and masks on its side.)
  return NextResponse.json({
    comments: comments.map((c) => {
      const isOwn = !!viewer && c.authorId === viewer.id;
      return c.isAnonymous && !isOwn
        ? { ...c, authorId: "", authorNameSnapshot: "Anonymous member", authorAvatarSnapshot: null, isOwn }
        : { ...c, isOwn };
    }),
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.body !== "string" || !body.body.trim()) {
    return NextResponse.json({ error: "Comment cannot be empty" }, { status: 400 });
  }
  try {
    const res = await addArticleComment({
      articleId: id,
      userId: auth.id,
      displayName: auth.displayName,
      avatarUrl: auth.avatarUrl,
      body: body.body,
      isAnonymous: body.isAnonymous === true,
      parentId: typeof body.parentId === "string" ? body.parentId : null,
    });
    return NextResponse.json({ ok: true, ...res }, { status: 201 });
  } catch (err) {
    const msg = publicError(err, "Comment failed");
    return NextResponse.json({ error: msg }, { status: msg === "Article not found" ? 404 : 400 });
  }
}
