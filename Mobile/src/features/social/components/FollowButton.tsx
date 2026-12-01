import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useArea } from "@/theme";
import { Button, toast } from "@/ui";
import { useFollow } from "../hooks/use-social";

export interface FollowButtonProps {
  userId: string;
  name: string;
  following: boolean;
  size?: "sm" | "md";
}

/** Optimistic follow toggle with rollback (Design.md §11 "People"). */
export function FollowButton({ userId, name, following, size = "sm" }: FollowButtonProps) {
  const a = useArea("social");
  const t = useT();
  const follow = useFollow();
  const [on, setOn] = useState(following);

  // Server data wins once it arrives.
  useEffect(() => setOn(following), [following]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    follow.mutate(
      { userId, follow: next },
      {
        onError: (e) => {
          setOn(!next);
          toast(errorMessage(e), "error");
        },
      },
    );
  };

  return (
    <Button
      title={on ? t("mobile.social.following", "Following") : t("mobile.social.follow", "Follow")}
      icon={on ? "check" : "person-add-alt"}
      variant={on ? "secondary" : "primary"}
      color={a.strong}
      textColor={on ? a.text : undefined}
      size={size}
      disabled={follow.isPending}
      onPress={toggle}
      accessibilityLabel={on ? t("mobile.social.unfollowA11y", "Unfollow {name}", { name }) : t("mobile.social.followA11y", "Follow {name}", { name })}
    />
  );
}
