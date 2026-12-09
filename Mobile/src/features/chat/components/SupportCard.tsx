/**
 * Crisis help outside chat rooms: one calm row that opens the hotline sheet.
 * Mirrors the website's support card (worldwecare.com/src/components/site/support-card.tsx).
 */
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Card, ListRow } from "@/ui";
import { CrisisHelpSheet } from "./CrisisHelpSheet";

export function SupportCard() {
  const { spacing } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card padding={spacing.md}>
        <ListRow
          title={t("mobile.chat.supportTitle", "Having a hard day?")}
          subtitle={t("mobile.chat.supportHint", "Free, private help is here.")}
          icon="support-agent"
          onPress={() => setOpen(true)}
        />
      </Card>
      <CrisisHelpSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
