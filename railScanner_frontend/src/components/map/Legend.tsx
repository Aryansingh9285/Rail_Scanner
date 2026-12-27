import { TrainFront } from 'lucide-react'
import GlassPanel from '../common/GlassPanel'

const services = [
  { label: 'Vande Bharat', className: 'bg-sky-400' },
  { label: 'Rajdhani', className: 'bg-rose-400' },
  { label: 'Shatabdi', className: 'bg-violet-400' },
  { label: 'Express', className: 'bg-amber-400' },
  { label: 'Passenger', className: 'bg-emerald-400' },
  { label: 'Suburban', className: 'bg-cyan-400' },
  { label: 'Special', className: 'bg-fuchsia-400' },
  { label: 'Parcel', className: 'bg-orange-300' },
]

export default function Legend() {
  return (
    <GlassPanel
      className="mx-auto flex w-fit max-w-[calc(100%-24px)] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full px-4 py-2 max-[430px]:gap-x-2 max-[430px]:px-2.5"
      label="Train service legend"
    >
      <TrainFront size={13} className="text-slate-400" aria-hidden="true" />
      {services.map((service) => (
        <div className="flex items-center gap-1.5 text-[8px] text-slate-300" key={service.label}>
          <span className={`h-1.5 w-1.5 rounded-full ${service.className}`} />
          {service.label}
        </div>
        ))}
    </GlassPanel>
  )
}