// Dev-only authoring stage. The site consumes the resulting GLB in PlayCanvas.
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { CourseGeometry } from '../../src/game/CourseGeometry';
import { StationAtmosphere } from '../../src/game/StationAtmosphere';
import { OuterStation } from '../../src/game/OuterStation';
import { ClimbDock } from '../../src/game/ClimbDock';
import { StationDispatch } from '../../src/game/StationDispatch';
import { bake } from './playcanvas-export.mjs';

function Ready() {
  // Run after the source builders have populated the per-instance matrices.
  useFrame(({ scene }) => {
    window.bakeStation = () => bake(scene);
  });
  return null;
}

createRoot(document.getElementById('station-source')).render(
  <Canvas dpr={1} frameloop="demand">
    <Suspense fallback={null}>
      <StationAtmosphere theme="dark" isMobile={false} isDeterministicReview />
      <CourseGeometry theme="dark" />
      <OuterStation isDeterministicReview />
      <Physics paused>
        <ClimbDock />
        <group name="Dispatch source">
          <StationDispatch deterministic />
        </group>
      </Physics>
      <Ready />
    </Suspense>
  </Canvas>,
);
