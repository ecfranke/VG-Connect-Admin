"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import type { ChartConfig } from "@/components/ui/chart"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

// One series → one colour (the theme's primary), no legend.
export function InquiriesChart({
  data,
  seriesLabel,
}: {
  data: { label: string; count: number }[]
  seriesLabel: string
}) {
  const config = {
    count: { label: seriesLabel, color: "hsl(var(--primary))" },
  } satisfies ChartConfig

  const total = data.reduce((s, d) => s + d.count, 0)

  return (
    <figure>
      <ChartContainer config={config} className="aspect-auto h-56 w-full">
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, left: -20, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            strokeDasharray="0"
            strokeOpacity={0.5}
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <ChartTooltip
            cursor={{ fillOpacity: 0.08 }}
            content={<ChartTooltipContent hideIndicator />}
          />
          <Bar
            dataKey="count"
            fill="var(--color-count)"
            radius={[4, 4, 0, 0]}
            maxBarSize={22}
          />
        </BarChart>
      </ChartContainer>
      {/* Text alternative for screen readers */}
      <figcaption className="sr-only">
        {seriesLabel}: {data.map((d) => `${d.label} ${d.count}`).join(", ")}.
        Total {total}.
      </figcaption>
    </figure>
  )
}
