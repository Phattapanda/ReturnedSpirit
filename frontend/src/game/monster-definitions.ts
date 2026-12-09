export type ForestMonsterId =
  | "forest_slime"
  | "feral_rabbit"
  | "wild_boar"
  | "wild_wolf"
  | "ember_chick"
  | "ember_chicken"
  | "ember_rooster"
  | "goblin_forager"
  | "elder_ember_rooster";
export type ForestMonsterDefinition = {
  id: ForestMonsterId;
  name: string;
  strength: number;
  /** Percentage-point penalty applied to the player's physical hit chance. */
  agility?: number;
  physicalDefense: number;
  magicalDefense: number;
  fireDamage?: number;
  fireMagicalDefense?: number;
  fireResistancePercent?: number;
  fireImmune?: boolean;
  /** Negative resistance increases incoming damage (for example -25 means +25%). */
  iceResistancePercent?: number;
  iceImmune?: boolean;
  lightningResistancePercent?: number;
  lightningImmune?: boolean;
  boss?: boolean;
  maximumLife: number;
};

export const FOREST_MONSTERS: Record<ForestMonsterId, ForestMonsterDefinition> = {
  forest_slime: { id: "forest_slime", name: "Forest Slime", strength: 3, physicalDefense: 7, magicalDefense: 0, maximumLife: 6 },
  feral_rabbit: { id: "feral_rabbit", name: "Feral Rabbit", strength: 5, agility: 5, physicalDefense: 2, magicalDefense: 0, maximumLife: 10 },
  wild_boar: { id: "wild_boar", name: "Wild Boar", strength: 7, agility: 10, physicalDefense: 4, magicalDefense: 3, maximumLife: 18 },
  wild_wolf: { id: "wild_wolf", name: "Wild Wolf", strength: 9, agility: 20, physicalDefense: 3, magicalDefense: 2, maximumLife: 18 },
  ember_chick: { id: "ember_chick", iceResistancePercent: -25, name: "Ember Chick", strength: 5, agility: 3, physicalDefense: 2, magicalDefense: 0, fireDamage: 2, fireMagicalDefense: 10, maximumLife: 12 },
  ember_chicken: { id: "ember_chicken", iceResistancePercent: -25, name: "Ember Chicken", strength: 10, agility: 8, physicalDefense: 6, magicalDefense: 0, fireDamage: 3, fireMagicalDefense: 15, maximumLife: 22 },
  ember_rooster: { id: "ember_rooster", iceResistancePercent: -25, name: "Ember Rooster", strength: 12, agility: 13, physicalDefense: 5, magicalDefense: 0, fireDamage: 4, fireMagicalDefense: 13, maximumLife: 25 },
  goblin_forager: { id: "goblin_forager", name: "Goblin Forager", strength: 8, agility: 7, physicalDefense: 4, magicalDefense: 5, maximumLife: 15 },
  elder_ember_rooster: { id: "elder_ember_rooster", iceResistancePercent: -25, name: "Elder Ember Rooster", strength: 20, agility: 5, physicalDefense: 10, magicalDefense: 0, fireDamage: 8, fireImmune: true, boss: true, maximumLife: 50 },
};
