import { duplicateThresholds } from "./duplicates.config.js";

export type DuplicateReason = "image" | "fields";

export type DuplicateRecord = {
  imageHash: string | null;
  merchantName: string | null;
  purchaseDate: Date | string | null;
  totalAmount: number | null;
};

export type DuplicateScores = {
  imageHammingDistance: number | null;
  merchantSimilarity: number | null;
  purchaseDateDifferenceDays: number | null;
  totalAmountDifference: number | null;
};

export type DuplicateResult = {
  isDuplicate: boolean;
  reason: DuplicateReason | null;
  scores: DuplicateScores;
};

type DuplicateDecision = false | { reason: DuplicateReason };

const hashToBigInt = (hash: string): bigint => {
  const normalized = hash.replace(/^0x/i, "");
  if (!/^[\da-f]+$/i.test(normalized)) {
    throw new TypeError("Image hashes must be hexadecimal strings");
  }
  return BigInt(`0x${normalized}`);
};

export const hammingDistance = (
  first: string | null,
  second: string | null,
): number | null => {
  if (first === null || second === null) return null;
  let differingBits = hashToBigInt(first) ^ hashToBigInt(second);
  let distance = 0;
  while (differingBits > 0n) {
    differingBits &= differingBits - 1n;
    distance += 1;
  }
  return distance;
};

const getTrigrams = (value: string): Set<string> => {
  const trigrams = new Set<string>();
  const words = value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const word of words) {
    const padded = Array.from(`  ${word} `);
    for (let index = 0; index <= padded.length - 3; index += 1) {
      trigrams.add(padded.slice(index, index + 3).join(""));
    }
  }
  return trigrams;
};

export const trigramSimilarity = (
  first: string | null,
  second: string | null,
): number | null => {
  if (first === null || second === null) return null;
  const firstTrigrams = getTrigrams(first);
  const secondTrigrams = getTrigrams(second);
  let intersection = 0;
  for (const trigram of firstTrigrams) {
    if (secondTrigrams.has(trigram)) intersection += 1;
  }
  const union = firstTrigrams.size + secondTrigrams.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const dateDifferenceDays = (
  first: Date | string | null,
  second: Date | string | null,
): number | null => {
  if (first === null || second === null) return null;
  const firstDate = new Date(first);
  const secondDate = new Date(second);
  if (Number.isNaN(firstDate.getTime()) || Number.isNaN(secondDate.getTime())) {
    return null;
  }
  const utcDay = (date: Date) =>
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.abs(utcDay(firstDate) - utcDay(secondDate)) / 86_400_000;
};

const atMost = (value: number | null, limit: number): boolean =>
  value !== null && value <= limit;

const atLeast = (value: number | null, limit: number): boolean =>
  value !== null && value >= limit;

/**
 * Flags a pair when either stage matches: a strict image match, or all three
 * fields (merchant, date, total) matching. A missing score (null) means that
 * stage cannot vote. When both stages match, the image is reported because it
 * is the stronger evidence.
 */
export const decideDuplicate = (scores: DuplicateScores): DuplicateDecision => {
  const imageMatch = atMost(
    scores.imageHammingDistance,
    duplicateThresholds.imageHammingDistance,
  );
  if (imageMatch) return { reason: "image" };

  const fieldsMatch =
    atLeast(
      scores.merchantSimilarity,
      duplicateThresholds.merchantSimilarity,
    ) &&
    atMost(
      scores.purchaseDateDifferenceDays,
      duplicateThresholds.purchaseDateDifferenceDays,
    ) &&
    atMost(
      scores.totalAmountDifference,
      duplicateThresholds.totalAmountDifference,
    );
  return fieldsMatch ? { reason: "fields" } : false;
};

export const isDuplicate = (
  first: DuplicateRecord,
  second: DuplicateRecord,
): DuplicateResult => {
  const scores: DuplicateScores = {
    imageHammingDistance: hammingDistance(first.imageHash, second.imageHash),
    merchantSimilarity: trigramSimilarity(
      first.merchantName,
      second.merchantName,
    ),
    purchaseDateDifferenceDays: dateDifferenceDays(
      first.purchaseDate,
      second.purchaseDate,
    ),
    totalAmountDifference:
      first.totalAmount === null || second.totalAmount === null
        ? null
        : Math.abs(first.totalAmount - second.totalAmount),
  };
  const duplicate = decideDuplicate(scores);
  return {
    isDuplicate: duplicate !== false,
    reason: duplicate === false ? null : duplicate.reason,
    scores,
  };
};
