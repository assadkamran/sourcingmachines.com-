"use client";

import { useRef } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { buttonStyles } from "@/components/ui/button-styles";

// The sidebar on small screens.
export function AdminMenu({ isSelling }: { isSelling: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();
  return (
    <div className="lg:hidden">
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
        aria-label="Admin menu"
        onClick={(event) => {
          // The dark area around the menu, or a link in it.
          if (
            event.target === event.currentTarget ||
            (event.target as Element).closest("a")
          )
            close();
        }}
        className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-white text-ink backdrop:bg-ink/60"
      >
        <div className="min-h-full px-3 py-4">
          <div className="mb-4 flex items-center justify-between pl-3">
            <p className="text-lg font-bold">Admin</p>
            <button
              type="button"
              onClick={close}
              className={buttonStyles("outline", "px-4")}
            >
              Close
            </button>
          </div>
          <AdminNav isSelling={isSelling} />
        </div>
      </dialog>
    </div>
  );
}
