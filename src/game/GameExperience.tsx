import '../styles/home-game.css';
import { useState, useEffect, useRef, useCallback } from 'react';
import { StationDispatch } from './StationDispatch';
import { ClimbDock } from './ClimbDock';
import { Scene } from './Scene';
import { PhysicsCourse } from './PhysicsCourse';
import { PlayerController } from './PlayerController';
import { KeyboardControls } from './KeyboardControls';
import { TouchControls } from './TouchControls';
import { gameStore, useGameStore, registerGlobalNavigateHandler } from './gameStore';
import { applyGameTheme } from './materials';
import type { GameExperienceProps, Checkpoint } from '../types/game';

function detectTouch() {
  return typeof window !== 'undefined' && (
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth <= 768 ||
    (window.innerHeight <= 500 && window.innerWidth <= 1024)
  );
}

function GameReady({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

export function GameExperience({
  theme = 'dark',
  onNavigate,
  className = '',
  style,
  forceDeterministic = false,
  startPlaying = false,
  onStop,
}: GameExperienceProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mode = useGameStore((s) => s.mode);
  const checkpoints = useGameStore((s) => s.checkpoints);
  const currentCheckpointId = useGameStore((s) => s.currentCheckpointId);
  const isDeterministicReview = useGameStore((s) => s.isDeterministicReview) || forceDeterministic;

  const [isTouchDevice, setIsTouchDevice] = useState(detectTouch);
  const [firstPerson, setFirstPerson] = useState(false);
  const toggleCamera = useCallback(() => setFirstPerson(previous => !previous), []);
  useEffect(() => {
    if (mode === 'preview') return;
    const handleViewKey = (event: KeyboardEvent) => {
      if (event.code === 'KeyV' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey &&
          !(event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input,textarea,select')))) toggleCamera();
    };
    window.addEventListener('keydown', handleViewKey);
    return () => window.removeEventListener('keydown', handleViewKey);
  }, [mode, toggleCamera]);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);
  const started = useRef(false);
  const played = useRef(false);
  const exitButtonRef = useRef<HTMLButtonElement>(null);
  const enterButtonRef = useRef<HTMLButtonElement>(null);
  const pendingFocusRestoreRef = useRef(false);
  const cancelFocusRestoreRef = useRef(false);
  const savedScrollYRef = useRef(0);

  const isLight = theme === 'light';

  // Visibility and intersection tracking for physics suspension and frameloop control
  const [isIntersecting, setIsIntersecting] = useState(true);
  const [isDocVisible, setIsDocVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );

  useEffect(() => {
    const handleVis = () => {
      setIsDocVisible(typeof document !== 'undefined' ? !document.hidden : true);
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => {
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, []);

  useEffect(() => {
    const el = rootRef.current;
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

  // Responsive and touch device detection (including phone landscape e.g. 844x390)
  useEffect(() => {
    const updateInputMode = () => setIsTouchDevice(detectTouch());
    window.addEventListener('resize', updateInputMode);
    return () => window.removeEventListener('resize', updateInputMode);
  }, []);

  // Cleanup on unmount: cancel focus restoration, remove scroll lock, reset mode/input
  useEffect(() => {
    return () => {
      cancelFocusRestoreRef.current = true;
      pendingFocusRestoreRef.current = false;
      document.body.classList.remove('scroll-locked');
      gameStore.getState().actions.clearInput();
      gameStore.getState().actions.setMode('preview');
    };
  }, []);

  // Register onNavigate callback into gameStore
  useEffect(() => {
    if (onNavigate) {
      registerGlobalNavigateHandler(onNavigate);
      return () => registerGlobalNavigateHandler(null);
    }
  }, [onNavigate]);

  // Synchronize theme with materials/lighting without restarting physics
  useEffect(() => {
    applyGameTheme(theme);
  }, [theme]);

  // Handle overlay open/close: focus trapping, body scroll lock, scroll restoration
  useEffect(() => {
    if (mode === 'play-overlay') {
      savedScrollYRef.current = window.scrollY;
      document.body.classList.add('scroll-locked');
      pendingFocusRestoreRef.current = true;
      cancelFocusRestoreRef.current = false;

      // Accessibility: focus exit button when entering overlay
      const timer = setTimeout(() => {
        exitButtonRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    } else {
      document.body.classList.remove('scroll-locked');
      // Restore scroll position
      if (savedScrollYRef.current > 0) {
        window.scrollTo(0, savedScrollYRef.current);
      }
    }
  }, [mode]);

  // Restore focus to connected Play trigger button AFTER preview renders into DOM
  useEffect(() => {
    if (mode === 'preview' && pendingFocusRestoreRef.current) {
      pendingFocusRestoreRef.current = false;
      if (cancelFocusRestoreRef.current) return;

      const frameId = requestAnimationFrame(() => {
        if (cancelFocusRestoreRef.current) return;
        const btn =
          enterButtonRef.current ||
          rootRef.current?.querySelector<HTMLElement>('[data-testid=\"enter-play-btn\"]');
        if (btn && typeof btn.focus === 'function') {
          btn.focus();
        }
      });
      return () => cancelAnimationFrame(frameId);
    }
  }, [mode]);

  // Modal focus trap for expanded play overlay
  useEffect(() => {
    if (mode !== 'play-overlay') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        gameStore.getState().actions.setMode('preview');
        return;
      }

      if (e.key === 'Tab') {
        const root = rootRef.current;
        if (!root) return;

        const focusableSelectors =
          'button:not([disabled]), [href]:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex=\"-1\"])';
        const focusableElements = Array.from(
          root.querySelectorAll<HTMLElement>(focusableSelectors)
        ).filter((el) => el.offsetParent !== null);

        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement || !root.contains(document.activeElement)) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement || !root.contains(document.activeElement)) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [mode]);

  const handleEnterPlay = useCallback(() => {
    pendingFocusRestoreRef.current = true;
    cancelFocusRestoreRef.current = false;
    if (isTouchDevice) {
      gameStore.getState().actions.setMode('play-overlay');
    } else {
      gameStore.getState().actions.setMode('play-inline');
    }
  }, [isTouchDevice]);

  useEffect(() => {
    if (!startPlaying || !ready || started.current) return;
    const frame = requestAnimationFrame(() => {
      started.current = true;
      handleEnterPlay();
    });
    return () => cancelAnimationFrame(frame);
  }, [startPlaying, ready, handleEnterPlay]);

  useEffect(() => {
    if (mode !== 'preview') {
      played.current = true;
      if (startPlaying && mode === 'play-inline') rootRef.current?.focus({ preventScroll: true });
    } else if (played.current && onStop) {
      onStop();
    }
  }, [mode, startPlaying, onStop]);

  const handleExitPlay = useCallback(() => {
    gameStore.getState().actions.setMode('preview');
  }, []);

  const handleCheckpointNavigation = useCallback(
    (checkpoint: Checkpoint) => {
      cancelFocusRestoreRef.current = true;
      pendingFocusRestoreRef.current = false;
      const destination = checkpoint.targetRoute || checkpoint.targetSectionId;
      if (onNavigate) {
        gameStore.getState().actions.setMode('preview');
        gameStore.getState().actions.clearInput();
        onNavigate(destination);
      } else {
        gameStore.getState().actions.navigateToRoute(destination);
      }
    },
    [onNavigate]
  );

  const currentCheckpoint = checkpoints.find((cp) => cp.id === currentCheckpointId);
  const unlockedCheckpointsCount = checkpoints.filter(
    (cp) => cp.id !== 'cp-start' && cp.unlocked
  ).length;

  const isPlayActive = mode === 'play-inline' || mode === 'play-overlay';
  const isOverlay = mode === 'play-overlay';
  const isVisible = isDocVisible && (isOverlay || isIntersecting);
  const isSimulating = isPlayActive && isVisible;

  const viewControl = <button type="button" className="station-view-button" data-testid="camera-toggle"
    aria-label={firstPerson ? 'Switch to third-person camera' : 'Switch to first-person camera'}
    title="Change camera (V). Drag to look, or turn with Q and E." onClick={toggleCamera}>
    {firstPerson ? '1st person' : '3rd person'} <kbd>V</kbd>
  </button>;

  // Checkpoint route action prompt when player reaches an unlocked checkpoint
  const showCheckpointAction =
    isPlayActive &&
    currentCheckpoint &&
    currentCheckpoint.id !== 'cp-start' &&
    (currentCheckpoint.targetRoute || currentCheckpoint.targetSectionId);

  return (
    <div
      ref={rootRef}
      className={`game-experience-root ${isPlayActive ? 'station-playing' : ''} ${isTouchDevice ? 'station-touch' : ''} ${isOverlay ? 'game-experience-overlay-active' : ''} ${className}`}
      style={
        isOverlay
          ? {
              position: 'fixed',
              inset: 0,
              zIndex: 99999,
              overflow: 'hidden',
              boxSizing: 'border-box',
            }
          : {
              position: 'relative',
              width: '100%',
              height: '100%',
              minWidth: 0,
              ...style,
            }
      }
      tabIndex={startPlaying && mode === 'play-inline' ? -1 : undefined}
      role={isOverlay ? 'dialog' : 'region'}
      aria-modal={isOverlay ? 'true' : undefined}
      aria-label={isOverlay ? 'Play course expanded overlay' : 'Interactive orbital station course'}
    >
      {/* SINGLE PERSISTENT KEYBOARD CONTROLS (active whenever playing) */}
      <KeyboardControls forceActive={isPlayActive} />

      {/* SINGLE PERSISTENT CANVAS & PHYSICS SIMULATION */}
      <div
        className="game-experience-canvas-container"
      >
        <Scene
          mode={mode}
          firstPerson={firstPerson}
          physicsPaused={!isSimulating}
          theme={theme}
          isMobile={isTouchDevice}
          isDeterministicReview={isDeterministicReview}
          isVisible={isVisible}
          showMarkers={mode === 'preview'}
          onSelectCheckpoint={(dest) => {
            if (onNavigate) {
              onNavigate(dest);
            } else {
              gameStore.getState().actions.navigateToRoute(dest);
            }
          }}
          style={{ width: '100%', height: '100%' }}
        >
          <PhysicsCourse showVisuals={false} />
          <ClimbDock />
          <StationDispatch deterministic={isDeterministicReview} />
          <PlayerController firstPerson={firstPerson && isPlayActive} />
          {startPlaying && <GameReady onReady={markReady} />}
        </Scene>
        {isPlayActive && firstPerson && <div className="station-first-person" aria-hidden="true"><span className="station-reticle" /></div>}
      </div>

      {/* PREVIEW MODE UI: Click-to-Play CTA and Exploration Guidance */}
      {mode === 'preview' && !startPlaying && (
        <div
          className="game-preview-controls-overlay"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 5,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              pointerEvents: 'auto',
            }}
          >
            {/* Enter Play Button */}
            <button
              ref={enterButtonRef}
              type="button"
              data-testid="enter-play-btn"
              onClick={handleEnterPlay}
              aria-label="Enter Play Mode"
              style={{
                fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#101414',
                backgroundColor: 'var(--color-accent, #D6FF64)',
                border: 'none',
                borderRadius: '4px',
                padding: '8px 16px',
                minWidth: '44px',
                minHeight: '44px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(214, 255, 100, 0.3)',
                transition: 'transform 0.15s ease, box-shadow 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <span>▶</span> PLAY ROOFTOPS
            </button>

            {/* Hint Badge */}
            <span
              style={{
                fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
                fontSize: '10.5px',
                color: isLight ? '#101414' : 'rgba(242, 241, 234, 0.7)',
                background: isLight ? 'rgba(242, 241, 234, 0.92)' : 'rgba(16, 20, 20, 0.7)',
                padding: '4px 8px',
                borderRadius: '3px',
                border: isLight ? '1px solid rgba(16, 20, 20, 0.15)' : '1px solid rgba(242, 241, 234, 0.1)',
                backdropFilter: 'blur(4px)',
              }}
            >
              {isTouchDevice ? 'TAP TO PLAY' : 'WASD / SPACE TO RUN'}
            </span>
          </div>
        </div>
      )}

      {isPlayActive && <>
        <header className="station-hud-bar game-overlay-header">
          <button type="button" className="station-exit" ref={exitButtonRef}
            aria-label="Exit play mode" data-testid={isOverlay ? 'overlay-exit-btn' : 'inline-exit-btn'}
            onClick={handleExitPlay}>×</button>
          <span className="station-status">{currentCheckpoint?.shortTitle} · {unlockedCheckpointsCount}/{checkpoints.length - 1}</span>
          {viewControl}
          {!isOverlay && <button type="button" aria-label="Expand to full screen" data-testid="inline-expand-btn"
            onClick={() => gameStore.getState().actions.setMode('play-overlay')}>Expand</button>}
          {showCheckpointAction && currentCheckpoint && <div className="station-checkpoint" role="region"
            aria-label="Checkpoint reached" data-testid="checkpoint-action-banner">
            <button type="button" data-testid="checkpoint-action-btn" onClick={() => handleCheckpointNavigation(currentCheckpoint)}>
              View {currentCheckpoint.shortTitle} ↗
            </button>
          </div>}
        </header>
        <footer className="station-hud-footer">
          {isOverlay && isTouchDevice ? <TouchControls /> : <span>
            WASD to move · Space to jump or climb · Drag to look · Q / E to turn · R to reset
          </span>}
        </footer>
      </>}

    </div>
  );
}
export default GameExperience;
