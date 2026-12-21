import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Edges,
  Environment,
  Lightformer,
  MeshTransmissionMaterial,
  RoundedBox,
} from "@react-three/drei";
import * as THREE from "three";
import { ArrowLeft, ArrowRight, Bookmark, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { keepTrace, useStore } from "@/lib/store";
import { hasTrace } from "@/lib/traces";
import type { IceQuote } from "@/lib/ice-quotes";
import { useReader } from "./ReaderContext";

type Palette = { sky: string; ice: string; edge: string; ink: string; light: string };
type Journey = { distance: number; target: number | null; inspected: boolean; active: number };
const SPACING = 16;
const cubeX = (i: number) => (i === 0 ? -2.8 : i % 2 === 0 ? -5.8 : 6.5);

function quoteTexture(quote: IceQuote, ink: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (!context) return new THREE.CanvasTexture(canvas);
  // Wrap and fit the complete quote, never truncate. Long texts also open at reading size.
  let fontSize = 66;
  let lines: string[] = [];
  const paragraphs = quote.text.split("\n");
  do {
    context.font = `500 ${fontSize}px "Playfair Display", Georgia, serif`;
    lines = [];
    for (const paragraph of paragraphs) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (context.measureText(next).width > 820 && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    if (lines.length * fontSize * 1.32 <= 690) break;
    fontSize -= 2;
  } while (fontSize > 8);
  context.fillStyle = ink;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const height = lines.length * fontSize * 1.32;
  lines.forEach((line, i) =>
    context.fillText(line, 512, 470 - height / 2 + i * fontSize * 1.32, 840),
  );
  if (quote.year !== null) {
    context.font = '400 30px "Roboto", sans-serif';
    context.fillText(String(quote.year), 512, Math.max(730, 500 + height / 2), 820);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Glacier({
  quote,
  index,
  palette,
  reduced,
  journey,
  onInspect,
}: {
  quote: IceQuote;
  index: number;
  palette: Palette;
  reduced: boolean;
  journey: RefObject<Journey>;
  onInspect: (index: number) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const inscription = useRef<THREE.Mesh>(null);
  const time = useRef(index * 1.7);
  const texture = useMemo(() => quoteTexture(quote, palette.ink), [quote, palette.ink]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame((_, rawDelta) => {
    const object = group.current;
    if (!object) return;
    if (!reduced) time.current += Math.min(rawDelta, 0.05);
    const t = time.current;
    object.position.set(
      cubeX(index) + Math.sin(t * 0.19) * 0.8,
      0.7 + Math.sin(t * 0.27) * 0.7,
      -index * SPACING + Math.sin(t * 0.21) * 0.4,
    );
    object.rotation.set(
      0.18 + Math.sin(t * 0.23) * 0.2,
      0.38 + t * 0.085 + Math.sin(t * 0.15) * 0.18,
      -0.08 + Math.sin(t * 0.19) * 0.12,
    );
    object.visible = Math.abs(-index * SPACING + journey.current.distance) < 67;
    // Reveal inscriptions on approach, avoiding distant text superimposed through the ice.
    if (inscription.current) inscription.current.visible = index === journey.current.active;
  });
  return (
    <group ref={group} position={[cubeX(index), 0.7, -index * SPACING]}>
      <RoundedBox
        args={[8.4, 8.4, 8.4]}
        radius={0.28}
        smoothness={4}
        onClick={(event) => {
          event.stopPropagation();
          onInspect(index);
        }}
      >
        <MeshTransmissionMaterial
          transmissionSampler
          samples={4}
          transmission={1}
          thickness={7.2}
          roughness={0.075}
          depthWrite={false}
          ior={1.31}
          chromaticAberration={0}
          anisotropicBlur={0.025}
          distortion={0.035}
          distortionScale={0.23}
          temporalDistortion={reduced ? 0 : 0.035}
          color={palette.ice}
          attenuationColor={palette.ice}
          attenuationDistance={40}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={1.2}
        />
      </RoundedBox>
      <mesh
        ref={inscription}
        position={[0, 0.15, 0.35]}
        renderOrder={10}
        onClick={(event) => {
          event.stopPropagation();
          onInspect(index);
        }}
      >
        <planeGeometry args={[6.7, 6.7]} />
        <meshBasicMaterial
          map={texture}
          transparent
          alphaTest={0.05}
          depthWrite
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Inner seams establish real depth rather than a flat glass panel. */}
      <mesh>
        <boxGeometry args={[7.9, 7.9, 7.9]} />
        <meshBasicMaterial visible={false} />
        <Edges color={palette.edge} transparent opacity={0.1} depthWrite={false} />
      </mesh>
    </group>
  );
}

function WhiteSpace({ palette }: { palette: Palette }) {
  return (
    <>
      <color attach="background" args={[palette.sky]} />
      <Environment resolution={128}>
        <Lightformer
          intensity={3}
          color={palette.light}
          position={[0, 12, 5]}
          scale={[30, 20, 1]}
        />
        <Lightformer
          intensity={0.65}
          color={palette.edge}
          position={[-18, 3, 0]}
          rotation-y={Math.PI / 2}
          scale={[25, 12, 1]}
        />
        <Lightformer
          intensity={4}
          color={palette.light}
          position={[16, 0, -12]}
          rotation-y={-Math.PI / 2}
          scale={[5, 25, 1]}
        />
        <Lightformer
          intensity={1}
          color={palette.light}
          position={[0, -10, 2]}
          rotation-x={Math.PI / 2}
          scale={[18, 18, 1]}
        />
      </Environment>
    </>
  );
}

function DriftCamera({
  journey,
  count,
  reduced,
  onActive,
}: {
  journey: RefObject<Journey>;
  count: number;
  reduced: boolean;
  onActive: (index: number) => void;
}) {
  const time = useRef(0);
  useFrame(({ camera, pointer, size }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const j = journey.current;
    if (!reduced) time.current += dt;
    if (j.target !== null) {
      j.distance = THREE.MathUtils.damp(j.distance, j.target, 2.2, dt);
      if (Math.abs(j.distance - j.target) < 0.05) j.target = null;
    } else if (!reduced && !j.inspected) {
      j.distance += 0.62 * dt;
      if (j.distance > (count - 1) * SPACING + 10) j.target = 0;
    }
    const nearest = Math.min(count - 1, Math.max(0, Math.round(j.distance / SPACING)));
    if (nearest !== j.active) {
      j.active = nearest;
      onActive(nearest);
    }
    const narrow = size.width < 600;
    const z = (narrow ? 24 : 16) - j.distance;
    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      cubeX(nearest) * 0.4 + pointer.x * 0.65,
      1.5,
      dt,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      0.3 + Math.sin(time.current * 0.2) * 0.3 + pointer.y * 0.35,
      1.5,
      dt,
    );
    camera.position.z = z;
    camera.lookAt(camera.position.x * 0.85, 0.8, z - 35);
  });
  return null;
}

export default function IceWorld({ quotes }: { quotes: IceQuote[] }) {
  const { reducedMotion } = useReader();
  const [palette, setPalette] = useState<Palette | null>(null);
  const [active, setActive] = useState(0);
  const [inspected, setInspected] = useState<number | null>(null);
  const journey = useRef<Journey>({ distance: 0, target: null, inspected: false, active: 0 });
  const root = useRef<HTMLDivElement>(null);
  const traces = useStore((state) => state.traces);
  const quote = quotes[inspected ?? active];
  const kept = quote ? hasTrace(traces, "citation", quote.id, quote.text) : false;
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const color = (name: string) => {
      if (!context) return "";
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = css.getPropertyValue(name).trim();
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
      return `rgb(${r}, ${g}, ${b})`;
    };
    setPalette({
      sky: color("--ice-sky"),
      ice: color("--ice-glass"),
      edge: color("--ice-edge"),
      ink: color("--ice-ink"),
      light: color("--ice-light"),
    });
  }, []);
  const move = (index: number) => {
    const next = (index + quotes.length) % quotes.length;
    journey.current.target = next * SPACING;
    setInspected(null);
    journey.current.inspected = false;
  };
  const inspect = (index: number) => {
    setInspected(index);
    journey.current.inspected = true;
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(
          "input, textarea, [contenteditable=true], .reader-sidebar, [data-slot=sheet-content]",
        )
      )
        return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        move(active + (event.key === "ArrowRight" ? 1 : -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, quotes.length]);
  if (!quotes.length)
    return (
      <p role="status" className="p-8 text-muted-foreground">
        Aucune citation renseignée dans Résonances.
      </p>
    );
  return (
    <div
      ref={root}
      className="ice-world"
      data-testid="ice-world"
      onWheel={(event) => {
        if (inspected === null)
          journey.current.target = Math.max(
            0,
            Math.min(
              (quotes.length - 1) * SPACING,
              journey.current.distance + event.deltaY * 0.012,
            ),
          );
      }}
    >
      {palette && (
        <Canvas
          dpr={[1, 1.35]}
          camera={{ position: [0, 0.3, 20], fov: 55, near: 0.1, far: 180 }}
          gl={{ antialias: true }}
          fallback={<p className="p-8">L’espace 3D n’est pas disponible sur cet appareil.</p>}
        >
          <ambientLight intensity={1} />
          <Suspense fallback={null}>
            <WhiteSpace palette={palette} />
            {quotes.map((item, i) => (
              <Glacier
                key={item.id}
                quote={item}
                index={i}
                palette={palette}
                reduced={reducedMotion}
                journey={journey}
                onInspect={inspect}
              />
            ))}
            <DriftCamera
              journey={journey}
              count={quotes.length}
              reduced={reducedMotion}
              onActive={setActive}
            />
          </Suspense>
        </Canvas>
      )}
      {quote && (
        <div className="ice-navigation">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Citation précédente"
            title="Citation précédente"
            onClick={() => move(active - 1)}
          >
            <ArrowLeft aria-hidden />
          </Button>
          <Button
            variant="ghost"
            className="ice-read-trigger"
            onClick={() => inspect(active)}
            aria-label="Lire la citation entière"
          >
            {quote.year ?? "Résonances"}
            <span className="text-xs text-muted-foreground">
              {active + 1} / {quotes.length}
            </span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Citation suivante"
            title="Citation suivante"
            onClick={() => move(active + 1)}
          >
            <ArrowRight aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={kept}
            aria-label={kept ? "Citation gardée" : "Garder cette citation"}
            title={kept ? "Citation gardée" : "Garder cette citation"}
            onClick={() =>
              keepTrace({
                kind: "citation",
                passageId: quote.id,
                text: quote.text,
                excerpt: `Résonances${quote.year === null ? "" : ` · ${quote.year}`}`,
              })
            }
          >
            {kept ? <Check aria-hidden /> : <Bookmark aria-hidden />}
          </Button>
        </div>
      )}
      {inspected !== null && quote && (
        <div className="ice-reading" role="region" aria-label="Citation entière">
          <Button
            variant="ghost"
            size="icon"
            className="ice-reading-close"
            aria-label="Revenir aux glaçons"
            title="Revenir aux glaçons"
            onClick={() => {
              setInspected(null);
              journey.current.inspected = false;
            }}
          >
            <X aria-hidden />
          </Button>
          <blockquote>
            <p>{quote.text}</p>
            {quote.year !== null && <footer>{quote.year}</footer>}
          </blockquote>
          <Button
            variant="ghost"
            disabled={kept}
            onClick={() =>
              keepTrace({
                kind: "citation",
                passageId: quote.id,
                text: quote.text,
                excerpt: `Résonances${quote.year === null ? "" : ` · ${quote.year}`}`,
              })
            }
          >
            {kept ? <Check aria-hidden /> : <Bookmark aria-hidden />}
            {kept ? "Gardée" : "Garder cette citation"}
          </Button>
        </div>
      )}
    </div>
  );
}
