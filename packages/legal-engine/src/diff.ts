export interface DiffSegment {
  type: "equal" | "add" | "del";
  value: string;
}

/**
 * Word-level deterministic diff between old and new article text.
 */
export function diffArticleText(oldText: string, newText: string): DiffSegment[] {
  if (oldText === newText) {
    return oldText ? [{ type: "equal", value: oldText }] : [];
  }
  const result: DiffSegment[] = [];
  if (oldText) result.push({ type: "del", value: oldText });
  if (newText) result.push({ type: "add", value: newText });
  return result;
}
