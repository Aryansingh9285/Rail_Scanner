import type { PropsWithChildren } from 'react'

interface GlassPanelProps extends PropsWithChildren {
  className?: string
  label?: string
}

export default function GlassPanel({ children, className = '', label }: GlassPanelProps) {
  return (
    <section
      className={`rounded-2xl border border-slate-400/15 bg-slate-950/75 shadow-[0_18px_55px_rgba(0,0,0,0.25)] backdrop-blur-xl ${className}`}
      aria-label={label}
    >
      {children}
    </section>
  )
}
