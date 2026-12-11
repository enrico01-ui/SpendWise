export type CategorizerCategory = {
  id: number;
  name: string;
  keywords: readonly string[];
};

export type CategorizerItem = {
  name: string;
  lineTotal: number;
};

export type CategoryMatch = {
  categoryId: number;
  matchedKeywords: string[];
};

const categoryMatch = (
  value: string,
  categories: readonly CategorizerCategory[],
): CategoryMatch | null => {
  const normalizedValue = value.toLowerCase();
  const matches = categories
    .map((category) => ({
      category,
      matchedKeywords: [
        ...new Set(
          category.keywords.filter((keyword) => {
            const normalizedKeyword = keyword.trim().toLowerCase();
            return (
              normalizedKeyword.length > 0 &&
              normalizedValue.includes(normalizedKeyword)
            );
          }),
        ),
      ],
    }))
    .filter((match) => match.matchedKeywords.length > 0)
    .sort((left, right) => left.category.id - right.category.id);

  const match = matches[0];
  return match
    ? {
        categoryId: match.category.id,
        matchedKeywords: match.matchedKeywords,
      }
    : null;
};

export const categorizeItem = (
  itemName: string,
  categories: readonly CategorizerCategory[],
): CategoryMatch | null => categoryMatch(itemName, categories);

export const categorize = (
  merchantName: string | null,
  items: readonly CategorizerItem[],
  categories: readonly CategorizerCategory[],
): { categoryId: number | null; score: number; matchedKeywords: string[] } => {
  const totals = new Map<
    number,
    { lineTotal: number; matchedKeywords: Set<string> }
  >();

  for (const item of items) {
    const match = categoryMatch(item.name, categories);
    if (!match) continue;

    const total = totals.get(match.categoryId) ?? {
      lineTotal: 0,
      matchedKeywords: new Set<string>(),
    };
    total.lineTotal += item.lineTotal;
    for (const keyword of match.matchedKeywords) {
      total.matchedKeywords.add(keyword);
    }
    totals.set(match.categoryId, total);
  }

  const itemWinner = [...totals.entries()].sort(
    ([leftId, left], [rightId, right]) =>
      right.lineTotal - left.lineTotal || leftId - rightId,
  )[0];
  if (itemWinner) {
    return {
      categoryId: itemWinner[0],
      score: itemWinner[1].lineTotal,
      matchedKeywords: [...itemWinner[1].matchedKeywords],
    };
  }

  const merchantMatch = merchantName
    ? categoryMatch(merchantName, categories)
    : null;
  if (merchantMatch) {
    return {
      categoryId: merchantMatch.categoryId,
      score: 0,
      matchedKeywords: merchantMatch.matchedKeywords,
    };
  }

  const otherCategory = categories
    .filter((category) => category.name.toLowerCase() === "lainnya")
    .sort((left, right) => left.id - right.id)[0];
  return {
    categoryId: otherCategory?.id ?? null,
    score: 0,
    matchedKeywords: [],
  };
};
