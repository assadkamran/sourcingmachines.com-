"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// The payment service's message can arrive a moment after the buyer comes back. Looks
// again every few seconds, for about a minute.
export function PaymentWait() {
  const router = useRouter();
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (tries > 20) clearInterval(timer);
      else router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
