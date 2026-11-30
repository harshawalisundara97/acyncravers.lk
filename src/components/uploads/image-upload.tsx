"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { signImageUpload } from "@/lib/uploads/actions";
import {
  ALLOWED_IMAGE_TYPES,
  isPrivateFolder,
  validateImageFile,
  type UploadFolder,
} from "@/lib/uploads/limits";

export type UploadedImage = {
  url: string;
  publicId: string;
  version: number;
  /** File format Cloudinary stored (`jpg`, `png`, `webp`); needed for private download links. */
  format: string;
  /** Cloudinary response signature; verify server-side with `verifyUploadSignature`. */
  signature: string;
  width: number;
  height: number;
};

type Props = {
  folder: UploadFolder;
  label?: string;
  onUploaded?: (image: UploadedImage) => void;
};

/** Picks one image, validates it, and uploads it directly to Cloudinary with a server signature. */
export function ImageUpload({ folder, label = "Image", onUploaded }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [image, setImage] = useState<UploadedImage | null>(null);

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    const invalid = validateImageFile(file);
    if (invalid) {
      setError(invalid);
      event.target.value = "";
      return;
    }
    setPending(true);
    try {
      const signed = await signImageUpload({ folder, type: file.type, size: file.size });
      if (!signed.ok) throw new Error(signed.error);
      const body = new FormData();
      for (const [key, value] of Object.entries(signed.upload.fields)) body.append(key, value);
      body.append("file", file);
      const res = await fetch(signed.upload.uploadUrl, { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Upload failed.");
      const uploaded: UploadedImage = {
        url: json.secure_url,
        publicId: json.public_id,
        version: json.version,
        format: json.format,
        signature: json.signature,
        width: json.width,
        height: json.height,
      };
      setImage(uploaded);
      onUploaded?.(uploaded);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setPending(false);
      event.target.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <Label htmlFor={inputId}>{label}</Label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        className="sr-only"
        onChange={handleChange}
        disabled={pending}
      />
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
        >
          {pending ? "Uploading…" : image ? "Replace image" : "Choose image"}
        </Button>
        <span className="text-xs text-muted-foreground">JPEG, PNG or WebP · max 5 MB</span>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {image && (
        <Image
          src={image.url}
          alt="Uploaded image preview"
          width={image.width}
          height={image.height}
          unoptimized={isPrivateFolder(folder)}
          className="h-40 w-auto rounded-md border border-border object-contain"
        />
      )}
    </div>
  );
}
