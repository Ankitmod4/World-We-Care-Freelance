import { useCallback, useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { getT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";

/**
 * Local form state for edit screens (Design.md §10):
 *  - loaded ONCE from the server record, so a background refetch never overwrites typing
 *  - `dirty` drives "No changes yet" / the save button
 *  - `leave()` asks "Discard your changes?" when there are unsaved edits
 */
export function useEditForm<T extends object>(empty: T, loaded: T | undefined) {
  const [values, setValues] = useState<T>(empty);
  const baseline = useRef<string>(JSON.stringify(empty));
  const didLoad = useRef(false);

  useEffect(() => {
    if (loaded && !didLoad.current) {
      didLoad.current = true;
      baseline.current = JSON.stringify(loaded);
      setValues(loaded);
    }
  }, [loaded]);

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => setValues((v) => ({ ...v, [key]: value })), []);
  const dirty = JSON.stringify(values) !== baseline.current;

  /** After a successful save: the saved values become the new baseline. */
  const markSaved = useCallback(() => {
    setValues((v) => {
      baseline.current = JSON.stringify(v);
      return v;
    });
  }, []);

  const leave = useCallback(async () => {
    const t = getT();
    if (
      dirty &&
      !(await confirmAction({
        title: t("mobile.admin.form.discardConfirmTitle", "Discard your changes?"),
        confirmText: t("mobile.admin.form.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace("/admin");
  }, [dirty]);

  return { values, set, setValues, dirty, markSaved, leave };
}

/** Trimmed string or null (blank → null), for optional API fields. */
export function orNull(s: string): string | null {
  const t = s.trim();
  return t ? t : null;
}
