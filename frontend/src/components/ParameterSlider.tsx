interface ParameterSliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  displayValue: string
  onChange: (value: number) => void
}

export function ParameterSlider({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}: ParameterSliderProps) {
  const progress = ((value - min) / (max - min)) * 100

  return (
    <label className="block py-2.5">
      <span className="mb-2.5 flex items-center justify-between gap-4 text-xs">
        <span className="text-[#c5c6cb]">{label}</span>
        <span className="min-w-12 rounded-md bg-[#16171a] px-2 py-1 text-right font-mono text-[11px] text-[#dedee1]">
          {displayValue}
        </span>
      </span>
      <input
        type="range"
        className="range-slider block"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        style={{
          background: `linear-gradient(to right, #7c78b8 0%, #7c78b8 ${progress}%, #383a41 ${progress}%, #383a41 100%)`,
        }}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </label>
  )
}
