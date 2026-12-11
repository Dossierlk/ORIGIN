// ORIGIN — Local persistent world snapshots
// Saves only the current browser simulation state. It does not run the world while the browser is closed.

const STORAGE_KEY = "origin.genesis.snapshot.v1";
const SAVE_VERSION = 1;

function packFloat32(values) {
  const typed = values instanceof Float32Array ? values : Float32Array.from(values);
  const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function unpackFloat32(encoded, expectedLength) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if (bytes.byteLength !== expectedLength * 4) {
    throw new Error("Saved world array has an invalid size");
  }
  return Array.from(new Float32Array(bytes.buffer));
}

function packHazards(state) {
  return {
    ...state,
    stress: packFloat32(state.stress),
    volcanicActivity: packFloat32(state.volcanicActivity),
    arrayLength: state.stress.length
  };
}

function unpackHazards(state) {
  if (!state || !Number.isInteger(state.arrayLength)) {
    throw new Error("Saved hazard state is incomplete");
  }
  return {
    ...state,
    stress: unpackFloat32(state.stress, state.arrayLength),
    volcanicActivity: unpackFloat32(state.volcanicActivity, state.arrayLength)
  };
}

export function saveWorldSnapshot(snapshot) {
  const record = {
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    worldSeconds: snapshot.worldSeconds,
    tectonics: snapshot.tectonics,
    hazards: packHazards(snapshot.hazards)
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  return record.savedAt;
}

export function loadWorldSnapshot() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;

  const record = JSON.parse(raw);
  if (record.version !== SAVE_VERSION) {
    throw new Error("This world save uses an unsupported version");
  }

  return {
    savedAt: record.savedAt,
    worldSeconds: Number(record.worldSeconds) || 0,
    tectonics: record.tectonics,
    hazards: unpackHazards(record.hazards)
  };
}

export function clearWorldSnapshot() {
  localStorage.removeItem(STORAGE_KEY);
}
