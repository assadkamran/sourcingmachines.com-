import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

// Only picks the label. The page behind the link checks the session itself.
async function CurrentLink({ className }: { className: string }) {
  const isSignedIn = (await cookies())
    .getAll()
    .some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
  return isSignedIn ? (
    <Link href="/account" className={className}>
      Account
    </Link>
  ) : (
    <SignInLink className={className} />
  );
}

function SignInLink({ className }: { className: string }) {
  return (
    <Link href="/auth/sign-in" className={className}>
      Sign in
    </Link>
  );
}

export function AccountLink({ className }: { className: string }) {
  return (
    <Suspense fallback={<SignInLink className={className} />}>
      <CurrentLink className={className} />
    </Suspense>
  );
}
