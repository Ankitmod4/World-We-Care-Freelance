import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { donationsApi, payoutsApi } from "./api";
import { normalizeConfig } from "./format";

/** Query keys for the money module. ["money"] invalidates everything. */
export const moneyKeys = {
  all: ["money"] as const,
  config: ["money", "config"] as const,
  history: ["money", "donations"] as const,
  payouts: ["money", "payouts"] as const,
  methods: ["money", "methods"] as const,
};

/* ── queries ──────────────────────────────────────────────── */

/** Public config: a UI hint only (the checkout re-checks on the server). */
export function useDonationsConfig() {
  const q = useQuery({ queryKey: moneyKeys.config, queryFn: donationsApi.config, staleTime: 5 * 60_000 });
  return { ...q, config: normalizeConfig(q.data) };
}

export const useDonationHistory = () => useQuery({ queryKey: moneyKeys.history, queryFn: donationsApi.history });
export const usePayoutsOverview = () => useQuery({ queryKey: moneyKeys.payouts, queryFn: payoutsApi.overview });
export const usePayoutMethods = () => useQuery({ queryKey: moneyKeys.methods, queryFn: async () => (await payoutsApi.methods()).methods });

function refreshMoney(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: moneyKeys.history });
  void qc.invalidateQueries({ queryKey: moneyKeys.payouts });
  void qc.invalidateQueries({ queryKey: moneyKeys.methods });
}

/* ── donations ────────────────────────────────────────────── */

export function useStartCheckout() {
  return useMutation({ mutationFn: donationsApi.checkout });
}

/* ── payouts ──────────────────────────────────────────────── */

export function useRequestPayout() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: payoutsApi.request, onSettled: () => refreshMoney(qc) });
}

/**
 * Optimistic cancel: the row flips to CANCELLED and its reservation goes back
 * to "available" at once; on failure (409: already picked up) it reverts.
 */
export function useCancelPayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payoutsApi.cancel,
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: moneyKeys.payouts });
      const before = qc.getQueryData<PM.PayoutsOverviewResponse>(moneyKeys.payouts);
      if (before) {
        const row = before.payouts.find((p) => p.id === id);
        if (row && row.status === "REQUESTED") {
          qc.setQueryData<PM.PayoutsOverviewResponse>(moneyKeys.payouts, {
            ...before,
            payouts: before.payouts.map((p) => (p.id === id ? { ...p, status: "CANCELLED" } : p)),
            balance: {
              ...before.balance,
              reservedCents: Math.max(0, before.balance.reservedCents - row.amountCents),
              availableCents: before.balance.availableCents + row.amountCents,
            },
          });
        }
      }
      return { before };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.before) qc.setQueryData(moneyKeys.payouts, ctx.before);
      toast(errorMessage(err), "error");
    },
    onSuccess: () => {
      const t = getT();
      toast(t("mobile.money.payoutCancelled", "Request cancelled — the money is back in your balance."), "success");
    },
    onSettled: () => refreshMoney(qc),
  });
}

/* ── payout methods ───────────────────────────────────────── */

export function useAddPayoutMethod() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: payoutsApi.addMethod, onSettled: () => refreshMoney(qc) });
}

function withDefault(methods: PM.PayoutMethod[], id: string): PM.PayoutMethod[] {
  const next = methods.map((m) => ({ ...m, isDefault: m.id === id }));
  // Server order: default first, then newest.
  return [...next.filter((m) => m.isDefault), ...next.filter((m) => !m.isDefault)];
}

/** Optimistic "make default" in both the methods list and the overview. */
export function useSetDefaultMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payoutsApi.setDefault,
    onMutate: async (id: string) => {
      await Promise.all([qc.cancelQueries({ queryKey: moneyKeys.methods }), qc.cancelQueries({ queryKey: moneyKeys.payouts })]);
      const methods = qc.getQueryData<PM.PayoutMethod[]>(moneyKeys.methods);
      const overview = qc.getQueryData<PM.PayoutsOverviewResponse>(moneyKeys.payouts);
      if (methods) qc.setQueryData(moneyKeys.methods, withDefault(methods, id));
      if (overview) qc.setQueryData(moneyKeys.payouts, { ...overview, methods: withDefault(overview.methods, id) });
      return { methods, overview };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.methods) qc.setQueryData(moneyKeys.methods, ctx.methods);
      if (ctx?.overview) qc.setQueryData(moneyKeys.payouts, ctx.overview);
      toast(errorMessage(err), "error");
    },
    onSettled: () => refreshMoney(qc),
  });
}

export function useRemovePayoutMethod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payoutsApi.removeMethod,
    onSuccess: () => {
      const t = getT();
      toast(t("mobile.money.methodRemoved", "Payout method removed."), "success");
    },
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: () => refreshMoney(qc),
  });
}

export { refreshMoney };
