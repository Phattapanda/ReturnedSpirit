import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PLAYER_STATS_KEY, normalizePlayerStats } from "@/src/game/player-stats";

/** Refresh the run trait when returning to a shop or reward screen. */
export function useIncomeBonus(): number {
  const [bonus, setBonus] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    void AsyncStorage.getItem(PLAYER_STATS_KEY).then(raw => {
      const stats = normalizePlayerStats(raw ? JSON.parse(raw) : null);
      if (active) setBonus(stats.incomeBonusPercent);
    }).catch(() => { if (active) setBonus(0); });
    return () => { active = false; };
  }, []));
  return bonus;
}
