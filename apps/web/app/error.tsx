"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <>
      <h1>Catalog unavailable</h1>
      <p>Check your connection and try again.</p>
      <button onClick={reset}>Retry</button>
    </>
  );
}
