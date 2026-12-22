"use client";

import { useActionState } from "react";
import { CodeForm } from "@/components/admin/code-form";
import { buttonStyles } from "@/components/ui/button-styles";
import { startCodeSetup } from "@/features/admin/verify-actions";

export function CodeSetup() {
  const [state, start, isPending] = useActionState(startCodeSetup, {});

  if (!state.setup)
    return (
      <form action={start} className="grid gap-4">
        <p>
          Administrators need a code from an authenticator app, such as Google
          Authenticator, 1Password or Microsoft Authenticator. Have the app
          ready on your phone.
        </p>
        {state.errors && (
          <p role="alert" className="text-red-900">
            {state.errors[0]}
          </p>
        )}
        <div>
          <button
            type="submit"
            aria-disabled={isPending}
            className={buttonStyles("machine")}
          >
            {isPending ? "Preparing" : "Set up the app"}
          </button>
        </div>
      </form>
    );

  const { factorId, qrCode, secret } = state.setup;
  return (
    <>
      <p>
        Scan this picture with the app, or type the key into it. Then enter the
        6 digits the app shows.
      </p>
      {/* A small picture made for this page only, so there is nothing to optimize. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={qrCode}
        alt="QR code for your authenticator app. The key below does the same."
        width={200}
        height={200}
        className="border border-line bg-white p-2"
      />
      <p className="break-all">
        Key: <code className="font-semibold">{secret}</code>
      </p>
      <CodeForm factorId={factorId} />
    </>
  );
}
