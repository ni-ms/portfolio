import { sitePath } from '../routing/sitePath';
import React, { useRef, useEffect } from 'react';
import { Vec3, type CameraComponent } from 'playcanvas';
import type { GameRuntime } from './playcanvas/runtime';
import { COURSE_BOUNDS, CHECKPOINTS } from './courseConfig';

interface MarkerItem {
  id: string;
  labelNumber: string;
  labelTitle: string;
  sectionId: string;
  targetRoute: string;
  position: [number, number, number];
}

interface MeasuredSize {
  w: number;
  h: number;
}

interface ComputedBadgeRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rawX: number;
  rawY: number;
}

const vPos = new Vec3();
const projected = new Vec3();
function projectBeacon(pos: [number, number, number], camera: CameraComponent) {
  camera.worldToScreen(vPos.set(...pos), projected);
  return { rawX: projected.x, rawY: projected.y };
}

/**
 * Coordinated collision-free layout solver:
 * - Measures ACTUAL rendered badge dimensions from DOM bounding rects.
 * - Dynamically bounds each badge inside canvas safe insets across all viewports and font preferences.
 * - Detects pairwise bounding-box collisions and separates colliding badges with guaranteed margin.
 * - Preserves natural 3D overview placement when unconstrained (e.g. desktop/tablet).
 */
function resolveCollisionFreeLayout(
  markers: MarkerItem[],
  camera: CameraComponent,
  size: { width: number; height: number },
  measured: MeasuredSize[],
): Array<[number, number]> {
  const insetLeft = 10;
  const insetRight = 10;
  const insetTop = 10;
  const insetBottom = 12;
  const gap = 8;
  const leaderHeight = 18;

  // 1. Initial placement based on actual rendered dimensions and 3D beacon projection
  const rects: ComputedBadgeRect[] = markers.map((m, i) => {
    const { rawX, rawY } = projectBeacon(m.position, camera);
    const w = measured[i]?.w > 0 ? measured[i].w : 120;
    const h = measured[i]?.h > 0 ? measured[i].h : 30;

    const naturalX = rawX - 6;
    const naturalY = rawY - h - leaderHeight;

    const clampedX = Math.max(insetLeft, Math.min(naturalX, size.width - insetRight - w));
    const clampedY = Math.max(insetTop, Math.min(naturalY, size.height - insetBottom - h - leaderHeight));

    return {
      x: clampedX,
      y: clampedY,
      w,
      h,
      rawX,
      rawY,
    };
  });

  function overlaps(a: ComputedBadgeRect, b: ComputedBadgeRect, g = gap): boolean {
    return !(a.x + a.w + g <= b.x || b.x + b.w + g <= a.x || a.y + a.h + g <= b.y || b.y + b.h + g <= a.y);
  }

  // Check if any collision exists among the 3 badges
  const hasCollision =
    overlaps(rects[0], rects[1]) || overlaps(rects[0], rects[2]) || overlaps(rects[1], rects[2]);

  if (!hasCollision) {
    return rects.map((r) => [r.x, r.y]);
  }

  // Work (index 0) is the immediate next landing platform; keep Work at its natural position.
  // Sort secondary badges (1: Explorations, 2: Resume) by natural Y to preserve visual elevation
  const secondary = [2, 1];
  secondary.sort((a, b) => rects[a].rawY - rects[b].rawY);

  // Stack colliding secondary badges vertically with clean separation
  let currentY = rects[0].y + rects[0].h + gap;
  for (const idx of secondary) {
    if (overlaps(rects[0], rects[idx]) || rects[idx].y < currentY) {
      rects[idx].y = currentY;
    }
    currentY = rects[idx].y + rects[idx].h + gap;
  }

  // Ensure bottom-most badge doesn't exceed canvas bottom
  const maxBottom = size.height - insetBottom - leaderHeight;
  const lastSecondary = secondary[secondary.length - 1];
  if (rects[lastSecondary].y + rects[lastSecondary].h > maxBottom) {
    const overflow = rects[lastSecondary].y + rects[lastSecondary].h - maxBottom;
    for (const idx of secondary) {
      rects[idx].y -= overflow;
    }
    // If Work now overlaps secondary[0], push Work up as well
    if (rects[0].y + rects[0].h + gap > rects[secondary[0]].y) {
      rects[0].y = rects[secondary[0]].y - gap - rects[0].h;
    }
  }

  // Final containment clamp pass
  for (let i = 0; i < 3; i++) {
    rects[i].x = Math.max(insetLeft, Math.min(rects[i].x, size.width - insetRight - rects[i].w));
    rects[i].y = Math.max(
      insetTop,
      Math.min(rects[i].y, size.height - insetBottom - rects[i].h - leaderHeight),
    );
  }

  return rects.map((r) => [r.x, r.y]);
}

const markers: MarkerItem[] = [
  {
    id: CHECKPOINTS[1].id,
    labelNumber: '01',
    labelTitle: 'WORK',
    sectionId: 'work',
    targetRoute: CHECKPOINTS[1].targetRoute || '/projects',
    position: [
      COURSE_BOUNDS.workRooftop.beaconPosition[0],
      COURSE_BOUNDS.workRooftop.beaconPosition[1] + 0.6,
      COURSE_BOUNDS.workRooftop.beaconPosition[2],
    ],
  },
  {
    id: CHECKPOINTS[2].id,
    labelNumber: '02',
    labelTitle: 'EXPLORATIONS',
    sectionId: 'explorations',
    targetRoute: CHECKPOINTS[2].targetRoute || '/about',
    position: [
      COURSE_BOUNDS.explorationRooftop.beaconPosition[0],
      COURSE_BOUNDS.explorationRooftop.beaconPosition[1] + 0.8,
      COURSE_BOUNDS.explorationRooftop.beaconPosition[2],
    ],
  },
  {
    id: CHECKPOINTS[3].id,
    labelNumber: '03',
    labelTitle: 'RÉSUMÉ',
    sectionId: 'resume',
    targetRoute: CHECKPOINTS[3].targetRoute || '/resume',
    position: [
      COURSE_BOUNDS.resumeRooftop.beaconPosition[0],
      COURSE_BOUNDS.resumeRooftop.beaconPosition[1] + 0.8,
      COURSE_BOUNDS.resumeRooftop.beaconPosition[2],
    ],
  },
];

export function SceneMarkers({
  game,
  onSelectCheckpoint,
}: {
  game: GameRuntime;
  onSelectCheckpoint?: (destination: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = container.current!;
    const badges = Array.from(el.querySelectorAll<HTMLElement>('[data-marker]'));
    let measured = badges.map((node) => ({ w: node.offsetWidth, h: node.querySelector('a')!.offsetHeight }));
    let width = el.clientWidth,
      height = el.clientHeight;
    const layout = () => {
      if (!game.camera.camera) return;
      const positions = resolveCollisionFreeLayout(markers, game.camera.camera!, { width, height }, measured);
      badges.forEach((node, i) => {
        node.style.transform = `translate(${positions[i][0]}px,${positions[i][1]}px)`;
      });
    };
    const observer = new ResizeObserver(() => {
      measured = badges.map((node) => ({ w: node.offsetWidth, h: node.querySelector('a')!.offsetHeight }));
      width = el.clientWidth;
      height = el.clientHeight;
      layout();
    });
    [el, ...badges].forEach((node) => observer.observe(node));
    game.app.on('postrender', layout);
    return () => {
      observer.disconnect();
      game.app.off('postrender', layout);
    };
  }, [game]);
  const handleClick = (e: React.MouseEvent, marker: MarkerItem) => {
    e.preventDefault();
    const destination = marker.targetRoute || marker.sectionId;
    if (onSelectCheckpoint) {
      onSelectCheckpoint(destination);
    } else {
      const el = document.getElementById(marker.sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <div
      className="scene-markers-portal"
      ref={container}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3, overflow: 'hidden' }}
    >
      {markers.map((marker) => (
        <div
          data-marker
          key={marker.id}
          style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'auto' }}
        >
          <div
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
            }}
          >
            {/* Clickable Monospace Label Badge */}
            <a
              href={marker.targetRoute ? sitePath(marker.targetRoute) : `#${marker.sectionId}`}
              onClick={(e) => handleClick(e, marker)}
              aria-label={`Jump to ${marker.labelNumber} ${marker.labelTitle} section`}
              tabIndex={0}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 8px',
                background: 'rgba(16, 20, 20, 0.88)',
                border: '1px solid rgba(214, 255, 100, 0.4)',
                borderRadius: '2px',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
                fontSize: '11px',
                fontWeight: 600,
                letterSpacing: '0.06em',
                color: '#F2F1EA',
                textDecoration: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease',
                boxShadow: '0 2px 10px rgba(0, 0, 0, 0.5)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#D6FF64';
                e.currentTarget.style.backgroundColor = 'rgba(23, 29, 30, 0.95)';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'rgba(214, 255, 100, 0.4)';
                e.currentTarget.style.backgroundColor = 'rgba(16, 20, 20, 0.88)';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <span style={{ color: '#D6FF64' }}>{marker.labelNumber}</span>
              <span style={{ color: '#565F60' }}>/</span>
              <span>{marker.labelTitle}</span>
            </a>

            {/* Fine Leader Line connecting Label to 3D Anchor Point */}
            <svg
              width="24"
              height="18"
              viewBox="0 0 24 18"
              style={{
                display: 'block',
                marginTop: '1px',
                marginLeft: '6px',
                overflow: 'visible',
                pointerEvents: 'none',
              }}
            >
              {/* Leader Line */}
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="12"
                stroke="rgba(214, 255, 100, 0.65)"
                strokeWidth="1.2"
                strokeDasharray="2 2"
              />
              {/* Outer halo dot */}
              <circle cx="0" cy="13" r="3.5" fill="none" stroke="#D6FF64" strokeWidth="1" opacity="0.8" />
              {/* Center anchor dot */}
              <circle cx="0" cy="13" r="1.8" fill="#D6FF64" />
            </svg>
          </div>
        </div>
      ))}
    </div>
  );
}
