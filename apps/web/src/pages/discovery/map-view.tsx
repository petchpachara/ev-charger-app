import maplibregl from 'maplibre-gl';
import { useRef, useEffect, useState, useCallback } from 'react';
import { apiClient } from '../../api/client';
import type { ApiResponse, NearbyStation } from '../../types';
import { FilterPanel } from './filter-panel';
import { StationSheet } from './station-sheet';

const BANGKOK_CENTER: [number, number] = [100.5018, 13.7563];
const THAILAND_CENTER: [number, number] = [101.0, 15.0];
const DEFAULT_ZOOM = 12;
const DEFAULT_RADIUS = 1000000; // 1000km covers all Thailand

interface Filters {
  connectorType: string[];
  minPowerKw: string;
  pricingTier: string;
  availableOnly: boolean;
}

function getMarkerIcon(station: NearbyStation): string {
  if (!station.isActive || station.connectorSummary.available === 0) return 'pin-none';
  if (station.connectorSummary.available < station.connectorSummary.total) return 'pin-partial';
  return 'pin-available';
}

/** Map pin colors keyed by icon id (loaded as map images on init). */
const PIN_COLORS: Record<string, string> = {
  'pin-available': '#22c55e',
  'pin-partial': '#eab308',
  'pin-none': '#ef4444',
};

/** Draw a teardrop map-pin (colored fill + white outline + inner dot) to ImageData.
 *  Rendered on a canvas synchronously so it never fails like SVG data-URL decoding. */
function makePinImageData(fill: string): ImageData {
  const scale = 2; // render at 2x for crisp edges
  const w = 36;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    // Fallback: 1x1 transparent pixel (should never happen in a real browser)
    return new ImageData(1, 1);
  }
  ctx.scale(scale, scale);

  const pin = new Path2D(
    'M18 1.5C9.4 1.5 2.5 8.4 2.5 17c0 10.2 13 28.4 14.2 30 .66.86 1.96.86 2.6 0C20.5 45.4 33.5 27.2 33.5 17 33.5 8.4 26.6 1.5 18 1.5z',
  );
  ctx.fillStyle = fill;
  ctx.fill(pin);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke(pin);

  // Inner white dot
  ctx.beginPath();
  ctx.arc(18, 16.5, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Create a DOM element for a cluster (white circle + count number). */
function createClusterElement(count: number): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'cluster-marker';
  el.textContent = String(count);
  return el;
}

export function MapViewPage() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const sourceReadyRef = useRef(false);

  // HTML cluster markers management
  const markersRef = useRef<Record<string, maplibregl.Marker>>({});
  const markersOnScreenRef = useRef<Record<string, maplibregl.Marker>>({});
  const selectHandlerRef = useRef<(id: string) => void>(() => {});

  const [stations, setStations] = useState<NearbyStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [filters, setFilters] = useState<Filters>({
    connectorType: [],
    minPowerKw: '',
    pricingTier: '',
    availableOnly: false,
  });

  const fetchStations = useCallback(
    async (lat: number, lng: number) => {
      try {
        let url = `/discovery/nearby?lat=${lat}&lng=${lng}&radius=${DEFAULT_RADIUS}`;

        if (filters.connectorType.length > 0) {
          url += `&connectorType=${filters.connectorType.join(',')}`;
        }
        if (filters.minPowerKw) {
          url += `&minPowerKw=${filters.minPowerKw}`;
        }
        if (filters.pricingTier) {
          url += `&pricingTier=${filters.pricingTier}`;
        }
        if (filters.availableOnly) {
          url += `&availableOnly=true`;
        }

        const response = await apiClient.get<ApiResponse<{ stations: NearbyStation[] }>>(url);
        setStations(response.data.stations);
      } catch (error) {
        console.error('Failed to fetch stations:', error);
      }
    },
    [filters],
  );

  // Render HTML count labels on top of cluster circles
  const renderClusterCounts = useCallback((map: maplibregl.Map) => {
    if (!sourceReadyRef.current) return;
    if (!map.getLayer('clusters')) return;

    const newMarkers: Record<string, maplibregl.Marker> = {};
    // Query rendered cluster features in current viewport
    const features = map.queryRenderedFeatures(undefined, { layers: ['clusters'] });

    for (const feature of features) {
      const props = feature.properties as Record<string, unknown>;
      const clusterId = props.cluster_id as number;
      if (clusterId === undefined) continue;
      const coords = (feature.geometry as GeoJSON.Point).coordinates as [number, number];
      const key = `cluster-${clusterId}`;

      let marker = markersRef.current[key];
      if (!marker) {
        const el = createClusterElement(props.point_count as number);
        marker = new maplibregl.Marker({ element: el }).setLngLat(coords);
        markersRef.current[key] = marker;
      } else {
        // update count text + position
        (marker.getElement() as HTMLDivElement).textContent = String(props.point_count);
        marker.setLngLat(coords);
      }
      newMarkers[key] = marker;
      if (!markersOnScreenRef.current[key]) marker.addTo(map);
    }

    for (const key in markersOnScreenRef.current) {
      if (!newMarkers[key]) markersOnScreenRef.current[key].remove();
    }
    markersOnScreenRef.current = newMarkers;
  }, []);

  // Update the GeoJSON source data
  const updateClusterSource = useCallback(
    (map: maplibregl.Map, stationList: NearbyStation[]) => {
      if (!sourceReadyRef.current) return;

      const geojson: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: stationList.map((s) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [s.longitude, s.latitude],
          },
          properties: {
            id: s.id,
            name: s.name,
            icon: getMarkerIcon(s),
          },
        })),
      };

      const source = map.getSource('stations') as maplibregl.GeoJSONSource | undefined;
      if (source) {
        source.setData(geojson);
      }
    },
    [],
  );

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap contributors',
          },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: BANGKOK_CENTER,
      zoom: DEFAULT_ZOOM,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');

    mapRef.current = map;

    map.on('load', () => {
      // GeoJSON source with clustering
      map.addSource('stations', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: 60,
      });

      // Cluster circles (white circle with gray border) — reliable, no glyphs needed
      map.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'stations',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#ffffff',
          'circle-radius': 20,
          'circle-stroke-width': 3,
          'circle-stroke-color': '#6b7280',
        },
      });

      // Register colored map-pin icons (one per availability status).
      // Drawn synchronously to ImageData — reliable across browsers.
      Object.entries(PIN_COLORS).forEach(([id, color]) => {
        if (!map.hasImage(id)) {
          map.addImage(id, makePinImageData(color), { pixelRatio: 2 });
        }
      });

      // Individual station markers (colored map pins)
      map.addLayer({
        id: 'unclustered-point',
        type: 'symbol',
        source: 'stations',
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': 0.7,
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      sourceReadyRef.current = true;

      // Click cluster → zoom in
      map.on('click', 'clusters', (e) => {
        const feats = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
        if (!feats.length) return;
        const clusterId = feats[0].properties?.cluster_id;
        const source = map.getSource('stations') as maplibregl.GeoJSONSource;
        source
          .getClusterExpansionZoom(clusterId)
          .then((zoom) => {
            const coords = (feats[0].geometry as GeoJSON.Point).coordinates as [number, number];
            map.easeTo({ center: coords, zoom: zoom + 0.5 });
          })
          .catch(() => {});
      });

      // Click individual station → open detail
      map.on('click', 'unclustered-point', (e) => {
        if (!e.features?.length) return;
        const id = e.features[0].properties?.id as string;
        if (id) selectHandlerRef.current(id);
      });

      // Cursor pointers
      ['clusters', 'unclustered-point'].forEach((layer) => {
        map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
      });

      // Re-render count labels only when data changes or movement ends
      // (markers auto-reposition during pan/zoom — no need to recompute every frame)
      map.on('data', (e) => {
        if ((e as { sourceId?: string }).sourceId === 'stations' && map.isSourceLoaded('stations')) {
          renderClusterCounts(map);
        }
      });
      map.on('moveend', () => renderClusterCounts(map));

      // Fetch all Thailand stations once
      fetchStations(THAILAND_CENTER[1], THAILAND_CENTER[0]);
    });

    // Auto-refresh every 15s for real-time status updates
    const refreshInterval = setInterval(() => {
      fetchStations(THAILAND_CENTER[1], THAILAND_CENTER[0]);
    }, 15000);

    return () => {
      clearInterval(refreshInterval);
      map.remove();
    };
  }, [fetchStations, renderClusterCounts]);

  // Keep the select handler ref current
  useEffect(() => {
    selectHandlerRef.current = (id: string) => {
      setSelectedStationId(id);
      const station = stations.find((s) => s.id === id);
      if (station && mapRef.current) {
        mapRef.current.flyTo({ center: [station.longitude, station.latitude], zoom: 15 });
      }
    };
  }, [stations]);

  // Update cluster source when stations change
  useEffect(() => {
    if (mapRef.current) {
      updateClusterSource(mapRef.current, stations);
    }
  }, [stations, updateClusterSource]);

  // User location blue dot
  useEffect(() => {
    if (!navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setUserLocation({ lat: latitude, lng: longitude });

        if (mapRef.current) {
          if (!userMarkerRef.current) {
            const userDot = document.createElement('div');
            userDot.className = 'user-location-dot';
            userMarkerRef.current = new maplibregl.Marker({ element: userDot });
          }
          userMarkerRef.current.setLngLat([longitude, latitude]).addTo(mapRef.current);
        }
      },
      null,
      { enableHighAccuracy: false, maximumAge: 30000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    if (userLocation) {
      mapRef.current?.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: 13 });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 13 });
      },
      (error) => {
        console.error('Geolocation error:', error);
        alert('Unable to retrieve your location');
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 },
    );
  };

  const handleApplyFilters = (newFilters: Filters) => {
    setFilters(newFilters);
    setShowFilters(false);
    setTimeout(() => {
      fetchStations(THAILAND_CENTER[1], THAILAND_CENTER[0]);
    }, 0);
  };

  const handleSelectStation = (stationId: string) => {
    setSelectedStationId(stationId);
    const station = stations.find((s) => s.id === stationId);
    if (station && mapRef.current) {
      mapRef.current.flyTo({
        center: [station.longitude, station.latitude],
        zoom: 15,
      });
    }
  };

  return (
    <div className="relative w-full h-full">
      {/* Map container */}
      <div ref={mapContainer} className="w-full h-full" />

      {/* Locate Me button */}
      <button
        onClick={handleLocateMe}
        className="absolute bottom-5 right-4 flex items-center justify-center w-12 h-12 bg-white rounded-full shadow-lg text-gray-700 hover:bg-gray-50 active:scale-95 transition-all z-10"
        aria-label="Locate me"
        title="Locate me"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      </button>

      {/* Filter toggle button */}
      <button
        onClick={() => setShowFilters(!showFilters)}
        className="absolute top-4 left-4 flex items-center gap-1.5 bg-white px-4 h-11 rounded-full shadow-lg text-sm font-medium text-gray-700 hover:bg-gray-50 active:scale-95 transition-all z-10"
        aria-label="Filters"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
        <span>Filters</span>
      </button>

      {/* Filter Panel */}
      {showFilters && (
        <FilterPanel
          filters={filters}
          onApply={handleApplyFilters}
          onClose={() => setShowFilters(false)}
          stations={stations}
          userLocation={userLocation}
          onSelectStation={handleSelectStation}
        />
      )}

      {/* Station Detail Sheet */}
      {selectedStationId && (
        <StationSheet
          stationId={selectedStationId}
          onClose={() => setSelectedStationId(null)}
        />
      )}
    </div>
  );
}
