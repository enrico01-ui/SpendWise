import { getAccessToken } from "./api";

const baseUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png"];

/** Turns a failed upload (status 0 = no response) into a sentence for people. */
export const describeUploadFailure = (status: number, body = ""): string => {
  let serverMessage = "";
  try {
    const parsed = JSON.parse(body) as { message?: unknown; error?: unknown };
    const candidate = parsed.message ?? parsed.error;
    if (typeof candidate === "string") serverMessage = candidate;
  } catch {
    // The body was not JSON; fall back to the status code.
  }

  if (status === 0) {
    return "Could not reach the server. Check your internet connection and try again.";
  }
  if (status === 401) {
    return "Your session has expired. Log in again, then retry the upload.";
  }
  if (status === 413) {
    return "The server says this file is too large. Choose an image under 10 MB.";
  }
  if (status === 415) {
    return "The server does not accept this file type. Use a JPG or PNG image.";
  }
  if (status >= 500) {
    return `The server had a problem while saving the receipt (error ${status}). Try again in a moment.`;
  }
  return (
    serverMessage || `The server rejected the upload (error ${status}).`
  );
};

/** Validates a picked file; returns an error message or null. */
export const validateReceiptFile = (file: File): string | null => {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return "Only JPG and PNG files are supported.";
  }
  if (file.size > MAX_UPLOAD_BYTES) return "File must be 10 MB or smaller.";
  return null;
};

export const formatFileSize = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function uploadReceipt(
  file: File,
  onProgress: (percent: number) => void,
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${baseUrl}/receipts`);
    xhr.withCredentials = true;
    const token = getAccessToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as { id: string });
        } catch {
          reject(new Error("The server sent an unexpected response."));
        }
        return;
      }
      reject(new Error(describeUploadFailure(xhr.status, xhr.responseText)));
    };
    xhr.onerror = () => reject(new Error(describeUploadFailure(0)));
    xhr.onabort = () => reject(new Error("The upload was cancelled."));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}
