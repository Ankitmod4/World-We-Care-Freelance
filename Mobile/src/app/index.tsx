import { Redirect } from "expo-router";
import { useSession } from "@/features/auth";

/**
 * "/" — where the app opens. Sends the member to the branch their session
 * allows. Without this, a signed-out launch resolved "/" to the protected
 * feed and showed "This screen doesn't exist."
 *
 * The root layout only renders routes once the status is known, so
 * "loading" never reaches here.
 */
export default function Index() {
  const status = useSession((s) => s.status);
  if (status === "signedIn") return <Redirect href="/feed" />;
  if (status === "unverified") return <Redirect href="/verify-email" />;
  return <Redirect href="/login" />;
}
