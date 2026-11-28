export interface SubjectTone {
  dot: string;
  bar: string;
  pill: string;
  border: string;
}

const PALETTE: SubjectTone[] = [
  {
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    pill: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    border: "border-l-rose-500",
  },
  {
    dot: "bg-teal-500",
    bar: "bg-teal-500",
    pill: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30",
    border: "border-l-teal-500",
  },
  {
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    pill: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    border: "border-l-amber-500",
  },
  {
    dot: "bg-violet-500",
    bar: "bg-violet-500",
    pill: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
    border: "border-l-violet-500",
  },
  {
    dot: "bg-blue-600",
    bar: "bg-blue-600",
    pill: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
    border: "border-l-blue-600",
  },
  {
    dot: "bg-emerald-600",
    bar: "bg-emerald-600",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    border: "border-l-emerald-600",
  },
  {
    dot: "bg-cyan-600",
    bar: "bg-cyan-600",
    pill: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30",
    border: "border-l-cyan-600",
  },
];

export function getSubjectTone(nameOrIndex: string | number): SubjectTone {
  if (typeof nameOrIndex === "number") {
    return PALETTE[Math.abs(nameOrIndex) % PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < nameOrIndex.length; i++) {
    hash = (hash * 31 + nameOrIndex.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}
