import React, { useMemo, useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Physics } from '@react-three/rapier';
import { livePlayerTransform } from './playerTransform';
import { Canvas, useFrame } from '@react-three/fiber';
import { OuterStation } from './OuterStation';
import { StationGuidance } from './StationGuidance';
import { StationAtmosphere } from './StationAtmosphere';
import { GameMode } from '../types/game';
import { CourseGeometry } from './CourseGeometry';
import { CameraRig } from './CameraRig';
import { SceneMarkers } from './SceneMarkers';
import { getQualityPreset, isDeterministicReviewMode } from './quality';
import { CAMERA_PRESETS } from './courseConfig';

export interface SceneProps {
  mode?: GameMode;
  firstPerson?: boolean;
  physicsPaused?: boolean;
  theme?: 'dark' | 'light';
  isMobile?: boolean;
  isDeterministicReview?: boolean;
  forceDeterministic?: boolean;
  recenterSignal?: number;
  showMarkers?: boolean;
  onSelectCheckpoint?: (sectionId: string) => void;
  playerPosition?: [number, number, number];
  isVisible?: boolean;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

const Lighting: React.FC<{
  theme: 'dark' | 'light';
  shadowResolution: number;
  shadowBias: number;
  shadowNormalBias: number;
  enableShadows: boolean;
}> = ({ theme, shadowResolution, shadowBias, shadowNormalBias, enableShadows }) => {
  // Target dummy object for directional key light
  const lightTarget = useMemo(() => {
    const target = new THREE.Object3D();
    target.position.set(1.5, 1.5, 0);
    return target;
  }, []);

  const sunOffset = useMemo(() => new THREE.Vector3(-12, 10, -7), []);
  const shadowAxes = useMemo(() => {
    const normal = sunOffset.clone().normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(normal).normalize();
    return {right, up: normal.cross(right)};
  }, [sunOffset]);
  const key = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    const light = key.current;
    if (!light) return;
    const anchor = lightTarget.position.copy(livePlayerTransform.position);
    // Move the shadow map in whole texels so stationary stair edges keep the
    // same shadow samples while the runner crosses the tracking volume.
    const {left, right, top, bottom} = light.shadow.camera;
    const dx = (right - left) / shadowResolution;
    const dy = (top - bottom) / shadowResolution;
    const x = anchor.dot(shadowAxes.right);
    const y = anchor.dot(shadowAxes.up);
    anchor.addScaledVector(shadowAxes.right, Math.round(x / dx) * dx - x);
    anchor.addScaledVector(shadowAxes.up, Math.round(y / dy) * dy - y);
    light.position.copy(anchor).add(sunOffset);
  });
  const isLight = theme === 'light';

  return (
    <>
      <primitive object={lightTarget} />

      {/* Directional Key Light: Strong directional energy preserving crisp concrete contact depth */}
      <directionalLight
        ref={key}
        position={[-12, 10, -7]}
        target={lightTarget}
        intensity={isLight ? 3.5 : 3.15}
        color={isLight ? '#fffbec' : '#e8ece9'}
        castShadow={enableShadows}
        shadow-mapSize-width={shadowResolution}
        shadow-mapSize-height={shadowResolution}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-camera-left={-15}
        shadow-camera-right={16}
        shadow-camera-top={13}
        shadow-camera-bottom={-11}
        shadow-bias={shadowBias}
        shadow-normalBias={shadowNormalBias}
        shadow-radius={2.5}
      />

      {/* Neutral fill preserves the shadow detail in the dark theme. */}
      <ambientLight
        color={isLight ? '#edf1ea' : '#c3d2ca'}
        intensity={isLight ? 0.10 : 0.06}
      />

      {/* Hemisphere Light: Atmospheric sky-to-ground graduation separating horizontal decks from vertical walls */}
      <hemisphereLight
        color={isLight ? '#dce6df' : '#bdcfc2'}
        groundColor={isLight ? '#a5aaa5' : '#46504b'}
        intensity={isLight ? 0.60 : 0.50}
      />

      {/* Opposite Rim Fill Light: Sharp silhouette delineation on reverse geometry */}
      <directionalLight
        position={[7, 7, 15]}
        intensity={isLight ? 0.23 : 0.18}
        color={isLight ? '#ecf1e5' : '#c6d3d0'}
      />

      {/* Practical lights at the airlock and launch stairs */}
      <pointLight
        position={[6.9, 5.2, 1.5]}
        color="#e3f6b7"
        intensity={isLight ? 0.8 : 1.2}
        distance={5.0}
        decay={2}
      />
      <pointLight
        position={[-4.8, 2.8, 3.3]}
        color="#e3f6b7"
        intensity={isLight ? 0.5 : 2.7}
        distance={3.5}
        decay={2}
      />
    </>
  );
};

export const Scene: React.FC<SceneProps> = ({
  mode = 'preview',
  firstPerson = false,
  physicsPaused = false,
  theme = 'dark',
  isMobile = false,
  isDeterministicReview: isDeterministicReviewProp = false,
  forceDeterministic = false,
  recenterSignal = 0,
  showMarkers = true,
  onSelectCheckpoint,
  playerPosition,
  isVisible: isVisibleProp,
  children,
  className = '',
  style,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const markersPortalRef = useRef<HTMLDivElement>(null);
  const [isIntersecting, setIsIntersecting] = useState(true);
  const [isDocVisible, setIsDocVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );

  // Combined effective review state
  const effectiveReview = Boolean(
    forceDeterministic || isDeterministicReviewProp || isDeterministicReviewMode()
  );

  // Document visibility tracking
  useEffect(() => {
    const handleVisChange = () => {
      setIsDocVisible(typeof document !== 'undefined' ? !document.hidden : true);
    };
    document.addEventListener('visibilitychange', handleVisChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisChange);
    };
  }, []);

  // Viewport intersection observer: suspend frameloop when container is scrolled offscreen
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const checkInView = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const inView = rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw;
      setIsIntersecting(inView);
    };

    checkInView();

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            setIsIntersecting(entry.isIntersecting);
          }
        },
        { threshold: 0 }
      );
      observer.observe(el);
    }

    window.addEventListener('scroll', checkInView, { passive: true });
    window.addEventListener('resize', checkInView, { passive: true });

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('scroll', checkInView);
      window.removeEventListener('resize', checkInView);
    };
  }, []);

  const isInternalVisible = isDocVisible && (mode === 'play-overlay' || isIntersecting);
  const isEffectiveVisible = isVisibleProp !== undefined ? isVisibleProp : isInternalVisible;

  const quality = useMemo(
    () => getQualityPreset(isMobile, effectiveReview),
    [isMobile, effectiveReview]
  );

  const initialCam = isMobile ? CAMERA_PRESETS.mobilePreview : CAMERA_PRESETS.desktopOverview;

  return (
    <div
      ref={containerRef}
      className={`scene-canvas-container ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minWidth: 0,
        background: 'transparent',
        ...style,
      }}
    >
      <Canvas
        frameloop={isEffectiveVisible ? 'always' : 'never'}
        shadows={quality.enableShadows}
        dpr={[1, quality.dpr]}
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: theme === 'light' ? 1.05 : 1.00,
        }}
        camera={{
          fov: 29,
          near: 0.1,
          far: 160,
          position: initialCam.position,
        }}
        style={{
          background: 'transparent',
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      >
        <StationAtmosphere theme={theme} isMobile={isMobile} isDeterministicReview={effectiveReview} />

        {/* Calibrated Lighting Rig */}
        <Lighting
          theme={theme}
          shadowResolution={quality.shadowResolution}
          shadowBias={quality.shadowBias}
          shadowNormalBias={quality.shadowNormalBias}
          enableShadows={quality.enableShadows}
        />

        {/* Station decks and collision-aligned fittings */}
        <CourseGeometry
          isMobile={isMobile}
          theme={theme}
          isDeterministicReview={effectiveReview}
        />

        <OuterStation isDeterministicReview={effectiveReview} />
        <StationGuidance deterministic={effectiveReview} />

        {/* Drei HTML Section Markers (portaled above the perimeter atmosphere layer) */}
        <SceneMarkers
          portal={markersPortalRef}
          onSelectCheckpoint={onSelectCheckpoint}
          visible={showMarkers && mode !== 'play-overlay'}
        />

        <Physics updatePriority={-2} gravity={[0, -18, 0]} paused={physicsPaused}>
          {children}
          <CameraRig
            mode={mode}
            firstPerson={firstPerson}
            isMobile={isMobile}
            playerPosition={playerPosition}
            recenterSignal={recenterSignal}
            forceDeterministic={effectiveReview}
          />
        </Physics>
      </Canvas>

      {/* Soft perimeter atmosphere: feather gradients and peripheral blur strictly over 3D canvas */}
      <div
        className="home-game-perimeter"
        aria-hidden="true"
        data-testid="home-game-perimeter"
      >
        <div className="perimeter-feather-top" />
        <div className="perimeter-feather-bottom" />
        <div className="perimeter-feather-left" />
        <div className="perimeter-feather-right" />
        <div className="perimeter-blur-ring" />
      </div>

      {/* HTML Scene Markers Portal (rendered strictly above perimeter layer, keeping labels crisp) */}
      <div
        ref={markersPortalRef}
        className="scene-markers-portal"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 3,
          overflow: 'hidden',
        }}
      />
    </div>
  );
};
