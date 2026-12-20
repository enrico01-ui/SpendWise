import { Badge } from "./ui";
import type { ReceiptStatus } from "../types/receipt";

const tones: Record<
  ReceiptStatus,
  "neutral" | "success" | "warning" | "danger"
> = {
  UPLOADED: "neutral",
  PROCESSING: "neutral",
  NEEDS_REVIEW: "warning",
  CONFIRMED: "success",
  FAILED: "danger",
};

export function ReceiptStatusBadge({ status }: { status: ReceiptStatus }) {
  return <Badge tone={tones[status]}>{status.replace("_", " ")}</Badge>;
}
