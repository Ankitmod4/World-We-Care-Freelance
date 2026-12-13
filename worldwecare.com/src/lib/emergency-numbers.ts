/**
 * Emergency phone numbers by country (ISO 3166-1 alpha-2).
 *
 * Shown on the Cavalry hub and on every rescue or incident form, so a
 * member in danger sees the number to call before they see a form.
 * World We Care is not an emergency service; this table is the honest
 * way of saying so.
 *
 * Kept in code rather than the database: it changes rarely, and a
 * wrong number typed into an admin form is worse than a missing one.
 * Countries not listed fall back to 112 and 911, which most mobile
 * networks route to the local service. Have a local check this table
 * before launch in each new market (docs/features/cavalry.md).
 */

export interface EmergencyNumbers {
  /** ISO2, or null for the fallback. */
  country: string | null;
  /** The single number to show most prominently. */
  general: string;
  police?: string;
  ambulance?: string;
  fire?: string;
}

type Entry = Omit<EmergencyNumbers, "country">;

const EU_112: Entry = { general: "112" };

const TABLE: Record<string, Entry> = {
  US: { general: "911" },
  CA: { general: "911" },
  MX: { general: "911" },
  AR: { general: "911" },
  PH: { general: "911" },
  SA: { general: "911" },
  GB: { general: "999", police: "999", ambulance: "999", fire: "999" },
  IE: { general: "112", police: "999", ambulance: "999", fire: "999" },
  AU: { general: "000" },
  NZ: { general: "111" },
  IN: { general: "112", police: "100", ambulance: "108", fire: "101" },
  PK: { general: "1122", police: "15", ambulance: "1122", fire: "16" },
  BD: { general: "999" },
  NP: { general: "100", police: "100", ambulance: "102", fire: "101" },
  LK: { general: "119", police: "119", ambulance: "1990", fire: "110" },
  CN: { general: "110", police: "110", ambulance: "120", fire: "119" },
  HK: { general: "999" },
  TW: { general: "110", police: "110", ambulance: "119", fire: "119" },
  JP: { general: "110", police: "110", ambulance: "119", fire: "119" },
  KR: { general: "112", police: "112", ambulance: "119", fire: "119" },
  ID: { general: "112" },
  MY: { general: "999" },
  SG: { general: "999", police: "999", ambulance: "995", fire: "995" },
  TH: { general: "191", police: "191", ambulance: "1669", fire: "199" },
  VN: { general: "113", police: "113", ambulance: "115", fire: "114" },
  AE: { general: "999", police: "999", ambulance: "998", fire: "997" },
  IL: { general: "100", police: "100", ambulance: "101", fire: "102" },
  EG: { general: "122", police: "122", ambulance: "123", fire: "180" },
  ZA: { general: "10111", police: "10111", ambulance: "10177" },
  NG: { general: "112" },
  KE: { general: "999" },
  GH: { general: "112" },
  BR: { general: "190", police: "190", ambulance: "192", fire: "193" },
  CL: { general: "133", police: "133", ambulance: "131", fire: "132" },
  CO: { general: "123" },
  TR: { general: "112" },
  RU: { general: "112" },
  UA: { general: "112" },
  NO: { general: "112", police: "112", ambulance: "113", fire: "110" },
  IS: { general: "112" },
  CH: { general: "112", police: "117", ambulance: "144", fire: "118" },
};

// The EU (and EEA members not listed above) use 112 for everything.
for (const code of [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "LI",
]) {
  TABLE[code] = EU_112;
}

const FALLBACK: Entry = { general: "112" };

/** The numbers for a country, or the 112/911 fallback. */
export function emergencyNumbersFor(iso2: string | null | undefined): EmergencyNumbers & {
  /** True when we don't know this country and are guessing 112. */
  fallback: boolean;
  /** Second number to try when `fallback` is set. */
  alternate: string | null;
} {
  const code = (iso2 ?? "").trim().toUpperCase();
  const hit = code ? TABLE[code] : undefined;
  if (hit) return { country: code, ...hit, fallback: false, alternate: null };
  return { country: code || null, ...FALLBACK, fallback: true, alternate: "911" };
}

/** For tests and the docs: every country we have a specific entry for. */
export function knownEmergencyCountries(): string[] {
  return Object.keys(TABLE).sort();
}
