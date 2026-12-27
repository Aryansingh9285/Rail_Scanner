import { Search, X } from 'lucide-react'

interface SearchBoxProps {
  value: string
  onChange: (value: string) => void
}

export default function SearchBox({ value, onChange }: SearchBoxProps) {
  return (
    <label className="flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-2.5 text-slate-400 focus-within:border-cyan-300/50">
      <Search size={14} aria-hidden="true" />
      <span className="sr-only">Search stations</span>
      <input
        className="min-w-0 flex-1 bg-transparent text-[9px] text-slate-100 outline-none placeholder:text-slate-500"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search or ask the map"
      />
      {value && (
        <button
          className="grid h-5 w-5 place-items-center rounded text-slate-400 hover:bg-white/10 hover:text-white"
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          <X size={12} />
        </button>
      )}
    </label>
  )
}