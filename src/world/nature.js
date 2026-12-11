// ORIGIN — GENESIS Nature Engine v1
// Coarse global coupling of weather forcing, precipitation, soil water,
// snow storage, evapotranspiration and downhill runoff. This is a prototype,
// not a validated climate or fluid-dynamics model.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fract = v => v - Math.floor(v);
const hash = (i, seed) => fract(Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453123);

export function createNatureEngine(terrain, world, drainage) {
  const { width, height, elevation, land } = terrain;
  const count = width * height;
  const { receiver } = drainage;

  const soilWater = new Float32Array(count);
  const snowWater = new Float32Array(count);
  const surfaceWater = new Float32Array(count);
  const runoff = new Float32Array(count);
  const riverDischarge = new Float32Array(count);
  const temperature = new Float32Array(count);
  const precipitation = new Float32Array(count);
  const evapotranspiration = new Float32Array(count);
  const landCount = land.reduce((sum, value) => sum + value, 0);
  const order = Array.from({ length: count }, (_, i) => i)
    .sort((a, b) => elevation[b] - elevation[a]);

  const latitude = new Float32Array(count);
  const weatherNoise = new Float32Array(count);
  for (let y = 0; y < height; y++) {
    const lat = (0.5 - (y + 0.5) / height) * Math.PI;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      latitude[i] = lat;
      weatherNoise[i] = hash(i, world.seed);
      soilWater[i] = land[i] ? 55 : 0;
    }
  }

  let worldSeconds = 0;
  let stepAccumulator = 0;
  let totalRainMm = 0;
  let totalEvapMm = 0;
  let meanTemperature = 0;
  let meanSoilWater = 0;
  let meanPrecipitation = 0;
  let activeRiverCells = 0;
  let totalRunoff = 0;
  let lastStep = null;

  function step(stepSeconds) {
    const days = stepSeconds / 86400;
    const yearPhase = ((worldSeconds / (world.yearDays * 86400)) % 1) * Math.PI * 2;
    const declination = world.axialTiltDegrees * Math.PI / 180 * Math.sin(yearPhase);
    let rawRainTotal = 0;
    let evaporationTotal = 0;
    let tempTotal = 0;
    let soilTotal = 0;

    // First pass: temperature, moisture demand and broad precipitation pattern.
    for (let i = 0; i < count; i++) {
      const lat = latitude[i];
      const seasonal = 9 * Math.sin(yearPhase) * Math.sin(lat);
      const altitudeCooling = Math.max(0, elevation[i]) * 38;
      const temp = 29 - 43 * Math.pow(Math.abs(lat) / (Math.PI / 2), 1.25)
        + seasonal - altitudeCooling;
      temperature[i] = temp;
      tempTotal += temp;

      const seasonalBelt = Math.sin(lat - declination * 0.65);
      const tropics = Math.exp(-Math.pow((Math.abs(lat - declination * 0.65)) / 0.42, 2));
      const midLatitude = 0.24 + 0.22 * Math.cos(lat * 2.0 + yearPhase);
      const local = 0.58 + weatherNoise[i] * 0.84
        + 0.12 * Math.sin((i % width) * 0.037 + worldSeconds / 21000);
      const rainRate = Math.max(0.04, (0.45 + 4.6 * tropics + midLatitude)
        * local * (0.82 + 0.18 * Math.cos(seasonalBelt)));
      precipitation[i] = rainRate;
      rawRainTotal += rainRate;

      const warmFactor = clamp((temp + 8) / 30, 0.08, 1.25);
      const evapRate = land[i]
        ? 1.55 * warmFactor * clamp(soilWater[i] / 90, 0.08, 1)
        : 3.1 * warmFactor;
      evapotranspiration[i] = evapRate;
      evaporationTotal += evapRate;
    }

    // Normalize global precipitation to the modelled evaporative supply.
    // Spatial pattern is retained while the global water budget stays bounded.
    const rainScale = clamp(evaporationTotal / Math.max(1e-6, rawRainTotal), 0.35, 2.8);
    let rainSum = 0;
    let evapSum = 0;
    let runoffSum = 0;

    for (let i = 0; i < count; i++) {
      const rain = precipitation[i] * rainScale * days;
      const evap = evapotranspiration[i] * days;
      precipitation[i] = rain / Math.max(days, 1e-9);
      evapotranspiration[i] = evap / Math.max(days, 1e-9);
      rainSum += rain;
      evapSum += evap;

      if (!land[i]) {
        runoff[i] = 0;
        riverDischarge[i] = 0;
        continue;
      }

      let available = rain;
      if (temperature[i] < 0) {
        snowWater[i] += rain;
        available = 0;
      } else if (snowWater[i] > 0) {
        const melt = Math.min(snowWater[i], temperature[i] * 0.035 * days);
        snowWater[i] -= melt;
        available += melt;
      }

      const infiltrationCapacity = (0.35 + (1 - clamp(soilWater[i] / 220, 0, 1)) * 2.2) * days;
      const infiltration = Math.min(Math.max(0, available), infiltrationCapacity);
      available -= infiltration;
      const actualEvap = Math.min(soilWater[i] + infiltration, evap);
      soilWater[i] = clamp(soilWater[i] + infiltration - actualEvap, 0, 260);
      surfaceWater[i] = Math.max(0, surfaceWater[i] + available);
      const quickRunoff = Math.max(0, surfaceWater[i] - 2.5);
      surfaceWater[i] -= quickRunoff;
      runoff[i] = quickRunoff;
      runoffSum += quickRunoff;
      soilTotal += soilWater[i];
    }

    // Route runoff downhill through the precomputed drainage graph.
    riverDischarge.set(runoff);
    for (const i of order) {
      const to = receiver[i];
      if (to >= 0) riverDischarge[to] += riverDischarge[i];
    }

    activeRiverCells = 0;
    for (let i = 0; i < count; i++) {
      if (land[i] && riverDischarge[i] > 0.012) activeRiverCells++;
    }

    totalRainMm += rainSum / count;
    totalEvapMm += evapSum / count;
    totalRunoff = runoffSum / count;
    meanTemperature = tempTotal / count;
    meanSoilWater = soilTotal / Math.max(1, landCount);
    meanPrecipitation = rainSum / count / Math.max(days, 1e-9);

    lastStep = {
      meanTemperatureC: meanTemperature,
      meanPrecipitationMmDay: meanPrecipitation,
      meanSoilWaterMm: meanSoilWater,
      runoffMm: totalRunoff,
      activeRiverCells,
      globalRainMm: totalRainMm,
      globalEvaporationMm: totalEvapMm
    };
  }

  function advance(deltaWorldSeconds) {
    if (!Number.isFinite(deltaWorldSeconds) || deltaWorldSeconds <= 0) return lastStep;
    worldSeconds += deltaWorldSeconds;
    stepAccumulator += deltaWorldSeconds;

    // Update the global nature fields every simulated 10 minutes to keep
    // the 512x256 grid affordable on modest desktop hardware.
    const stepSize = 600;
    while (stepAccumulator >= stepSize) {
      step(stepSize);
      stepAccumulator -= stepSize;
    }
    return lastStep;
  }

  return {
    advance,
    setWorldTime(seconds) { worldSeconds = Math.max(0, Number(seconds) || 0); },
    getState() {
      return {
        worldSeconds,
        temperature,
        precipitation,
        soilWater,
        snowWater,
        surfaceWater,
        runoff,
        riverDischarge,
        stats: lastStep
      };
    },
    getStats() { return lastStep; },
    model: "coupled parameterized weather-water-soil prototype"
  };
}
