/**
 * Ask for help (`?section=RESCUE`) or report an incident (`?section=FIRST_RESPONDERS`),
 * or (with `?id=`) change your own. See features/cavalry/components/AidComposer.
 */
import { router, useLocalSearchParams, type Href } from "expo-router";
import { AidComposer, useAidRequest } from "@/features/cavalry";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { EmptyState, ErrorView, LoadingView, Page } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/cavalry/requests" as Href));

export default function NewAidRequestScreen() {
  const { id = "", section, kind, volunteers } = useLocalSearchParams<{ id?: string; section?: string; kind?: string; volunteers?: string }>();
  if (id) return <EditAidRequest id={id} />;
  const s: L.CavalrySection = section === "FIRST_RESPONDERS" ? "FIRST_RESPONDERS" : "RESCUE";
  // From a section page: a kind tile, or "Post a volunteer opportunity".
  return <AidComposer key={s} section={s} initialKind={typeof kind === "string" ? kind : undefined} volunteerCall={s === "RESCUE" && volunteers === "1"} />;
}

function EditAidRequest({ id }: { id: string }) {
  const t = useT();
  const item = useAidRequest(id);

  if (item.data?.me.canEdit) return <AidComposer key={item.data.id} section={item.data.section} editing={item.data} />;

  const missing = item.data || (isApiError(item.error) && item.error.status === 404);
  return (
    <Page area="live" title={t("mobile.cavalry.req.editTitle", "Edit request")} back close onBack={leave}>
      {missing ? (
        <EmptyState
          emoji="🔒"
          title={t("mobile.cavalry.req.cantEditTitle", "This can't be changed")}
          message={t("mobile.cavalry.req.cantEditMessage", "Only the person who posted it can edit it, while it is open or in progress.")}
          actionLabel={t("mobile.cavalry.req.back", "Go back")}
          onAction={leave}
        />
      ) : item.isPending ? (
        <LoadingView />
      ) : (
        <ErrorView error={item.error} onRetry={() => void item.refetch()} />
      )}
    </Page>
  );
}
