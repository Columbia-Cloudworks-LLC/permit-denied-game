import type { Role } from '../garage/design';
import { laneNearest, newAgent, setPath, trip } from '../vehicle/traffic';
import type { VehicleState } from '../vehicle/types';
import type { Town } from '../world/town';

/** Assign moving vehicles before the initial obstruction survey. A stationary
 * car with no agent closes its own origin lane during route selection. */
export function assignRole(t: Town, v: VehicleState, role: Role) {
  const lanes = new Map(t.network.lanes.map((l) => [l.id, 0]));
  const lane = laneNearest(t.network, v.x, v.y, lanes);
  const patrol = role === 'authority_pursuit' || role === 'heavy_blockade';
  if (role === 'parked' || (!patrol && !lane)) return;
  const agent = newAgent(patrol ? 'police' : 'civilian', lane ?? '', patrol ? 6 : role === 'pr_van' ? 3 : 4.5);
  if (role === 'heavy_blockade') {
    agent.post = { x: v.x, y: v.y, cx: v.x, cy: v.y, heading: v.heading, r: 6 };
    agent.mode = 'hold';
    agent.braced = true;
  }
  v.traffic = agent;
}

/** Reuse the existing lane planner. If no legal trip exists the map piece
 * stays parked, with its authored location and wreck settings intact. */
export function deploy(t: Town, v: VehicleState) {
  const state = t.traffic,
    agent = v.traffic;
  if (!state || !agent) return;
  if (agent.role === 'civilian') {
    const path = trip(t.network, state, agent.exitLane);
    if (path?.length) {
      agent.exitLane = path[path.length - 1];
      setPath(t.network, v, agent, path, false);
    }
    if (!agent.path.length) {
      v.traffic = undefined;
      return;
    }
  }
  v.autonomous = true;
  v.sleeping = false;
  v.routeStatus = 'driving';
}
