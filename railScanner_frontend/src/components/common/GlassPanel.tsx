import type { PropsWithChildren } from 'react'

interface GlassPanelProps extends PropsWithChildren {
  className?: string
  label?: string
}

export default function GlassPanel({ children, className = '', label }: GlassPanelProps) {
  return (
    <section
      className={`rounded-2xl border border-white/10 bg-[#091526]/90 shadow-[0_16px_50px_rgba(0,0,0,0.4)] backdrop-blur-xl ${className}`}
      aria-label={label}
    >
      {children}
    </section>
  )
}
