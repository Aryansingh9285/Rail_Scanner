import { TrainFront } from 'lucide-react'
import GlassPanel from '../common/GlassPanel'

const services = [
  { label: 'Vande Bharat', color: 'bg-sky-400' },
  { label: 'Rajdhani', color: 'bg-rose-400' },
  { label: 'Shatabdi', color: 'bg-violet-400' },
  { label: 'Express', color: 'bg-amber-400' },
  { label: 'Passenger', color: 'bg-emerald-400' },
  { label: 'Suburban', color: 'bg-cyan-400' },
  { label: 'Special', color: 'bg-fuchsia-400' },
  { label: 'Parcel', color: 'bg-orange-300' },
]

export default function Legend() {
  return (
    <GlassPanel
      className="mx-auto flex w-fit max-w-[calc(100%-24px)] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full px-3 py-1.5"
      label="Train service legend"
    >
      <TrainFront size={12} className="text-slate-400" aria-hidden="true" />
      {services.map((service) => (
        <span className="inline-flex items-center gap-1 text-[7px] text-slate-300" key={service.label}>
          <span className={`h-1.5 w-1.5 rounded-full ${service.color}`} />
          {service.label}
        </span>
      ))}
    </GlassPanel>
  )
}