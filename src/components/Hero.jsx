import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Environment,
  Html,
  Lightformer,
  OrbitControls,
} from "@react-three/drei";
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Pokedex from "./Pokedex";
import PokemonFigure from "./PokemonFigure";
import { MAX_ID, usePokemon, usePokemonNames } from "../hooks/usePokemon";
import { BUTTONS, loadImage, typeColor } from "../lib/pokedexData";
import {
  drawInfo,
  drawMain,
  drawReadout,
  drawTypes,
} from "../lib/drawScreens";
import "../index.css";

// Model units -> world units. The raw model is about 19 units wide.
const MODEL_SCALE = 0.25;
// Area to keep in frame (model units): the Pokedex plus the 3D Pokemon above it
const FRAME = { minX: -9.4, maxX: 9.6, minY: -7, maxY: 16 };
const CENTER = [
  ((FRAME.minX + FRAME.maxX) / 2) * MODEL_SCALE,
  ((FRAME.minY + FRAME.maxY) / 2) * MODEL_SCALE,
];

// Moves the camera back far enough to fit everything, on any screen size
function FitCamera({ controls }) {
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    const w = (FRAME.maxX - FRAME.minX) * MODEL_SCALE;
    const h = (FRAME.maxY - FRAME.minY) * MODEL_SCALE;
    const aspect = size.width / size.height;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const isPhone = size.width < 640;
    const margin = isPhone ? 1.04 : 1.06;
    // leave room for the search bar (top) and toolbar (bottom)
    const reserved = isPhone ? 220 : 190;
    const usable = Math.max(0.5, (size.height - reserved) / size.height);
    const dist =
      Math.max(h / 2 / (tan * usable), w / 2 / (tan * aspect)) * margin;
    camera.position.set(0, 0, dist);
    camera.near = 0.1;
    camera.far = dist * 10;
    camera.updateProjectionMatrix();
    if (controls.current) {
      controls.current.minDistance = dist * 0.45;
      controls.current.maxDistance = dist * 1.5;
      controls.current.target.set(0, 0, 0);
      controls.current.update();
    }
  }, [camera, size, controls]);
  return null;
}

// Slow idle sway so it feels alive (stops while you drag)
function Sway({ children, paused }) {
  const ref = useRef();
  useFrame((state, dt) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    const k = Math.min(1, dt * 2);
    const tx = paused.current ? 0 : Math.sin(t * 0.5) * 0.05;
    const ty = paused.current ? 0 : Math.sin(t * 0.35) * 0.12;
    ref.current.rotation.x += (tx - ref.current.rotation.x) * k;
    ref.current.rotation.y += (ty - ref.current.rotation.y) * k;
  });
  return <group ref={ref}>{children}</group>;
}

const ACTION_KEYS = {
  ArrowLeft: "dpadLeft",
  ArrowRight: "dpadRight",
  ArrowUp: "dpadUp",
  ArrowDown: "dpadDown",
  s: "yellow",
  c: "blue",
  r: "red",
  v: "lens",
  "[": "entryPrev",
  "]": "entryNext",
  "/": "search",
};

const initialQuery = () => {
  const h = decodeURIComponent(window.location.hash.slice(1));
  return h || "pikachu";
};

const Hero = () => {
  const [query, setQuery] = useState(initialQuery);
  const { pokemon, status } = usePokemon(query);
  const names = usePokemonNames();

  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(0); // main screen page: 0 sprite, 1 stats
  const [entryIndex, setEntryIndex] = useState(0);
  const [shiny, setShiny] = useState(false);
  const [mode, setMode] = useState("voxel"); // voxel | hologram
  const [spriteImg, setSpriteImg] = useState(null);
  const [fontReady, setFontReady] = useState(false);
  const [flashKey, setFlashKey] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  const inputRef = useRef();
  const controls = useRef();
  const dragging = useRef(false);
  const audioRef = useRef(null);

  // pixel font for the LCD screens
  useEffect(() => {
    document.fonts
      .load('24px "Pokemon Classic"')
      .finally(() => setFontReady(true));
  }, []);

  // new Pokemon -> back to first entry, update the URL so it can be shared
  useEffect(() => {
    if (!pokemon) return;
    setEntryIndex(0);
    window.history.replaceState(null, "", `#${pokemon.name}`);
  }, [pokemon]);

  const spriteUrl = pokemon
    ? shiny
      ? pokemon.spriteShiny || pokemon.sprite
      : pokemon.sprite
    : null;
  useEffect(() => {
    let alive = true;
    loadImage(spriteUrl).then((img) => alive && setSpriteImg(img));
    return () => {
      alive = false;
    };
  }, [spriteUrl]);

  const goTo = useCallback((idOrName) => setQuery(String(idOrName)), []);

  const press = useCallback(
    (name) => {
      setFlashKey({ name, t: Date.now() });
      const current = pokemon?.speciesId ?? 25;
      switch (name) {
        case "dpadLeft":
          goTo(current <= 1 ? MAX_ID : current - 1);
          break;
        case "dpadRight":
          goTo(current >= MAX_ID ? 1 : current + 1);
          break;
        case "dpadUp":
        case "dpadDown":
          setPage((p) => (p + 1) % 2);
          break;
        case "yellow":
          setShiny((s) => !s);
          break;
        case "blue":
          if (pokemon?.cry) {
            audioRef.current?.pause();
            audioRef.current = new Audio(pokemon.cry);
            audioRef.current.volume = 0.35;
            audioRef.current.play().catch(() => {});
          }
          break;
        case "red":
          goTo(Math.floor(Math.random() * MAX_ID) + 1);
          break;
        case "lens":
          setMode((m) => (m === "voxel" ? "hologram" : "voxel"));
          break;
        case "entryPrev":
          setEntryIndex((i) => i - 1);
          break;
        case "entryNext":
          setEntryIndex((i) => i + 1);
          break;
        case "search":
          inputRef.current?.focus();
          break;
        default:
      }
    },
    [pokemon, goTo]
  );

  // keyboard shortcuts (ignored while typing in the search box)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === "INPUT") {
        if (e.key === "Escape") e.target.blur();
        return;
      }
      const action = ACTION_KEYS[e.key] || ACTION_KEYS[e.key.toLowerCase()];
      if (action) {
        e.preventDefault();
        press(action);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchInput.trim().toLowerCase();
    if (q) {
      setQuery(q.replace(/^#/, "").replace(/^0+(?=\d)/, ""));
      setSearchInput("");
      inputRef.current?.blur();
    }
  };

  const color = typeColor(pokemon?.types?.[0]);

  const screens = {
    main: {
      draw: (ctx, w, h) =>
        drawMain(ctx, w, h, { pokemon, sprite: spriteImg, status, page, shiny }),
      deps: [pokemon, spriteImg, status, page, shiny, fontReady],
    },
    info: {
      draw: (ctx, w, h) => drawInfo(ctx, w, h, { pokemon, entryIndex }),
      deps: [pokemon, entryIndex, fontReady],
    },
    types: {
      draw: (ctx, w, h) => drawTypes(ctx, w, h, { pokemon }),
      deps: [pokemon, fontReady],
    },
    height: {
      draw: (ctx, w, h) =>
        drawReadout(ctx, w, h, {
          label: "HEIGHT",
          value: pokemon ? `${pokemon.height.toFixed(1)} m` : "--",
        }),
      deps: [pokemon, fontReady],
    },
    weight: {
      draw: (ctx, w, h) =>
        drawReadout(ctx, w, h, {
          label: "WEIGHT",
          value: pokemon ? `${pokemon.weight.toFixed(1)} kg` : "--",
        }),
      deps: [pokemon, fontReady],
    },
  };

  const toolbar = [
    ["dpadLeft", "◀", "Previous"],
    ["dpadRight", "▶", "Next"],
    ["dpadUp", "▤", "Stats"],
    ["yellow", "★", "Shiny"],
    ["blue", "♪", "Cry"],
    ["red", "⟳", "Random"],
    ["lens", "3D", "View"],
  ];

  return (
    <section className="relative w-screen h-screen overflow-hidden hero-section select-none">
      <Canvas
        className="w-full h-full"
        dpr={[1, 2]}
        camera={{ fov: 35, position: [0, 0, 12] }}
        gl={{ antialias: true }}
      >
        <FitCamera controls={controls} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[4, 6, 8]} intensity={1.8} />
        <directionalLight position={[-6, 2, 4]} intensity={0.9} color={color} />
        <Environment resolution={256}>
          <Lightformer intensity={2} position={[0, 4, 6]} scale={[10, 3, 1]} />
          <Lightformer intensity={1} position={[-6, 0, 3]} scale={[3, 8, 1]} color={color} />
          <Lightformer intensity={1} position={[6, -2, 3]} scale={[3, 6, 1]} />
        </Environment>

        <Suspense
          fallback={
            <Html center>
              <div className="text-white text-sm whitespace-nowrap drop-shadow">
                Loading Pokédex...
              </div>
            </Html>
          }
        >
          <Sway paused={dragging}>
            <group position={[-CENTER[0], -CENTER[1], 0]} scale={MODEL_SCALE}>
              <Pokedex screens={screens} onPress={press} flashKey={flashKey} />
              <PokemonFigure
                pokemon={pokemon}
                shiny={shiny}
                mode={mode}
                color={color}
              />
            </group>
          </Sway>
        </Suspense>

        <OrbitControls
          ref={controls}
          makeDefault
          enablePan={false}
          enableDamping
          minAzimuthAngle={-0.7}
          maxAzimuthAngle={0.7}
          minPolarAngle={Math.PI / 2 - 0.55}
          maxPolarAngle={Math.PI / 2 + 0.45}
          onStart={() => (dragging.current = true)}
          onEnd={() => (dragging.current = false)}
        />
      </Canvas>

      {/* Title */}
      <h1 className="absolute top-4 left-4 text-white text-xs md:text-sm drop-shadow-[0_2px_0_rgba(0,0,0,0.6)] pointer-events-none">
        3D POKÉDEX
      </h1>

      {/* Search */}
      <form
        onSubmit={handleSearch}
        className="absolute top-12 md:top-6 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-white/85 backdrop-blur rounded-full pl-4 pr-1 py-1 shadow-lg w-[min(92vw,420px)]"
      >
        <input
          ref={inputRef}
          type="text"
          list="pokemon-names"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Name or number"
          aria-label="Search for a Pokemon"
          className="flex-1 min-w-0 bg-transparent outline-none text-xs py-2 placeholder:text-gray-500"
        />
        <datalist id="pokemon-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button
          type="submit"
          aria-label="Search"
          className="w-10 h-10 rounded-full bg-cover bg-center shrink-0 hover:scale-110 active:scale-95 transition-transform"
          style={{ backgroundImage: "url(/assets/pokeball_button.png)" }}
        />
      </form>
      {status === "error" && (
        <p className="absolute top-28 md:top-[5.5rem] left-1/2 -translate-x-1/2 z-10 bg-red-600 text-white text-xxs px-3 py-2 rounded-md shadow whitespace-nowrap">
          Couldn&apos;t find &quot;{query}&quot;
        </p>
      )}

      {/* Touch / mouse toolbar */}
      <div className="absolute bottom-10 md:bottom-6 left-1/2 -translate-x-1/2 z-10 flex gap-1 md:gap-1.5 bg-black/45 backdrop-blur rounded-2xl p-1 md:p-1.5">
        {toolbar.map(([name, icon, label]) => (
          <button
            key={name}
            onClick={() => press(name)}
            title={BUTTONS[name].label}
            className={`flex flex-col items-center justify-center w-10 h-10 md:w-12 md:h-12 rounded-xl text-white transition-colors ${
              (name === "yellow" && shiny) || (name === "lens" && mode === "hologram")
                ? "bg-yellow-500/80"
                : "bg-white/10 hover:bg-white/25"
            }`}
          >
            <span className="text-sm leading-none font-sans">{icon}</span>
            <span className="text-[0.32rem] md:text-[0.4rem] mt-1 leading-none">{label}</span>
          </button>
        ))}
        <button
          onClick={() => setShowHelp((s) => !s)}
          title="Controls"
          className="w-10 h-10 md:w-12 md:h-12 rounded-xl text-white bg-white/10 hover:bg-white/25 text-sm font-sans"
        >
          ?
        </button>
      </div>

      {showHelp && (
        <div className="absolute bottom-28 md:bottom-24 left-1/2 -translate-x-1/2 z-10 bg-black/80 text-white text-[0.5rem] leading-5 rounded-xl p-4 w-[min(92vw,420px)]">
          <p className="mb-2 text-xxs">The buttons on the Pokédex work. Click them!</p>
          <p>D-pad ◀ ▶ / arrow keys: browse Pokémon</p>
          <p>D-pad ▲ ▼: sprite or base stats</p>
          <p>Yellow button / S: shiny</p>
          <p>Blue button / C: play cry</p>
          <p>Red button / R: random</p>
          <p>Big blue lens / V: voxel or hologram</p>
          <p>‹ › on right panel / [ ]: Pokédex entries</p>
          <p>Drag to tilt, scroll or pinch to zoom</p>
        </div>
      )}

      {/* Credit (the 3D model is CC BY 4.0, which requires attribution) */}
      <a
        href="https://sketchfab.com/3d-models/pokedex-cf6b009e98d3488dab40795fe4d29b52"
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-2 right-3 text-white/70 hover:text-white text-[0.4rem] font-sans"
      >
        Pokédex model by Alexandre Orlans (CC BY 4.0) · Data: PokéAPI
      </a>
    </section>
  );
};

export default Hero;
