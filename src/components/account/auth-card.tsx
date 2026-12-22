import { Suspense } from "react";

export function AuthCard({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-shop">
      <div className="page-width py-12 lg:py-16">
        <div className="mx-auto max-w-md">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {intro && (
            <p className="mt-3 leading-relaxed text-ink-soft">{intro}</p>
          )}
          <div className="mt-6 grid gap-5 rounded-plate border border-line bg-white p-5 sm:p-6">
            <Suspense fallback={<p role="status">Loading</p>}>
              {children}
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
