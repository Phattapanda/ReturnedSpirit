import {
  DEFAULT_STATUS_EFFECT_STATE,
  advanceTemporaryEffectsDay,
  applyTemporaryEffect,
  getStatusModifiers,
  hasTemporaryEffect,
  normalizeStatusEffectState,
  type StatusEffectState,
} from "@/src/game/status-effect-system";

// ─── Player Stats & Growth Points ─────────────────────────────────────────────

export type PlayerStats = {
  runBaseUpgrades: number;
  level: number;
  maximumStamina: number;
  maximumLife: number;
  strength: number;
  endurance: number;
  perception: number;
  accuracy: number;
  luck: number;
  effectiveness: number;
  growthPoints: number;
  incomeBonusPercent: number;
  statusEffects: StatusEffectState;
};

export const PLAYER_STATS_KEY = "@game:player_stats";
export const PLAYER_LEVEL_CAP = 100;

export const DEFAULT_PLAYER_STATS: PlayerStats = {
  runBaseUpgrades: 0,
  level: 1,
  maximumStamina: 100,
  maximumLife: 30,
  strength: 1,
  endurance: 1,
  perception: 1,
  accuracy: 1,
  luck: 1,
  effectiveness: 1,
  growthPoints: 0,
  incomeBonusPercent: 0,
  statusEffects: DEFAULT_STATUS_EFFECT_STATE,
};

/** Each Accuracy point adds this many percentage points to attack hit chance. */
export const ACCURACY_HIT_CHANCE_PER_POINT = 2;

export const UPGRADE_GP_COST = 10;

function normalizedInteger(value: unknown, fallback: number, minimum = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, Math.floor(parsed)) : fallback;
}

/** Safely migrates saves created before Level and the general status-effect system existed. */
export function normalizePlayerStats(raw: unknown): PlayerStats {
  if (!raw || typeof raw !== "object") return {
    ...DEFAULT_PLAYER_STATS,
    statusEffects: normalizeStatusEffectState(null),
  };
  const candidate = raw as Partial<PlayerStats> & {
    activeStaminaBuffs?: { energyDrinkDays?: unknown; energyPillDays?: unknown };
  };
  return {
    // Older saves did not track purchases; Stamina preserves the existing
    // starting bonus without mistaking Life bought with Growth Points for it.
    runBaseUpgrades: Math.min(10, normalizedInteger(candidate.runBaseUpgrades,
      Math.max(0, Math.floor((Number(candidate.maximumStamina) - 100) / 10)) || 0)),
    level: Math.min(PLAYER_LEVEL_CAP, normalizedInteger(candidate.level, 1, 1)),
    maximumStamina: normalizedInteger(candidate.maximumStamina, DEFAULT_PLAYER_STATS.maximumStamina, 1),
    maximumLife: normalizedInteger(candidate.maximumLife, DEFAULT_PLAYER_STATS.maximumLife, 1),
    strength: normalizedInteger(candidate.strength, 1, 1),
    endurance: normalizedInteger(candidate.endurance, 1, 1),
    perception: normalizedInteger(candidate.perception, 1, 1),
    accuracy: normalizedInteger(candidate.accuracy, 1, 1),
    luck: normalizedInteger(candidate.luck, 1, 1),
    effectiveness: normalizedInteger(candidate.effectiveness, 1, 1),
    growthPoints: normalizedInteger(candidate.growthPoints, 0),
    incomeBonusPercent: normalizedInteger(candidate.incomeBonusPercent, 0),
    statusEffects: normalizeStatusEffectState(candidate.statusEffects, candidate.activeStaminaBuffs),
  };
}

export function getActiveStaminaBuffReduction(stats: PlayerStats): number {
  return getStatusModifiers(stats.statusEffects).staminaCostReduction;
}

export function getEffectiveLuck(stats: PlayerStats): number {
  return stats.luck + getStatusModifiers(stats.statusEffects).luck;
}

export function getEffectiveStrength(stats: PlayerStats): number {
  return stats.strength + getStatusModifiers(stats.statusEffects).physicalDamageBonus;
}

export function getEffectiveEndurance(stats: PlayerStats): number {
  return stats.endurance + getStatusModifiers(stats.statusEffects).endurance;
}

/** Central cost formula: Endurance and active effects can reduce an action to zero. */
export function calcEffectiveStaminaCost(
  baseCost: number,
  endurance: number,
  temporaryReduction = 0,
): number {
  const reduction = Math.floor(endurance / 5);
  return Math.max(0, baseCost - reduction - Math.max(0, temporaryReduction));
}

export type StaminaBuffItemId = "energydrink" | "energypill";

export function hasStaminaBuff(stats: PlayerStats, itemId: StaminaBuffItemId): boolean {
  return hasTemporaryEffect(stats.statusEffects, itemId === "energydrink" ? "energy_drink" : "energy_pill");
}

export function activateStaminaBuff(stats: PlayerStats, itemId: StaminaBuffItemId): PlayerStats {
  return {
    ...stats,
    statusEffects: applyTemporaryEffect(
      stats.statusEffects,
      itemId === "energydrink" ? "energy_drink" : "energy_pill",
    ),
  };
}

export function advancePlayerStatusEffectsDay(stats: PlayerStats): PlayerStats {
  return {
    ...stats,
    statusEffects: advanceTemporaryEffectsDay(stats.statusEffects),
  };
}

export type UpgradableField =
  | "maximumLife"
  | "strength" | "endurance" | "perception"
  | "accuracy" | "luck" | "effectiveness";

export const UPGRADABLE_FIELDS: UpgradableField[] = [
  "maximumLife",
  "strength", "endurance", "perception",
  "accuracy", "luck", "effectiveness",
];

export const STAT_LABELS: Record<UpgradableField, string> = {
  maximumLife:    "Maximum Life",
  strength:       "Strength",
  endurance:      "Endurance",
  perception:     "Perception",
  accuracy:       "Accuracy",
  luck:           "Luck",
  effectiveness:  "Effectiveness",
};

export const STAT_DESCRIPTIONS: Record<string, string> = {
  STAMINA:
    "Energy used for activities. Stamina can be restored through meals, potions, and sleep. During exploration, Life Points are consumed when your Stamina is depleted.",
  LIFE:
    "Your health. Life can be restored by eating, drinking, and sleeping. If your Life Points reach 0, you can lose everything. Increasing your maximum Life fully restores your Life Points.",
  STRENGTH: "Increases physical attack damage by 1 per point, before enemy defense and attack modifiers. Does not increase spell damage.",
  ENDURANCE: "Reduces incoming physical damage. Every 5 points reduce activity Stamina costs by 1 (at 5, 10, 15, ...), down to 0. Does not protect against fire damage.",
  PERCEPTION: "Improves searching during exploration. Each point adds 2 percentage points to forest search success, up to 100%.",
  ACCURACY: "Each point adds 2 percentage points to physical and magical hit chance, up to 100%. Enemy agility and attack penalties can reduce the final chance.",
  LUCK: "Improves various loot rolls and chances of rare rewards. Also improves escape chances, ambush critical chance, and dodging while defending. The bonus depends on the action.",
  EFFECTIVENESS: "Improves food, potions, and crafted scrolls.\n\nFood: each point above 1 adds 3% to Life and Stamina recovery, including the food rank bonus. Fractional bonuses round up from 0.51.\n\nCooking: every 10 points add 1 extra meal per recipe batch (10 = +1, 20 = +2).\n\nLow-grade healing and Stamina potions: +1 recovery per point above 1. Strength and Defense potions: +1 buff strength every 5 points.\n\nCrafted scrolls: +1 use every 5 points.",
};

/**
 * Apply one upgrade.
 * - maximumLife: +5, currentLife set to new max
 * - others: +1
 * Returns updated stats + new currentLife (or null if unchanged).
 */
export function applyStatUpgrade(
  stats: PlayerStats,
  field: UpgradableField,
  currentLife: number,
): { stats: PlayerStats; newCurrentLife: number | null } {
  if (stats.level >= PLAYER_LEVEL_CAP || stats.growthPoints < UPGRADE_GP_COST) return { stats, newCurrentLife: null };
  const updated = {
    ...stats,
    level: stats.level + 1,
    growthPoints: stats.growthPoints - UPGRADE_GP_COST,
  };
  let newCurrentLife: number | null = null;

  if (field === "maximumLife") {
    updated.maximumLife = stats.maximumLife + 5;
    newCurrentLife = updated.maximumLife; // full heal
  } else {
    (updated as unknown as Record<string, number>)[field] = (stats as unknown as Record<string, number>)[field] + 1;
  }
  return { stats: updated, newCurrentLife };
}
