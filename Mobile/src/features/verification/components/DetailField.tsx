/**
 * One of a kind's own questions (config.ts), drawn by type: text, textarea,
 * url and number as text fields, select as a dropdown, multiselect as
 * chips and boolean as a switch.
 *
 * Values are kept as the form edits them: numbers as their digits, so an
 * empty box stays empty. `detailsForSave` turns them into the API's shape.
 */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Chip, SelectField, TextField, Toggle } from "@/ui";
import type { Verification as V } from "@/types/api-types";
import type { FieldConfig } from "../config";
import { common, fields as fieldLabels, options as optionLabels } from "../labels";

export type FormValue = string | string[] | boolean;
export type FormDetails = Partial<Record<string, FormValue>>;

/** The saved answers → form values. */
export function detailsToForm(details: V.Details | null | undefined, fields: readonly FieldConfig[]): FormDetails {
  const d = (details ?? {}) as Record<string, unknown>;
  const out: FormDetails = {};
  for (const f of fields) {
    const v = d[f.key];
    if (f.type === "multiselect") out[f.key] = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    else if (f.type === "boolean") out[f.key] = v === true;
    else if (f.type === "number") out[f.key] = typeof v === "number" ? String(v) : "";
    else out[f.key] = typeof v === "string" ? v : "";
  }
  return out;
}

/** Form values → `details` for PUT (the whole object; empty answers left out). */
export function detailsForSave(form: FormDetails, fields: readonly FieldConfig[]): V.Details {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = form[f.key];
    if (f.type === "multiselect") {
      if (Array.isArray(v) && v.length) out[f.key] = v;
    } else if (f.type === "boolean") {
      if (v === true) out[f.key] = true;
    } else if (f.type === "number") {
      const s = typeof v === "string" ? v.trim() : "";
      if (s) out[f.key] = Number(s);
    } else {
      const s = typeof v === "string" ? v.trim() : "";
      if (s) out[f.key] = s;
    }
  }
  return out as V.Details;
}

export interface DetailFieldProps {
  field: FieldConfig;
  value: FormValue | undefined;
  onChange: (value: FormValue) => void;
  disabled?: boolean;
}

export function DetailField({ field, value, onChange, disabled }: DetailFieldProps) {
  const { spacing } = useTheme();
  const t = useT();
  const words = fieldLabels[field.key];
  const label = words ? t.msg(words.label) : field.key;
  const hint = words?.hint ? t.msg(words.hint) : undefined;
  const text = typeof value === "string" ? value : "";

  switch (field.type) {
    case "select":
      return (
        <SelectField
          label={label}
          hint={hint}
          value={text}
          options={(field.options ?? []).map((o) => ({ value: o, label: optionLabels[o] ? t.msg(optionLabels[o]) : o }))}
          onChange={onChange}
          placeholder={t.msg(common.pickOne)}
          disabled={disabled}
        />
      );
    case "multiselect": {
      const picked = Array.isArray(value) ? value : [];
      const toggle = (o: string) => onChange(picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o]);
      return (
        <View style={{ gap: spacing.sm }}>
          <View style={{ gap: 2, paddingHorizontal: spacing.xs }}>
            <AppText variant="label">{label}</AppText>
            {hint ? (
              <AppText variant="caption" tone="muted">
                {hint}
              </AppText>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="list">
            {(field.options ?? []).map((o) => (
              <Chip key={o} label={optionLabels[o] ? t.msg(optionLabels[o]) : o} active={picked.includes(o)} onPress={() => toggle(o)} disabled={disabled} />
            ))}
          </View>
        </View>
      );
    }
    case "boolean":
      return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.xs, minHeight: 48 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 15, lineHeight: 21 }}>{label}</AppText>
            {hint ? (
              <AppText variant="caption" tone="muted">
                {hint}
              </AppText>
            ) : null}
          </View>
          <Toggle value={value === true} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
        </View>
      );
    case "number":
      return (
        <TextField
          label={label}
          hint={hint}
          value={text}
          onChangeText={(v) => onChange(v.replace(/[^\d]/g, ""))}
          keyboardType="number-pad"
          maxLength={String(field.max ?? 999).length}
          editable={!disabled}
        />
      );
    case "url":
      return (
        <TextField
          label={label}
          hint={hint}
          value={text}
          onChangeText={onChange}
          placeholder="https://"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={field.max}
          editable={!disabled}
        />
      );
    case "textarea":
      return (
        <TextField
          label={label}
          hint={hint}
          value={text}
          onChangeText={onChange}
          multiline
          maxLength={field.max}
          editable={!disabled}
          style={{ minHeight: 110, textAlignVertical: "top" }}
        />
      );
    case "text":
    default:
      return <TextField label={label} hint={hint} value={text} onChangeText={onChange} maxLength={field.max} editable={!disabled} />;
  }
}
