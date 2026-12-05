/** Runs once when the server starts. */
export async function register() {
  // Written as a direct check so the edge build drops the import entirely.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
