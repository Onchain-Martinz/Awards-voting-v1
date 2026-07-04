"use client";

import { useEffect, useRef, useState } from "react";
import { useUploadThing } from "@/lib/uploadthing";
import { cn } from "@/lib/utils";

/**
 * Admin image upload for the two existing URL fields (event banner, candidate
 * photo). Uploads the chosen device image to UploadThing and writes the hosted
 * URL into a hidden input named `name`, so the surrounding form + server action
 * persist it exactly like the old URL text field.
 */
export function ImageUpload({
  name,
  label,
  defaultValue,
  aspect = "square",
  hint,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  aspect?: "square" | "banner";
  hint?: string;
}) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [error, setError] = useState<string | null>(null);

  // Reflect the SAVED (DB) value. After a save+revalidate the parent re-renders
  // with the new persisted `defaultValue`; snap the field to it so what's shown
  // is always what's stored (fixes replace/remove appearing to revert after
  // refresh). `defaultValue` only changes when the server value changes, so this
  // never clobbers an in-progress local upload between saves.
  const syncedRef = useRef(defaultValue ?? "");
  useEffect(() => {
    const next = defaultValue ?? "";
    if (next !== syncedRef.current) {
      syncedRef.current = next;
      setUrl(next);
    }
  }, [defaultValue]);

  const { startUpload, isUploading } = useUploadThing("imageUploader", {
    onClientUploadComplete: (res) => {
      const uploaded =
        res?.[0]?.serverData?.url ?? res?.[0]?.ufsUrl ?? res?.[0]?.url ?? "";
      if (uploaded) setUrl(uploaded);
      setError(null);
    },
    onUploadError: (e) => setError(e.message || "Upload failed. Please try again."),
  });

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    setError(null);
    void startUpload([file]);
  }

  const previewBox =
    aspect === "banner"
      ? "aspect-[16/6] w-full"
      : "aspect-square w-32";

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>

      {/* Persisted value — read by the existing server action. */}
      <input type="hidden" name={name} value={url} />

      {url ? (
        <div className="space-y-2">
          <div
            className={cn(
              "overflow-hidden rounded-md border border-slate-200 bg-slate-100",
              previewBox,
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-full w-full object-cover" />
          </div>
          <div className="flex gap-2">
            <label
              className={cn(
                "cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50",
                isUploading && "pointer-events-none opacity-60",
              )}
            >
              {isUploading ? "Uploading…" : "Replace"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onPick}
                disabled={isUploading}
              />
            </label>
            <button
              type="button"
              onClick={() => setUrl("")}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <label
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-brand-400 hover:bg-brand-50/40",
            isUploading && "pointer-events-none opacity-70",
          )}
        >
          <span className="text-sm font-medium text-slate-700">
            {isUploading ? "Uploading…" : "Tap to upload an image"}
          </span>
          <span className="text-xs text-slate-500">
            Choose from your device · JPG/PNG · up to 4MB
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onPick}
            disabled={isUploading}
          />
        </label>
      )}

      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
