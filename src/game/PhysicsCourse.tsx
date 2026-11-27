import { OUTER_DECKS, OUTER_WALLS, NURSERY_BEDS } from './outerCourse';
import React from 'react';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { gameStore } from './gameStore';
import { AIRLOCK_FRAME, PAD_COLUMNS, COURSE_BOUNDS, stairFooting, stairRails } from './courseConfig';

export interface PhysicsCourseProps {
  children?: React.ReactNode;
  showVisuals?: boolean;
}

export function PhysicsCourse({
  children,
  showVisuals: _showVisuals = false,
}: PhysicsCourseProps) {
  const handleKillPlaneEnter = () => {
    gameStore.getState().actions.respawnPlayer();
  };

  const bounds = COURSE_BOUNDS;

  return (
    <group name="physics-course">
      {/* 0. GROUND SLAB BASE */}
      <RigidBody
        type="fixed"
        position={bounds.groundSlab.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'ground', name: 'ground-slab' }}
      >
        <CuboidCollider args={[bounds.groundSlab.size[0] / 2, bounds.groundSlab.size[1] / 2, bounds.groundSlab.size[2] / 2]} />
      </RigidBody>

      {/* 1. START ROOFTOP (Foreground-Left) */}
      <RigidBody
        type="fixed"
        position={bounds.startRooftop.mainSlab.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'platform', name: 'start-rooftop-main', checkpointId: 'cp-start' }}
      >
        <CuboidCollider args={[bounds.startRooftop.mainSlab.size[0] / 2, bounds.startRooftop.mainSlab.size[1] / 2, bounds.startRooftop.mainSlab.size[2] / 2]} />
      </RigidBody>

      {/* Start Lower Landing */}
      <RigidBody
        type="fixed"
        position={bounds.startRooftop.lowerLanding.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'platform', name: 'start-lower-landing' }}
      >
        <CuboidCollider args={[bounds.startRooftop.lowerLanding.size[0] / 2, bounds.startRooftop.lowerLanding.size[1] / 2, bounds.startRooftop.lowerLanding.size[2] / 2]} />
      </RigidBody>

      {/* Start Stairs Smooth Ramp */}
      <RigidBody
        type="fixed"
        position={bounds.startRooftop.ramp.position}
        rotation={bounds.startRooftop.ramp.rotation}
        friction={0.0}
        restitution={0}
        userData={{ type: 'ramp', name: bounds.startRooftop.ramp.name }}
      >
        <CuboidCollider args={bounds.startRooftop.ramp.colliderArgs} />
      </RigidBody>

      {/* 2. WORK ROOFTOP (Back-Left, 01 / WORK) */}
      <RigidBody
        type="fixed"
        position={bounds.workRooftop.mainSlab.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'platform', name: 'work-rooftop-main', checkpointId: 'cp-work' }}
      >
        <CuboidCollider args={[bounds.workRooftop.mainSlab.size[0] / 2, bounds.workRooftop.mainSlab.size[1] / 2, bounds.workRooftop.mainSlab.size[2] / 2]} />
      </RigidBody>

      {/* Work Rooftop HVAC Obstacles */}
      {bounds.workRooftop.hvacUnits.map((hvac, i) => (
        <RigidBody
          key={`hvac-${i}`}
          type="fixed"
          position={[hvac.position[0], hvac.position[1] + hvac.size[1] / 2, hvac.position[2]]}
          friction={0.5}
          userData={{ type: 'obstacle', name: `hvac-${i}` }}
        >
          <CuboidCollider args={[hvac.size[0] / 2, hvac.size[1] / 2, hvac.size[2] / 2]} />
        </RigidBody>
      ))}

      {/* 3. CENTRAL EXPLORATION ROOFTOP (02 / EXPLORATIONS) */}
      <RigidBody
        type="fixed"
        position={bounds.explorationRooftop.upperTerrace.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'platform', name: 'explorations-upper-terrace', checkpointId: 'cp-explorations' }}
      >
        <CuboidCollider args={[bounds.explorationRooftop.upperTerrace.size[0] / 2, bounds.explorationRooftop.upperTerrace.size[1] / 2, bounds.explorationRooftop.upperTerrace.size[2] / 2]} />
      </RigidBody>

      <RigidBody
        type="fixed"
        position={bounds.explorationRooftop.lowerTerrace.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'platform', name: 'explorations-lower-terrace' }}
      >
        <CuboidCollider args={[bounds.explorationRooftop.lowerTerrace.size[0] / 2, bounds.explorationRooftop.lowerTerrace.size[1] / 2, bounds.explorationRooftop.lowerTerrace.size[2] / 2]} />
      </RigidBody>

      {/* Exploration Stairs Ramp */}
      <RigidBody
        type="fixed"
        position={bounds.explorationRooftop.ramp.position}
        rotation={bounds.explorationRooftop.ramp.rotation}
        friction={0.0}
        restitution={0}
        userData={{ type: 'ramp', name: bounds.explorationRooftop.ramp.name }}
      >
        <CuboidCollider args={bounds.explorationRooftop.ramp.colliderArgs} />
      </RigidBody>

      {/* Planters on Exploration Roof */}
      {bounds.explorationRooftop.planters.map((planter, i) => (
        <RigidBody
          key={`planter-${i}`}
          type="fixed"
          position={[planter.position[0], planter.position[1] + planter.size[1] / 2, planter.position[2]]}
          friction={0.6}
          userData={{ type: 'obstacle', name: `planter-${i}` }}
        >
          <CuboidCollider args={[planter.size[0] / 2, planter.size[1] / 2, planter.size[2] / 2]} />
        </RigidBody>
      ))}

      {/* 4. RÉSUMÉ ROOFTOP (Far-Right, 03 / RÉSUMÉ) */}
      <RigidBody
        type="fixed"
        position={bounds.resumeRooftop.mainSlab.position}
        friction={0.8}
        restitution={0}
        userData={{ type: 'platform', name: 'resume-rooftop-main', checkpointId: 'cp-resume' }}
      >
        <CuboidCollider args={[bounds.resumeRooftop.mainSlab.size[0] / 2, bounds.resumeRooftop.mainSlab.size[1] / 2, bounds.resumeRooftop.mainSlab.size[2] / 2]} />
      </RigidBody>

      <RigidBody type="fixed" position={bounds.resumeRooftop.lowerLanding.position} friction={0.8}
        userData={{ type: 'platform', name: 'resume-service-landing' }}>
        <CuboidCollider args={bounds.resumeRooftop.lowerLanding.size.map((axis) => axis / 2) as [number, number, number]} />
      </RigidBody>

      {/* Résumé Stairs Ramp */}
      <RigidBody
        type="fixed"
        position={bounds.resumeRooftop.ramp.position}
        rotation={bounds.resumeRooftop.ramp.rotation}
        friction={0.0}
        restitution={0}
        userData={{ type: 'ramp', name: bounds.resumeRooftop.ramp.name }}
      >
        <CuboidCollider args={bounds.resumeRooftop.ramp.colliderArgs} />
      </RigidBody>

      {stairRails(bounds.resumeRooftop.stairs).map(({ position, rotation, colliderArgs }) => (
        <RigidBody key={position[0]} type="fixed" position={position} rotation={rotation} userData={{ type: 'barrier' }}>
          <CuboidCollider args={colliderArgs} />
        </RigidBody>
      ))}

      {/* 5. STEPPING PLATFORMS & CONNECTING BEAMS */}
      {bounds.steppingPlatforms.map((plat) => (
        <RigidBody
          key={plat.id}
          type="fixed"
          position={plat.position}
          friction={0.8}
          userData={{ type: 'platform', name: plat.id }}
        >
          <CuboidCollider args={[plat.size[0] / 2, plat.size[1] / 2, plat.size[2] / 2]} />
        </RigidBody>
      ))}

      {[bounds.startRooftop.stairs, bounds.explorationRooftop.stairs, bounds.resumeRooftop.stairs].map(stairs => {
        const { position, size } = stairFooting(stairs);
        return (
          <RigidBody key={position[0]} type="fixed" position={position} userData={{ type: 'foundation' }}>
            <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
          </RigidBody>
        );
      })}
      {[...bounds.serviceFoundations, ...PAD_COLUMNS].map(({ id, position, size }) => (
        <RigidBody key={id} type="fixed" position={position} userData={{ type: 'ground' }}>
          <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
        </RigidBody>
      ))}

      {/* 6. CANONICAL PERIMETER BALUSTRADES (Collision bounds derived from courseConfig) */}
      {bounds.balustrades.map((b) => {
        const dx = b.end[0] - b.start[0];
        const dz = b.end[2] - b.start[2];
        const len = Math.sqrt(dx * dx + dz * dz);
        const midX = (b.start[0] + b.end[0]) / 2;
        const midZ = (b.start[2] + b.end[2]) / 2;
        const midY = b.start[1] + b.height / 2;
        const angle = Math.atan2(dx, dz);

        return (
          <RigidBody
            key={b.id}
            type="fixed"
            position={[midX, midY, midZ]}
            rotation={[0, angle, 0]}
            friction={0.2}
            userData={{ type: 'barrier', name: b.name }}
          >
            {/* args in Rapier CuboidCollider: [halfWidth, halfHeight, halfLength] */}
            <CuboidCollider args={[b.thickness / 2, b.height / 2, len / 2]} />
          </RigidBody>
        );
      })}

      {/* 7. CANONICAL ARCHITECTURAL OBSTACLES (Mast pedestal, hatch) */}
      {[...bounds.architecturalObstacles, ...AIRLOCK_FRAME].map((obs) => (
        <RigidBody
          key={obs.id}
          type="fixed"
          position={obs.position}
          friction={0.5}
          userData={{ type: 'obstacle', name: obs.name }}
        >
          <CuboidCollider args={[obs.size[0] / 2, obs.size[1] / 2, obs.size[2] / 2]} />
        </RigidBody>
      ))}

      {OUTER_DECKS.map(deck => (
        <RigidBody key={deck.id} type="fixed" position={deck.position} friction={0.8}
          userData={{ type: 'platform', name: deck.id, checkpointId: deck.checkpointId }}>
          <CuboidCollider args={[deck.size[0]/2, deck.size[1]/2, deck.size[2]/2]} />
        </RigidBody>
      ))}
      {[...OUTER_WALLS, ...NURSERY_BEDS].map(({position, size}) => (
        <RigidBody key={position.join('/')} type="fixed" position={position} userData={{type: 'barrier'}}>
          <CuboidCollider args={[size[0]/2, size[1]/2, size[2]/2]} />
        </RigidBody>
      ))}

      {/* 9. FALL KILL PLANE (Below entire diorama at Y = -4.0) */}
      <RigidBody
        type="fixed"
        position={[0, -4.0, 0]}
        sensor
        onIntersectionEnter={handleKillPlaneEnter}
        userData={{ type: 'kill-plane' }}
      >
        <CuboidCollider args={[50, 0.5, 50]} />
      </RigidBody>

      {children}
    </group>
  );
}
