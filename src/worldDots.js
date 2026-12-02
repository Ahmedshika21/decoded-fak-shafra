/**
 * Continent polygon outlines [lon, lat] in degrees.
 * Sampled via a Fibonacci sphere lattice so dots distribute evenly
 * without polar clustering and form recognizable dotted continents.
 */

const CONTINENT_POLYGONS = [
  // North America + Central America
  [
    [-168, 66], [-162, 70], [-140, 70], [-125, 71], [-108, 69], [-94, 68],
    [-80, 63], [-76, 54], [-64, 59], [-55, 52], [-60, 46], [-67, 45],
    [-70, 42], [-75, 36], [-81, 31], [-80, 25], [-82, 29], [-89, 30],
    [-97, 26], [-96, 19], [-90, 21], [-87, 21], [-88, 16], [-83, 14],
    [-83, 9], [-78, 8], [-80, 7], [-85, 10], [-92, 15], [-105, 20],
    [-110, 24], [-115, 31], [-121, 35], [-124, 41], [-124, 48], [-131, 55],
    [-139, 59], [-152, 60], [-162, 55], [-166, 61]
  ],
  // Greenland
  [
    [-53, 60], [-42, 60], [-33, 68], [-20, 76], [-24, 82], [-44, 83],
    [-62, 80], [-70, 77], [-55, 71], [-52, 65]
  ],
  // South America
  [
    [-78, 9], [-72, 11], [-62, 10], [-51, 2], [-49, 0], [-35, -6],
    [-38, -14], [-40, -21], [-48, -26], [-53, -33], [-58, -38], [-64, -42],
    [-67, -50], [-69, -55], [-74, -53], [-74, -44], [-72, -35], [-71, -24],
    [-70, -18], [-77, -12], [-81, -5], [-79, 2]
  ],
  // Africa
  [
    [-17, 15], [-16, 22], [-10, 31], [-6, 36], [3, 37], [11, 37],
    [12, 33], [20, 32], [32, 31], [35, 27], [38, 20], [43, 12],
    [51, 12], [48, 4], [41, -2], [40, -11], [35, -20], [32, -28],
    [26, -34], [18, -34], [15, -26], [12, -16], [12, -6], [9, 4],
    [2, 6], [-8, 5], [-14, 10]
  ],
  // Madagascar
  [
    [49, -12], [50, -16], [47, -25], [44, -25], [44, -18], [47, -14]
  ],
  // Europe + Eurasia mainland
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54],
    [9, 57], [5, 60], [10, 64], [18, 69], [28, 71], [42, 68],
    [58, 69], [72, 72], [88, 74], [105, 77], [124, 73], [142, 71],
    [164, 69], [178, 66], [171, 61], [160, 59], [156, 51], [142, 53],
    [136, 45], [130, 41], [128, 35], [125, 38], [121, 39], [120, 35],
    [122, 31], [120, 24], [113, 22], [108, 21], [109, 13], [104, 9],
    [101, 13], [103, 4], [104, 1], [100, 6], [98, 12], [96, 16],
    [91, 22], [85, 19], [80, 12], [77, 8], [73, 18], [69, 22],
    [62, 25], [56, 26], [51, 25], [48, 30], [56, 22], [59, 20],
    [52, 15], [44, 13], [40, 20], [35, 29], [36, 36], [27, 37],
    [27, 41], [23, 38], [20, 40], [15, 45], [17, 40], [15, 38],
    [12, 42], [9, 44], [3, 43], [0, 39], [-5, 36]
  ],
  // Great Britain & Ireland
  [
    [-6, 50], [1, 51], [1, 53], [-2, 56], [-5, 58], [-7, 56], [-5, 52]
  ],
  // Japan
  [
    [130, 32], [135, 34], [140, 36], [142, 41], [145, 44], [141, 45],
    [139, 40], [136, 37], [131, 34]
  ],
  // Sumatra & Java & Borneo
  [
    [95, 5], [100, 2], [105, -5], [114, -8], [114, -6], [104, -1], [98, 3]
  ],
  [
    [109, 2], [117, 6], [118, 0], [116, -4], [110, -3]
  ],
  // Australia
  [
    [114, -22], [122, -17], [130, -12], [136, -12], [137, -15], [142, -11],
    [146, -18], [153, -26], [151, -34], [146, -39], [138, -36], [131, -32],
    [122, -34], [115, -34], [113, -27]
  ],
  // New Zealand
  [
    [167, -46], [172, -43], [178, -37], [174, -35], [173, -41], [166, -45]
  ]
];

function pointInPolygon(lon, lat, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];
    const xj = polygon[j][0];
    const yj = polygon[j][1];

    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isLandCoordinate(lon, lat) {
  for (let i = 0; i < CONTINENT_POLYGONS.length; i++) {
    if (pointInPolygon(lon, lat, CONTINENT_POLYGONS[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Generates evenly distributed 3D points on land surfaces of a unit sphere.
 * Uses a Fibonacci sphere lattice (~16,000 samples filtered to land ~4,400 dots).
 */
export function generateContinentDots(sampleCount = 16500) {
  const positions = [];
  const colors = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < sampleCount; i++) {
    const y = 1 - (i / (sampleCount - 1)) * 2; // 1 to -1
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;

    const lat = Math.asin(y) * (180 / Math.PI);
    // Match Three.js SphereGeometry / latLonToVector3 convention:
    // lon = atan2(z, -x) or standard conversion:
    const lon = Math.atan2(x, z) * (180 / Math.PI);

    if (lat < -58) continue; // skip Antarctica clutter for cleaner aesthetic

    if (isLandCoordinate(lon, lat)) {
      positions.push(x, y, z);

      // Gradient from Turquoise (#19C3D3) to Green (#46D07A) based on lat & lon wave
      const t = Math.min(
        1,
        Math.max(0, 0.5 + 0.35 * Math.sin((lon * Math.PI) / 180) + 0.25 * y)
      );
      // #19C3D3 -> rgb(25, 195, 211), #46D07A -> rgb(70, 208, 122)
      const r = (25 + (70 - 25) * t) / 255;
      const g = (195 + (208 - 195) * t) / 255;
      const b = (211 + (122 - 211) * t) / 255;
      colors.push(r, g, b);
    }
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    count: positions.length / 3
  };
}

/**
 * Converts (lat, lon) in degrees to a 3D unit vector matching generateContinentDots.
 */
export function latLonToUnitVector(lat, lon) {
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;
  const cosLat = Math.cos(latRad);
  const y = Math.sin(latRad);
  const x = Math.sin(lonRad) * cosLat;
  const z = Math.cos(lonRad) * cosLat;
  return { x, y, z };
}
