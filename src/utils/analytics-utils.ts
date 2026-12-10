import type { Interview, UserAnswer } from "@/types";

export interface ScoredInterview {
  interview: Interview;
  answers: UserAnswer[];
  score: number; // average rating 0-10 for this interview
}

export interface TechStat {
  techStack: string;
  average: number;
  count: number;
}

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export const groupAnswersByInterview = (
  interviews: Interview[],
  answers: UserAnswer[]
): ScoredInterview[] => {
  const byMockId = new Map<string, UserAnswer[]>();
  answers.forEach((answer) => {
    const list = byMockId.get(answer.mockIdRef) ?? [];
    list.push(answer);
    byMockId.set(answer.mockIdRef, list);
  });

  const scored: ScoredInterview[] = [];
  interviews.forEach((interview) => {
    const list = byMockId.get(interview.id);
    if (!list || list.length === 0) return;
    const total = list.reduce((acc, a) => acc + toNumber(a.rating), 0);
    scored.push({
      interview,
      answers: list,
      score: Math.round((total / list.length) * 10) / 10,
    });
  });

  return scored;
};

export const sortScored = (
  scored: ScoredInterview[],
  order: "asc" | "desc" = "desc"
): ScoredInterview[] => {
  const timeOf = (s: ScoredInterview) => {
    const created = s.interview.createdAt;
    const ms = created && typeof created === "object" && "toMillis" in created
      ? created.toMillis()
      : 0;
    return ms;
  };
  return [...scored].sort((a, b) =>
    order === "desc" ? timeOf(b) - timeOf(a) : timeOf(a) - timeOf(b)
  );
};

export const overallAverage = (scored: ScoredInterview[]): number => {
  if (scored.length === 0) return 0;
  const total = scored.reduce((acc, s) => acc + s.score, 0);
  return Math.round((total / scored.length) * 10) / 10;
};

// Weak areas grouped by the interview's tech stack, lowest average first.
export const statsByTechStack = (scored: ScoredInterview[]): TechStat[] => {
  const map = new Map<string, { total: number; count: number }>();
  scored.forEach((s) => {
    const key = (s.interview.techStack || "General").trim();
    const entry = map.get(key) ?? { total: 0, count: 0 };
    entry.total += s.score * s.answers.length;
    entry.count += s.answers.length;
    map.set(key, entry);
  });

  return Array.from(map.entries())
    .map(([techStack, { total, count }]) => ({
      techStack,
      average: Math.round((total / count) * 10) / 10,
      count,
    }))
    .sort((a, b) => a.average - b.average);
};
