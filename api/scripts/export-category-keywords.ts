import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultCategories } from "../prisma/seed/categories.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.resolve(
  scriptDirectory,
  "../../ocr/ml/keywords.json",
);

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  `${JSON.stringify(defaultCategories, null, 2)}\n`,
  "utf8",
);
process.stdout.write(`Exported ${defaultCategories.length} categories to ${outputPath}\n`);
