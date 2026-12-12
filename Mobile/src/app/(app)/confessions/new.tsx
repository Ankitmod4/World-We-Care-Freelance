/**
 * Write a confession, or (with `?id=`) change your own: its text and category,
 * while it is waiting or live. See features/confessions/components/ConfessionComposer.
 */
import { router, useLocalSearchParams } from "expo-router";
import { ConfessionComposer, useConfession } from "@/features/confessions";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { EmptyState, ErrorView, LoadingView, Page } from "@/ui";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/confessions"));

export default function NewConfessionScreen() {
  const { id = "" } = useLocalSearchParams<{ id?: string }>();
  if (!id) return <ConfessionComposer />;
  return <EditConfession id={id} />;
}

function EditConfession({ id }: { id: string }) {
  const t = useT();
  const item = useConfession(id);

  if (item.data?.canEdit) return <ConfessionComposer key={item.data.id} editing={item.data} />;

  const missing = item.data || (isApiError(item.error) && item.error.status === 404);
  return (
    <Page area="journal" title={t("mobile.confess.editTitle", "Edit confession")} back close onBack={leave}>
      {missing ? (
        <EmptyState
          emoji="🔒"
          title={t("mobile.confess.cantEditTitle", "This confession can't be changed")}
          message={t("mobile.confess.cantEditMessage", "Only your own confessions can be edited, while they're waiting or on the wall.")}
          actionLabel={t("mobile.confess.backToWall", "Back to the wall")}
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
