/**
 * Compare candidate duplicate rules on the scores saved by eval-duplicates.ts.
 *
 * It does NOT call decideDuplicate and it is not the production decision: it
 * replays the per-pair scores from the newest eval-results/duplicate-evaluation-*.json
 * against the rules listed in RULES, so you can try many rules and thresholds
 * without rebuilding anything. Edit RULES freely.
 *
 *   docker compose exec -T api npx tsx scripts/compare-duplicate-rules.ts
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { DuplicateScores } from "../src/modules/duplicates/duplicates.js";

type PairResult = {
  image_a: string;
  image_b: string;
  is_duplicate: string;
  scores: DuplicateScores;
};

type Rule = { name: string; predict: (scores: DuplicateScores) => boolean };

// A missing score (null) means that stage cannot vote, so it never matches.
const atMost = (value: number | null, limit: number): boolean =>
  value !== null && value <= limit;
const atLeast = (value: number | null, limit: number): boolean =>
  value !== null && value >= limit;

// ---- Experiment knobs: change these and rerun ------------------------------
const IMAGE_STRICT = 1;
const IMAGE_LOOSE = 8;
const IMAGE_WIDE = 24;
const MERCHANT_MIN = 0.4;
const DATE_MAX_DAYS = 0;
const TOTAL_MAX_DIFF = 0;
// -----------------------------------------------------------------------------

const fieldsMatch = (s: DuplicateScores): boolean =>
  atLeast(s.merchantSimilarity, MERCHANT_MIN) &&
  atMost(s.purchaseDateDifferenceDays, DATE_MAX_DAYS) &&
  atMost(s.totalAmountDifference, TOTAL_MAX_DIFF);

const RULES: Rule[] = [
  {
    name: `image only, distance <= ${IMAGE_WIDE}`,
    predict: (s) => atMost(s.imageHammingDistance, IMAGE_WIDE),
  },
  {
    name: `image only, distance <= ${IMAGE_LOOSE}`,
    predict: (s) => atMost(s.imageHammingDistance, IMAGE_LOOSE),
  },
  {
    name: `image only, distance <= ${IMAGE_STRICT}`,
    predict: (s) => atMost(s.imageHammingDistance, IMAGE_STRICT),
  },
  { name: "fields only", predict: fieldsMatch },
  {
    name: `fields OR image <= ${IMAGE_STRICT}`,
    predict: (s) =>
      fieldsMatch(s) || atMost(s.imageHammingDistance, IMAGE_STRICT),
  },
  {
    name: `fields OR image <= ${IMAGE_LOOSE}`,
    predict: (s) =>
      fieldsMatch(s) || atMost(s.imageHammingDistance, IMAGE_LOOSE),
  },
  {
    name: `fields AND image <= ${IMAGE_WIDE}`,
    predict: (s) =>
      fieldsMatch(s) && atMost(s.imageHammingDistance, IMAGE_WIDE),
  },
];

const pct = (value: number): string => `${(value * 100).toFixed(0)}%`;
const label = (pair: PairResult): string =>
  `${path.basename(pair.image_a, ".jpg")} vs ${path.basename(pair.image_b, ".jpg")}`;

const evaluate = (pairs: PairResult[], predict: Rule["predict"]) => {
  const counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  const falsePositives: string[] = [];
  const falseNegatives: string[] = [];
  for (const pair of pairs) {
    const actual = pair.is_duplicate === "1";
    const predicted = predict(pair.scores);
    if (actual && predicted) counts.tp += 1;
    else if (!actual && predicted) {
      counts.fp += 1;
      falsePositives.push(label(pair));
    } else if (actual) {
      counts.fn += 1;
      falseNegatives.push(label(pair));
    } else counts.tn += 1;
  }
  const precision =
    counts.tp + counts.fp === 0 ? 0 : counts.tp / (counts.tp + counts.fp);
  const recall =
    counts.tp + counts.fn === 0 ? 0 : counts.tp / (counts.tp + counts.fn);
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);
  return { ...counts, precision, recall, f1, falsePositives, falseNegatives };
};

const main = async (): Promise<void> => {
  const directory = path.resolve(process.cwd(), "eval-results");
  const files = (await readdir(directory))
    .filter(
      (name) =>
        name.startsWith("duplicate-evaluation-") && name.endsWith(".json"),
    )
    .sort();
  const newest = files.at(-1);
  if (!newest)
    throw new Error("No duplicate-evaluation-*.json in eval-results/");
  const report = JSON.parse(
    await readFile(path.join(directory, newest), "utf8"),
  ) as {
    results: PairResult[];
  };
  const pairs = report.results;
  const duplicates = pairs.filter((pair) => pair.is_duplicate === "1").length;
  console.log(`Report: ${newest}`);
  console.log(
    `Pairs: ${pairs.length} (${duplicates} duplicate, ${pairs.length - duplicates} not)\n`,
  );

  console.log("| Rule | TP | FP | FN | TN | Precision | Recall | F1 |");
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
  const details: string[] = [];
  for (const rule of RULES) {
    const r = evaluate(pairs, rule.predict);
    console.log(
      `| ${rule.name} | ${r.tp} | ${r.fp} | ${r.fn} | ${r.tn} | ${pct(r.precision)} | ${pct(r.recall)} | ${pct(r.f1)} |`,
    );
    details.push(
      `${rule.name}\n  false positives: ${r.falsePositives.join(", ") || "none"}\n  false negatives: ${r.falseNegatives.join(", ") || "none"}`,
    );
  }

  console.log("\nMistakes per rule:\n");
  console.log(details.join("\n\n"));

  console.log("\nImage-only sweep (distance <= d):");
  console.log("| d | TP | FP | FN | Precision | Recall |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  const distances = [
    ...new Set(
      pairs
        .map((pair) => pair.scores.imageHammingDistance)
        .filter((value): value is number => value !== null),
    ),
  ].sort((a, b) => a - b);
  for (const d of distances) {
    const r = evaluate(pairs, (s) => atMost(s.imageHammingDistance, d));
    console.log(
      `| ${d} | ${r.tp} | ${r.fp} | ${r.fn} | ${pct(r.precision)} | ${pct(r.recall)} |`,
    );
  }
};

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
