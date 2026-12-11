import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// Render the strongest accumulated downhill drainage paths as a first-pass
// river network. This is a visualization of the drainage graph, not a fluid
// simulation: discharge, erosion, seasonal flow and lakes are not modelled yet.
export function createHydrologyOverlay(planetGroup, terrain, drainage) {
  const { width, height, elevation, land } = terrain;
  const { receiver, flow } = drainage;

  const landFlows = [];
  for (let i = 0; i < land.length; i++) {
    if (land[i] && receiver[i] >= 0) landFlows.push(flow[i]);
  }

  if (landFlows.length === 0) {
    return { group: null, riverPaths: 0, flowThreshold: Infinity };
  }

  landFlows.sort((a, b) => a - b);
  const percentileIndex = Math.min(
    landFlows.length - 1,
    Math.floor(landFlows.length * 0.90)
  );
  const flowThreshold = Math.max(4, landFlows[percentileIndex]);

  const positions = [];
  let riverPaths = 0;

  function surfacePoint(index) {
    const x = index % width;
    const y = Math.floor(index / width);
    const longitude = ((x + 0.5) / width - 0.5) * Math.PI * 2;
    const latitude = (0.5 - (y + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(latitude);
    const radius = 1 + elevation[index] * 0.65 + 0.002;

    return [
      Math.cos(longitude) * cosLat * radius,
      Math.sin(latitude) * radius,
      Math.sin(longitude) * cosLat * radius
    ];
  }

  for (let i = 0; i < land.length; i++) {
    const target = receiver[i];
    if (!land[i] || target < 0 || flow[i] < flowThreshold) continue;

    positions.push(...surfacePoint(i), ...surfacePoint(target));
    riverPaths++;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );

  const material = new THREE.LineBasicMaterial({
    color: 0x55b9d5,
    transparent: true,
    opacity: 0.82,
    depthWrite: false
  });

  const group = new THREE.Group();
  const lines = new THREE.LineSegments(geometry, material);
  lines.renderOrder = 3;
  group.add(lines);
  planetGroup.add(group);

  return { group, riverPaths, flowThreshold };
}
