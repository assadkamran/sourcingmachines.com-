"use client";

import { useState } from "react";
import { TextAreaField, TextField } from "@/components/forms/fields";
import { siteName, siteUrl, summarize } from "@/lib/seo";

// What a search engine may show. It decides itself, so this is a suggestion to it.
export function SeoFields({
  title,
  description,
  path,
  defaultTitle,
  defaultDescription,
}: {
  // Used when the fields are empty.
  title: string;
  description: string;
  path: string;
  defaultTitle?: string | null;
  defaultDescription?: string | null;
}) {
  const [ownTitle, setOwnTitle] = useState(defaultTitle ?? "");
  const [ownDescription, setOwnDescription] = useState(
    defaultDescription ?? "",
  );
  return (
    <fieldset className="min-w-0">
      <legend className="text-lg font-bold">Search engines</legend>
      <p className="mt-1 mb-3 text-ink-soft">
        Optional. Leave empty to use the title and description of the page. Say
        only what the page shows.
      </p>
      <div className="grid gap-4">
        <TextField
          name="seo_title"
          label="Search title"
          maxLength={70}
          value={ownTitle}
          onChange={(event) => setOwnTitle(event.target.value)}
          hint={`${ownTitle.length} of 70 characters. About 50 are shown before "| ${siteName}"`}
        />
        <TextAreaField
          name="seo_description"
          label="Search description"
          rows={3}
          maxLength={200}
          value={ownDescription}
          onChange={(event) => setOwnDescription(event.target.value)}
          hint={`${ownDescription.length} of 200 characters. About 155 are shown`}
        />
        <div>
          <p className="mb-1 font-semibold">Example of a search result</p>
          <div className="rounded-sm border border-line bg-white p-4">
            <p className="text-sm break-all text-ink-soft">
              {siteUrl.replace("https://", "")}
              {path}
            </p>
            <p className="text-lg font-semibold break-words text-machine">
              {ownTitle.trim() || title || "Title"} | {siteName}
            </p>
            <p className="break-words">
              {summarize(ownDescription.trim() || description || "Description")}
            </p>
          </div>
        </div>
      </div>
    </fieldset>
  );
}
