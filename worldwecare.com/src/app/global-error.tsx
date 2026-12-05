"use client";

/**
 * Last resort, when the site's outer frame itself fails (so no styles,
 * fonts or translations can be relied on). Plain English, inline styles.
 */
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "system-ui, sans-serif", background: "#f7f8fa", color: "#1b1f24" }}>
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 26, fontWeight: 600, margin: 0 }}>Something went wrong</h1>
          <p style={{ fontSize: 15, lineHeight: 1.6, color: "#59616b", marginTop: 12 }}>The site didn't load. Please try again in a moment.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 24 }}>
            <button type="button" onClick={reset} style={{ height: 44, padding: "0 20px", borderRadius: 12, border: 0, background: "#1777b8", color: "#fff", fontSize: 15, cursor: "pointer" }}>
              Try again
            </button>
            {/* A full page load on purpose: the router may be what broke. */}
            <a href="/" style={{ height: 44, padding: "0 20px", borderRadius: 12, border: "1px solid #d5d9df", color: "#1b1f24", fontSize: 15, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
