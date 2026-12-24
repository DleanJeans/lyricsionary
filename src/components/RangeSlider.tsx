import SliderTrack from './SliderTrack';

/** A draggable slider from min to max in steps; onChange gets each new value while dragging (LYR-234) */
export default function RangeSlider({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (n: number) => void; label: string }) {
  return (
    <SliderTrack
      style={{ flex: 1 }}
      position={(value - min) / (max - min)}
      onSlide={(t) => onChange(Math.round((min + t * (max - min)) / step) * step)}
      label={label}
      min={min}
      max={max}
      value={value}
    />
  );
}
