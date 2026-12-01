import { ActivityIndicator, View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { GlassSurface } from "./glass/GlassSurface";
import { Icon, type IconName } from "./icons/Icon";

function Centered({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md }}>
      {children}
    </View>
  );
}

export function LoadingView() {
  const { colors } = useTheme();
  return (
    <Centered>
      <ActivityIndicator color={colors.brand} />
    </Centered>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Centered>
      <EmptyCard icon="refresh" title="Couldn't load this" message={errorMessage(error)} />
      {onRetry ? <Button title="Try again" variant="secondary" size="md" onPress={onRetry} /> : null}
    </Centered>
  );
}

/**
 * The web's empty state: a glass card with a 48px glyph circle,
 * a short title and one calm sentence.
 */
export function EmptyCard({ icon = "spark", title, message }: { icon?: IconName; title: string; message?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <GlassSurface style={{ alignSelf: "stretch" }} contentStyle={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: colors.brandSoft,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: spacing.xs,
        }}
      >
        <Icon name={icon} size={22} color={colors.brandInk} />
      </View>
      <AppText variant="subheading" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="bodySmall" tone="muted" align="center">
          {message}
        </AppText>
      ) : null}
    </GlassSurface>
  );
}

export function EmptyView({ title, message, icon }: { title: string; message?: string; icon?: IconName }) {
  return (
    <Centered>
      <EmptyCard icon={icon} title={title} message={message} />
    </Centered>
  );
}

/** A screen whose feature module is documented but not built yet. */
export function ComingSoon({ feature, doc }: { feature: string; doc: string }) {
  return <EmptyView icon="spark" title={feature} message={`Coming soon. Spec: docs/features/${doc}`} />;
}
