"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/common/Controls";

export function Splash() {
  // The backend sleeps on Render's free plan; explain the wait if it's long.
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        padding: "0 24px",
        textAlign: "center",
        userSelect: "none",
      }}
    >
      <img src="/signal-logo.png" alt="Signal" width={88} height={88} draggable={false} />
      <Spinner />
      <p
        style={{
          margin: 0,
          maxWidth: 320,
          minHeight: 40,
          fontSize: 14,
          lineHeight: "20px",
          color: "var(--text-2)",
          opacity: slow ? 1 : 0,
          transition: "opacity 300ms ease",
        }}
      >
        Starting the server… this can take up to a minute on the free plan.
      </p>
    </div>
  );
}