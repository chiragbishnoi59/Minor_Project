# prepmaTE — Interview Dashboard Plan

Feature: a per-user dashboard that saves every mock interview and AI report to Firestore and shows progress, weak areas, and history.

Stack fit: React 19 + TypeScript + Vite (existing), Firebase Firestore (existing), Clerk auth (existing), shadcn-style UI components in `src/components/ui`, routes in `src/routes`, handlers in `src/handlers`.

---

## 1. Firestore schema

Two subcollections under the signed-in user's document. Clerk gives you the user id (`userId` from `useAuth()`).

### `users/{uid}/sessions/{sessionId}` — one doc per mock interview

```ts
type InterviewSession = {
  id: string;                 // auto-id
  userId: string;             // Clerk uid, redundant but handy for exports
  role: string;               // e.g. "Frontend Developer", "DBMS viva"
  difficulty: "easy" | "medium" | "hard";
  questions: {
    question: string;
    answer: string;           // transcript from speech-to-text
    score: number;            // 0-10, per answer, from the AI feedback call
    feedback: string;         // AI feedback text for that answer
    topic?: string;           // topic tag the AI assigns, e.g. "React hooks"
  }[];
  overallScore: number;       // average of question scores, 0-10
  createdAt: number;          // Date.now()
  durationSec?: number;       // optional, measured client-side
};
```

### `users/{uid}/reports/{reportId}` — one doc per PDF analyzer run

```ts
type AnalyzerReport = {
  id: string;
  fileName: string;
  topics: string[];
  notesMd: string;            // the AI notes, kept as markdown
  keyPointsMd?: string;
  questionsMd?: string;
  createdAt: number;
};
```

Notes:

- Subcollections under `users/{uid}` mean one Firestore rule guards everything:
  `match /users/{uid}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }`
- Keep scores as numbers, never strings, so charting and averages need no parsing.
- Store markdown strings as-is and render them the same way the analyzer page already does. No new renderer needed.
- Cost note: one write per finished interview and one per analyzer run. Reading the dashboard is a single collection query per load. Fine on the Spark plan.

### Weak-topic computation (client-side, no extra fields)

On dashboard load, fetch the last ~20 sessions and tally per-answer scores:

```ts
const topicScores: Record<string, { total: number; count: number }> = {};
sessions.forEach((s) =>
  s.questions.forEach((q) => {
    if (!q.topic) return;
    const t = (topicScores[q.topic] ??= { total: 0, count: 0 });
    t.total += q.score;
    t.count += 1;
  })
);
// weak = topics sorted by average score ascending, lowest 5 shown
```

This is why the `topic` field on each question matters: the AI already writes feedback per answer, so ask it for a one-word topic tag in the same prompt response (add one field to the JSON you already parse). No second API call.

---

## 2. Component breakdown

New files, following the repo's existing structure:

```
src/routes/dashboard.tsx          // the page: stats, chart, weak topics, recent sessions
src/routes/dashboard.css          // styles, same pattern as AiFileAnalyser.css
src/handlers/session-handler.ts   // all Firestore reads/writes for sessions
src/handlers/report-handler.ts    // save + list analyzer reports
src/utils/dashboard-utils.ts      // weak-topic tally, average, streak helpers
src/types/session.ts              // the two types above, exported
src/components/ScoreChart.tsx     // line chart wrapper
src/components/StatCard.tsx       // one stat tile
```

Modified files:

```
src/routes/home.tsx               // add "My Dashboard" CTA next to the existing one
src/routes/App.tsx (or wherever routes are declared in routes/)
                                  // add /dashboard route, protected like the others
src/routes/... interview page     // after the interview finishes, call saveSession()
src/routes/AiFileAnalyser.tsx     // after generation, call saveReport()
```

### Page layout, top to bottom

1. Stats row: three `StatCard`s in a grid — interviews taken, average score (all sessions), current streak (consecutive days with ≥1 session).
2. Score trend: `ScoreChart`, a line chart of `overallScore` per session over time. Use `recharts` (`npm i recharts`), one `<LineChart>` with a date x-axis. No custom chart code.
3. Weak areas: chips for the 5 lowest-scoring topics, amber-red tint. Each chip shows the topic and its average ("JS closures 4.2/10").
4. Recent sessions: list of the last 10 sessions, each row = role, difficulty badge, date, overall score badge. Click expands the questions with per-answer scores and feedback.
5. Reports tab: a simple tab switch (Sessions | Reports). Reports tab lists saved analyzer runs by fileName + date; click opens the stored markdown.
6. Empty state: when there are no sessions, show one friendly panel pointing at the "start interview" CTA instead of an empty chart.

### Handler API (keep it this small)

```ts
// session-handler.ts
saveSession(userId, session): Promise<string>     // addDoc, returns id
listSessions(userId, limit = 20): Promise<InterviewSession[]>  // orderBy createdAt desc
// report-handler.ts
saveReport(userId, report): Promise<string>
listReports(userId, limit = 20): Promise<AnalyzerReport[]>
```

---

## 3. Build order

1. `src/types/session.ts` + the two handlers; wire `saveSession()` into the interview finish flow and `saveReport()` into the analyzer. Test in Firestore console that docs appear.
2. Dashboard route with the stats row and recent-sessions list (no chart yet). Add the route + home CTA.
3. `npm i recharts`, add `ScoreChart`, then the weak-topic chips.
4. Reports tab + expandable session rows.
5. Build pass: `npx tsc -p tsconfig.app.json --noEmit` and `npm run build`.

Estimated effort: steps 1-2 are one evening, steps 3-5 another. Two working evenings total.

## 4. Viva talking points

- Data modeling choice: per-user subcollections so security rules are one rule and queries never cross users.
- Derived analytics (averages, weak areas, streaks) computed client-side from per-answer scores, so no extra writes and no denormalization drift.
- Reuses the AI call already made: one added JSON field (`topic`) powers the weak-area view with zero extra API cost.
