export interface DiffSegment {
  type: "equal" | "add" | "del";
  value: string;
}

export function diffArticleText(oldText: string, newText: string): DiffSegment[] {
  if (oldText === newText) return oldText ? [{ type: "equal", value: oldText }] : [];

  const tokens = /[\p{L}\p{M}\p{N}_]+|\s+|[^\p{L}\p{M}\p{N}_\s]/gu;
  const old = oldText.match(tokens) ?? [];
  const next = newText.match(tokens) ?? [];
  const result: DiffSegment[] = [];
  function append(type: DiffSegment["type"], value: string) {
    if (!value) return;
    const last = result.at(-1);
    if (last?.type === type) last.value += value;
    else result.push({ type, value });
  }

  let start = 0;
  let oldEnd = old.length;
  let newEnd = next.length;
  while (start < Math.min(oldEnd, newEnd) && old[start] === next[start]) start++;
  while (oldEnd > start && newEnd > start && old[oldEnd - 1] === next[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  append("equal", old.slice(0, start).join(""));

  const rows = oldEnd - start + 1;
  const columns = newEnd - start + 1;
  if (rows === 1 || columns === 1 || rows * columns > 1_000_000) {
    // shortcut: group a very large unmatched span as one edit, upgrade if longer unstructured documents need finer diff.
    append("del", old.slice(start, oldEnd).join(""));
    append("add", next.slice(start, newEnd).join(""));
  } else {
    const lcs = new Uint32Array(rows * columns);
    for (let i = rows - 2; i >= 0; i--) {
      for (let j = columns - 2; j >= 0; j--) {
        const index = i * columns + j;
        lcs[index] = old[start + i] === next[start + j]
          ? 1 + lcs[index + columns + 1]!
          : Math.max(lcs[index + columns]!, lcs[index + 1]!);
      }
    }

    let i = 0;
    let j = 0;
    while (i < rows - 1 && j < columns - 1) {
      if (old[start + i] === next[start + j]) {
        append("equal", old[start + i++]!);
        j++;
      } else if (lcs[(i + 1) * columns + j]! >= lcs[i * columns + j + 1]!) {
        append("del", old[start + i++]!);
      } else {
        append("add", next[start + j++]!);
      }
    }
    append("del", old.slice(start + i, oldEnd).join(""));
    append("add", next.slice(start + j, newEnd).join(""));
  }

  append("equal", old.slice(oldEnd).join(""));
  return result;
}
