import { redirect } from "next/navigation";

/**
 * /confessions/category/[slug] — a category is a tab on /confessions,
 * so this redirects there, as /gratitude/category/[slug] does. The
 * slug goes through untouched; one that no longer matches a category
 * simply shows the whole wall.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/confessions?category=${encodeURIComponent(slug)}`);
}
