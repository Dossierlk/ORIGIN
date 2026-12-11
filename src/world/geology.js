
import { clamp, smoothstep } from "../math/random.js";

// ORIGIN Geological Engine
// Phase 2.1 — simplified tectonic boundary model.
// This is a first geological approximation, not a full mantle simulation.

function distance3(a, b) {
  return Math.sqrt(
    (a.x-b.x)**2 +
    (a.y-b.y)**2 +
    (a.z-b.z)**2
  );
}

function boundaryType(plateA, plateB) {
  const dx = plateB.x - plateA.x;
  const dz = plateB.z - plateA.z;

  const length = Math.sqrt(dx*dx + dz*dz) || 1;

  const nx = dx / length;
  const nz = dz / length;

  const relativeX = plateB.driftX - plateA.driftX;
  const relativeY = plateB.driftY - plateA.driftY;

  const movement = relativeX*nx + relativeY*nz;

  if (movement < -0.12) return "convergent";
  if (movement > 0.12) return "divergent";

  return "transform";
}

export function buildGeology(terrain) {
  const {
    width,
    height,
    elevation,
    plateIds
  } = terrain;

  const size = width * height;

  const boundaryStrength = new Float32Array(size);
  const mountainUplift = new Float32Array(size);
  const riftDepression = new Float32Array(size);
  const faultStress = new Float32Array(size);
  const boundaryKinds = new Uint8Array(size);

  const types = {
    none: 0,
    convergent: 1,
    divergent: 2,
    transform: 3
  };

  const plates = terrain.plates;

  for (let y = 1; y < height-1; y++) {
    for (let x = 0; x < width; x++) {
      const i = y*width+x;

      const left = y*width+(x-1+width)%width;
      const right = y*width+(x+1)%width;
      const north = (y-1)*width+x;
      const south = (y+1)*width+x;

      const neighbors = [
        left,right,north,south
      ];

      let boundaryCount = 0;
      let selectedType = "none";

      for (const n of neighbors) {
        const a = plateIds[i];
        const b = plateIds[n];

        if (a === b) continue;

        boundaryCount++;

        const type = boundaryType(
          plates[a],
          plates[b]
        );

        if (type === "convergent") {
          selectedType = type;
          break;
        }

        if (type === "divergent") {
          selectedType = type;
        } else if (selectedType === "none") {
          selectedType = type;
        }
      }

      if (boundaryCount === 0) continue;

      const strength = clamp(boundaryCount/4,0,1);

      boundaryStrength[i] = strength;
      boundaryKinds[i] = types[selectedType];

      if (selectedType === "convergent") {
        mountainUplift[i] = strength * 0.085;
        faultStress[i] = strength * 0.9;
      }

      if (selectedType === "divergent") {
        riftDepression[i] = strength * 0.035;
        faultStress[i] = strength * 0.55;
      }

      if (selectedType === "transform") {
        faultStress[i] = strength * 0.75;
      }
    }
  }

  // Apply geological elevation changes.
  for (let i=0; i<size; i++) {
    elevation[i] +=
      mountainUplift[i] -
      riftDepression[i];
  }

  return {
    boundaryStrength,
    mountainUplift,
    riftDepression,
    faultStress,
    boundaryKinds,
    types,
    model: "simplified plate-boundary kinematics"
  };
}