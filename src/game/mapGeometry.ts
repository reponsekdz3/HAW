import { geoMercator, geoPath, geoCentroid } from 'd3-geo';
import type { GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-50m.json';
import { COUNTRIES_BY_ISO } from './africaData';
import type { CountryDef } from './types';

export const MAP_WORLD_W = 1200;
export const MAP_WORLD_H = 1120;

export interface ProjectedCountry {
  def: CountryDef;
  feature: Feature<Geometry>;
  svgPath: string;
  path2D: Path2D;
  centroid: [number, number];
  lonLat: [number, number];
  area: number;
  bounds: [[number, number], [number, number]];
}

export interface ContextLand {
  svgPath: string;
  path2D: Path2D;
  name: string;
}

export interface AfricaMapGeometry {
  countries: ProjectedCountry[];
  countriesById: Record<string, ProjectedCountry>;
  contextLands: ContextLand[];
  graticuleLines: Array<{ path: string; path2D: Path2D }>;
}

const CONTEXT_IDS = new Set([
  // Europe & Middle East surrounding Africa for rich cartographic framing
  '724', '620', '250', '380', '300', '792', '470', '376', '400',
  '760', '368', '682', '887', '512', '784', '634', '414', '364',
  '196', '470', '008', '499', '070', '191', '705', '040', '756',
  '276', '100', '642', '275', '292',
]);

let cachedGeometry: AfricaMapGeometry | null = null;

export function getAfricaMapGeometry(): AfricaMapGeometry {
  if (cachedGeometry) return cachedGeometry;

  const topo = worldAtlas as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  const fc = feature(topo, topo.objects.countries) as FeatureCollection<
    Geometry,
    { name?: string }
  >;

  const africaFeatures: Array<{ def: CountryDef; feat: Feature<Geometry> }> = [];
  const contextFeatures: Feature<Geometry, { name?: string }>[] = [];

  for (const feat of fc.features) {
    const rawId = feat.id !== undefined && feat.id !== null ? String(feat.id).padStart(3, '0') : '';
    const propName = feat.properties?.name ?? '';

    let def: CountryDef | undefined = COUNTRIES_BY_ISO[rawId];
    if (!def && propName === 'Somaliland') {
      def = COUNTRIES_BY_ISO['SOMALILAND'];
    }

    if (def) {
      africaFeatures.push({ def, feat });
    } else if (CONTEXT_IDS.has(rawId) || propName === 'Northern Cyprus') {
      contextFeatures.push(feat);
    }
  }

  const africaCollection: FeatureCollection<Geometry> = {
    type: 'FeatureCollection',
    features: africaFeatures.map((a) => a.feat),
  };

  const projection = geoMercator().fitExtent(
    [
      [56, 48],
      [MAP_WORLD_W - 56, MAP_WORLD_H - 48],
    ],
    africaCollection
  );

  const pathGen = geoPath(projection);

  const countries: ProjectedCountry[] = africaFeatures.map(({ def, feat }) => {
    const svgPath = pathGen(feat as GeoPermissibleObjects) ?? '';
    const geoC = geoCentroid(feat as GeoPermissibleObjects);
    const projectedC = projection(geoC) ?? [MAP_WORLD_W / 2, MAP_WORLD_H / 2];
    const bounds = pathGen.bounds(feat as GeoPermissibleObjects);
    // Slightly tune centroid to geometric bounding center for concave shapes (e.g. Gambia, Chile-like Senegal wrap)
    const cx =
      def.id === 'SEN'
        ? projectedC[0] + 10
        : def.id === 'ZAF'
        ? projectedC[0] - 8
        : projectedC[0];
    const cy =
      def.id === 'ZAF'
        ? projectedC[1] + 6
        : def.id === 'MAR'
        ? projectedC[1] + 4
        : projectedC[1];

    return {
      def,
      feature: feat,
      svgPath,
      path2D: new Path2D(svgPath),
      centroid: [cx, cy],
      lonLat: [geoC[0], geoC[1]],
      area: pathGen.area(feat as GeoPermissibleObjects),
      bounds,
    };
  });

  const countriesById: Record<string, ProjectedCountry> = Object.fromEntries(
    countries.map((c) => [c.def.id, c])
  );

  const contextLands: ContextLand[] = contextFeatures
    .map((feat) => {
      const svgPath = pathGen(feat as GeoPermissibleObjects) ?? '';
      return {
        svgPath,
        path2D: new Path2D(svgPath),
        name: feat.properties?.name ?? '',
      };
    })
    .filter((c) => c.svgPath.length > 0);

  // Graticule lat/long lines every 15 degrees
  const graticuleLines: Array<{ path: string; path2D: Path2D }> = [];
  for (let lon = -30; lon <= 65; lon += 15) {
    const line: Feature<Geometry> = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: Array.from({ length: 40 }, (_, i) => [lon, -45 + i * 2.5]),
      },
    };
    const p = pathGen(line as GeoPermissibleObjects) ?? '';
    if (p) graticuleLines.push({ path: p, path2D: new Path2D(p) });
  }
  for (let lat = -45; lat <= 45; lat += 15) {
    const line: Feature<Geometry> = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: Array.from({ length: 40 }, (_, i) => [-30 + i * 2.6, lat]),
      },
    };
    const p = pathGen(line as GeoPermissibleObjects) ?? '';
    if (p) graticuleLines.push({ path: p, path2D: new Path2D(p) });
  }

  cachedGeometry = {
    countries,
    countriesById,
    contextLands,
    graticuleLines,
  };
  return cachedGeometry;
}

export function hitTestCountry(
  ctx: CanvasRenderingContext2D,
  geom: AfricaMapGeometry,
  worldX: number,
  worldY: number
): ProjectedCountry | null {
  // Check smaller countries first so tiny nations (Gambia, Rwanda, Burundi, Eswatini, Lesotho, Djibouti, Eq. Guinea) are easy to click!
  const sorted = [...geom.countries].sort((a, b) => a.area - b.area);
  for (const c of sorted) {
    const [[x0, y0], [x1, y1]] = c.bounds;
    if (worldX < x0 - 4 || worldX > x1 + 4 || worldY < y0 - 4 || worldY > y1 + 4) {
      continue;
    }
    if (ctx.isPointInPath(c.path2D, worldX, worldY)) {
      return c;
    }
  }
  return null;
}

export function getTheaterGeoBrief(
  fromId: string,
  toId: string
): { coords: string; bearing: string } {
  const geom = getAfricaMapGeometry();
  const from = geom.countriesById[fromId];
  const to = geom.countriesById[toId];
  if (!to) {
    return { coords: '00.0°N 00.0°E', bearing: 'FRONT LINE' };
  }
  const [lon, lat] = to.lonLat;
  const latStr = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
  let bearing = 'CENTRAL ASSAULT';
  if (from) {
    const dx = to.lonLat[0] - from.lonLat[0];
    const dy = to.lonLat[1] - from.lonLat[1];
    // Direction the attacker approaches FROM
    const deg = ((Math.atan2(-dx, -dy) * 180) / Math.PI + 360) % 360;
    const dirs = ['NORTH', 'NE', 'EAST', 'SE', 'SOUTH', 'SW', 'WEST', 'NW'];
    bearing = `FROM ${dirs[Math.round(deg / 45) % 8]}`;
  }
  return { coords: `${latStr} ${lonStr}`, bearing };
}

