"use client";

import { useEffect, useRef } from "react";
import { TextField } from "@/components/forms/fields";

const KEY = "claim-code";

// The code comes after the "#" of the link, which browsers do not send to the server.
// This keeps it in the tab while the person signs in, and takes it out of the address.
function takeCode(): string | null {
  try {
    const code = /^#([0-9a-f]{64})$/.exec(window.location.hash)?.[1];
    if (code) {
      window.sessionStorage.setItem(KEY, code);
      window.history.replaceState(null, "", window.location.pathname);
    }
    return window.sessionStorage.getItem(KEY);
  } catch {
    // Storage can be switched off. The field can still be filled in by hand.
    return null;
  }
}

export function RememberClaimCode() {
  useEffect(() => {
    takeCode();
  }, []);
  return null;
}

export function ClaimCodeField() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const input = box.current?.querySelector("input");
    const code = takeCode();
    if (input && code && !input.value) input.value = code;
  }, []);
  return (
    <div ref={box}>
      <TextField
        name="code"
        label="Claim code"
        autoComplete="off"
        spellCheck={false}
        required
        hint="Filled in when you open the link. Otherwise paste the whole link here."
      />
    </div>
  );
}
