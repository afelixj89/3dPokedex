import { useEffect, useRef, useState } from "react";

const API = "https://pokeapi.co/api/v2";
export const MAX_ID = 1025;

// Cache so going back and forth doesn't refetch
const cache = new Map();

const prettyGame = (name = "") =>
  name
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

// Pull everything the screens need out of the two API responses
function shapeData(pokemon, species) {
  const seen = new Set();
  const entries = (species?.flavor_text_entries || [])
    .filter((e) => e.language.name === "en")
    .map((e) => ({
      text: e.flavor_text.replace(/[\n\f\r­]+/g, " ").replace(/\s+/g, " ").trim(),
      game: prettyGame(e.version?.name),
    }))
    .filter((e) => {
      const key = e.text.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  const genus =
    species?.genera?.find((g) => g.language.name === "en")?.genus || "";

  const art = pokemon.sprites?.other?.["official-artwork"] || {};

  return {
    id: pokemon.id,
    speciesId: species?.id ?? pokemon.id,
    name: pokemon.name,
    displayName:
      species?.names?.find((n) => n.language.name === "en")?.name ||
      pokemon.name,
    genus,
    types: pokemon.types.map((t) => t.type.name),
    height: pokemon.height / 10, // decimetres -> metres
    weight: pokemon.weight / 10, // hectograms -> kg
    stats: pokemon.stats.map((s) => ({ name: s.stat.name, value: s.base_stat })),
    entries: entries.length
      ? entries
      : [{ text: "No Pokedex entry available.", game: "" }],
    sprite: pokemon.sprites?.front_default || art.front_default,
    spriteShiny: pokemon.sprites?.front_shiny || art.front_shiny,
    artwork: art.front_default || pokemon.sprites?.front_default,
    artworkShiny: art.front_shiny || art.front_default,
    cry: pokemon.cries?.latest || pokemon.cries?.legacy || null,
  };
}

export async function fetchPokemon(query, signal) {
  const key = String(query).toLowerCase().trim().replace(/\s+/g, "-");
  if (cache.has(key)) return cache.get(key);

  const res = await fetch(`${API}/pokemon/${key}`, { signal });
  if (!res.ok) throw new Error("not-found");
  const pokemon = await res.json();

  let species = null;
  try {
    const sRes = await fetch(pokemon.species.url, { signal });
    if (sRes.ok) species = await sRes.json();
  } catch (e) {
    if (e.name === "AbortError") throw e;
  }

  const data = shapeData(pokemon, species);
  cache.set(key, data);
  cache.set(String(data.id), data);
  cache.set(data.name, data);
  return data;
}

// Loads a Pokemon whenever `query` changes. Keeps the last good one on error.
export function usePokemon(query) {
  const [pokemon, setPokemon] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const lastGood = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    fetchPokemon(query, controller.signal)
      .then((data) => {
        lastGood.current = data;
        setPokemon(data);
        setStatus("ready");
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        console.error("Error fetching the Pokemon data", err);
        setPokemon(lastGood.current);
        setStatus("error");
      });
    return () => controller.abort();
  }, [query]);

  return { pokemon, status };
}

// Name list for the search box suggestions
export function usePokemonNames() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    fetch(`${API}/pokemon-species?limit=${MAX_ID}`)
      .then((r) => r.json())
      .then((d) => setNames(d.results.map((r) => r.name)))
      .catch(() => {});
  }, []);
  return names;
}
