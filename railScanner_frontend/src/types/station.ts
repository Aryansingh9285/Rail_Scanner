export type StationStatus = 'on-time' | 'delayed' | 'service'

export interface StationProperties {
  code: string
  name: string
  status: StationStatus
  lines: string[]
  trains: number
  delayMinutes: number
}

export interface StationFeature {
  type: 'Feature'
  geometry: {
    type: 'Point'
    coordinates: [number, number]
  }
  properties: StationProperties
}

export interface StationCollection {
  type: 'FeatureCollection'
  features: StationFeature[]
}
