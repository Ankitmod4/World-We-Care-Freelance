import type { Metadata } from "next";
import { OtherReportsClient } from "./client";

export const metadata: Metadata = { title: "Other reports" };

export default function OtherReportsPage() {
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <OtherReportsClient />
    </div>
  );
}
