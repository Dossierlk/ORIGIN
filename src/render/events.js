
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// ORIGIN — Geological Event Visualization
// Phase 2.3

const UP = new THREE.Vector3(0, 0, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function getSurfacePosition(terrain, event) {
  const { width, height, elevation } = terrain;

  const x = event.x;
  const y = event.y;

  const lon = ((x / width) - 0.5) * Math.PI * 2;
  const lat = (0.5 - y / height) * Math.PI;

  const cell = y * width + x;
  const groundHeight = elevation[cell] || 0;
  const radius = 1 + groundHeight * 0.65 + 0.008;

  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon) * radius,
    Math.sin(lat) * radius,
    Math.cos(lat) * Math.sin(lon) * radius
  );
}

function createHistoryPanel() {
  const panel = document.createElement("div");

  Object.assign(panel.style, {
    position: "fixed",
    right: "16px",
    bottom: "16px",
    width: "270px",
    maxHeight: "240px",
    overflowY: "auto",
    padding: "12px",
    color: "#e7edf5",
    background: "rgba(3, 12, 24, 0.88)",
    border: "1px solid rgba(130, 170, 210, 0.25)",
    borderRadius: "10px",
    font: "12px/1.5 Arial, sans-serif",
    zIndex: "20",
    pointerEvents: "auto",
    backdropFilter: "blur(8px)"
  });

  const heading = document.createElement("div");
  heading.textContent = "GEOLOGICAL HISTORY";

  Object.assign(heading.style, {
    fontWeight: "bold",
    letterSpacing: "1.2px",
    marginBottom: "8px",
    color: "#9fc8ed"
  });

  const list = document.createElement("div");
  list.textContent = "No geological events recorded.";

  panel.append(heading, list);
  document.body.appendChild(panel);

  return { panel, list };
}

export function createEventSystem(planetGroup, terrain) {
  const history = createHistoryPanel();
  const activeEffects = [];
  const recordedEvents = [];

  function addEvent(event) {
    const position = getSurfacePosition(terrain, event);
    const normal = position.clone().normalize();

    const markerGroup = new THREE.Group();
    markerGroup.position.copy(position);
    markerGroup.quaternion.setFromUnitVectors(UP, normal);

    const isEarthquake = event.type === "earthquake";

    const markerMaterial = new THREE.MeshBasicMaterial({
      color: isEarthquake ? 0xffb347 : 0xff572e
    });

    let marker;

    if (isEarthquake) {
      marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 12, 10),
        markerMaterial
      );
    } else {
      marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.012, 0.035, 10),
        markerMaterial
      );

      marker.quaternion.setFromUnitVectors(Y_AXIS, UP);
      marker.position.z = 0.012;
    }

    markerGroup.add(marker);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 48),
      new THREE.MeshBasicMaterial({
        color: isEarthquake ? 0xffc36a : 0xff572e,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );

    ring.position.z = 0.002;
    ring.scale.setScalar(0.001);
    markerGroup.add(ring);

    planetGroup.add(markerGroup);

    activeEffects.push({
      group: markerGroup,
      ring,
      age: 0,
      duration: isEarthquake ? 5 : 7,
      maxRadius: isEarthquake ? 0.12 : 0.075
    });

    if (!event.test) {
      recordedEvents.unshift(event);
    }

    const year = Number(event.worldYear || 0).toFixed(2);
    const intensity = Number(event.intensity || 0).toFixed(2);

    const title = event.test
      ? (isEarthquake ? "TEST · EARTHQUAKE" : "TEST · VOLCANO")
      : (isEarthquake ? "EARTHQUAKE" : "VOLCANIC ERUPTION");

    const entry = document.createElement("div");

    Object.assign(entry.style, {
      padding: "7px 0",
      borderTop: "1px solid rgba(150, 180, 210, 0.18)"
    });

    const name = document.createElement("strong");
    name.textContent = title;
    name.style.color = isEarthquake ? "#ffc36a" : "#ff805d";

    const details = document.createElement("div");
    details.textContent = `Year ${year} · Intensity ${intensity}`;

    const coordinates = document.createElement("div");
    coordinates.textContent = `Grid ${event.x}, ${event.y}`;
    coordinates.style.color = "#91a5bb";

    entry.append(name, details, coordinates);

    if (history.list.textContent === "No geological events recorded.") {
      history.list.textContent = "";
    }

    history.list.prepend(entry);

    while (history.list.children.length > 20) {
      history.list.lastElementChild.remove();
    }
  }

  function update(deltaTime) {
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const effect = activeEffects[i];

      effect.age += deltaTime;

      const progress = Math.min(
        effect.age / effect.duration,
        1
      );

      const eased = 1 - Math.pow(1 - progress, 2);

      const radius = 0.001 + eased * effect.maxRadius;
      effect.ring.scale.setScalar(radius);
      effect.ring.material.opacity = 0.9 * (1 - progress);

      if (progress >= 1) {
        effect.group.remove(effect.ring);
        effect.ring.geometry.dispose();
        effect.ring.material.dispose();

        activeEffects.splice(i, 1);
      }
    }
  }

  return {
    addEvent,
    update,
    recordedEvents
  };
}