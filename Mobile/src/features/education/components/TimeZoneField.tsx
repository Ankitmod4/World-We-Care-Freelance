/**
 * Pick an IANA time zone from a searchable list (`Intl.supportedValuesOf`
 * when the engine has it, otherwise a short list of common zones). Your
 * device's zone is offered first.
 */
import { useMemo } from "react";
import { useT } from "@/lib/i18n";
import { SelectField } from "@/ui";
import { deviceTimeZone, timeZones, zoneWithOffset } from "../format";

export interface TimeZoneFieldProps {
  label: string;
  value: string | null;
  onChange: (tz: string | null) => void;
  hint?: string;
  /** Adds a "Not set" row. */
  clearable?: boolean;
  error?: string;
}

export function TimeZoneField({ label, value, onChange, hint, clearable, error }: TimeZoneFieldProps) {
  const t = useT();
  const options = useMemo(() => {
    const now = new Date();
    const all = timeZones();
    const ordered = [deviceTimeZone, ...all.filter((z) => z !== deviceTimeZone)].filter((z) => all.includes(z));
    return ordered.map((z) => ({
      value: z,
      label: zoneWithOffset(z, now),
      hint: z === deviceTimeZone ? t("mobile.edu.tzDevice", "Your device's time zone") : null,
    }));
  }, [t]);

  return (
    <SelectField<string>
      label={label}
      value={value ?? ""}
      options={options}
      onChange={(z) => onChange(z)}
      searchable
      hint={hint}
      error={error}
      placeholder={t("mobile.edu.tzPlaceholder", "Choose a time zone")}
      {...(clearable ? { onClear: () => onChange(null), clearLabel: t("mobile.edu.tzNotSet", "Not set") } : {})}
    />
  );
}
