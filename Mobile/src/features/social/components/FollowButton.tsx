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
   *  - "list" (default): Aurora "Follow", glass "Following" (search, members, followers)
   *  - "card": gold-outline pill both ways (on a post card)
   *  - "hero": gold "Follow", glass "Following" (a profile's main button)
   */
  tone?: "list" | "card" | "hero";
  /** Called after the optimistic flip (e.g. to hide the button on a post card). */
  onChange?: (following: boolean) => void;
}

/** Optimistic follow toggle with rollback. */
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
      title={on ? t("mobile.social.following", "Following") : t("mobile.social.follow", "Follow")}
      variant={variant}
      size={size}
      disabled={follow.isPending}
      onPress={toggle}
      accessibilityLabel={on ? t("mobile.social.unfollowA11y", "Unfollow {name}", { name }) : t("mobile.social.followA11y", "Follow {name}", { name })}
      accessibilityState={{ selected: on, disabled: follow.isPending }}
    />
  );
}
