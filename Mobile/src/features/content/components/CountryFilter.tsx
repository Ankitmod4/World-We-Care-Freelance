/** "Country · Everywhere" filter for the events, petitions and campaigns lists ("" = everywhere). */
import { useCountries } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { SelectField } from "@/ui";

export interface CountryFilterProps {
  value: string;
  onChange: (countryId: string) => void;
}

export function CountryFilter({ value, onChange }: CountryFilterProps) {
  const t = useT();
  const countries = useCountries();
  return (
    <SelectField
      label={t("mobile.content.country", "Country")}
      value={value}
      options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emojiFlag }))}
      onChange={onChange}
      onClear={() => onChange("")}
      clearLabel={t("mobile.content.everywhere", "Everywhere")}
      placeholder={countries.isPending ? t("mobile.content.loading", "Loading…") : t("mobile.content.everywhere", "Everywhere")}
      searchable
    />
  );
}
