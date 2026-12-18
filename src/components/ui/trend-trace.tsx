/** Small visual summary of the same series as the adjacent accessible bar chart. */
export function TrendTrace({ values }: { values: number[] }) {
  if (values.length < 2 || !values.some(Boolean)) return null;
  const min = Math.min(0, ...values);
  const range = Math.max(0, ...values) - min;
  const points = values.map((value, i) => [
    3 + (98 * i) / (values.length - 1),
    25 - ((value - min) / range) * 21,
  ]);
  const path = "M" + points.map(([x, y]) => x + "," + y).join(" L");
  return (
    <svg aria-hidden="true" className="trend-trace text-teal" viewBox="0 0 104 28" width="104" height="28">
      <path d={path + " V27 H3 Z"} fill="currentColor" opacity=".09" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx="101" cy={points[points.length - 1][1]} r="2.6" fill="currentColor" />
    </svg>
  );
}
