"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function WeeklyActivityChart({
  data,
  newWordsLabel = "New words",
  reviewsLabel = "Reviews",
}: {
  data: Array<{ date: string; label: string; newWords: number; reviews: number }>;
  newWordsLabel?: string;
  reviewsLabel?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="#e2e8f0"
          vertical={false}
        />
        <XAxis
          dataKey="label"
          tick={{ fill: "#64748b", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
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
          fill="#0f172a"
          radius={[6, 6, 0, 0]}
        />
        <Bar
          dataKey="reviews"
          name={reviewsLabel}
          fill="#0d9488"
          radius={[6, 6, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
