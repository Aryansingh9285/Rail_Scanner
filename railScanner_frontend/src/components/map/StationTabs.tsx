import { Bookmark, Compass, MapPin } from 'lucide-react'

export type StationTab = 'explore' | 'nearby' | 'saved'

interface StationTabsProps {
  activeTab: StationTab
  onChange: (tab: StationTab) => void
}

const tabs = [
  { id: 'explore', label: 'Explore', Icon: Compass },
  { id: 'nearby', label: 'Nearby', Icon: MapPin },
  { id: 'saved', label: 'Saved', Icon: Bookmark },
] as const

export default function StationTabs({ activeTab, onChange }: StationTabsProps) {
  return (
    <div className="grid grid-cols-3 gap-1 border-b border-white/[0.08] px-3 py-1.5" role="tablist" aria-label="Station views">
      {tabs.map(({ id, label, Icon }) => (
        <button
          className={`flex items-center justify-center gap-1 border-b-2 py-1.5 text-[8px] ${
            activeTab === id ? 'border-cyan-300 text-cyan-200' : 'border-transparent text-slate-400 hover:text-white'
          }`}
          key={id}
          type="button"
          role="tab"
          aria-selected={activeTab === id}
          onClick={() => onChange(id)}
        >
          <Icon size={11} /> {label}
        </button>
      ))}
    </div>
  )
}
