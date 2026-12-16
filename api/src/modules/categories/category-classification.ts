import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../common/logger.js";
import {
  categorize,
  categorizeItem,
  type CategorizerCategory,
  type CategorizerItem,
  type CategoryMatch,
} from "./categorizer.js";

const predictionSchema = z.object({
  category: z.string(),
  score: z.number().min(0).max(1),
});

export type CategorizationStrategy = "rules" | "model" | "hybrid";
export type CategoryRecord = CategorizerCategory & { userId: string | null };
export type ReceiptCategorization = ReturnType<typeof categorize> & {
  itemMatches: Array<CategoryMatch | null>;
};

const predictCategory = async (
  text: string,
  defaultCategories: readonly CategoryRecord[],
): Promise<CategoryMatch | null> => {
  if (defaultCategories.length === 0) return null;

  try {
    const response = await fetch(`${env.OCR_URL}/category/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(3000),
    });
    if (response.status === 503) return null;
    if (!response.ok) {
      throw new Error(`OCR category service returned HTTP ${response.status}`);
    }

    const prediction = predictionSchema.safeParse(await response.json());
    if (!prediction.success) {
      throw new Error("OCR category service returned an invalid prediction");
    }
    const category = defaultCategories.find(
      (candidate) => candidate.name === prediction.data.category,
    );
    if (!category) {
      logger.warn(
        { category: prediction.data.category },
        "OCR category prediction did not match a default category",
      );
      return null;
    }
    return { categoryId: category.id, matchedKeywords: [] };
  } catch (error: unknown) {
    logger.warn({ err: error }, "OCR category prediction failed; using rules");
    return null;
  }
};

const aggregateItemMatches = (
  items: readonly CategorizerItem[],
  matches: readonly (CategoryMatch | null)[],
): ReceiptCategorization | null => {
  const totals = new Map<
    number,
    { lineTotal: number; matchedKeywords: Set<string> }
  >();

  for (const [index, match] of matches.entries()) {
    if (!match) continue;
    const total = totals.get(match.categoryId) ?? {
      lineTotal: 0,
      matchedKeywords: new Set<string>(),
    };
    total.lineTotal += items[index].lineTotal;
    for (const keyword of match.matchedKeywords) {
      total.matchedKeywords.add(keyword);
    }
    totals.set(match.categoryId, total);
  }

  const winner = [...totals.entries()].sort(
    ([leftId, left], [rightId, right]) =>
      right.lineTotal - left.lineTotal || leftId - rightId,
  )[0];
  if (!winner) return null;

  return {
    categoryId: winner[0],
    score: winner[1].lineTotal,
    matchedKeywords: [...winner[1].matchedKeywords],
    itemMatches: [...matches],
  };
};

export const categorizeReceipt = async (
  merchantName: string | null,
  items: readonly CategorizerItem[],
  categories: readonly CategoryRecord[],
  strategy: CategorizationStrategy,
): Promise<ReceiptCategorization> => {
  if (strategy === "rules") {
    return {
      ...categorize(merchantName, items, categories),
      itemMatches: items.map((item) => categorizeItem(item.name, categories)),
    };
  }

  const defaultCategories = categories.filter(
    (category) => category.userId === null,
  );
  const matchText = async (text: string): Promise<CategoryMatch | null> => {
    const ruleMatch = categorizeItem(text, categories);
    if (strategy === "hybrid" && ruleMatch) return ruleMatch;
    return (await predictCategory(text, defaultCategories)) ?? ruleMatch;
  };

  const itemMatches = await Promise.all(
    items.map((item) => matchText(item.name)),
  );
  const itemResult = aggregateItemMatches(items, itemMatches);
  if (itemResult) return itemResult;

  const merchantMatch = merchantName ? await matchText(merchantName) : null;
  if (merchantMatch) {
    return {
      categoryId: merchantMatch.categoryId,
      score: 0,
      matchedKeywords: merchantMatch.matchedKeywords,
      itemMatches,
    };
  }

  return {
    ...categorize(null, [], categories),
    itemMatches,
  };
};
