import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from '../motion/reducedMotion';
import type { GameMode } from '../types/game';
import { isDeterministicReviewMode } from './quality';
import { useCameraLook } from './useCameraLook';
import { createGame, type GameRuntime } from './playcanvas/runtime';
import { SceneMarkers } from './SceneMarkers';

export interface SceneProps {
  mode?: GameMode;
  firstPerson?: boolean;
  theme?: 'dark' | 'light';
  isMobile?: boolean;
  isDeterministicReview?: boolean;
  recenterSignal?: number;
  showMarkers?: boolean;
  onSelectCheckpoint?: (destination: string) => void;
  onReady?: () => void;
  isVisible?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function Scene({
  mode = 'preview',
  firstPerson = false,
  theme = 'dark',
  isMobile = false,
  isDeterministicReview = false,
  recenterSignal,
  showMarkers = true,
  onSelectCheckpoint,
  onReady,
  isVisible = true,
  className = '',
  style,
}: SceneProps) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [game, setGame] = useState<GameRuntime>();
  const [failure, setFailure] = useState<Error>();
  const reduced = useReducedMotion();
  const [review] = useState(isDeterministicReviewMode);
  const look = useCameraLook(canvas, mode !== 'preview');
  const view = {
    mode, firstPerson, light: theme === 'light', mobile: isMobile,
    reduced, deterministic: isDeterministicReview || review, visible: isVisible,
  };
  const state = useRef(view);
  state.current = view;
  const ready = useRef(onReady);
  ready.current = onReady;
  useEffect(() => {
    look.current.yaw = 0;
    look.current.pitch = 0;
  }, [look, recenterSignal]);
  useEffect(() => {
    if (!canvas) return;
    const controller = new AbortController();
    let instance: GameRuntime | undefined;
    // Defer allocation until after StrictMode's setup/cleanup check.
    Promise.resolve()
      .then(async () => {
        if (controller.signal.aborted) return;
        instance = await createGame(canvas, () => state.current, look.current, controller.signal);
        if (controller.signal.aborted) {
          instance.destroy();
          return;
        }
        setGame(instance);
        ready.current?.();
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setFailure(error);
      });
    return () => {
      controller.abort();
      instance?.destroy();
    };
  }, [canvas, look]);
  useEffect(() => {
    game?.visible(isVisible);
  }, [game, isVisible]);
  if (failure) throw failure;
  return (
    <div
      className={`scene-canvas-container ${className}`}
      style={{ position: 'relative', width: '100%', height: '100%', minWidth: 0, ...style }}
    >
      <canvas
        ref={setCanvas}
        aria-label="Playable orbital station"
        style={{ display: 'block', width: '100%', height: '100%' }}
      />
      <div className="home-game-perimeter" data-testid="home-game-perimeter" aria-hidden="true">
        {['top', 'bottom', 'left', 'right'].map((edge) => (
          <div key={edge} className={`perimeter-feather-${edge}`} />
        ))}
        <div className="perimeter-blur-ring" />
      </div>
      {game && showMarkers && mode === 'preview' && (
        <SceneMarkers game={game} onSelectCheckpoint={onSelectCheckpoint} />
      )}
    </div>
  );
}
