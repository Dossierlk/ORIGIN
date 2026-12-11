
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { createTectonicEngine } from "./world/tectonics.js";
import { createEventSystem } from "./render/events.js";
import { WORLD } from "./config.js";
import { generateTerrain } from "./world/terrain.js";
import { buildDrainage } from "./world/hydrology.js";
import { initialClimate } from "./world/climate.js";
import { createPlanet } from "./render/planet.js";
import { buildGeology } from "./world/geology.js";
import { createGeologicalActivity } from "./world/geohazards.js";

// --------------------------------------------------
// ORIGIN — GENESIS INITIALIZATION
// --------------------------------------------------

const loading = document.getElementById("loading");
const engineStatus = document.getElementById("engine-status");
const worldTimeDisplay = document.getElementById("world-time");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030914);

const camera = new THREE.PerspectiveCamera(
  42,
  innerWidth / innerHeight,
  0.01,
  100
);

camera.position.set(0, 0, 3.25);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance"
});

renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;

document.body.appendChild(renderer.domElement);

// --------------------------------------------------
// LIGHTING
// --------------------------------------------------

scene.add(new THREE.AmbientLight(0x9bb8d0, 0.8));

const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(5, 3, 5);
scene.add(sun);

// --------------------------------------------------
// STARS
// --------------------------------------------------

const starsGeo = new THREE.BufferGeometry();
const starData = [];

const rand = (() => {
  let s = WORLD.seed >>> 0;

  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
})();

for (let i = 0; i < 1400; i++) {
  starData.push(
    (rand() - 0.5) * 65,
    (rand() - 0.5) * 65,
    (rand() - 0.5) * 65
  );
}

starsGeo.setAttribute(
  "position",
  new THREE.Float32BufferAttribute(starData, 3)
);

scene.add(
  new THREE.Points(
    starsGeo,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.025
    })
  )
);

// --------------------------------------------------
// WORLD GENERATION
// --------------------------------------------------

engineStatus.textContent = "Generating terrain";

const terrain = generateTerrain(WORLD, 512, 256);
const tectonics = createTectonicEngine(
  terrain,
  4778,
  500
);

// Geological Engine
const geology = buildGeology(terrain);

// Geological Hazards Engine
const hazards = createGeologicalActivity(
  terrain,
  geology,
  WORLD.seed
);

// Hydrology and climate
const drainage = buildDrainage(terrain);
const climate = initialClimate(terrain, WORLD);

// Planet
const planet = createPlanet(scene, terrain);
const eventSystem = createEventSystem(
  planet.group,
  terrain
);



 // TEST EARTHQUAKE — can occur under the ocean
eventSystem.addEvent({
  type: "earthquake",
  x: 256,
  y: 128,
  intensity: 1.0,
  worldYear: 0,
  test: true
});

// Find the nearest land cell for the volcano test
let bestIndex = -1;
let bestDistance = Infinity;

for (let y = 10; y < terrain.height - 10; y++) {
  for (let x = 0; x < terrain.width; x++) {
    const i = y * terrain.width + x;

    if (!terrain.land[i]) continue;

    const dxRaw = Math.abs(x - 300);
    const dx = Math.min(dxRaw, terrain.width - dxRaw);
    const dy = y - 100;

    const distance = dx * dx + dy * dy;

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
}

if (bestIndex >= 0) {
  eventSystem.addEvent({
    type: "volcanic_eruption",
    x: bestIndex % terrain.width,
    y: Math.floor(bestIndex / terrain.width),
    intensity: 1.2,
    worldYear: 0,
    test: true
  });
}
engineStatus.textContent = "Phase 2.2 ready";
worldTimeDisplay.textContent = "Day 1 · 00:00";

loading.style.display = "none";

console.info("GENESIS initialized", {
  geologicalModel: geology.model,
  earthquakeZones: hazards.candidateCounts.earthquake,
  volcanicZones: hazards.candidateCounts.volcano,
  drainage: !!drainage,
  climate: !!climate
});

// --------------------------------------------------
// CAMERA CONTROLS
// --------------------------------------------------

let dragging = false;
let px = 0;
let py = 0;

let rotX = 0;
let rotY = 0;

let autoRotate = true;
let cloudsVisible = true;

renderer.domElement.addEventListener("pointerdown", e => {
  dragging = true;
  px = e.clientX;
  py = e.clientY;

  renderer.domElement.setPointerCapture(e.pointerId);
});

renderer.domElement.addEventListener("pointerup", () => {
  dragging = false;
});

renderer.domElement.addEventListener("pointercancel", () => {
  dragging = false;
});

renderer.domElement.addEventListener("pointermove", e => {
  if (!dragging) return;

  rotY += (e.clientX - px) * 0.005;
  rotX += (e.clientY - py) * 0.005;

  rotX = Math.max(-1.25, Math.min(1.25, rotX));

  px = e.clientX;
  py = e.clientY;
});

renderer.domElement.addEventListener(
  "wheel",
  e => {
    camera.position.z = Math.max(
      1.35,
      Math.min(6, camera.position.z + e.deltaY * 0.0025)
    );
  },
  { passive: true }
);

// --------------------------------------------------
// UI CONTROLS
// --------------------------------------------------

document.getElementById("toggle-clouds").onclick = () => {
  cloudsVisible = !cloudsVisible;

  planet.clouds.visible = cloudsVisible;

  document.getElementById("toggle-clouds").textContent =
    `Clouds: ${cloudsVisible ? "ON" : "OFF"}`;
};

document.getElementById("toggle-rotation").onclick = () => {
  autoRotate = !autoRotate;

  document.getElementById("toggle-rotation").textContent =
    autoRotate ? "Pause rotation" : "Resume rotation";
};

document.getElementById("reset-view").onclick = () => {
  camera.position.set(0, 0, 3.25);
  rotX = 0;
  rotY = 0;
};

document.getElementById("view-planet").onclick = () => {
  camera.position.set(0, 0, 3.25);
};

// --------------------------------------------------
// SIMULATION CLOCK
// --------------------------------------------------

const clock = new THREE.Clock();

const SIMULATION_SPEED = 48;
const SECONDS_PER_YEAR = 365.25 * 24 * 60 * 60;

let worldSeconds = 0;

// --------------------------------------------------
// MAIN LOOP
// --------------------------------------------------

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  // Advance world time
  worldSeconds += dt * SIMULATION_SPEED;

  // Geological processes
  const elapsedYears =
    (dt * SIMULATION_SPEED) / SECONDS_PER_YEAR;

  const tectonicResult = tectonics.advance(elapsedYears);
  const newEvents = hazards.advance(elapsedYears);

  if (tectonicResult.mapUpdated) {
    console.info("ORIGIN tectonic map updated", {
      geologicalYears: tectonicResult.totalYears,
      mapUpdates: tectonicResult.mapUpdates
    });
  }

  for (const event of newEvents) {
    console.info("GENESIS geological event:", event);
    eventSystem.addEvent(event);
  }

  // World clock display
  const totalHours = Math.floor(worldSeconds / 3600);
  const day = Math.floor(totalHours / 24) + 1;
  const hour = totalHours % 24;

  worldTimeDisplay.textContent =
    `Day ${day} · ${String(hour).padStart(2, "0")}:00`;

  // Planet rotation
  if (autoRotate && !dragging) {
    rotY += dt * 0.035;
  }

  planet.group.rotation.y = rotY;
  planet.group.rotation.x = rotX;

  planet.clouds.rotation.y =
    rotY * 1.08 + clock.elapsedTime * 0.002;

  planet.oceanMaterial.uniforms.uTime.value =
    clock.elapsedTime;

    eventSystem.update(dt);
  renderer.render(scene, camera);
}

animate();

// --------------------------------------------------
// RESIZE
// --------------------------------------------------

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(innerWidth, innerHeight);
});