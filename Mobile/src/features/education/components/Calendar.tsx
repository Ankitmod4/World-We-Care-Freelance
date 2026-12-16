/**
 * "Add to calendar" for one class and "Download my classes" (every
 * upcoming class of the member and their children). Each asks the
 * server for a ten-minute link to an .ics file and opens it in the
 * phone's browser, which hands it to the calendar app.
 */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { Button } from "@/ui";
import { useOpenCalendar } from "../learner-api";

export function AddToCalendarButton({ courseId, sessionId, size = "xs" }: { courseId: string; sessionId: string; size?: "sm" | "xs" }) {
  const t = useT();
  const cal = useOpenCalendar();
  return (
    <View style={{ flexDirection: "row" }}>
      <Button
        title={t("mobile.edu.cal.add", "Add to calendar")}
        icon="event-available"
        variant="secondary"
        size={size}
        loading={cal.busy === sessionId}
        loadingTitle={t("mobile.edu.cal.preparing", "Preparing…")}
        disabled={!!cal.busy}
        onPress={() => void cal.oneClass(courseId, sessionId)}
      />
    </View>
  );
}

export function DownloadMyClassesButton({ size = "sm" }: { size?: "sm" | "xs" }) {
  const t = useT();
  const cal = useOpenCalendar();
  return (
    <View style={{ flexDirection: "row" }}>
      <Button
        title={t("mobile.edu.cal.all", "Download my classes")}
        icon="calendar-today"
        variant="secondary"
        size={size}
        loading={cal.busy === "all"}
        loadingTitle={t("mobile.edu.cal.preparing", "Preparing…")}
        disabled={!!cal.busy}
        accessibilityLabel={t("mobile.edu.cal.allA11y", "Download every upcoming class for you and your children as a calendar file")}
        onPress={() => void cal.myClasses()}
      />
    </View>
  );
}
