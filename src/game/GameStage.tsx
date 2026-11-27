import { Suspense, useEffect, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { GamePoster } from '../components/GamePoster';
import { sitePath } from '../routing/sitePath';
import "../styles/home-game.css";
import { CITY_KIT_ASSET } from './CityKitBuildings';
import { ROOFTOP_ASSET } from './RooftopArchitecture';
import { GameExperience } from './GameExperience';
import { gameStore, useGameStore } from './gameStore';
import { RUNNER_ASSET } from './runnerAnimation';

// This module is loaded by Play. Start both models before the scene mounts.
for (const model of [RUNNER_ASSET, ROOFTOP_ASSET]) {
  useGLTF.preload(sitePath(model), false, false);
}
useGLTF.preload(sitePath(CITY_KIT_ASSET), false, true);

export default function GameStage({
  theme = 'dark',
  onNavigate,
  startPlaying = false,
  onClose,
  forceDeterministic = false,
}: {
  theme?: 'dark' | 'light';
  onNavigate?: (href: string) => void;
  startPlaying?: boolean;
  onClose?: () => void;
  forceDeterministic?: boolean;
}) {
  const mode = useGameStore((state) => state.mode);
  const [contextLost, setContextLost] = useState(false);
  const canvasWrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleContextLost = (event: Event) => {
      if (event.target !== canvasWrap.current?.querySelector('canvas')) return;
      event.preventDefault();
      gameStore.getState().actions.setMode('preview');
      setContextLost(true);
    };
    window.addEventListener('webglcontextlost', handleContextLost, true);
    return () => window.removeEventListener('webglcontextlost', handleContextLost, true);
  }, []);

  return (
    <div
      className={`home-game-root theme-${theme}${mode !== 'preview' ? ' is-playing is-relaxed' : ''}${mode === 'play-overlay' ? ' is-overlay' : ''}`}
      data-testid="home-game-root"
    >
      {contextLost ? <GamePoster theme={theme} status="error" /> : (
        <div className="home-game-canvas-wrap" ref={canvasWrap}>
          <Suspense fallback={<GamePoster theme={theme} status="loading" onCancel={onClose} />}>
            <GameExperience
              theme={theme}
              onNavigate={onNavigate}
              forceDeterministic={forceDeterministic}
              startPlaying={startPlaying}
              onStop={onClose}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}
