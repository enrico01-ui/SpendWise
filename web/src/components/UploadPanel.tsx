import { useEffect, useRef, useState, type DragEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, FolderOpen, ImageUp } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button, ErrorState, Panel } from "./ui";
import {
  formatFileSize,
  uploadReceipt,
  validateReceiptFile,
} from "../lib/uploadReceipt";

export function UploadPanel() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const chooseRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [fileError, setFileError] = useState("");
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);

  // The shell's "Upload" action links to /receipts#upload: bring the upload
  // area into view and focus its first control.
  useEffect(() => {
    if (location.hash !== "#upload") return;
    chooseRef.current?.scrollIntoView?.({ block: "center" });
    chooseRef.current?.focus();
  }, [location.hash]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const mutation = useMutation({
    mutationFn: (upload: File) => {
      setProgress(0);
      return uploadReceipt(upload, setProgress);
    },
    onSuccess: async ({ id }) => {
      setFile(null);
      setPreview("");
      setProgress(0);
      await queryClient.invalidateQueries({ queryKey: ["receipts"] });
      navigate(`/receipts/${id}`);
    },
  });

  const selectFile = (selected: File | undefined) => {
    setFileError("");
    mutation.reset();
    setProgress(0);
    if (!selected) return;
    const problem = validateReceiptFile(selected);
    if (problem) {
      setFileError(problem);
      return;
    }
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    selectFile(event.dataTransfer.files[0]);
  };

  const clearFile = () => {
    mutation.reset();
    setFile(null);
    setPreview("");
    setProgress(0);
  };

  return (
    <Panel id="upload" className="space-y-4 p-4">
      <h2 className="m-0 text-sw-lg font-bold">Upload receipt</h2>

      <div
        role="group"
        aria-label="Receipt upload area"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={`sw-dropzone${dragging ? " sw-dropzone--active" : ""}`}
      >
        {preview ? (
          <figure className="m-0 space-y-2">
            <img
              src={preview}
              alt="Receipt preview"
              className="mx-auto max-h-64 max-w-full rounded-control object-contain"
            />
            {file && (
              <figcaption className="text-sw-sm text-ink-muted">
                <span className="break-all font-semibold text-ink">
                  {file.name}
                </span>{" "}
                · {formatFileSize(file.size)}
              </figcaption>
            )}
          </figure>
        ) : (
          <div className="space-y-2">
            <ImageUp
              size={32}
              aria-hidden="true"
              className="mx-auto text-ink-muted"
            />
            <p className="m-0 font-semibold text-ink">
              Drag a JPG or PNG here
            </p>
            <p className="m-0">or pick one with the buttons below (up to 10 MB)</p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button
            ref={chooseRef}
            id="receipt-choose-file"
            variant="secondary"
            disabled={mutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <FolderOpen size={18} aria-hidden="true" />
            Choose file
          </Button>
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera size={18} aria-hidden="true" />
            Take photo
          </Button>
        </div>
        <input
          ref={fileInputRef}
          data-testid="receipt-file-input"
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            selectFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <input
          ref={cameraInputRef}
          data-testid="receipt-camera-input"
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            selectFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      {fileError && <ErrorState message={fileError} />}

      {mutation.isPending && (
        <div role="status" className="space-y-1">
          <div
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-2 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full bg-accent transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="m-0 text-sw-sm text-ink-muted">Uploading {progress}%</p>
        </div>
      )}

      {mutation.isError && file && (
        <ErrorState
          message={
            mutation.error instanceof Error
              ? mutation.error.message
              : "The upload failed for an unknown reason."
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => mutation.mutate(file)}>Retry upload</Button>
              <Button variant="secondary" onClick={clearFile}>
                Choose a different file
              </Button>
            </div>
          }
        />
      )}

      {file && !mutation.isError && (
        <div className="flex flex-wrap gap-2">
          <Button
            className="w-full sm:w-auto"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(file)}
          >
            {mutation.isPending ? `Uploading ${progress}%` : "Upload"}
          </Button>
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={clearFile}
          >
            Remove
          </Button>
        </div>
      )}
    </Panel>
  );
}
