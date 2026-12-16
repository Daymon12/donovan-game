// Chicken Planet's ranks come from saved XP. Army training and farming are separate from rank.
export const RANK_XP = Object.freeze([0, 3, 7, 12, 18]);
export const LEADER_RANK = RANK_XP.length;
export const FLOCK_LIMIT = 5;

export const chickenRank = ({ xp = 0 } = {}) => RANK_XP.filter(threshold => xp >= threshold).length || 1;
export const leadsFlock = chicken => !!chicken && (chicken.age ?? 1) >= 1 && !chicken.farmer && chickenRank(chicken) === LEADER_RANK;
export const joinsFlock = chicken => !!chicken && !chicken.soldier && !chicken.farmer && chickenRank(chicken) <= 2;
