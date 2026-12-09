import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";

export interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Spoken label (the visible label sits next to it). */
  accessibilityLabel: string;
  disabled?: boolean;
}

/** On/off switch from the designs: Aurora track with a white knob when on. */
export function Toggle({ value, onValueChange, accessibilityLabel, disabled }: ToggleProps) {
  const { colors, scheme, gradients, motion } = useTheme();
  const dark = scheme === "dark";
  const W = 50;
  const H = 30;
  const knob = 24;
  const track = value ? null : { backgroundColor: dark ? "rgba(255,255,255,0.12)" : "#dcd6ea" };
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      hitSlop={8}
      style={{ opacity: disabled ? motion.disabledOpacity : 1 }}
    >
      <View style={[{ width: W, height: H, borderRadius: H / 2, overflow: "hidden", justifyContent: "center" }, track]}>
        {value ? <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", inset: 0 }} /> : null}
        <View
          style={{
            width: knob,
            height: knob,
            borderRadius: knob / 2,
            marginLeft: value ? W - knob - 3 : 3,
            backgroundColor: value ? "#ffffff" : dark ? "#cfcbe6" : colors.surface,
            boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
          }}
        />
      </View>
    </Pressable>
  );
}
