/**
 * Help & support: the member's requests (help, complaints, payment problems
 * and appeals). Contract: the Support namespace in @/types/api-types. Rules:
 * worldwecare.com/src/lib/support.ts.
 *
 *   GET  /api/user/support/tickets                 → MyTicketsResponse (each has `unread`)
 *   POST /api/user/support/tickets                 → 201 TicketResponse
 *   GET  /api/user/support/tickets/[id]            → TicketResponse (id or ref; marks the team's replies read)
 *   POST /api/user/support/tickets/[id]/messages   → TicketResponse (a reply reopens a RESOLVED request)
 *   POST /api/user/support/tickets/[id]/close      → TicketResponse ("This is sorted")
 *   GET  /api/user/support/appealable              → AppealableResponse
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Support as S } from "@/types/api-types";

const e = encodeURIComponent;

/** Query keys for the module. ["support"] refreshes everything. */
export const supportKeys = {
  all: ["support"] as const,
  tickets: ["support", "tickets"] as const,
  ticket: (id: string) => ["support", "ticket", id] as const,
  appealable: ["support", "appealable"] as const,
};

export const supportApi = {
  tickets: (signal?: AbortSignal) => api.get<S.MyTicketsResponse>("/api/user/support/tickets", undefined, signal),
  ticket: (id: string, signal?: AbortSignal) => api.get<S.TicketResponse>(`/api/user/support/tickets/${e(id)}`, undefined, signal),
  create: (b: S.TicketInput) => api.post<S.TicketResponse>("/api/user/support/tickets", b),
  reply: (id: string, b: S.ReplyRequest) => api.post<S.TicketResponse>(`/api/user/support/tickets/${e(id)}/messages`, b),
  close: (id: string) => api.post<S.TicketResponse>(`/api/user/support/tickets/${e(id)}/close`),
  appealable: (signal?: AbortSignal) => api.get<S.AppealableResponse>("/api/user/support/appealable", undefined, signal),
};

/** An open conversation checks for the team's replies this often. */
const TICKET_POLL_MS = 30_000;

/** Puts a fresh request in the cache (under the key it was opened with, and its id) and updates its row in the list. */
function storeTicket(qc: QueryClient, r: S.TicketResponse, key?: string) {
  qc.setQueryData(supportKeys.ticket(r.ticket.id), r);
  if (key && key !== r.ticket.id) qc.setQueryData(supportKeys.ticket(key), r);
  qc.setQueryData<S.MyTicketsResponse>(supportKeys.tickets, (old) =>
    old ? { tickets: old.tickets.map((x) => (x.id === r.ticket.id ? { ...r.ticket, unread: false } : x)) } : old,
  );
  void qc.invalidateQueries({ queryKey: supportKeys.tickets });
}

/** Your requests, newest activity first. */
export const useMyTickets = () => useQuery({ queryKey: supportKeys.tickets, queryFn: ({ signal }) => supportApi.tickets(signal) });

/** One request and its conversation (by id or ref). Opening it marks the team's replies read. */
export function useTicket(id: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: supportKeys.ticket(id),
    queryFn: async ({ signal }) => {
      const r = await supportApi.ticket(id, signal);
      // The server just marked it read: clear the dot in the list without waiting for a refetch.
      qc.setQueryData<S.MyTicketsResponse>(supportKeys.tickets, (old) =>
        old ? { tickets: old.tickets.map((x) => (x.id === r.ticket.id ? { ...x, unread: false } : x)) } : old,
      );
      return r;
    },
    enabled: !!id,
    refetchInterval: TICKET_POLL_MS,
  });
}

/** Moderation decisions you can appeal. */
export const useAppealable = (enabled = true) =>
  useQuery({ queryKey: supportKeys.appealable, queryFn: async ({ signal }) => (await supportApi.appealable(signal)).decisions, enabled });

/** Open a new request. */
export function useCreateTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: S.TicketInput) => supportApi.create(b),
    onSuccess: (r) => {
      storeTicket(qc, r);
      if (r.ticket.kind === "APPEAL") void qc.invalidateQueries({ queryKey: supportKeys.appealable });
    },
  });
}

/** Add to the conversation. */
export function useReplyTicket(id: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: string) => supportApi.reply(id, { body }), onSuccess: (r) => storeTicket(qc, r, id) });
}

/** "This is sorted": close your own request. */
export function useCloseTicket(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => supportApi.close(id),
    onSuccess: (r) => {
      storeTicket(qc, r, id);
      void qc.invalidateQueries({ queryKey: supportKeys.appealable });
    },
  });
}
