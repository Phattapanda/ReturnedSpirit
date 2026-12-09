import type { ImageSourcePropType } from "react-native";
import type { ForestMonsterId } from "@/src/game/monster-definitions";
export const MONSTER_IMAGES: Record<ForestMonsterId, ImageSourcePropType> = {
  forest_slime: require("../../assets/images/forest_slime.png"),
  feral_rabbit: require("../../assets/images/feral_rabbit.png"),
  wild_boar: require("../../assets/images/wild_boar.png"),
  wild_wolf: require("../../assets/images/wild_wolf.png"),
  ember_chick: require("../../assets/images/ember_chick.png"),
  ember_chicken: require("../../assets/images/ember_chicken.png"),
  ember_rooster: require("../../assets/images/ember_rooster.png"),
  goblin_forager: require("../../assets/images/goblin_forager.png"),
  elder_ember_rooster: require("../../assets/images/elder_ember_rooster.png"),
};
