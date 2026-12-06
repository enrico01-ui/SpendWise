import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../src/config/env.js";
import {
  isDuplicate,
  type DuplicateScores,
} from "../src/modules/duplicates/duplicates.js";

type PairRow = {
  image_a: string;
  image_b: string;
  merchant_a: string;
  merchant_b: string;
  date_a: string;
  date_b: string;
  total_a: string;
  total_b: string;
  is_duplicate: string;
};

const parseCsvRow = (line: string): string[] => {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      cells.push(cell);
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("Unterminated quoted CSV value");
  cells.push(cell);
  return cells;
};

const readPairs = async (csvPath: string): Promise<PairRow[]> => {
  const contents = await readFile(csvPath, "utf8");
  const [headerLine, ...lines] = contents.trim().split(/\r?\n/);
  if (!headerLine) throw new Error("Duplicate evaluation CSV is empty");
  const headers = parseCsvRow(headerLine);
  const requiredHeaders = [
    "image_a",
    "image_b",
    "merchant_a",
    "merchant_b",
    "date_a",
    "date_b",
    "total_a",
    "total_b",
    "is_duplicate",
  ];
  if (requiredHeaders.some((header) => !headers.includes(header))) {
    throw new Error("Duplicate evaluation CSV is missing required columns");
  }
  return lines.filter(Boolean).map((line: string, index: number) => {
    const cells = parseCsvRow(line);
    if (cells.length !== headers.length) {
      throw new Error(`Invalid CSV row ${index + 2}: wrong column count`);
    }
    const values: Record<string, string> = Object.fromEntries(
      headers.map((header, cellIndex) => [header, cells[cellIndex] ?? ""]),
    );
    return {
      image_a: values.image_a ?? "",
      image_b: values.image_b ?? "",
      merchant_a: values.merchant_a ?? "",
      merchant_b: values.merchant_b ?? "",
      date_a: values.date_a ?? "",
      date_b: values.date_b ?? "",
      total_a: values.total_a ?? "",
      total_b: values.total_b ?? "",
      is_duplicate: values.is_duplicate ?? "",
    };
  });
};

const fetchHash = async (
  imagePath: string,
  dataDirectory: string,
): Promise<string> => {
  const resolvedPath = path.resolve(dataDirectory, imagePath);
  if (!resolvedPath.startsWith(`${dataDirectory}${path.sep}`)) {
    throw new Error(`Image path escapes data directory: ${imagePath}`);
  }
  const image = await readFile(resolvedPath);
  const form = new FormData();
  form.append(
    "image",
    new Blob([new Uint8Array(image)]),
    path.basename(resolvedPath),
  );
  const response = await fetch(`${env.OCR_URL}/image/phash`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw new Error(
      `OCR hash request failed for ${imagePath} with HTTP ${response.status}`,
    );
  }
  const result: unknown = await response.json();
  if (
    typeof result !== "object" ||
    result === null ||
    !("phash" in result) ||
    typeof result.phash !== "string"
  ) {
    throw new Error(`OCR hash response for ${imagePath} has no phash`);
  }
  return result.phash;
};

const parseTotal = (value: string, field: string): number => {
  const total = Number(value);
  if (!Number.isSafeInteger(total)) {
    throw new Error(`Invalid integer in evaluation field ${field}: ${value}`);
  }
  return total;
};

const main = async (): Promise<void> => {
  const dataDirectory = path.resolve(process.cwd(), "data");
  const rows = await readPairs(path.join(dataDirectory, "duplicate_pairs.csv"));
  const hashes = new Map<string, Promise<string>>();
  const getHash = (imagePath: string): Promise<string> => {
    let hash = hashes.get(imagePath);
    if (!hash) {
      hash = fetchHash(imagePath, dataDirectory);
      hashes.set(imagePath, hash);
    }
    return hash;
  };

  const counts = { truePositive: 0, falsePositive: 0, trueNegative: 0, falseNegative: 0 };
  const results: Array<
    PairRow & { predicted: boolean; scores: DuplicateScores }
  > = [];
  for (const row of rows) {
    const [imageHashA, imageHashB] = await Promise.all([
      getHash(row.image_a),
      getHash(row.image_b),
    ]);
    const actual = row.is_duplicate === "1";
    const result = isDuplicate(
      {
        imageHash: imageHashA,
        merchantName: row.merchant_a,
        purchaseDate: row.date_a,
        totalAmount: parseTotal(row.total_a, "total_a"),
      },
      {
        imageHash: imageHashB,
        merchantName: row.merchant_b,
        purchaseDate: row.date_b,
        totalAmount: parseTotal(row.total_b, "total_b"),
      },
    );
    if (actual && result.isDuplicate) counts.truePositive += 1;
    else if (!actual && result.isDuplicate) counts.falsePositive += 1;
    else if (!actual) counts.trueNegative += 1;
    else counts.falseNegative += 1;
    results.push({ ...row, predicted: result.isDuplicate, scores: result.scores });
  }

  const precision =
    counts.truePositive + counts.falsePositive === 0
      ? 0
      : counts.truePositive / (counts.truePositive + counts.falsePositive);
  const recall =
    counts.truePositive + counts.falseNegative === 0
      ? 0
      : counts.truePositive / (counts.truePositive + counts.falseNegative);
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);
  const report = {
    generatedAt: new Date().toISOString(),
    metrics: { precision, recall, f1 },
    confusionMatrix: counts,
    results,
  };
  const resultsDirectory = path.resolve(process.cwd(), "eval-results");
  await mkdir(resultsDirectory, { recursive: true });
  const reportPath = path.join(
    resultsDirectory,
    `duplicate-evaluation-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  );
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(
    JSON.stringify(
      { metrics: report.metrics, confusionMatrix: report.confusionMatrix },
      null,
      2,
    ),
  );
  console.log(`Report written to ${reportPath}`);
};

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
