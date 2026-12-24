import { Badge } from "./ui";
import type { ReceiptStatus } from "../types/receipt";

type Tone = "neutral" | "success" | "warning" | "danger";

const statuses: Record<ReceiptStatus, { label: string; tone: Tone }> = {
  UPLOADED: { label: "Diproses", tone: "neutral" },
  PROCESSING: { label: "Diproses", tone: "neutral" },
  NEEDS_REVIEW: { label: "Perlu ditinjau", tone: "warning" },
  CONFIRMED: { label: "Terkonfirmasi", tone: "success" },
  FAILED: { label: "Gagal", tone: "danger" },
};

export const receiptStatusLabel = (status: ReceiptStatus): string =>
  statuses[status].label;

export function ReceiptStatusBadge({ status }: { status: ReceiptStatus }) {
  const { label, tone } = statuses[status];
  return <Badge tone={tone}>{label}</Badge>;
}
