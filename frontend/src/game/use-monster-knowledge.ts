import { useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { loadBestiary, recordMonsterEncounter, subscribeBestiary } from "./bestiary-system";
import type { ForestMonsterId } from "./monster-definitions";

/** Called only for the monster actually presented on the current screen. */
export function useMonsterKnowledge(id?: ForestMonsterId): boolean {
  const [knownIds, setKnownIds] = useState<ForestMonsterId[]>([]);
  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = () => { void loadBestiary().then(data => { if (active) setKnownIds(data.purchased); }).catch(() => {}); };
    refresh();
    const unsubscribe = subscribeBestiary(refresh);
    return () => { active = false; unsubscribe(); };
  }, []));
  useEffect(() => { if (id) void recordMonsterEncounter(id).catch(() => {}); }, [id]);
  return !!id && knownIds.includes(id);
}
