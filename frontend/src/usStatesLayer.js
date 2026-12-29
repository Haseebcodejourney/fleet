import L from 'leaflet'
import { feature } from 'topojson-client'
import usStatesTopo from 'us-atlas/states-10m.json'

const US_STATES_GEOJSON = feature(usStatesTopo, usStatesTopo.objects.states)

export function createUsStatesLayer(isLight = false) {
  return L.geoJSON(US_STATES_GEOJSON, {
    style: {
      color: isLight ? '#475569' : '#94a3b8',
      weight: 1.25,
      opacity: isLight ? 0.75 : 0.85,
      fillColor: isLight ? '#94a3b8' : '#1e293b',
      fillOpacity: isLight ? 0.06 : 0.12,
    },
    onEachFeature: (stateFeature, layer) => {
      const name = stateFeature.properties?.name
      if (!name) return
      layer.bindTooltip(name, {
        permanent: true,
        direction: 'center',
        className: `us-state-label${isLight ? ' light' : ''}`,
        opacity: 1,
      })
    },
  })
}
