"use client";

import { useRouter } from "next/navigation";
import { UploadButton } from "./Uploads";

/** The Files page's upload button: the list reloads once the file is stored. */
export function FilesUpload() {
  const router = useRouter();
  return <UploadButton onUploaded={() => router.refresh()} />;
}
