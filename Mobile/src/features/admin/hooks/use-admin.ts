import { useEffect } from "react";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { errorMessage, isApiError } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { toast } from "@/ui";
import { useAdminSession } from "../store/admin-session";

/** Every admin query key starts with "admin", so signing out can drop them all. */
export const adminKey = (...parts: (string | number | undefined | null)[]): QueryKey => ["admin", ...parts.map((p) => p ?? "")];

function useExpireOn401(error: unknown) {
  const expired = useAdminSession((s) => s.expired);
  useEffect(() => {
    if (isApiError(error) && error.status === 401) expired();
  }, [error, expired]);
}

/** useQuery for admin data: keeps previous data while filters change; a 401 signs the admin out. */
export function useAdminQuery<T>(key: QueryKey, fn: () => Promise<T>, enabled = true, refetchIntervalMs?: number) {
  const q = useQuery({ queryKey: key, queryFn: fn, enabled, placeholderData: keepPreviousData, refetchInterval: refetchIntervalMs });
  useExpireOn401(q.error);
  return q;
}

/** Cursor-paged admin list (gratitude queue). */
export function useAdminCursorQuery<P extends { nextCursor: string | null }>(key: QueryKey, fn: (cursor?: string) => Promise<P>) {
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fn(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  useExpireOn401(q.error);
  return q;
}

/** Page-numbered admin list (`page` / `pageCount`) loaded as an infinite list. */
export function useAdminPagedQuery<P extends { page: number; pageCount: number }>(key: QueryKey, fn: (page: number) => Promise<P>) {
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fn(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pageCount ? last.page + 1 : undefined),
  });
  useExpireOn401(q.error);
  return q;
}

export interface AdminMutationOptions<R> {
  /** Toast on success (string or built from the result). */
  success?: string | ((r: R) => string);
  /** Query keys to refresh afterwards (prefixes). */
  invalidate?: QueryKey[];
  onSuccess?: (r: R) => void;
}

/**
 * useMutation for admin writes: toasts the server's human message on failure
 * (including the 403 for owner/admin-only deletes) and refreshes the given lists.
 */
export function useAdminMutation<V, R>(fn: (v: V) => Promise<R>, opts: AdminMutationOptions<R> = {}) {
  const qc = useQueryClient();
  const expired = useAdminSession((s) => s.expired);
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) toast(typeof opts.success === "string" ? opts.success : opts.success(r), "success");
      for (const k of opts.invalidate ?? [["admin"]]) void qc.invalidateQueries({ queryKey: k });
      opts.onSuccess?.(r);
    },
    onError: (e) => {
      if (isApiError(e) && e.status === 401) {
        expired();
        return;
      }
      if (isApiError(e) && e.status === 403) {
        const t = getT();
        toast(e.message && e.message !== "Forbidden" ? t.server(e.message) : t("mobile.admin.forbidden", "Only an owner or admin can do that."), "error");
        return;
      }
      toast(errorMessage(e), "error");
    },
  });
}
