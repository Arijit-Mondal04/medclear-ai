import type {
  CompareDirection,
  ComparedTestRow,
  ExtractedTestItem,
  UnmatchedTest,
} from '@/types/report';

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeUnit(unit: string): string {
  const cleaned = unit.trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleaned === 'not specified' || cleaned === '-' || cleaned === 'n/a') {
    return '';
  }
  return cleaned;
}

function buildMatchKey(name: string, unit: string): string {
  return `${normalizeName(name)}|||${normalizeUnit(unit)}`;
}

function parseNumericValue(
  raw: string
): { num: number; decimals: number } | null {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return null;
  }
  const dotIndex = trimmed.indexOf('.');
  const decimals = dotIndex === -1 ? 0 : trimmed.length - dotIndex - 1;
  return { num, decimals };
}

function computeDelta(
  earlierRaw: string,
  newerRaw: string
): { changeLabel: string; direction: CompareDirection } {
  const parsedEarlier = parseNumericValue(earlierRaw);
  const parsedNewer = parseNumericValue(newerRaw);

  if (!parsedEarlier || !parsedNewer) {
    return { changeLabel: 'Non-numeric', direction: 'non_numeric' };
  }

  const precision = Math.min(
    4,
    Math.max(parsedEarlier.decimals, parsedNewer.decimals)
  );
  const rawDiff = parsedNewer.num - parsedEarlier.num;
  const rounded = Number(rawDiff.toFixed(precision));

  if (rounded === 0 || Object.is(rounded, -0)) {
    return { changeLabel: 'No change', direction: 'flat' };
  }

  const formatted = precision > 0 ? rounded.toFixed(precision) : String(rounded);
  if (rounded > 0) {
    return { changeLabel: `+${formatted}`, direction: 'up' };
  }
  return { changeLabel: formatted, direction: 'down' };
}

export function compareTestLists(
  earlierTests: ExtractedTestItem[],
  newerTests: ExtractedTestItem[],
  earlierDate: string,
  newerDate: string
): {
  matchedTests: ComparedTestRow[];
  unmatchedEarlier: UnmatchedTest[];
  unmatchedNewer: UnmatchedTest[];
} {
  // Queue indices of newer tests per (case-insensitive name + unit) key
  const newerBuckets = new Map<string, number[]>();
  newerTests.forEach((test, idx) => {
    const key = buildMatchKey(test.name, test.unit);
    const bucket = newerBuckets.get(key);
    if (bucket) {
      bucket.push(idx);
    } else {
      newerBuckets.set(key, [idx]);
    }
  });

  const matchedNewerIndices = new Set<number>();
  const matchedTests: ComparedTestRow[] = [];
  const unmatchedEarlier: UnmatchedTest[] = [];

  for (const earlier of earlierTests) {
    const key = buildMatchKey(earlier.name, earlier.unit);
    const bucket = newerBuckets.get(key);
    const matchedIdx = bucket?.shift();

    if (matchedIdx === undefined) {
      unmatchedEarlier.push({
        report: 'earlier',
        date: earlierDate,
        name: earlier.name.trim(),
        value: earlier.value.trim(),
        unit: earlier.unit.trim() || 'Not specified',
        referenceRange: earlier.referenceRange.trim() || 'Not specified',
      });
      continue;
    }

    matchedNewerIndices.add(matchedIdx);
    const newer = newerTests[matchedIdx];
    const { changeLabel, direction } = computeDelta(
      earlier.value,
      newer.value
    );

    const displayUnit =
      newer.unit.trim() && newer.unit.trim().toLowerCase() !== 'not specified'
        ? newer.unit.trim()
        : earlier.unit.trim() || 'Not specified';

    const displayRange =
      newer.referenceRange.trim() &&
      newer.referenceRange.trim().toLowerCase() !== 'not specified'
        ? newer.referenceRange.trim()
        : earlier.referenceRange.trim() || 'Not specified';

    matchedTests.push({
      name: newer.name.trim() || earlier.name.trim(),
      earlierValue: earlier.value.trim(),
      newerValue: newer.value.trim(),
      unit: displayUnit,
      referenceRange: displayRange,
      changeLabel,
      direction,
    });
  }

  const unmatchedNewer: UnmatchedTest[] = [];
  newerTests.forEach((newer, idx) => {
    if (!matchedNewerIndices.has(idx)) {
      unmatchedNewer.push({
        report: 'newer',
        date: newerDate,
        name: newer.name.trim(),
        value: newer.value.trim(),
        unit: newer.unit.trim() || 'Not specified',
        referenceRange: newer.referenceRange.trim() || 'Not specified',
      });
    }
  });

  return { matchedTests, unmatchedEarlier, unmatchedNewer };
}
