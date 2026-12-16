"use client";

/** The accept button at the foot of /cavalry/policy. */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useT } from "./locale-context";

export function CavalryPolicyAccept({ signedIn, accepted: initial, back }: { signedIn: boolean; accepted: boolean; back: string }) {
  const t = useT();
  const router = useRouter();
  const [accepted, setAccepted] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/user/cavalry/policy", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError(t("cavalry.policy.failed", "Couldn't save that. Try again."));
      return;
    }
    setAccepted(true);
    router.push(back);
  };

  return (
    <div className="max-w-3xl rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface-muted)] p-5">
      {!signedIn ? (
        <p className="text-[14px]">
          {t("cavalry.policy.signIn", "Sign in to accept this policy and take part.")}{" "}
          <Link href={`/login?next=${encodeURIComponent(`/cavalry/policy?next=${encodeURIComponent(back)}`)}`} className="font-medium text-[color:var(--color-brand)] hover:underline">
            {t("cavalry.policy.signInLink", "Sign in")}
          </Link>
        </p>
      ) : accepted ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-[14px] font-medium text-[color:var(--color-text)]">
            {t("cavalry.policy.accepted", "You have accepted this policy.")}
          </p>
          <Link href={back}>
            <Button size="sm" variant="secondary">
              {t("cavalry.policy.backToCavalry", "Back to Cavalry")}
            </Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-[14px] text-[color:var(--color-text)]">
            {t(
              "cavalry.policy.acceptLead",
              "You need to accept this once before you volunteer, respond to an incident or go live in Cavalry.",
            )}
          </p>
          {error && (
            <p className="text-[13px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}
          <Button loading={busy} onClick={() => void accept()}>
            {t("cavalry.policy.accept", "I have read this and I accept it")}
          </Button>
        </div>
      )}
    </div>
  );
}
