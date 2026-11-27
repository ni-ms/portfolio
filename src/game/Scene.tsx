import React, { useMemo, useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { CityAtmosphere } from './CityAtmosphere';
import { GameMode } from '../types/game';
import { CourseGeometry } from './CourseGeometry';
import { CameraRig } from './CameraRig';
import { SceneMarkers } from './SceneMarkers';
import { getQualityPreset, isDeterministicReviewMode } from './quality';
import { CAMERA_PRESETS } from './courseConfig';

export interface SceneProps {
  mode?: GameMode;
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

  const isLight = theme === 'light';

  return (
    <>
      <primitive object={lightTarget} />

      {/* Directional Key Light: Strong directional energy preserving crisp concrete contact depth */}
      <directionalLight
        position={[-14, 17, -11]}
        target={lightTarget}
        intensity={isLight ? 2.00 : 1.8}
        color={isLight ? '#ffe7d6' : '#ffd2ac'}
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
        color={isLight ? '#edeffd' : '#c7d4ff'}
        intensity={isLight ? 0.34 : 0.22}
      />

      {/* Hemisphere Light: Atmospheric sky-to-ground graduation separating horizontal decks from vertical walls */}
      <hemisphereLight
        color={isLight ? '#d5e3ff' : '#a8c4ef'}
        groundColor={isLight ? '#c5afb0' : '#655768'}
        intensity={isLight ? 0.60 : 0.53}
      />

      {/* Opposite Rim Fill Light: Sharp silhouette delineation on reverse geometry */}
      <directionalLight
        position={[7, 7, 15]}
        intensity={isLight ? 0.55 : 0.65}
        color={isLight ? '#eeeaff' : '#bec9ff'}
      />

      {/* Warm architectural fixture lights (pergola roof & start stair landing) */}
      <pointLight
        position={[6.9, 5.2, 1.5]}
        color="#FFE6B3"
        intensity={isLight ? 0.8 : 1.2}
        distance={5.0}
        decay={2}
      />
      <pointLight
        position={[-3.5, 1.5, 4.8]}
        color="#FFE6B3"
        intensity={isLight ? 0.5 : 0.8}
        distance={3.5}
        decay={2}
      />
    </>
  );
};

export const Scene: React.FC<SceneProps> = ({
  mode = 'preview',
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
          far: 100,
          position: initialCam.position,
        }}
        style={{
          background: 'transparent',
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      >
        <CityAtmosphere theme={theme} />

        {/* Calibrated Lighting Rig */}
        <Lighting
          theme={theme}
          shadowResolution={quality.shadowResolution}
          shadowBias={quality.shadowBias}
          shadowNormalBias={quality.shadowNormalBias}
          enableShadows={quality.enableShadows}
        />

        {/* 3D Course Architecture, Balustrades, Greenery & Skyline */}
        <CourseGeometry
          isMobile={isMobile}
          theme={theme}
          isDeterministicReview={effectiveReview}
        />

        {/* Camera Rig (Handles presets, following, and damping) */}
        <CameraRig
          mode={mode}
          isMobile={isMobile}
          playerPosition={playerPosition}
          recenterSignal={recenterSignal}
          forceDeterministic={effectiveReview}
        />

        {/* Drei HTML Section Markers (portaled above the perimeter atmosphere layer) */}
        <SceneMarkers
          portal={markersPortalRef}
          onSelectCheckpoint={onSelectCheckpoint}
          visible={showMarkers && mode !== 'play-overlay'}
        />

        {children}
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
