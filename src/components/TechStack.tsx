import * as THREE from "three";
import { useCallback, useRef, useMemo, useState, useEffect, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { suspend } from "suspend-react";
import { EffectComposer, N8AO } from "@react-three/postprocessing";
import { loadEnvMap } from "./utils/envMap";
import { setSceneBusy, useGpuTier } from "./utils/gpuTier";
import {
  BallCollider,
  Physics,
  RigidBody,
  CylinderCollider,
  RapierRigidBody,
} from "@react-three/rapier";

const bitmapLoader = new THREE.ImageBitmapLoader();
const imageUrls = [
  "/images/react2.webp",
  "/images/next2.webp",
  "/images/node2.webp",
  "/images/express.webp",
  "/images/mongo.webp",
  "/images/mysql.webp",
  "/images/typescript.webp",
  "/images/javascript.webp",
];
// Decoded off the main thread: TextureLoader decodes all eight during the first
// upload, in the middle of a scroll. WebGL ignores flipY for bitmaps, so the
// texture transform turns them the right way up instead
const textures = imageUrls.map((url) => {
  const texture = new THREE.Texture();
  texture.flipY = false;
  texture.repeat.y = -1;
  texture.offset.y = 1;
  bitmapLoader.load(url, (image) => {
    texture.image = image;
    texture.needsUpdate = true;
  });
  return texture;
});

// High tier keeps the original 28x28 spheres; low tier uses coarser ones
// (the balls are small on screen and textured)
const sphereGeometries = {
  high: new THREE.SphereGeometry(1, 28, 28),
  low: new THREE.SphereGeometry(1, 12, 12),
};

const spheres = [...Array(30)].map(() => ({
  scale: [0.7, 1, 0.8, 1, 1][Math.floor(Math.random() * 5)],
  materialIndex: Math.floor(Math.random() * imageUrls.length),
}));

type SphereProps = {
  vec?: THREE.Vector3;
  scale: number;
  r?: typeof THREE.MathUtils.randFloatSpread;
  material: THREE.MeshStandardMaterial;
  geometry: THREE.SphereGeometry;
  isActive: boolean;
  shadows: boolean;
};

function SphereGeo({
  vec = new THREE.Vector3(),
  scale,
  r = THREE.MathUtils.randFloatSpread,
  material,
  geometry,
  isActive,
  shadows,
}: SphereProps) {
  const api = useRef<RapierRigidBody | null>(null);

  const tempVec = useMemo(() => new THREE.Vector3(), []);
  useFrame((_state, delta) => {
    if (!isActive || !api.current) return;
    delta = Math.min(0.1, delta);
    const impulse = vec
      .copy(api.current.translation())
      .normalize()
      .multiply(
        tempVec.set(
          -50 * delta * scale,
          -150 * delta * scale,
          -50 * delta * scale,
        ),
      );

    api.current?.applyImpulse(impulse, true);
  });

  return (
    <RigidBody
      linearDamping={0.75}
      angularDamping={0.15}
      friction={0.2}
      position={[r(20), r(20) - 25, r(20) - 10]}
      ref={api}
      colliders={false}
    >
      <BallCollider args={[scale]} />
      <CylinderCollider
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 1.2 * scale]}
        args={[0.15 * scale, 0.275 * scale]}
      />
      <mesh
        castShadow={shadows}
        receiveShadow={shadows}
        scale={scale}
        geometry={geometry}
        material={material}
        rotation={[0.3, 1, 1]}
      />
    </RigidBody>
  );
}

type PointerProps = {
  vec?: THREE.Vector3;
  isActive: boolean;
};

function Pointer({ vec = new THREE.Vector3(), isActive }: PointerProps) {
  const ref = useRef<RapierRigidBody>(null);
  const tempVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ pointer, viewport }) => {
    if (!isActive) return;
    const targetVec = vec.lerp(
      tempVec.set(
        (pointer.x * viewport.width) / 2,
        (pointer.y * viewport.height) / 2,
        0,
      ),
      0.2,
    );
    ref.current?.setNextKinematicTranslation(targetVec);
  });

  return (
    <RigidBody
      position={[100, 100, 100]}
      type="kinematicPosition"
      colliders={false}
      ref={ref}
    >
      <BallCollider args={[2]} />
    </RigidBody>
  );
}

// A priority > 0 useFrame takes over rendering from R3F; doing nothing in it
// keeps physics stepping while skipping the draw
function SkipRender() {
  useFrame(() => {}, 1);
  return null;
}

type Quad = { material: THREE.Material };
type AOPass = { effectShaderQuad: Quad; poissonBlurQuad: Quad; effectCompositerQuad: Quad };

// Compiles all shaders of the section in the background. A first draw without this
// waits for the graphics driver on the main thread, and scrolling stood still for it.
// Must come after the environment map and the composer: with those the shaders are
// different ones
function CompileFirst({ aoPass, onDone }: { aoPass: RefObject<AOPass>; onDone: () => void }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    let live = true;
    // In a task of its own: mounting the section just took a while, and compiling
    // starts with uploading the environment map
    const timer = setTimeout(() => {
      const ao = aoPass.current;
      // Drawing into the composer's buffers takes other shaders than the screen does
      const target = ao && new THREE.WebGLRenderTarget(1, 1);
      gl.setRenderTarget(target);
      const work = [gl.compileAsync(scene, camera)];
      if (ao) {
        const quads = [ao.effectShaderQuad, ao.poissonBlurQuad, ao.effectCompositerQuad];
        const meshes = quads.map((quad) => new THREE.Mesh(new THREE.BufferGeometry(), quad.material));
        work.push(gl.compileAsync(new THREE.Scene().add(...meshes), camera));
      }
      gl.setRenderTarget(null);
      target?.dispose();
      Promise.all(work).then(() => live && onDone());
    }, 50);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [gl, scene, camera, aoPass, onDone]);
  return null;
}

// Priority 0, so rendering is left alone; the state change lands after this frame
function FirstFrame({ onDone }: { onDone: () => void }) {
  useFrame(onDone);
  return null;
}

const isMobile = typeof window !== "undefined" && window.innerWidth <= 768;

const TechStack = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isActive, setIsActive] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  // Nothing is drawn before the shaders are compiled. Then one frame is, even off
  // screen: it uploads the textures while the section is still out of sight
  const [compiled, setCompiled] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const aoPass = useRef<AOPass>(null);
  const onCompiled = useCallback(() => setCompiled(true), []);
  const onDrawn = useCallback(() => setDrawn(true), []);
  const tier = useGpuTier();

  // Frames only count toward the weak-GPU watchdog while the balls are drawn
  useEffect(() => {
    setSceneBusy("techstack", isActive && onScreen);
    return () => setSceneBusy("techstack", false);
  }, [isActive, onScreen]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsActive(entry.isIntersecting);
      },
      // Resume a viewport early so the balls have gathered before the section is visible
      { rootMargin: "100% 0px" },
    );
    // Drawing (and N8AO) only while actually on screen: in the early zone the
    // canvas is off-screen, and rendering it there made Career scroll drop frames
    const screenObserver = new IntersectionObserver(([entry]) => {
      setOnScreen(entry.isIntersecting);
    });
    observer.observe(el);
    screenObserver.observe(el);
    return () => {
      observer.disconnect();
      screenObserver.disconnect();
    };
  }, []);
  // High tier: the original glossy clearcoat look. Low tier: plain standard material
  const materials = useMemo(() => {
    const base = { emissive: "#ffffff", emissiveIntensity: 0.3, metalness: 0.5, roughness: 1 };
    return {
      high: textures.map(
        (texture) =>
          new THREE.MeshPhysicalMaterial({ ...base, map: texture, emissiveMap: texture, clearcoat: 0.1 }),
      ),
      low: textures.map(
        (texture) => new THREE.MeshStandardMaterial({ ...base, map: texture, emissiveMap: texture }),
      ),
    };
  }, []);
  const highTier = tier === "high";
  const postProcessing = !isMobile && highTier;

  return (
    <div className="techstack" ref={containerRef}>
      <h2> My Techstack</h2>

      <Canvas
        shadows={highTier}
        frameloop={!compiled ? "never" : isActive || !drawn ? "always" : "demand"}
        dpr={tier === "low" ? 1 : [1, 2]}
        gl={{ alpha: true, stencil: false, depth: false, antialias: false }}
        camera={{ position: [0, 0, 20], fov: 32.5, near: 1, far: 100 }}
        onCreated={(state) => (state.gl.toneMappingExposure = 1.5)}
        className="tech-canvas"
        aria-hidden="true"
      >
        <ambientLight intensity={1} />
        <spotLight
          position={[20, 20, 25]}
          penumbra={1}
          angle={0.2}
          color="white"
          castShadow={highTier}
          shadow-mapSize={[512, 512]}
        />
        <directionalLight position={[0, 5, -4]} intensity={2} />
        <Physics gravity={[0, 0, 0]} paused={!isActive}>
          <Pointer isActive={isActive} />
          {spheres.map((props, i) => (
            <SphereGeo
              key={i}
              {...props}
              material={materials[tier][props.materialIndex]}
              geometry={sphereGeometries[tier]}
              isActive={isActive}
              shadows={highTier}
            />
          ))}
        </Physics>
        <SharedEnvironment />
        {compiled && !drawn && <FirstFrame onDone={onDrawn} />}
        {isActive && !onScreen && drawn && <SkipRender />}
        {/* N8AO is several full-screen passes: the main GPU cost on weak GPUs */}
        {postProcessing && (
          <EffectComposer enableNormalPass={false} enabled={onScreen || !drawn}>
            <N8AO ref={aoPass} color="#0f002c" aoRadius={2} intensity={1.15} />
          </EffectComposer>
        )}
        <CompileFirst aoPass={aoPass} onDone={onCompiled} />
      </Canvas>
    </div>
  );
};

// Same HDR texture as the character scene (suspends like <Environment files>,
// so the balls are compiled with the env map)
function SharedEnvironment() {
  const map = suspend(() => loadEnvMap(), ["char-env"]);
  if (!map) return null;
  return <Environment map={map} environmentIntensity={0.5} environmentRotation={[0, 4, 2]} />;
}

export default TechStack;
