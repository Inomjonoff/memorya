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
}: {
  data: Array<{ date: string; newWords: number; reviews: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: "#556372", fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 11 }} />
        <Tooltip />
        <Bar
          dataKey="newWords"
          name="New Words"
          fill="#1f6e6c"
          radius={[5, 5, 0, 0]}
        />
        <Bar
          dataKey="reviews"
          name="Reviews"
          fill="#c27d2c"
          radius={[5, 5, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GrowthAreaChart({
  data,
}: {
  data: Array<{ date: string; cumulativeWords: number }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
        <XAxis dataKey="date" tick={{ fill: "#556372", fontSize: 11 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 11 }} />
        <Tooltip />
        <Area
          type="monotone"
          dataKey="cumulativeWords"
          name="Studied"
          stroke="#1f6e6c"
          fill="#d6ecea"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function CefrProgressBarChart({
  data,
}: {
  data: Array<{
    level: string;
    total: number;
    learned: number;
    mastered: number;
  }>;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#ebe6dc" vertical={false} />
        <XAxis dataKey="level" tick={{ fill: "#142130", fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fill: "#556372", fontSize: 11 }} />
        <Tooltip />
        <Bar dataKey="total" name="Total" fill="#d3cab9" radius={[5, 5, 0, 0]} />
        <Bar
          dataKey="learned"
          name="Learned"
          fill="#1f6e6c"
          radius={[5, 5, 0, 0]}
        />
        <Bar
          dataKey="mastered"
          name="Mastered"
          fill="#2d7a4f"
          radius={[5, 5, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
