"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function ActivityBarChart({
  data,
  newWordsLabel = "New Words",
  reviewsLabel = "Reviews",
}: {
  data: Array<{ date: string; newWords: number; reviews: number }>;
  newWordsLabel?: string;
  reviewsLabel?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#64748b", fontSize: 11 }} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderColor: "#e2e8f0",
            borderRadius: "12px",
            fontSize: "12px",
          }}
        />
        <Bar
          dataKey="newWords"
          name={newWordsLabel}
          fill="#0d9488"
          radius={[5, 5, 0, 0]}
        />
        <Bar
          dataKey="reviews"
          name={reviewsLabel}
          fill="#d97706"
          radius={[5, 5, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GrowthAreaChart({
  data,
  studiedLabel = "Studied",
}: {
  data: Array<{ date: string; cumulativeWords: number }>;
  studiedLabel?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#64748b", fontSize: 11 }} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderColor: "#e2e8f0",
            borderRadius: "12px",
            fontSize: "12px",
          }}
        />
        <Area
          type="monotone"
          dataKey="cumulativeWords"
          name={studiedLabel}
          stroke="#0d9488"
          fill="#ccfbf1"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CefrProgressBarChart({
  data,
  totalLabel = "Total",
  learnedLabel = "Learned",
  masteredLabel = "Mastered",
}: {
  data: Array<{
    level: string;
    total: number;
    learned: number;
    mastered: number;
  }>;
  totalLabel?: string;
  learnedLabel?: string;
  masteredLabel?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="level" tick={{ fill: "#0f172a", fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#64748b", fontSize: 11 }} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderColor: "#e2e8f0",
            borderRadius: "12px",
            fontSize: "12px",
          }}
        />
        <Bar dataKey="total" name={totalLabel} fill="#cbd5e1" radius={[5, 5, 0, 0]} />
        <Bar
          dataKey="learned"
          name={learnedLabel}
          fill="#0d9488"
          radius={[5, 5, 0, 0]}
        />
        <Bar
          dataKey="mastered"
          name={masteredLabel}
          fill="#059669"
          radius={[5, 5, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
