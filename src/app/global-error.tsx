"use client";

// Only shown when even the page frame fails, so it cannot rely on anything else.
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
        <title>This page did not load | SourcingMachines</title>
        <main>
          <h1>This page did not load</h1>
          <p>Something went wrong on our side. Wait a moment and try again.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
