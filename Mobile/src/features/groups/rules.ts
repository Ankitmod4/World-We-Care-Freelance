/** Votes to support a group needs to back a petition: two thirds of its members, rounded up (server: lib/groups.ts, rule 6). */
export const supportNeeded = (members: number) => Math.max(1, Math.ceil((members * 2) / 3));
