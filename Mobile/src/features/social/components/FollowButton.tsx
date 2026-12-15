import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { Button, toast } from "@/ui";
import { useFollow } from "../hooks/use-social";

export interface FollowButtonProps {
  userId: string;
  name: string;
  following: boolean;
  size?: "sm" | "md";
  /**
   * Look from the designs:
   *  - "list" (default): Aurora "Get inspired", glass "Inspired" (search, members, lists)
   *  - "card": gold-outline pill both ways (on a post card)
   *  - "hero": gold "Get inspired", glass "Inspired" (a profile's main button)
   */
  tone?: "list" | "card" | "hero";
  /** Called after the optimistic flip (e.g. to hide the button on a post card). */
  onChange?: (following: boolean) => void;
}

/** "Get inspired" (follow) / "Inspired" (following): optimistic toggle with rollback. */
export function FollowButton({ userId, name, following, size = "sm", tone = "list", onChange }: FollowButtonProps) {
  const t = useT();
  const follow = useFollow();
  const [on, setOn] = useState(following);

  // Server data wins once it arrives.
  useEffect(() => setOn(following), [following]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    onChange?.(next);
    follow.mutate(
      { userId, follow: next },
      {
        onError: (e) => {
          setOn(!next);
          onChange?.(!next);
          toast(errorMessage(e), "error");
        },
      },
    );
  };

  const variant = tone === "card" ? "tonal" : on ? "secondary" : tone === "hero" ? "primary" : "aurora";

  return (
    <Button
      title={on ? t("mobile.social.following", "Inspired") : t("mobile.social.follow", "Get inspired")}
      // Lists keep the pill compact (names need the room); bigger placements get the sparkle.
      icon={tone === "list" ? undefined : on ? "check" : "auto-awesome"}
      variant={variant}
      size={size}
      disabled={follow.isPending}
      onPress={toggle}
      accessibilityLabel={on ? t("mobile.social.unfollowA11y", "Inspired by {name}. Tap to stop", { name }) : t("mobile.social.followA11y", "Get inspired by {name}", { name })}
      accessibilityState={{ selected: on, disabled: follow.isPending }}
    />
  );
}
