type Spot = { x: number; z: number };

export const GROUND_AIM_NEAR = 1;
export const GROUND_AIM_DEAD_ZONE = 0.15;

export const tiltDistance = (tilt: number, reach: number) => {
  const near = Math.min(GROUND_AIM_NEAR, reach);
  const pushed = Math.min(1, Math.max(0, (tilt - GROUND_AIM_DEAD_ZONE) / (1 - GROUND_AIM_DEAD_ZONE)));
  return near + (reach - near) * pushed;
};

export const withinReach = (offset: Spot, reach: number): Spot => {
  const length = Math.hypot(offset.x, offset.z);
  return length > reach ? { x: (offset.x / length) * reach, z: (offset.z / length) * reach } : { x: offset.x, z: offset.z };
};

export const stickGroundOffset = (stick: Spot | null, heading: number, reach: number): Spot => {
  const tilt = stick ? Math.hypot(stick.x, stick.z) : 0;
  if (!stick || tilt <= GROUND_AIM_DEAD_ZONE) return { x: Math.sin(heading) * reach, z: Math.cos(heading) * reach };
  const distance = tiltDistance(Math.min(1, tilt), reach);
  return { x: (stick.x / tilt) * distance, z: (stick.z / tilt) * distance };
};

export const groundAimSpot = (from: Spot, offset: Spot, locked: Spot | undefined, reach: number): Spot => {
  const toward = withinReach(locked ? { x: locked.x - from.x, z: locked.z - from.z } : offset, reach);
  return { x: from.x + toward.x, z: from.z + toward.z };
};
