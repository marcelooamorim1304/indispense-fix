// ---------------------------------------------------------------------------
// Cena 3D da boas-vindas — 100% offline: geometria em código, luzes manuais,
// nada de HDRI/modelos/CDN. Carregada sob demanda (React.lazy) pela WelcomeScreen.
// ---------------------------------------------------------------------------
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';

// ------------------------------- parâmetros --------------------------------
const FLOORS = 11;          // andares-tipo (fora o térreo)
const FLOOR_H = 0.62;
const W = 3.6;              // largura
const D = 2.6;              // profundidade
const LOBBY_H = 0.9;
const COLS_FRONT = 4;       // janelas na fachada frontal/fundos
const COLS_SIDE = 3;        // janelas nas laterais
const BUILD_STAGGER = 0.17; // s entre andares
const FLOOR_ANIM = 0.55;    // s de animação de cada andar
const BUILD_END = 0.35 + FLOORS * BUILD_STAGGER + FLOOR_ANIM; // ≈ 2,8 s
const LIGHTS_END = BUILD_END + 1.6;

const WARM_BLOOM = new THREE.Color('#FDBA74').multiplyScalar(2.6);   // passa do limiar do Bloom
const ORANGE_BLOOM = new THREE.Color('#EA580C').multiplyScalar(2.2);
// modo leve (sem pós-processamento): cores "normais", senão as janelas estouram em branco
const WARM_FLAT = new THREE.Color('#FDBA74');
const ORANGE_FLAT = new THREE.Color('#F97316');
const DARK = new THREE.Color('#12161b');
let WARM = WARM_BLOOM;
let ORANGE = ORANGE_BLOOM;
const setGlowColors = (glow: boolean) => { WARM = glow ? WARM_BLOOM : WARM_FLAT; ORANGE = glow ? ORANGE_BLOOM : ORANGE_FLAT; };

/** elástico suave: 0→1 com uma leve oscilação no fim */
const elastic = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * Math.PI * 2.5));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Janela-alvo do "zoom" de saída: fachada frontal, 8º andar, 2ª coluna (sempre acesa)
const TARGET_FLOOR = 7;
const TARGET_COL = 1;
const floorY = (i: number) => LOBBY_H + i * FLOOR_H;
const frontColX = (c: number) => -W / 2 + (W / COLS_FRONT) * (c + 0.5);
export const TARGET_WINDOW = new THREE.Vector3(frontColX(TARGET_COL), floorY(TARGET_FLOOR) + FLOOR_H * 0.48, D / 2 + 0.02);

// ---------------------------------- céu ------------------------------------
const Sky: React.FC = () => {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color('#14171c') },     // grafite
          mid: { value: new THREE.Color('#2a2322') },
          horizon: { value: new THREE.Color('#7a2e0c') }, // laranja escuro
        },
        vertexShader: `varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; varying vec3 vPos;
          void main(){ float h = clamp(vPos.y, -0.2, 1.0);
            vec3 c = mix(horizon, mid, smoothstep(-0.05, 0.25, h));
            c = mix(c, top, smoothstep(0.25, 0.8, h));
            gl_FragColor = vec4(c, 1.0); }`,
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[90, 32, 16]} />
    </mesh>
  );
};

// --------------------------------- prédio ---------------------------------
type WindowSlot = { pos: [number, number, number]; rot: number; litAt: number };

/** gera as janelas de um andar (frente, fundos e laterais) com horário aleatório para acender */
const makeWindows = (floor: number, rnd: () => number): WindowSlot[] => {
  const slots: WindowSlot[] = [];
  const y = FLOOR_H * 0.48;
  const lit = (force = false) => (force || rnd() < 0.72 ? BUILD_END + 0.15 + rnd() * (LIGHTS_END - BUILD_END - 0.15) : Infinity);
  for (let c = 0; c < COLS_FRONT; c++) {
    slots.push({ pos: [frontColX(c), y, D / 2 + 0.01], rot: 0, litAt: lit(floor === TARGET_FLOOR && c === TARGET_COL) });
    slots.push({ pos: [frontColX(c), y, -D / 2 - 0.01], rot: Math.PI, litAt: lit() });
  }
  for (let c = 0; c < COLS_SIDE; c++) {
    const z = -D / 2 + (D / COLS_SIDE) * (c + 0.5);
    slots.push({ pos: [W / 2 + 0.01, y, z], rot: Math.PI / 2, litAt: lit() });
    slots.push({ pos: [-W / 2 - 0.01, y, z], rot: -Math.PI / 2, litAt: lit() });
  }
  return slots;
};

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const Floor: React.FC<{ index: number; clock: React.MutableRefObject<number>; reduced: boolean }> = ({ index, clock, reduced }) => {
  const group = useRef<THREE.Group>(null);
  const windowsRef = useRef<THREE.InstancedMesh>(null);
  const slots = useMemo(() => makeWindows(index, seeded(1000 + index * 97)), [index]);
  const litState = useRef<boolean[]>(slots.map(() => false));
  const start = 0.35 + index * BUILD_STAGGER;
  const targetY = floorY(index);

  // layout effect: as cores por instância existem antes do 1º quadro (o shader já compila com elas)
  useLayoutEffect(() => {
    const m = windowsRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    slots.forEach((s, i) => {
      o.position.set(...s.pos);
      o.rotation.set(0, s.rot, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, DARK);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [slots]);

  useFrame(() => {
    const t = clock.current;
    const g = group.current;
    if (g) {
      const p = reduced ? 1 : Math.min(1, Math.max(0, (t - start) / FLOOR_ANIM));
      const e = elastic(p);
      g.position.y = targetY - (1 - e) * 2.4;
      g.scale.setScalar(0.001 + 0.999 * Math.min(1, p * 3));
      g.visible = p > 0;
    }
    const m = windowsRef.current;
    if (!m) return;
    let changed = false;
    slots.forEach((s, i) => {
      const on = reduced ? s.litAt !== Infinity : t >= s.litAt;
      if (on !== litState.current[i]) {
        litState.current[i] = on;
        m.setColorAt(i, on ? (i % 7 === 0 ? ORANGE : WARM) : DARK);
        changed = true;
      }
    });
    if (changed && m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={group} position={[0, targetY, 0]}>
      {/* laje */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[W + 0.12, 0.05, D + 0.12]} />
        <meshStandardMaterial color="#cfc8bf" roughness={0.8} />
      </mesh>
      {/* volume do andar (vidro escuro) */}
      <mesh position={[0, FLOOR_H / 2, 0]}>
        <boxGeometry args={[W, FLOOR_H - 0.04, D]} />
        <meshStandardMaterial color="#2a3038" roughness={0.35} metalness={0.4} />
      </mesh>
      {/* pilares nas quinas */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[(sx * (W + 0.02)) / 2, FLOOR_H / 2, (sz * (D + 0.02)) / 2]}>
          <boxGeometry args={[0.1, FLOOR_H, 0.1]} />
          <meshStandardMaterial color="#d9d2c7" roughness={0.7} />
        </mesh>
      ))}
      {/* varanda na fachada com guarda-corpo de vidro */}
      <mesh position={[0, 0.04, D / 2 + 0.3]}>
        <boxGeometry args={[W * 0.86, 0.05, 0.6]} />
        <meshStandardMaterial color="#e7e1d8" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.2, D / 2 + 0.59]}>
        <boxGeometry args={[W * 0.86, 0.26, 0.02]} />
        <meshStandardMaterial color="#9fb4c4" transparent opacity={0.35} roughness={0.1} />
      </mesh>
      {/* janelas */}
      <instancedMesh ref={windowsRef} args={[undefined, undefined, slots.length]}>
        <planeGeometry args={[0.52, FLOOR_H * 0.62]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
};

const Lobby: React.FC<{ clock: React.MutableRefObject<number>; reduced: boolean }> = ({ clock, reduced }) => {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const p = reduced ? 1 : Math.min(1, Math.max(0, clock.current / 0.45));
    g.current.scale.set(1, Math.max(0.001, elastic(p)), 1);
  });
  return (
    <group ref={g}>
      {/* térreo recuado, envidraçado e aceso (portaria) */}
      <mesh position={[0, LOBBY_H / 2, -0.15]}>
        <boxGeometry args={[W - 0.3, LOBBY_H, D - 0.3]} />
        <meshStandardMaterial color="#3a2a1f" emissive="#FDBA74" emissiveIntensity={0.55} roughness={0.2} />
      </mesh>
      {/* marquise */}
      <mesh position={[0, LOBBY_H - 0.05, D / 2 + 0.25]}>
        <boxGeometry args={[1.8, 0.06, 0.9]} />
        <meshStandardMaterial color="#e7e1d8" roughness={0.6} />
      </mesh>
      {/* porta da portaria */}
      <mesh position={[0, 0.32, D / 2 - 0.14]}>
        <planeGeometry args={[0.8, 0.64]} />
        <meshBasicMaterial color={WARM} toneMapped={false} />
      </mesh>
      {/* pilotis */}
      {[-1, 1].map(sx => (
        <mesh key={sx} position={[(sx * W) / 2 - sx * 0.05, LOBBY_H / 2, D / 2 - 0.05]}>
          <boxGeometry args={[0.14, LOBBY_H, 0.14]} />
          <meshStandardMaterial color="#d9d2c7" />
        </mesh>
      ))}
    </group>
  );
};

const Roof: React.FC<{ clock: React.MutableRefObject<number>; reduced: boolean }> = ({ clock, reduced }) => {
  const g = useRef<THREE.Group>(null);
  const top = floorY(FLOORS);
  const start = 0.35 + FLOORS * BUILD_STAGGER;
  useFrame(() => {
    if (!g.current) return;
    const p = reduced ? 1 : Math.min(1, Math.max(0, (clock.current - start) / FLOOR_ANIM));
    g.current.position.y = top - (1 - elastic(p)) * 2;
    g.current.visible = p > 0;
  });
  return (
    <group ref={g} position={[0, top, 0]}>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[W + 0.16, 0.08, D + 0.16]} />
        <meshStandardMaterial color="#d9d2c7" />
      </mesh>
      {/* casa de máquinas + caixa d'água */}
      <mesh position={[-0.6, 0.35, -0.2]}>
        <boxGeometry args={[1.3, 0.6, 1.1]} />
        <meshStandardMaterial color="#cfc8bf" />
      </mesh>
      <mesh position={[0.75, 0.48, 0.1]}>
        <cylinderGeometry args={[0.42, 0.42, 0.7, 20]} />
        <meshStandardMaterial color="#e7e1d8" roughness={0.5} />
      </mesh>
      {/* luz de sinalização */}
      <mesh position={[-0.6, 0.72, -0.2]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshBasicMaterial color={ORANGE} toneMapped={false} />
      </mesh>
    </group>
  );
};

// --------------------------- vizinhança (fundo) -----------------------------
const Neighbors: React.FC = () => {
  const blocks = useMemo(() => {
    const r = seeded(42);
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + r() * 0.3;
      const dist = 28 + r() * 16; // sempre além da órbita da câmera (17–24)
      return { x: Math.cos(a) * dist, z: Math.sin(a) * dist, w: 2.5 + r() * 3.5, d: 2.5 + r() * 3.5, h: 3 + r() * 13 };
    });
  }, []);
  return (
    <group>
      {blocks.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial color="#1c2127" roughness={0.9} emissive="#3a1d0c" emissiveIntensity={0.25} />
        </mesh>
      ))}
    </group>
  );
};

// ------------------------- poeira de luz subindo ----------------------------
const Dust: React.FC<{ reduced: boolean }> = ({ reduced }) => {
  const COUNT = 90;
  const ref = useRef<THREE.Points>(null);
  const { positions, speeds } = useMemo(() => {
    const r = seeded(7);
    const p = new Float32Array(COUNT * 3);
    const s = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      p[i * 3] = (r() - 0.5) * 14;
      p[i * 3 + 1] = r() * 10;
      p[i * 3 + 2] = (r() - 0.5) * 14;
      s[i] = 0.15 + r() * 0.35;
    }
    return { positions: p, speeds: s };
  }, []);
  useFrame((_, dt) => {
    if (reduced || !ref.current) return;
    const arr = ref.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] += speeds[i] * Math.min(dt, 0.05);
      arr[i * 3] += Math.sin((arr[i * 3 + 1] + i) * 0.8) * 0.002;
      if (arr[i * 3 + 1] > 10) arr[i * 3 + 1] = 0;
    }
    ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.05} color={WARM} transparent opacity={0.75} depthWrite={false} toneMapped={false} sizeAttenuation />
    </points>
  );
};

// --------------------------- câmera / parallax ------------------------------
const CameraRig: React.FC<{ exiting: boolean; reduced: boolean; clock: React.MutableRefObject<number> }> = ({ exiting, reduced, clock }) => {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 4.3, 0));
  const exitStart = useRef<number | null>(null);
  const exitFrom = useRef(new THREE.Vector3());
  const exitLookFrom = useRef(new THREE.Vector3());

  useFrame((state, dt) => {
    // tempo real (limitado a 0,25 s por quadro): em máquinas lentas a montagem não "atrasa"
    clock.current += Math.min(dt, 0.25);
    const t = clock.current;

    if (exiting) {
      if (exitStart.current === null) {
        exitStart.current = t;
        exitFrom.current.copy(camera.position);
        exitLookFrom.current.copy(look.current);
      }
      // "zoom" para dentro da janela acesa
      const p = easeInOut(Math.min(1, (t - exitStart.current) / 1.0));
      const dest = TARGET_WINDOW.clone().add(new THREE.Vector3(0, 0, 0.25));
      camera.position.lerpVectors(exitFrom.current, dest, p);
      look.current.lerpVectors(exitLookFrom.current, TARGET_WINDOW, Math.min(1, p * 1.6));
      camera.lookAt(look.current);
      return;
    }

    // órbita lenta + leve parallax pelo mouse
    const portrait = size.width / size.height < 1;
    const angle = reduced ? 0.5 : 0.5 + t * 0.045;
    const baseR = portrait ? 24 : 17;
    const radius = baseR + (reduced ? 0 : Math.max(0, 2 - t * 0.5)); // leve aproximação inicial
    const px = reduced ? 0 : state.pointer.x * 0.9;
    const py = reduced ? 0 : state.pointer.y * 0.5;
    const target = new THREE.Vector3(Math.sin(angle) * radius + px, 4.6 + py, Math.cos(angle) * radius);
    camera.position.lerp(target, reduced ? 1 : 1 - Math.pow(0.001, Math.min(dt, 0.25)));
    // no desktop o prédio fica no terço direito (o texto ocupa a esquerda); no celular, centralizado
    const right = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    // no celular a câmera mira mais baixo: o prédio sobe no quadro e o texto fica embaixo
    const aim = new THREE.Vector3(0, portrait ? 1.6 : 4.4, 0).addScaledVector(right, portrait ? 0 : -3.2);
    look.current.lerp(aim, 0.12);
    camera.lookAt(look.current);
  });
  return null;
};

// ----------------------- saúde da renderização -----------------------------
/**
 * Avisa "pronto" depois de alguns quadros desenhados de verdade e "lento" se a média
 * ficar abaixo de ~8 fps (aí a boas-vindas troca para a arte em SVG).
 */
const FrameWatch: React.FC<{ onReady?: () => void; onSlow?: () => void }> = ({ onReady, onSlow }) => {
  const frames = useRef(0);
  const acc = useRef(0);
  const done = useRef(false);
  useFrame((_, dt) => {
    if (done.current) return;
    frames.current += 1;
    if (frames.current === 3) onReady?.();
    if (frames.current > 5) acc.current += dt;
    if (frames.current === 35) {
      done.current = true;
      if (acc.current / 30 > 0.125) onSlow?.();
    }
  });
  return null;
};

// --------------------------------- cena -------------------------------------
const Scene: React.FC<{ exiting: boolean; reduced: boolean; lowTier: boolean; onReady?: () => void; onSlow?: () => void }> = ({ exiting, reduced, lowTier, onReady, onSlow }) => {
  const clock = useRef(reduced ? 99 : 0);
  return (
    <>
      <Sky />
      <fog attach="fog" args={['#2b1f19', 22, 70]} />
      <hemisphereLight args={['#5a5f6a', '#24160e', 0.55]} />
      <ambientLight intensity={0.15} color="#ffd9b8" />
      {/* sol baixo de fim de tarde */}
      <directionalLight position={[-12, 6, 8]} intensity={1.6} color="#ff8a3d" />
      <directionalLight position={[10, 12, -6]} intensity={0.35} color="#8fa3c0" />
      <pointLight position={[0, 0.6, D / 2 + 1.2]} intensity={2.2} distance={6} color="#FDBA74" />

      <CameraRig exiting={exiting} reduced={reduced} clock={clock} />
      <FrameWatch onReady={onReady} onSlow={onSlow} />

      <group>
        <Lobby clock={clock} reduced={reduced} />
        {Array.from({ length: FLOORS }, (_, i) => <Floor key={i} index={i} clock={clock} reduced={reduced} />)}
        <Roof clock={clock} reduced={reduced} />
      </group>
      <Neighbors />
      <Dust reduced={reduced} />

      {/* chão: reflexo suave (placa boa) ou piso simples (modo leve) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[120, 120]} />
        {lowTier ? (
          <meshStandardMaterial color="#161312" roughness={0.55} metalness={0.35} />
        ) : (
          <MeshReflectorMaterial
            resolution={256}
            blur={[300, 80]}
            mixBlur={1}
            mixStrength={0.9}
            roughness={1}
            depthScale={0.8}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.2}
            color="#121212"
            metalness={0.5}
            mirror={0}
          />
        )}
      </mesh>

      {/* pós-processamento só em placa boa (em GPU fraca pode falhar e deixar a tela preta) */}
      {!lowTier && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={0.95} luminanceThreshold={0.85} luminanceSmoothing={0.2} radius={0.7} />
          <Noise opacity={0.045} blendFunction={BlendFunction.SOFT_LIGHT} premultiply />
          <Vignette offset={0.28} darkness={0.75} />
        </EffectComposer>
      )}
    </>
  );
};

const WelcomeScene: React.FC<{
  exiting: boolean;
  reduced: boolean;
  lowTier?: boolean;
  onReady?: () => void;
  onSlow?: () => void;
  onFail?: () => void;
}> = ({ exiting, reduced, lowTier = false, onReady, onSlow, onFail }) => {
  setGlowColors(!lowTier);
  return (
    <Canvas
      dpr={lowTier ? 1 : [1, 1.5]}
      shadows={false}
      gl={{ antialias: lowTier, powerPreference: 'high-performance', alpha: false, stencil: false, failIfMajorPerformanceCaveat: false }}
      camera={{ fov: 38, near: 0.05, far: 200, position: [9, 5, 17] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = lowTier ? 1.15 : 1.05;
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); onFail?.(); }, { once: true });
        try {
          const ctx = gl.getContext();
          const info = ctx.getExtension('WEBGL_debug_renderer_info');
          console.info('[Boas-vindas] WebGL:', info ? ctx.getParameter(info.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER), lowTier ? '(modo leve)' : '(modo completo)');
        } catch { /* ignora */ }
      }}
    >
      <Scene exiting={exiting} reduced={reduced} lowTier={lowTier} onReady={onReady} onSlow={onSlow} />
    </Canvas>
  );
};

export default WelcomeScene;
