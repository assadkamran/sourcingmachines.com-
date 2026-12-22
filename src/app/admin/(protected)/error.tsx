"use client";

import { useEffect } from "react";
import { buttonStyles } from "@/components/ui/button-styles";

export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert">
      <h1 className="text-3xl font-bold">This page did not load</h1>
      <p className="mt-3">
        Check that the database is running, then try again.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className={buttonStyles("machine", "mt-6")}
      >
        Try again
      </button>
    </div>
  );
}
