ORIGIN — World Engine / Phase 1

This is a fresh project foundation, separate from the previous v0.2 prototype.

Run:
1. Extract this folder to D:\ORIGIN-World-Engine (or another folder).
2. Open the folder in VS Code.
3. Open a terminal in that folder.
4. Run: python -m http.server 8000
5. Open: http://localhost:8000

Internet is required because Three.js is loaded from jsDelivr CDN.

Included in Phase 1:
- Separate world configuration, terrain, plate, hydrology, climate and rendering modules.
- Seeded procedural terrain generation on a spherical grid.
- Twelve initial plate seed regions.
- Approximate 71% ocean / 29% land calibration on the generated grid.
- First-pass downhill drainage receiver calculation.
- A basic latitude temperature baseline.
- Three-dimensional planet, cloud layer, lighting, rotation and zoom.

Important limitations:
- This is a foundation, not a complete Earth simulation.
- Plate seeds do not yet move, collide or produce time-dependent tectonics.
- Drainage is a first-pass grid calculation; rivers, erosion, lakes, groundwater and waterfalls are not yet simulated.
- Climate is only a latitude-based starting estimate; winds, seasons, humidity, precipitation and ocean circulation are not yet coupled.
- Ocean appearance is not yet a physical wave/current simulation.
- Surface close-up terrain streaming / level of detail is not implemented yet.
- The 71/29 ratio is approximate at the generated grid resolution.

Next build phases:
1. Improve terrain realism and add close-up surface terrain tiles / LOD.
2. Build rivers, lakes, flow accumulation, erosion and waterfalls.
3. Add solar energy, seasons, atmosphere, winds, clouds and precipitation.
4. Add ocean currents and wave model.
5. Add ecosystems and species.
6. Only then introduce Homo sapiens and autonomous social development.

Performance:
The default terrain grid is 512 x 256. If generation is slow on the target PC, lower it in src/main.js to 384 x 192.
