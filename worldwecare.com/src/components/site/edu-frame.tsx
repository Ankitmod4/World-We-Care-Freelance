/**
 * The frame every Education page sits in: the app shell for a member,
 * the public header for a visitor (the same split as /cavalry).
 *
 * A server component, so the pages under src/app/education stay a
 * few lines each.
 */
import { SiteShell, type ShellViewer } from "./site-shell";
import { SiteHeader } from "./site-header";

export function EduFrame({
  viewer,
  narrow = false,
  children,
}: {
  viewer: ShellViewer | null;
  /** Detail pages read better in a narrower column when signed out. */
  narrow?: boolean;
  children: React.ReactNode;
}) {
  const body = <div className="p-4 sm:p-6 lg:p-8">{children}</div>;
  if (!viewer) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main" tabIndex={-1} className={`outline-none mx-auto w-full ${narrow ? "max-w-[860px]" : ""}`}>
          {body}
        </main>
      </>
    );
  }
  return <SiteShell viewer={viewer}>{body}</SiteShell>;
}
