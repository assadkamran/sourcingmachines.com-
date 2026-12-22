"use client";

import { useEffect } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { NoticePage } from "@/components/ui/notice-page";

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <NoticePage
      title="This page did not load"
      intro="Something went wrong on our side. Try again, or choose a category from the menu."
    >
      <button
        type="button"
        onClick={() => retry()}
        className={buttonStyles("machine", "mt-8")}
      >
        Try again
      </button>
    </NoticePage>
  );
}
