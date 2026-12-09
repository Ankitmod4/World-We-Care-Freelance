/**
 * Country filter for the events, petitions and campaigns lists ("" = everywhere).
 * Drawn as a chip in the filter row ("Kenya", or "Everywhere ▾"); tapping it
 * opens the searchable country sheet. `variant="field"` keeps the labelled box.
 */
import { useCountries } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { Chip, SelectField } from "@/ui";

export interface CountryFilterProps {
  value: string;
  onChange: (countryId: string) => void;
  variant?: "chip" | "field";
}

export function CountryFilter({ value, onChange, variant = "chip" }: CountryFilterProps) {
  const t = useT();
  const countries = useCountries();
  const selected = countries.data?.find((c) => c.id === value);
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
      trigger={
        variant === "chip"
          ? (open) =>
              selected ? (
                <Chip label={selected.name} highlight active onPress={open} onClear={() => onChange("")} />
              ) : (
                <Chip label={t("mobile.content.everywhereChip", "Everywhere ▾")} onPress={open} />
              )
          : undefined
      }
    />
  );
}
