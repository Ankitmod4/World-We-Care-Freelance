/**
 * Donations & Payouts.
 * Contract: worldwecare.com/docs/features/places-money.md ("Donations → …",
 * "Payouts → …") + GET /api/user/donations/session/[sessionId] added for the app.
 * The Stripe webhook is server-to-server and never called from here.
 */
import { api } from "@/lib/api";
import type { PlacesMoney as PM } from "@/types/api-types";

const e = encodeURIComponent;

export const donationsApi = {
  config: () => api.get<PM.DonationsConfigResponse>("/api/public/donations/config"),
  checkout: (b: PM.DonationCheckoutRequest) => api.post<PM.DonationCheckoutResponse>("/api/user/donations/checkout", b),
  history: () => api.get<PM.DonationsHistoryResponse>("/api/user/donations"),
  session: (sessionId: string) => api.get<PM.DonationSessionResponse>(`/api/user/donations/session/${e(sessionId)}`),
};

export const payoutsApi = {
  overview: () => api.get<PM.PayoutsOverviewResponse>("/api/user/payouts"),
  request: (b: PM.RequestPayoutRequest) => api.post<PM.RequestPayoutResponse>("/api/user/payouts", b),
  cancel: (id: string) => api.delete<PM.PayoutsOkResponse>(`/api/user/payouts/${e(id)}`),
  methods: () => api.get<PM.PayoutMethodsResponse>("/api/user/payouts/methods"),
  addMethod: (b: PM.AddPayoutMethodRequest) => api.post<PM.AddPayoutMethodResponse>("/api/user/payouts/methods", b),
  setDefault: (id: string) => api.patch<PM.PayoutsOkResponse>(`/api/user/payouts/methods/${e(id)}`, { isDefault: true } satisfies PM.UpdatePayoutMethodRequest),
  removeMethod: (id: string) => api.delete<PM.PayoutsOkResponse>(`/api/user/payouts/methods/${e(id)}`),
};
