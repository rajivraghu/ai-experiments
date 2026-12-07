# Ephesus — procedural three.js reconstruction

`index.html` is a self-contained three.js scene of the ruins of Ephesus (Selçuk, İzmir). Everything
(terrain, architecture, statues, vegetation, sky, clouds and every surface texture) is generated in code.
The page loads no images, models or textures. The only download is the three.js library from a CDN.

**Open it:** serve the folder (`python3 -m http.server`) and open `index.html` in a WebGL2 browser.

- **Explore:** drag to orbit, right-drag to pan, scroll to zoom; buttons jump to each monument.
- **Sun slider:** changes the time of day (sky, sun colour, image-based lighting and fog update together).
- **▶ Cinematic Tour:** plays the 42-second camera flight used for the promo film.
- URL options: `?q=low` (lighter: no ambient occlusion, fewer grass tufts), `?sun=20`, `?tour`.

Monuments: Library of Celsus (two orders, statues of the four virtues, inscriptions), Gate of Mazaeus &
Mithridates, Curetes Street with Temple of Hadrian, Trajan's Fountain, Hercules Gate, Octagon and
terrace houses, Marble Street, Tetragonos Agora, the Great Theatre, and the Arcadian Way with the
four-column monument, set in the valley between Panayır Dağı and Bülbül Dağı.

Rendering: physically based materials with procedural GLSL surfaces (veined, weathered marble with
lichen and rain streaks, rubble and brick masonry, granite, limestone theatre seating, soil, scrub,
bark and foliage), Preetham sky with image-based lighting, a 4K soft shadow map that follows the
camera, GTAO ambient occlusion, bloom, ACES tone mapping and a filmic grade.

`ephesus_promo.mp4` is the cinematic tour rendered offline frame by frame at 1080p/24 fps with a
procedurally synthesised ambient score.
