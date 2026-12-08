interface HistogramChartProps {
  values: number[]
}

const CHART_WIDTH = 512
const CHART_HEIGHT = 128

export function HistogramChart({ values }: HistogramChartProps) {
  const maximum = Math.max(...values, 1)
  const barWidth = CHART_WIDTH / values.length

  return (
    <div>
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label="Luminance histogram from black on the left to white on the right"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="histogram-fill" x1="0" x2="1">
            <stop offset="0%" stopColor="#595762" />
            <stop offset="55%" stopColor="#8581bd" />
            <stop offset="100%" stopColor="#d4d2df" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((position) => (
          <line
            key={position}
            x1="0"
            x2={CHART_WIDTH}
            y1={CHART_HEIGHT * position}
            y2={CHART_HEIGHT * position}
            stroke="#303238"
            strokeWidth="1"
          />
        ))}
        {values.map((value, index) => {
          const height = (value / maximum) * (CHART_HEIGHT - 4)
          return (
            <rect
              key={index}
              x={index * barWidth}
              y={CHART_HEIGHT - height}
              width={Math.max(barWidth, 1)}
              height={height}
              fill="url(#histogram-fill)"
              opacity="0.9"
            />
          )
        })}
      </svg>
      <div className="mt-2 flex justify-between text-[10px] uppercase tracking-wider text-[#6f7179]">
        <span>Black · 0</span>
        <span>Midtones · 128</span>
        <span>White · 255</span>
      </div>
    </div>
  )
}
