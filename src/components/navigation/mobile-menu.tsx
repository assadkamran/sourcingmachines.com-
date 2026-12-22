"use client";

import Link from "next/link";
import { useRef } from "react";
import { HeaderSearch } from "@/components/navigation/header-search";
import { buttonStyles } from "@/components/ui/button-styles";

type MobileMenuProps = {
  // List items with the category links. They can load after the menu opens.
  children: React.ReactNode;
  accountLink: React.ReactNode;
};

export function MobileMenu({ children, accountLink }: MobileMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();

  return (
    <div className="xl:hidden">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
        className={buttonStyles("outline", "px-4")}
      >
        Menu
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Menu"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="mobile-menu fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-sm bg-white text-ink backdrop:bg-machine-deep/60"
      >
        <div className="flex min-h-full flex-col px-5 pt-4 pb-8">
          <div className="flex items-center justify-between">
            <p className="text-lg font-bold">Menu</p>
            <button
              type="button"
              onClick={close}
              className={buttonStyles("outline", "px-4")}
            >
              Close
            </button>
          </div>

          <HeaderSearch
            inputId="menu-search"
            onSubmit={close}
            className="mt-5"
          />

          <nav
            aria-label="Menu"
            className="mt-6"
            onClick={(event) => {
              if ((event.target as Element).closest("a")) close();
            }}
          >
            <h2 className="text-sm font-semibold text-ink-soft">
              Machine categories
            </h2>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {children}
            </ul>
            <div className="mt-6 grid gap-3">
              <Link
                href="/supplier/onboarding"
                className={buttonStyles("machine")}
              >
                Sell machinery
              </Link>
              {accountLink}
            </div>
          </nav>
        </div>
      </dialog>
    </div>
  );
}
