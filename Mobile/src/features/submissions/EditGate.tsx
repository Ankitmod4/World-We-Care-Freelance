import { useState, type ReactElement } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import type { AreaName } from "@/theme";
import { ErrorView, LoadingView, Page, toast } from "@/ui";
import type { Account as A } from "@/types/api-types";
import { submissionsApi } from "./api";

/** The submission a form was opened to edit. `V` is that form's create request. */
export interface Editing<V> {
  /** Send as `editId`. */
  id: string;
  values: Partial<V>;
  /** A public event: nothing else can change. */
  onlyTimeAndPlace: boolean;
  title: string;
  subtitle: string;
  button: string;
  /** Call once the server has it: says so and leaves the form. */
  saved: () => void;
}

interface EditGateProps<V> {
  kind: A.SubmissionKind;
  area: AreaName;
  /** Given null for a new submission. */
  children: (edit: Editing<V> | null) => ReactElement;
}

/** Opens a "new" form, or with `?edit=<id>` the same form filled in. */
export function EditGate<V>({ kind, area, children }: EditGateProps<V>) {
  const { edit: id } = useLocalSearchParams<{ edit?: string }>();
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["submission-values", kind, id],
    queryFn: () => submissionsApi.values(kind, id ?? ""),
    enabled: !!id,
    // Always what's saved now, and never swapped under somebody typing.
    gcTime: 0,
    staleTime: Infinity,
  });

  if (!id) return children(null);
  const title = t("mobile.submissions.editTitle", "Edit");
  if (!q.data) {
    return (
      <Page area={area} title={title} back>
        {q.isPending ? <LoadingView /> : <ErrorView error={q.error} onRetry={() => void q.refetch()} />}
      </Page>
    );
  }
  const { onlyTimeAndPlace } = q.data;
  return children({
    id,
    values: q.data.values as Partial<V>,
    onlyTimeAndPlace,
    title,
    subtitle: onlyTimeAndPlace
      ? t("mobile.submissions.editLiveHint", "This event is public, so only its time and place can change. Everyone going will be told.")
      : t("mobile.submissions.editHint", "A moderator checks your changes before it goes public."),
    button: onlyTimeAndPlace ? t("mobile.submissions.save", "Save changes") : t("mobile.submissions.saveAndSend", "Save and send for review"),
    saved: () => {
      toast(onlyTimeAndPlace ? t("mobile.submissions.savedLive", "Saved. Everyone going has been told.") : t("mobile.submissions.saved", "Saved and sent for review."), "success");
      void qc.invalidateQueries();
      if (router.canGoBack()) router.back();
      else router.replace("/submissions");
    },
  });
}

/** True once `value` differs from what it was when the form opened. */
export function useChanged(value: unknown): boolean {
  const now = JSON.stringify(value);
  const [first] = useState(now);
  return now !== first;
}
