import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useCursor, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { BUTTONS, SCREENS } from "../lib/pokedexData";

const MODEL_URL = "/assets/pokedex.glb";

const PARTS = [
  ["group2polySurface92_Udim0001_0", "Udim0001"],
  ["polySurface44_Udim0002_0", "Udim0002"],
  ["pSphere12_Udim0003_0", "Udim0003"],
  ["group2polySurface82_Udim0004_0", "Udim0004"],
  ["polySurface85_Udim0005_0", "Udim0005"],
];

// A live LCD: a flat plane on top of the model's screen, painted with a canvas
function Screen({ spec, draw, deps }) {
  const [w, h] = spec.px;
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }, [w, h]);

  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [canvas]);

  useEffect(() => {
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    draw(ctx, w, h);
    ctx.restore();
    texture.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={spec.center} renderOrder={1}>
      <planeGeometry args={spec.size} />
      <meshBasicMaterial
        map={texture}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={-4}
      />
    </mesh>
  );
}

// An invisible hotspot over one of the model's real buttons
function HotSpot({ name, spec, onPress, flashKey }) {
  const mat = useRef();
  const [hovered, setHovered] = useState(false);
  const flash = useRef(0);
  useCursor(hovered);

  useEffect(() => {
    if (flashKey?.name === name) flash.current = 1;
  }, [flashKey, name]);

  useFrame((_, dt) => {
    flash.current = Math.max(0, flash.current - dt * 3);
    if (mat.current) {
      mat.current.opacity = (hovered ? 0.22 : 0) + flash.current * 0.55;
    }
  });

  return (
    <mesh
      position={spec.pos}
      renderOrder={2}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onPress(name);
      }}
    >
      {spec.circle ? (
        <circleGeometry args={[spec.circle, 32]} />
      ) : (
        <planeGeometry args={spec.box} />
      )}
      <meshBasicMaterial
        ref={mat}
        color="#ffffff"
        transparent
        opacity={0}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

const Pokedex = ({ screens, onPress, flashKey, ...props }) => {
  const { nodes, materials } = useGLTF(MODEL_URL);

  return (
    <group {...props} dispose={null}>
      {PARTS.map(([node, mat]) => (
        <mesh
          key={node}
          castShadow
          receiveShadow
          geometry={nodes[node].geometry}
          material={materials[mat]}
        />
      ))}

      {Object.entries(screens).map(([key, s]) => (
        <Screen key={key} spec={SCREENS[key]} draw={s.draw} deps={s.deps} />
      ))}

      {Object.entries(BUTTONS).map(([name, spec]) => (
        <HotSpot
          key={name}
          name={name}
          spec={spec}
          onPress={onPress}
          flashKey={flashKey}
        />
      ))}
    </group>
  );
};

useGLTF.preload(MODEL_URL);

export default Pokedex;
