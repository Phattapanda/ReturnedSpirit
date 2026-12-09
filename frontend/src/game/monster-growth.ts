import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizePlayerStats, PLAYER_STATS_KEY } from "@/src/game/player-stats";
import type { ForestMonsterId } from "@/src/game/forest-dungeon-system";

export const MONSTER_GROWTH_POINTS: Record<ForestMonsterId, number> = {
  forest_slime: 1,
  feral_rabbit: 2,
  wild_boar: 3,
  wild_wolf: 4,
  ember_chick: 5,
  ember_chicken: 6,
  ember_rooster: 7,
  goblin_forager: 4,
  elder_ember_rooster: 27,
};

let rewardQueue: Promise<unknown> = Promise.resolve();

export function grantMonsterGrowthPoints(monsterId: ForestMonsterId) {
  const task = rewardQueue.then(async () => {
    // Load base stats, never the combat copy with temporary blessing bonuses.
    const raw = await AsyncStorage.getItem(PLAYER_STATS_KEY);
    const stats = normalizePlayerStats(raw ? JSON.parse(raw) : null);
    const amount = MONSTER_GROWTH_POINTS[monsterId];
    const next = { ...stats, growthPoints: stats.growthPoints + amount };
    await AsyncStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(next));
    return { amount, stats: next };
  });
  rewardQueue = task.catch(() => undefined);
  return task;
}
