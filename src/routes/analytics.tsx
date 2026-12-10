import { Headings } from "@/components/ui/headings";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { db } from "@/config/firebase.config";
import { useAuth } from "@clerk/clerk-react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Interview, UserAnswer } from "@/types";
import {
  groupAnswersByInterview,
  overallAverage,
  sortScored,
  statsByTechStack,
  type ScoredInterview,
  type TechStat,
} from "@/utils/analytics-utils";
import {
  Award,
  BookOpenCheck,
  ChartNoAxesColumn,
  TriangleAlert,
} from "lucide-react";

const formatDate = (value: unknown): string => {
  const anyValue = value as { toDate?: () => Date } | null | undefined;
  if (anyValue && typeof anyValue === "object" && anyValue.toDate) {
    try {
      return anyValue.toDate().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      });
    } catch {
      return "";
    }
  }
  return "";
};

const scoreTone = (score: number): string =>
  score >= 7
    ? "bg-emerald-100 text-emerald-700"
    : score >= 5
      ? "bg-amber-100 text-amber-700"
      : "bg-red-100 text-red-700";

export const Analytics = () => {
  const { userId } = useAuth();
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [answers, setAnswers] = useState<UserAnswer[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const interviewQuery = query(
          collection(db, "interviews"),
          where("userId", "==", userId)
        );
        const answerQuery = query(
          collection(db, "userAnswers"),
          where("userId", "==", userId)
        );
        const [interviewSnap, answerSnap] = await Promise.all([
          getDocs(interviewQuery),
          getDocs(answerQuery),
        ]);
        if (cancelled) return;
        setInterviews(
          interviewSnap.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          })) as Interview[]
        );
        setAnswers(
          answerSnap.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          })) as UserAnswer[]
        );
      } catch (error) {
        console.log("Analytics fetch error: ", error);
        toast("Error", {
          description: "Could not load your analytics. Try again later.",
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const scored = useMemo<ScoredInterview[]>(
    () => groupAnswersByInterview(interviews, answers),
    [interviews, answers]
  );
  const recent = useMemo(() => sortScored(scored, "desc").slice(0, 5), [scored]);
  const trend = useMemo(
    () =>
      sortScored(scored, "asc").map((s) => ({
        name: formatDate(s.interview.createdAt) || s.interview.position,
        score: s.score,
        position: s.interview.position,
      })),
    [scored]
  );
  const techStats = useMemo<TechStat[]>(
    () => statsByTechStack(scored),
    [scored]
  );
  const avg = useMemo(() => overallAverage(scored), [scored]);
  const totalAnswers = useMemo(
    () => scored.reduce((acc, s) => acc + s.answers.length, 0),
    [scored]
  );

  return (
    <div className="flex flex-col w-full gap-6 py-5">
      <Headings
        title="Analytics"
        description="Your interview performance at a glance: scores over time, strong areas, and the topics to revise next."
      />

      <Separator className="my-2" />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40 rounded-md" />
          ))}
        </div>
      ) : scored.length === 0 ? (
        <div className="w-full flex flex-col items-center justify-center h-96 gap-3">
          <img
            src="/assets/svg/not-found.svg"
            className="w-44 h-44 object-contain"
            alt=""
          />
          <h2 className="text-lg font-semibold text-muted-foreground">
            No data yet
          </h2>
          <p className="w-full md:w-96 text-center text-sm text-neutral-400">
            Complete a mock interview and your scores, weak areas and progress
            chart will show up here.
          </p>
          <Link to="/generate/create" className="mt-2">
            Start your first mock interview
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Card className="p-5 flex flex-col gap-2">
              <ChartNoAxesColumn className="text-violet-500" />
              <CardTitle className="text-3xl">{scored.length}</CardTitle>
              <CardDescription>Interviews completed</CardDescription>
            </Card>
            <Card className="p-5 flex flex-col gap-2">
              <Award className="text-emerald-500" />
              <CardTitle className="text-3xl">{avg} / 10</CardTitle>
              <CardDescription>Average score across interviews</CardDescription>
            </Card>
            <Card className="p-5 flex flex-col gap-2">
              <BookOpenCheck className="text-sky-500" />
              <CardTitle className="text-3xl">{totalAnswers}</CardTitle>
              <CardDescription>Questions answered and rated</CardDescription>
            </Card>
          </div>

          <Card className="p-5">
            <CardTitle className="text-lg mb-4">Score trend</CardTitle>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(value: unknown) => [`${value} / 10`, "Score"] as [string, string]}
                    labelFormatter={(label: unknown) =>
                      trend.find((t) => t.name === label)?.position ?? String(label)
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <CardTitle className="flex items-center gap-2 text-lg">
              <TriangleAlert className="text-amber-500" />
              Weak areas
            </CardTitle>
            <CardDescription className="mt-1 mb-4">
              Your lowest scoring tech stacks, averaged over every rated answer.
              Revise these first.
            </CardDescription>
            <div className="flex flex-wrap gap-2">
              {techStats.slice(0, 5).map((stat) => (
                <Badge
                  key={stat.techStack}
                  variant="outline"
                  className={scoreTone(stat.average)}
                >
                  {stat.techStack}: {stat.average} / 10 ({stat.count} answers)
                </Badge>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <CardTitle className="text-lg mb-4">Recent interviews</CardTitle>
            <div className="flex flex-col divide-y">
              {recent.map((s) => (
                <Link
                  key={s.interview.id}
                  to={`/generate/feedback/${s.interview.id}`}
                  className="flex items-center justify-between py-3 gap-3 hover:bg-neutral-50 rounded-md px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {s.interview.position}
                    </p>
                    <p className="text-sm text-neutral-500">
                      {s.interview.techStack} · {formatDate(s.interview.createdAt)} ·{" "}
                      {s.answers.length} questions
                    </p>
                  </div>
                  <Badge className={scoreTone(s.score)} variant="outline">
                    {s.score} / 10
                  </Badge>
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
