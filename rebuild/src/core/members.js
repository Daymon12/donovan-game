// Station membership (guardrail G19): a station keeps the list of players who belong to it. Only a member can act in
// a station (pick up, drop, take a crate, launch from its dock); anyone else can do nothing there (S65). Leaving your
// only station makes you homeless: you have your ship and nothing else (S64). Joining needs a member to let you in.

export function makeStation(id, founder) {
  return { id, members: [founder] };
}

export const isMember = (station, player) => !!station && station.members.includes(player);

// Every action in a station asks this first. A planet's dock (open) is nobody's: anyone who lands there may act (S217).
export const mayAct = (station, player) => station?.open === true || isMember(station, player);

// A member lets a player in. Returns true if the player is now a member.
export function letIn(station, byMember, player) {
  if (!isMember(station, byMember)) return false;
  if (!isMember(station, player)) station.members.push(player);
  return true;
}

// Leaving: the player is no longer a member. Returns true if they are now homeless (in no station of the list).
export function leave(stations, station, player) {
  station.members = station.members.filter(m => m !== player);
  return !stations.some(s => isMember(s, player));
}
