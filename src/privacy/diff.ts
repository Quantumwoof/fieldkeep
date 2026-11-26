export interface DiffSegment {
  type: "same" | "removed" | "added";
  text: string;
}

/**
 * Word-level LCS diff for side-by-side review. Not a patch library — just enough
 * to highlight redaction tokens vs the original wording.
 */
export function diffWords(a: string, b: string): DiffSegment[] {
  const left = tokenize(a);
  const right = tokenize(b);
  const table = lcsTable(left, right);
  const segments: DiffSegment[] = [];
  let i = left.length;
  let j = right.length;
  const stack: DiffSegment[] = [];
  while (i > 0 && j > 0) {
    if (left[i - 1] === right[j - 1]) {
      stack.push({ type: "same", text: left[i - 1] });
      i -= 1;
      j -= 1;
    } else if (table[i][j - 1] >= table[i - 1][j]) {
      stack.push({ type: "added", text: right[j - 1] });
      j -= 1;
    } else {
      stack.push({ type: "removed", text: left[i - 1] });
      i -= 1;
    }
  }
  while (i > 0) {
    stack.push({ type: "removed", text: left[i - 1] });
    i -= 1;
  }
  while (j > 0) {
    stack.push({ type: "added", text: right[j - 1] });
    j -= 1;
  }
  stack.reverse();
  for (const seg of stack) {
    const last = segments[segments.length - 1];
    if (last && last.type === seg.type) last.text += seg.text;
    else segments.push({ ...seg });
  }
  return segments;
}

function tokenize(text: string): string[] {
  return text.split(/(\s+|[^\s\w]+)/).filter((t) => t.length > 0);
}

function lcsTable(a: string[], b: string[]): number[][] {
  const t: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array<number>(b.length + 1).fill(0),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      t[i][j] =
        a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
    }
  }
  return t;
}
