import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { loadImage } from "../lib/pokedexData";

// Where the 3D Pokemon floats, in the same raw model units as the Pokedex
const LENS = new THREE.Vector3(-7.5, 7.6, 1.0);
const BASE = new THREE.Vector3(-2.2, 9.4, 0.2);
const FIGURE_SIZE = 5.4;

// ---------- Voxel mode: turns the pixel sprite into a chunky 3D figure ----------
function buildVoxels(img) {
  if (!img) return null;
  // Big images (official artwork) get shrunk to sprite size first
  const maxSide = 96;
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const W = Math.round(img.width * s);
  const H = Math.round(img.height * s);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = s < 1;
  ctx.drawImage(img, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H).data;

  const solid = new Uint8Array(W * H);
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 128) {
        solid[y * W + x] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  if (maxX < 0) return null;

  // distance from the edge of the silhouette -> thicker in the middle
  const dist = new Int16Array(W * H).fill(0);
  const queue = [];
  for (let i = 0; i < W * H; i++) {
    if (!solid[i]) continue;
    const x = i % W, y = (i / W) | 0;
    const edge =
      x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
      !solid[i - 1] || !solid[i + 1] || !solid[i - W] || !solid[i + W];
    if (edge) {
      dist[i] = 1;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (solid[n] && !dist[n]) {
        dist[n] = dist[i] + 1;
        queue.push(n);
      }
    }
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const voxel = FIGURE_SIZE / Math.max(bw, bh);
  const cap = Math.max(2, Math.round(Math.max(bw, bh) * 0.14));
  const voxels = [];
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const i = y * W + x;
      if (!solid[i]) continue;
      const p = i * 4;
      voxels.push({
        x: (x - minX - bw / 2 + 0.5) * voxel,
        y: (maxY - y + 0.5) * voxel,
        depth: (1 + 1.6 * (Math.min(dist[i], cap) - 1)) * voxel,
        color: new THREE.Color().setRGB(
          data[p] / 255,
          data[p + 1] / 255,
          data[p + 2] / 255,
          THREE.SRGBColorSpace
        ),
      });
    }
  return { voxels, voxel, height: bh * voxel };
}

function VoxelFigure({ build }) {
  const mesh = useRef();
  const count = build.voxels.length;

  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    build.voxels.forEach((v, i) => {
      pos.set(v.x, v.y, 0);
      scl.set(build.voxel * 0.98, build.voxel * 0.98, v.depth);
      m.compose(pos, q, scl);
      mesh.current.setMatrixAt(i, m);
      mesh.current.setColorAt(i, v.color);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [build]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} castShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.55} metalness={0.05} />
    </instancedMesh>
  );
}

// ---------- Hologram mode: the official artwork as a flickering projection ----------
const holoVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const holoFragment = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 tint;
  uniform float time;
  uniform float reveal;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(map, vUv);
    float scan = 0.75 + 0.25 * sin(vUv.y * 420.0 - time * 6.0);
    float band = smoothstep(0.0, 0.04, abs(fract(vUv.y - time * 0.25) - 0.5));
    float flicker = 0.9 + 0.1 * sin(time * 37.0) * sin(time * 13.0);
    float cut = step(vUv.y, reveal);
    vec3 col = mix(tex.rgb, tint, 0.35) * 1.25;
    float a = tex.a * scan * (0.55 + 0.45 * band) * flicker * cut;
    gl_FragColor = vec4(col * a, a);
  }
`;

function HologramFigure({ texture, tint }) {
  const mat = useRef();
  const uniforms = useMemo(
    () => ({
      map: { value: texture },
      tint: { value: new THREE.Color(tint) },
      time: { value: 0 },
      reveal: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    uniforms.map.value = texture;
    uniforms.reveal.value = 0;
  }, [texture, uniforms]);
  useEffect(() => {
    uniforms.tint.value.set(tint);
  }, [tint, uniforms]);

  useFrame((_, dt) => {
    uniforms.time.value += dt;
    uniforms.reveal.value = Math.min(1.02, uniforms.reveal.value + dt * 1.6);
  });

  const aspect = texture.image ? texture.image.width / texture.image.height : 1;
  const h = FIGURE_SIZE * 1.15;
  return (
    <mesh position={[0, h / 2, 0]}>
      <planeGeometry args={[h * aspect, h]} />
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={holoVertex}
        fragmentShader={holoFragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

// ---------- Light beam from the big blue lens + glowing base ----------
const beamVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const beamFragment = /* glsl */ `
  uniform vec3 color;
  uniform float time;
  uniform float strength;
  varying vec2 vUv;
  void main() {
    float fade = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
    float streak = 0.7 + 0.3 * sin(vUv.x * 60.0 + time * 3.0);
    float a = 0.22 * fade * streak * strength;
    gl_FragColor = vec4(color * a, a);
  }
`;

function Beam({ color, strength }) {
  const { position, quaternion, length } = useMemo(() => {
    const dir = new THREE.Vector3().subVectors(BASE, LENS);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    const mid = new THREE.Vector3().addVectors(LENS, BASE).multiplyScalar(0.5);
    return { position: mid, quaternion: q, length: len };
  }, []);
  const uniforms = useMemo(
    () => ({ color: { value: new THREE.Color(color) }, time: { value: 0 }, strength: { value: 1 } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    uniforms.color.value.set(color);
  }, [color, uniforms]);
  useFrame((_, dt) => {
    uniforms.time.value += dt;
    uniforms.strength.value += (strength - uniforms.strength.value) * Math.min(1, dt * 6);
  });
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[2.4, 0.55, length, 40, 1, true]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={beamVertex}
        fragmentShader={beamFragment}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function BasePad({ color }) {
  const ring = useRef();
  useFrame((state) => {
    if (ring.current) ring.current.rotation.z = state.clock.elapsedTime * 0.6;
  });
  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={ring}>
        <ringGeometry args={[2.3, 2.55, 48, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh>
        <circleGeometry args={[2.25, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// ---------- Put it together ----------
export default function PokemonFigure({ pokemon, shiny, mode, color }) {
  const group = useRef();
  const spin = useRef(0);
  const appear = useRef(0);
  const [build, setBuild] = useState(null);
  const [texture, setTexture] = useState(null);

  const spriteUrl = pokemon ? (shiny ? pokemon.spriteShiny : pokemon.sprite) : null;
  const artUrl = pokemon ? (shiny ? pokemon.artworkShiny : pokemon.artwork) : null;

  useEffect(() => {
    let alive = true;
    loadImage(spriteUrl).then(async (img) => {
      const source = img || (await loadImage(artUrl));
      if (!alive) return;
      setBuild(buildVoxels(source));
      appear.current = 0;
    });
    return () => {
      alive = false;
    };
  }, [spriteUrl, artUrl]);

  useEffect(() => {
    let alive = true;
    loadImage(artUrl).then((img) => {
      if (!alive || !img) return;
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      setTexture((old) => {
        old?.dispose();
        return t;
      });
      appear.current = 0;
    });
    return () => {
      alive = false;
    };
  }, [artUrl]);

  useFrame((state, dt) => {
    if (!group.current) return;
    appear.current = Math.min(1, appear.current + dt * 2.2);
    const a = appear.current;
    const pop = a < 1 ? 1 - Math.pow(1 - a, 3) * Math.cos(a * 6) : 1;
    group.current.scale.setScalar(Math.max(0.001, pop));
    if (mode === "voxel") {
      spin.current += dt * 0.5;
      group.current.rotation.y = spin.current;
    } else {
      group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.35;
    }
    group.current.position.y = 0.6 + Math.sin(state.clock.elapsedTime * 1.4) * 0.18;
  });

  return (
    <group>
      <Beam color={color} strength={1} />
      <group position={BASE}>
        <BasePad color={color} />
        <pointLight position={[0, 3, 4]} intensity={6} distance={14} color={color} />
        <group ref={group}>
          {mode === "voxel" && build && <VoxelFigure build={build} />}
          {mode === "hologram" && texture && <HologramFigure texture={texture} tint={color} />}
        </group>
      </group>
    </group>
  );
}
