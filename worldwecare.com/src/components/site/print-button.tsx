"use client";

import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog (which also saves as PDF). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button size="sm" variant="secondary" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
