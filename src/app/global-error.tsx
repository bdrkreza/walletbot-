"use client";

/**
 * The last resort, when even the app's outer layout failed: it replaces the whole page, so it
 * brings its own <html> and plain styles, and says it in both languages.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="bn">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, sans-serif", background: "#f4f7f6", color: "#0f172a" }}>
        <div role="alert" style={{ textAlign: "center", padding: 32, maxWidth: 320 }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>কিছু একটা ঠিকমতো হয়নি</h1>
          <p style={{ fontSize: 14, margin: "0 0 4px", color: "#475569" }}>সম্ভবত নেট সংযোগে সমস্যা। আবার চেষ্টা করুন।</p>
          <p style={{ fontSize: 13, margin: "0 0 20px", color: "#475569" }}>Something went wrong. Please try again.</p>
          <button type="button" onClick={retry} style={{ minHeight: 44, padding: "0 20px", border: 0, borderRadius: 16, background: "#059669", color: "#fff", fontWeight: 700, fontSize: 14 }}>
            আবার চেষ্টা করুন · Try again
          </button>
        </div>
      </body>
    </html>
  );
}
