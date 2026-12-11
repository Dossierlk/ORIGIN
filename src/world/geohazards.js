
// ORIGIN — Geological Hazards Engine
// Phase 2.2
// Simplified earthquake and volcanic activity model.

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createGeologicalActivity(terrain, geology, seed = 20261210) {
  const { width, height, elevation } = terrain;
  const size = width * height;

  const stress = new Float32Array(size);
  const volcanicActivity = new Float32Array(size);

  const earthquakeCandidates = [];
  const volcanoCandidates = [];

  let randomState = seed >>> 0;

  function random() {
    randomState = (1664525 * randomState + 1013904223) >>> 0;
    return randomState / 4294967296;
  }

  // Identify possible geological event locations.
  for (let i = 0; i < size; i++) {
    const boundary = geology.boundaryStrength[i];
    const kind = geology.boundaryKinds[i];
    const land = elevation[i] > 0;

    if (boundary > 0 && geology.faultStress[i] > 0) {
      earthquakeCandidates.push(i);
    }

    // Volcanic activity is more likely near convergent
    // and divergent boundaries on land.
    if (
      land &&
      boundary > 0 &&
      (kind === geology.types.convergent ||
       kind === geology.types.divergent)
    ) {
      volcanoCandidates.push(i);
    }
  }

  function chooseCandidate(candidates) {
    if (candidates.length === 0) return -1;

    return candidates[
      Math.floor(random() * candidates.length)
    ];
  }

  const events = [];
  let worldYears = 0;
  let totalEarthquakes = 0;
  let totalEruptions = 0;

  function advance(years) {
    const dt = clamp(years, 0, 100);

    if (dt <= 0) return [];

    worldYears += dt;

    // Accumulate tectonic stress.
    for (const i of earthquakeCandidates) {
      const rate = geology.faultStress[i];
      stress[i] = Math.min(
        1.5,
        stress[i] + rate * 0.035 * dt
      );
    }

    const newEvents = [];

    // Earthquake generation.
    // Stress must exceed the threshold before rupture.
    let earthquakeChecks = Math.min(
      24,
      Math.floor(dt * 2) + 1
    );

    while (earthquakeChecks-- > 0) {
      const i = chooseCandidate(earthquakeCandidates);
      if (i < 0) break;

      if (stress[i] >= 1.0) {
        const intensity = clamp(
          stress[i] * (0.7 + random() * 0.6),
          0.5,
          1.5
        );

        const event = {
          type: "earthquake",
          cell: i,
          x: i % width,
          y: Math.floor(i / width),
          intensity,
          worldYear: worldYears
        };

        newEvents.push(event);
        events.push(event);
        totalEarthquakes++;

        // Partial stress release after rupture.
        stress[i] *= 0.18;
      }
    }

    // Volcanic activity develops more slowly.
    for (const i of volcanoCandidates) {
      const kind = geology.boundaryKinds[i];

      const activityRate =
        kind === geology.types.convergent ? 0.018 : 0.009;

      volcanicActivity[i] = Math.min(
        1.5,
        volcanicActivity[i] + activityRate * dt
      );
    }

    let volcanoChecks = Math.min(
      8,
      Math.floor(dt) + 1
    );

    while (volcanoChecks-- > 0) {
      const i = chooseCandidate(volcanoCandidates);
      if (i < 0) break;

      if (volcanicActivity[i] >= 1.0) {
        const event = {
          type: "volcanic_eruption",
          cell: i,
          x: i % width,
          y: Math.floor(i / width),
          intensity: clamp(
            volcanicActivity[i] * (0.7 + random() * 0.5),
            0.5,
            1.5
          ),
          worldYear: worldYears
        };

        newEvents.push(event);
        events.push(event);
        totalEruptions++;

        // An eruption releases part of the accumulated activity.
        volcanicActivity[i] *= 0.2;
      }
    }

    return newEvents;
  }

  function exportState() {
    return {
      randomState,
      worldYears,
      totalEarthquakes,
      totalEruptions,
      stress: Array.from(stress),
      volcanicActivity: Array.from(volcanicActivity),
      events: events.slice(-500)
    };
  }

  function importState(state) {
    if (!state || !Array.isArray(state.stress) ||
        !Array.isArray(state.volcanicActivity) ||
        state.stress.length !== size ||
        state.volcanicActivity.length !== size) {
      throw new Error("Invalid geological hazard save state");
    }
    randomState = (Number(state.randomState) >>> 0);
    worldYears = Math.max(0, Number(state.worldYears) || 0);
    totalEarthquakes = Math.max(0, Number(state.totalEarthquakes) || 0);
    totalEruptions = Math.max(0, Number(state.totalEruptions) || 0);
    stress.set(state.stress);
    volcanicActivity.set(state.volcanicActivity);
    events.splice(0, events.length, ...(Array.isArray(state.events) ? state.events.slice(-500) : []));
  }

  return {
    advance,
    stress,
    volcanicActivity,
    events,
    exportState,
    importState,
    get worldYears() {
      return worldYears;
    },
    get totalEarthquakes() {
      return totalEarthquakes;
    },
    get totalEruptions() {
      return totalEruptions;
    },
    candidateCounts: {
      earthquake: earthquakeCandidates.length,
      volcano: volcanoCandidates.length
    }
  };
}