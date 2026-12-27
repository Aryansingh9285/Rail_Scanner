import { Search, X } from 'lucide-react'

interface SearchBoxProps {
  value: string
  onChange: (value: string) => void
}

export default function SearchBox({ value, onChange }: SearchBoxProps) {
  return (
    <label className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-400/15 bg-slate-950/45 px-2.5 text-slate-500 transition-colors focus-within:border-cyan-400/50 focus-within:ring-2 focus-within:ring-cyan-400/10">
      <Search size={17} aria-hidden="true" />
      <span className="sr-only">Search stations</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search stations or codes"
        className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-100 outline-none placeholder:text-slate-500"
      />
      {value ? (
        <button
          className="grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-300"
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear station search"
        >
          <X size={15} />
        </button>
      ) : null}
    </label>
  )
}