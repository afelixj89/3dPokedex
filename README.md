# 3D Pokédex

A 3D take on my original [Pokédex](https://github.com/afelixj89) project. Search any Pokémon and it shows up on a 3D Pokédex you can tilt and zoom, with a 3D version of the Pokémon projected from the big blue lens.

Built with React, Vite, Tailwind, three.js, React Three Fiber and drei. Data comes from [PokéAPI](https://pokeapi.co/).

## Features

- **Live screens on the 3D model.** The screens are drawn onto the model itself, so they stay lined up at every screen size and angle.
  - Main screen: sprite, name and number, or base stats
  - Right screen: species and Pokédex entries from every game
  - Small screens: types, height (m) and weight (kg)
- **The buttons on the Pokédex work.**
  - D-pad ◀ ▶: previous / next Pokémon
  - D-pad ▲ ▼: switch between sprite and base stats
  - Yellow button: shiny on/off
  - Blue button: play the Pokémon's cry
  - Red button: random Pokémon
  - Big blue lens: switch the 3D view between a voxel figure and a hologram
  - ‹ › on the right panel: page through Pokédex entries
  - Yellow round button: jump to search
- **3D Pokémon.** The voxel view turns the pixel sprite into a 3D block figure (thicker in the middle so it has real volume). The hologram view uses the official artwork.
- **Type colors.** The lighting, beam and glow change with the Pokémon's main type (the color idea from the original Pokédex).
- Search by name or number, with autocomplete
- Keyboard shortcuts: arrow keys, `S` shiny, `C` cry, `R` random, `V` 3D view, `[` `]` entries, `/` search
- Toolbar for phones and tablets
- Shareable links: the URL updates to the current Pokémon (e.g. `/#charizard`)

## Run it

```bash
npm install
npm run dev
```

## Project layout

```
src/
  components/
    Hero.jsx           page layout, camera, lighting, search, controls
    Pokedex.jsx        the 3D model, its live screens and clickable buttons
    PokemonFigure.jsx  voxel / hologram Pokémon, light beam
  hooks/
    usePokemon.js      fetching + caching PokéAPI data
  lib/
    drawScreens.js     draws each LCD screen on a canvas
    pokedexData.js     screen/button positions on the model, type colors
public/assets/         pokedex.glb model, font, images
```

## Credits

- Pokédex 3D model by [Alexandre Orlans](https://sketchfab.com/3d-models/pokedex-cf6b009e98d3488dab40795fe4d29b52), licensed CC BY 4.0
- Pokémon data and sprites from [PokéAPI](https://pokeapi.co/)
- Pokémon and Pokémon character names are trademarks of Nintendo
