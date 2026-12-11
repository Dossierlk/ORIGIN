
import { nearestPlate } from "./plates.js";

// ORIGIN — Tectonic Movement Engine
// Phase 2.4
// Spherical rigid-plate kinematics.
// This is a simplified model, not mantle convection.

function normalize(v) {
  const length = Math.hypot(v.x, v.y, v.z) || 1;

  return {
    x: v.x / length,
    y: v.y / length,
    z: v.z / length
  };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

// Rotate a vector around an axis using Rodrigues' formula.
function rotateVector(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = axis.x * v.x + axis.y * v.y + axis.z * v.z;
  const cr = cross(axis, v);

  return normalize({
    x: v.x * c + cr.x * s + axis.x * d * (1 - c),
    y: v.y * c + cr.y * s + axis.y * d * (1 - c),
    z: v.z * c + cr.z * s + axis.z * d * (1 - c)
  });
}

function createMotion(plate, index, radiusKm) {
  const position = normalize(plate);

  // Local east direction.
  const horizontal = Math.hypot(position.x, position.z);

  const east = horizontal > 0.000001
    ? {
        x: -position.z / horizontal,
        y: 0,
        z: position.x / horizontal
      }
    : { x: 0, y: 0, z: 1 };

  // Local north direction.
  const north = normalize(cross(east, position));

  const direction = normalize({
    x: east.x * plate.driftX + north.x * plate.driftY,
    y: east.y * plate.driftX + north.y * plate.driftY,
    z: east.z * plate.driftX + north.z * plate.driftY
  });

  // Deterministic speed between 2 and 7 cm/year.
  const speedCmPerYear = 2 + ((index * 17) % 51) / 10;

  // Convert cm/year to radians/year.
  const velocityKmPerYear = speedCmPerYear * 0.00001;

  const rotationAxis = normalize(cross(position, direction));

  return {
    rotationAxis,
    radiansPerYear: velocityKmPerYear / radiusKm,
    speedCmPerYear
  };
}

export function createTectonicEngine(
  terrain,
  radiusKm = 4778,
  mapUpdateIntervalYears = 500
) {
  const { width, height, plates, plateIds, boundary } = terrain;

  const motions = plates.map((plate, index) =>
    createMotion(plate, index, radiusKm)
  );

  let totalYears = 0;
  let yearsSinceMapUpdate = 0;
  let mapUpdates = 0;

  function rebuildPlateMap() {
    for (let py = 0; py < height; py++) {
      const lat = (0.5 - (py + 0.5) / height) * Math.PI;
      const cy = Math.sin(lat);
      const cr = Math.cos(lat);

      for (let px = 0; px < width; px++) {
        const lon = ((px + 0.5) / width - 0.5) * Math.PI * 2;

        const x = cr * Math.cos(lon);
        const y = cy;
        const z = cr * Math.sin(lon);

        const result = nearestPlate(x, y, z, plates);
        const i = py * width + px;

        plateIds[i] = result.id;
        boundary[i] = result.boundary;
      }
    }

    mapUpdates++;
  }

  function advance(years) {
    const dt = Number(years);

    if (!Number.isFinite(dt) || dt <= 0) {
      return {
        mapUpdated: false,
        totalYears,
        mapUpdates
      };
    }

    totalYears += dt;
    yearsSinceMapUpdate += dt;

    for (let i = 0; i < plates.length; i++) {
      const plate = plates[i];
      const motion = motions[i];

      const angle = motion.radiansPerYear * dt;

      const moved = rotateVector(
        plate,
        motion.rotationAxis,
        angle
      );

      plate.x = moved.x;
      plate.y = moved.y;
      plate.z = moved.z;
    }

    let mapUpdated = false;

    if (yearsSinceMapUpdate >= mapUpdateIntervalYears) {
      rebuildPlateMap();
      yearsSinceMapUpdate = 0;
      mapUpdated = true;
    }

    return {
      mapUpdated,
      totalYears,
      mapUpdates
    };
  }

  function exportState() {
    return {
      totalYears,
      yearsSinceMapUpdate,
      mapUpdates,
      plates: plates.map(({ x, y, z }) => ({ x, y, z }))
    };
  }

  function importState(state) {
    if (!state || !Array.isArray(state.plates) || state.plates.length !== plates.length) {
      throw new Error("Invalid tectonic save state");
    }
    state.plates.forEach((saved, index) => {
      if (![saved.x, saved.y, saved.z].every(Number.isFinite)) {
        throw new Error("Invalid saved plate coordinates");
      }
      plates[index].x = saved.x;
      plates[index].y = saved.y;
      plates[index].z = saved.z;
    });
    totalYears = Math.max(0, Number(state.totalYears) || 0);
    yearsSinceMapUpdate = Math.max(0, Number(state.yearsSinceMapUpdate) || 0);
    mapUpdates = Math.max(0, Number(state.mapUpdates) || 0);
    // Keep the deterministic terrain boundary arrays until the next scheduled map rebuild.
    // The current geology and hazard fields are still based on the initial map.
  }

  return {
    advance,
    motions,
    rebuildPlateMap,
    exportState,
    importState,

    get totalYears() {
      return totalYears;
    },

    get mapUpdates() {
      return mapUpdates;
    }
  };
}