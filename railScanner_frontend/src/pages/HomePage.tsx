import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Clock3, MapPin, TrainFront } from 'lucide-react'
import GlassPanel from '../components/common/GlassPanel'
import Legend from '../components/map/Legend'
import StationTabs, { type StationTab } from '../components/map/StationTabs'
import SearchBox from '../features/search/SearchBox'
import type { StationCollection, StationFeature } from '../types/station'

const corridors = [
  ['NDL', 'JAI', 'AHM', 'SRT', 'MUM', 'PUN'],
  ['NDL', 'AGR', 'BPL', 'NGP', 'HYD', 'VJW', 'MAS'],
  ['NDL', 'LKO', 'KNP', 'VNS', 'PTN', 'RNC', 'KOL'],
  ['MUM', 'PUN', 'HYD', 'BLR', 'MAS'],
]

const serviceColors: Record<string, { dot: string; text: string }> = {
  'Vande Bharat': { dot: 'bg-sky-400', text: 'text-sky-300' },
  Rajdhani: { dot: 'bg-rose-400', text: 'text-rose-300' },
  Shatabdi: { dot: 'bg-violet-400', text: 'text-violet-300' },
  Express: { dot: 'bg-amber-400', text: 'text-amber-300' },
  Passenger: { dot: 'bg-emerald-400', text: 'text-emerald-300' },
  Suburban: { dot: 'bg-cyan-400', text: 'text-cyan-300' },
  Special: { dot: 'bg-fuchsia-400', text: 'text-fuchsia-300' },
  Parcel: { dot: 'bg-orange-300', text: 'text-orange-200' },
}

const demoTrains = [
  { number: '12951', name: 'Mumbai Rajdhani Express', origin: 'New Delhi', destination: 'Mumbai Central', from: 'JAI', to: 'AHM', service: 'Rajdhani' },
  { number: '20901', name: 'Vande Bharat Express', origin: 'Ahmedabad', destination: 'Mumbai Central', from: 'AHM', to: 'SRT', service: 'Vande Bharat' },
  { number: '12009', name: 'Shatabdi Express', origin: 'New Delhi', destination: 'Bhopal', from: 'AGR', to: 'BPL', service: 'Shatabdi' },
  { number: '12628', name: 'Karnataka Express', origin: 'New Delhi', destination: 'Bengaluru', from: 'NGP', to: 'HYD', service: 'Express' },
]

const indiaOutline: [number, number][] = [
  [68.1, 23.8], [69.4, 25.5], [72.1, 27.1], [73.7, 29.4], [76.3, 32.2],
  [78.5, 34.2], [81.2, 33.4], [83.7, 30.7], [86.4, 28.9], [89.5, 28.3],
  [92.4, 27.9], [94.2, 25.7], [96.4, 24.7], [97.2, 22.8], [95.2, 21.3],
  [92.9, 21.1], [91.7, 19.5], [89.4, 18.4], [88.1, 16.8], [86.8, 15.1],
  [85.2, 13.3], [83.6, 11.5], [81.9, 9.2], [80.8, 7.7], [79.7, 9.5],
  [78.1, 11.2], [77.4, 13.6], [76.4, 16.1], [74.9, 18.4], [73.2, 20.1],
  [71.1, 21.7], [69.2, 22.1],
]

const mapLabels = [
  { label: 'PAKISTAN', x: '13%', y: '36%' },
  { label: 'CHINA', x: '66%', y: '14%' },
  { label: 'NEPAL', x: '62%', y: '22%' },
  { label: 'BANGLADESH', x: '87%', y: '41%' },
  { label: 'Arabian Sea', x: '21%', y: '69%' },
  { label: 'Bay of Bengal', x: '82%', y: '76%' },
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isStationFeature(value: unknown): value is StationFeature {
  if (!isRecord(value) || value.type !== 'Feature') return false
  const geometry = value.geometry
  const properties = value.properties
  if (!isRecord(geometry) || geometry.type !== 'Point' || !Array.isArray(geometry.coordinates)) return false
  if (!isRecord(properties)) return false

  const [longitude, latitude] = geometry.coordinates
  return (
    typeof longitude === 'number' &&
    typeof latitude === 'number' &&
    typeof properties.code === 'string' &&
    typeof properties.name === 'string' &&
    (properties.status === 'on-time' || properties.status === 'delayed' || properties.status === 'service') &&
    Array.isArray(properties.lines) &&
    properties.lines.every((line) => typeof line === 'string') &&
    typeof properties.trains === 'number' &&
    typeof properties.delayMinutes === 'number'
  )
}

function isStationCollection(value: unknown): value is StationCollection {
  return (
    isRecord(value) &&
    value.type === 'FeatureCollection' &&
    Array.isArray(value.features) &&
    value.features.length === 20 &&
    value.features.every(isStationFeature)
  )
}

function project(longitude: number, latitude: number) {
  return {
    x: 8 + ((longitude - 67) / 31) * 84,
    y: 8 + ((37 - latitude) / 31) * 84,
  }
}

export default function HomePage() {
  const [stations, setStations] = useState<StationFeature[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [activeTab, setActiveTab] = useState<StationTab>('explore')
  const [selectedCode, setSelectedCode] = useState('NDL')

  useEffect(() => {
    let active = true
    fetch(`${import.meta.env.BASE_URL}stations.geojson`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load station demo data (HTTP ${response.status}).`)
        return response.json() as Promise<unknown>
      })
      .then((data) => {
        if (!isStationCollection(data)) throw new Error('Station demo GeoJSON must contain 20 valid features.')
        if (active) setStations(data.features)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load station demo data.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const visibleStations = useMemo(() => {
    const search = query.trim().toLocaleLowerCase()
    const matchesSearch = stations.filter((station) => {
      const { name, code, lines } = station.properties
      return !search || [name, code, ...lines].some((value) => value.toLocaleLowerCase().includes(search))
    })
    if (activeTab === 'nearby') return [...matchesSearch].sort((a, b) => b.properties.trains - a.properties.trains).slice(0, 5)
    if (activeTab === 'saved') return matchesSearch.filter((station) => ['NDL', 'MUM', 'KOL'].includes(station.properties.code))
    return matchesSearch
  }, [activeTab, query, stations])

  const mapStations = useMemo(
    () => stations.map((station) => ({
      station,
      ...project(station.geometry.coordinates[0], station.geometry.coordinates[1]),
    })),
    [stations],
  )
  const mapPoints = new Map(mapStations.map(({ station, x, y }) => [station.properties.code, { x, y }]))
  const outlinePoints = indiaOutline
    .map(([longitude, latitude]) => {
      const point = project(longitude, latitude)
      return `${point.x * 10},${point.y * 10}`
    })
    .join(' ')

  function stationRow(station: StationFeature) {
    const { code, name, lines, trains, status } = station.properties
    return (
      <button
        className={`flex w-full items-center gap-2 rounded-lg border px-2 py-2 text-left transition-colors hover:bg-white/[0.05] ${
          selectedCode === code ? 'border-cyan-300/20 bg-white/[0.045]' : 'border-transparent'
        }`}
        key={code}
        type="button"
        onClick={() => setSelectedCode(code)}
        aria-pressed={selectedCode === code}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-slate-800 text-cyan-300">
          <MapPin size={13} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[9px] font-medium text-slate-100">{name}</span>
          <span className="mt-0.5 block truncate text-[7px] text-slate-500">{code} · {lines.slice(0, 2).join(', ')}</span>
        </span>
        <span className={`shrink-0 text-[8px] ${status === 'delayed' ? 'text-amber-300' : status === 'service' ? 'text-rose-300' : 'text-emerald-300'}`}>
          {status === 'delayed' ? `+${station.properties.delayMinutes}m` : `${trains} trains`}
        </span>
      </button>
    )
  }

  return (
    <main className="relative h-dvh min-h-[520px] min-w-[320px] overflow-hidden bg-[#081323] text-slate-100">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_68%_46%,rgba(35,65,108,0.28),transparent_55%),linear-gradient(140deg,#081324_0%,#0d1b30_50%,#081323_100%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(99,137,182,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(99,137,182,0.07)_1px,transparent_1px)] [background-size:45px_45px]" />

      <section className="absolute inset-0" aria-label="India rail map">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={outlinePoints} fill="rgba(50,83,130,0.10)" stroke="rgba(119,153,220,0.72)" strokeWidth="1.1" />
          {corridors.map((corridor, index) => (
            <polyline
              key={index}
              points={corridor.map((code) => {
                const point = mapPoints.get(code)
                return point ? `${point.x * 10},${point.y * 10}` : ''
              }).join(' ')}
              fill="none"
              stroke={index === 0 ? 'rgba(42,210,197,0.46)' : index === 1 ? 'rgba(91,160,230,0.35)' : 'rgba(147,124,224,0.36)'}
              strokeWidth={index === 0 ? '1.7' : '1.2'}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>

        {mapLabels.map((label) => (
          <span
            className="pointer-events-none absolute text-[8px] font-semibold tracking-[0.18em] text-slate-400/55 max-[600px]:text-[6px]"
            key={label.label}
            style={{ left: label.x, top: label.y }}
          >
            {label.label}
          </span>
        ))}
        {mapStations.map(({ station, x, y }) => (
          <button
            className="group absolute z-[1] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 bg-transparent focus-visible:outline-2 focus-visible:outline-cyan-300"
            key={station.properties.code}
            style={{ left: `${x}%`, top: `${y}%` }}
            type="button"
            onClick={() => setSelectedCode(station.properties.code)}
            aria-label={`Select ${station.properties.name}`}
            aria-pressed={selectedCode === station.properties.code}
          >
            <span className={`grid h-3 w-3 place-items-center rounded-full border border-[#d7e8ff] bg-[#0a1930] shadow-[0_0_8px_rgba(80,181,255,0.65)] transition-transform group-hover:scale-125 ${selectedCode === station.properties.code ? 'scale-150 ring-4 ring-cyan-300/20' : ''}`}>
              <span className={`h-1 w-1 rounded-full ${station.properties.status === 'delayed' ? 'bg-amber-400' : station.properties.status === 'service' ? 'bg-rose-400' : 'bg-emerald-400'}`} />
            </span>
            <span className="whitespace-nowrap text-[8px] font-semibold text-slate-100 [text-shadow:0_1px_4px_#07111f,0_0_7px_#07111f] max-[600px]:text-[7px]">
              {station.properties.name}
            </span>
          </button>
        ))}

        {demoTrains.map((train) => {
          const from = mapPoints.get(train.from)
          const to = mapPoints.get(train.to)
          if (!from || !to) return null
          const position = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
          const color = serviceColors[train.service]?.dot ?? 'bg-sky-400'
          return (
            <span
              className={`absolute z-[2] grid h-5 min-w-8 place-items-center rounded border border-white/40 px-1 text-slate-950 shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${color}`}
              key={train.number}
              style={{ left: `${position.x}%`, top: `${position.y}%` }}
              title={`${train.number} ${train.name}`}
            >
              <TrainFront size={12} strokeWidth={2.5} />
            </span>
          )
        })}
      </section>

      <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0b1729]/80 px-2.5 py-1.5 text-[9px] text-slate-300 backdrop-blur">
        <Clock3 size={12} /> 17:25 IST <span className="text-slate-500">sample</span>
      </div>

      <aside className="absolute top-3 bottom-3 left-3 z-20 w-[324px] max-[760px]:top-auto max-[760px]:right-2 max-[760px]:bottom-[58px] max-[760px]:left-2 max-[760px]:w-auto max-[760px]:max-h-[48dvh]">
        <GlassPanel
          className="flex h-full flex-col overflow-hidden rounded-[17px] border-white/[0.12] bg-[#091526]/90 shadow-[0_16px_60px_rgba(0,0,0,0.42)] backdrop-blur-2xl"
          label="Rail Scanner"
        >
          <header className="flex shrink-0 items-center justify-between px-3.5 pt-3.5">
            <a className="flex items-center gap-2 text-inherit no-underline" href="/" aria-label="Rail Scanner home">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-cyan-300 text-slate-950">
                <TrainFront size={16} />
              </span>
              <span className="text-[12px] font-semibold tracking-tight">Rail <span className="text-cyan-300">Scanner</span></span>
            </a>
            <span className="inline-flex items-center gap-1 text-[7px] text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> SAMPLE</span>
          </header>

          <div className="px-3.5 pt-3">
            <SearchBox value={query} onChange={setQuery} />
          </div>
          <StationTabs activeTab={activeTab} onChange={setActiveTab} />

          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2.5 [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.2)_transparent]">
            {loading ? (
              <p className="py-8 text-center text-[10px] text-slate-400" role="status">Loading demo stations…</p>
            ) : error ? (
              <p className="py-8 text-center text-[10px] text-rose-300" role="alert">{error}</p>
            ) : query.trim() ? (
              <section role="tabpanel" aria-label="Station search results">
                <div className="mb-2 flex items-center justify-between">
                  <h1 className="text-[11px] font-semibold text-slate-100">Stations</h1>
                  <span className="text-[8px] text-slate-500">{visibleStations.length} results</span>
                </div>
                <div className="space-y-0.5">
                  {visibleStations.map(stationRow)}
                  {!visibleStations.length && <p className="py-7 text-center text-[9px] text-slate-500">No stations found.</p>}
                </div>
              </section>
            ) : activeTab === 'explore' ? (
              <section role="tabpanel" aria-label="Explore rail services">
                <div className="mb-2.5">
                  <h1 className="text-[13px] font-semibold text-slate-100">Explore India</h1>
                  <p className="mt-0.5 text-[8px] text-slate-500">Discover journeys across the rail network</p>
                </div>
                <div className="relative mb-3 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-indigo-700/70 via-blue-800/60 to-rose-800/65 p-3.5">
                  <span className="absolute -right-4 -top-7 h-24 w-24 rounded-full border border-white/10 bg-white/[0.04]" />
                  <span className="absolute right-8 top-2 h-16 w-16 rounded-full border border-white/10" />
                  <span className="relative inline-flex rounded-full bg-white/15 px-2 py-0.5 text-[7px] font-semibold tracking-wider text-blue-100">INDIA BY RAIL</span>
                  <h2 className="relative mt-2 text-[14px] font-semibold leading-tight text-white">See more with the<br />scenic route.</h2>
                  <span className="relative mt-2 inline-flex items-center rounded-md bg-white px-2.5 py-1.5 text-[8px] font-semibold text-slate-900">Explore journeys <ChevronRight className="ml-1" size={10} /></span>
                </div>

                <div className="mb-1.5 flex items-center justify-between">
                  <h2 className="text-[10px] font-semibold text-slate-100">On the move</h2>
                  <span className="text-[8px] text-cyan-300">{demoTrains.length} trains · sample</span>
                </div>
                <div className="space-y-1.5">
                  {demoTrains.slice(0, 2).map((train) => (
                    <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] p-2" key={train.number}>
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white/[0.05] ${serviceColors[train.service].text}`}><TrainFront size={15} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="rounded border border-white/10 px-1 py-0.5 text-[7px] text-slate-300">{train.number}</span>
                          <span className="text-[7px] text-slate-500">~78 km/h</span>
                        </span>
                        <span className="mt-1 block truncate text-[9px] font-medium text-slate-100">{train.name}</span>
                        <span className="mt-0.5 block truncate text-[7px] text-slate-500">{train.origin} → {train.destination}</span>
                      </span>
                      <ChevronRight size={13} className="text-slate-500" />
                    </div>
                  ))}
                </div>

                <div className="mb-1.5 mt-3 flex items-center justify-between">
                  <h2 className="text-[9px] font-semibold tracking-wide text-slate-300">BUSY STATIONS</h2>
                  <span className="text-[7px] text-slate-500">SAMPLE</span>
                </div>
                <div className="space-y-0.5">
                  {stations.slice(0, 2).map(stationRow)}
                </div>
              </section>
            ) : (
              <section role="tabpanel" aria-label={activeTab === 'nearby' ? 'Nearby stations' : 'Saved stations'}>
                <div className="mb-2">
                  <h1 className="text-[12px] font-semibold text-slate-100">{activeTab === 'nearby' ? 'Nearby stations' : 'Saved stations'}</h1>
                  <p className="mt-0.5 text-[8px] text-slate-500">Sample stations for UI preview</p>
                </div>
                <div className="space-y-0.5">{visibleStations.map(stationRow)}</div>
              </section>
            )}
          </div>

          <footer className="flex shrink-0 items-center justify-between border-t border-white/[0.08] px-3.5 py-2 text-[8px] text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />20 stations on map</span>
            <span>Static demo data</span>
          </footer>
        </GlassPanel>
      </aside>

      <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 w-full -translate-x-1/2 max-[760px]:bottom-[60px]">
        <Legend />
      </div>

    </main>
  )
}
