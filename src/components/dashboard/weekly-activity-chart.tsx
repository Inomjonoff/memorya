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
}: {
  data: Array<{ date: string; label: string; newWords: number; reviews: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="#ece7dc"
          vertical={false}
        />
        <XAxis
          dataKey="label"
          tick={{ fill: "#647180", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: "#647180", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderColor: "#e5dfd3",
            borderRadius: "12px",
            fontSize: "12px",
          }}
        />
        <Bar
          dataKey="newWords"
          name="New words"
          fill="#142130"
          radius={[6, 6, 0, 0]}
        />
        <Bar
          dataKey="reviews"
          name="Reviews"
          fill="#1f6e6c"
          radius={[6, 6, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
