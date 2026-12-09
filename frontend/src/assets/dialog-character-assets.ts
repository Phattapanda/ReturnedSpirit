import type { ImageSourcePropType } from "react-native";
import type { PlayerAvatarId } from "@/src/game/player-avatar";

export type DialogExpression = "normal" | "laugh" | "sad" | "sick" | "tired";
export const PLAYER_DIALOG_SCALE = 1;
export const AVATAR2_DIALOG_SCALE = 1;
export const AVATAR2_DIALOG_LOW_STAMINA_SCALE = 1;
export const AVATAR3_DIALOG_SCALE = 1;
export const INTRO_PLAYER_DIALOG_SCALE = 1;
export const RUPERT_DIALOG_SCALE = 0.98;
export const MERCHANT_DIALOG_SCALE = 0.95;
export const OLD_FARMER_DIALOG_SCALE = 0.76;
export const COACHMAN_DIALOG_SCALE = 0.9;

// Avatar 1's expression images use differently sized source canvases. Keep
// every expression in the same frame as the Kitchen's sad portrait so wider
// screens cannot make taller source files appear larger.
const AVATAR1_KITCHEN_ASPECT_RATIO = 512 / 916;

export const MERCHANT_GUILD_RECEPTIONIST_ASSETS = {
  dialog: require("../../assets/images/dialog/dialogue_receptionist_merchant.png"),
  portrait: require("../../assets/images/receptionist_merchant.png"),
} as const;

export function getPlayerDialogScale(avatarId: PlayerAvatarId, expression: DialogExpression = "normal"): number {
  if (avatarId === 2) return expression === "tired" || expression === "sick"
    ? AVATAR2_DIALOG_LOW_STAMINA_SCALE
    : AVATAR2_DIALOG_SCALE;
  if (avatarId === 3) return AVATAR3_DIALOG_SCALE;
  return PLAYER_DIALOG_SCALE;
}

export function getPlayerDialogAspectRatio(avatarId: PlayerAvatarId): number | undefined {
  return avatarId === 1 ? AVATAR1_KITCHEN_ASPECT_RATIO : undefined;
}

export function getDialogExpressionForStamina(stamina: number): DialogExpression {
  if (stamina >= 90) return "laugh";
  if (stamina >= 60) return "normal";
  if (stamina >= 30) return "sad";
  if (stamina >= 10) return "tired";
  return "sick";
}

export const DIALOG_CHARACTER_ASSETS = {
  ellie: {
    normal: require("../../assets/images/dialog/dialogue_ellie_normal.png"),
    laugh: require("../../assets/images/dialog/dialogue_ellie_laugh.png"),
    sad: require("../../assets/images/dialog/dialogue_ellie_sad.png"),
  },
  coachman: require("../../assets/images/dialog/dialogue_coachman.png"),
  oldFarmer: require("../../assets/images/dialog/old_farmer.png"),
  merchant: require("../../assets/images/dialog/dialogue_merchant.png"),
  traveller: require("../../assets/images/dialog/dialogue_traveller.png"),
  cityGuard: require("../../assets/images/dialog/dialogue_city_guard.png"),
  localBoozer: require("../../assets/images/dialog/dialogue_local_boozer.png"),
  merchantGuildReceptionist: MERCHANT_GUILD_RECEPTIONIST_ASSETS.dialog,
  rupert: {
    normal: require("../../assets/images/dialog/dialogue_rupert_normal.png"),
    laugh: require("../../assets/images/dialog/dialogue_rupert_laugh.png"),
    sad: require("../../assets/images/dialog/dialogue_rupert_sad.png"),
  },
  avatar1Level25: {
    normal: require("../../assets/images/dialog/dialogue_avatar1_normal_lv25.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar1_laugh_lv25.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar1_sad_lv25.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar1_sick_lv25.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar1_tired_lv25.png"),
  },
  avatar1: {
    normal: require("../../assets/images/dialog/dialogue_avatar1_normal.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar1_laugh.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar1_sad.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar1_sick.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar1_tired.png"),
  },
  avatar2Level25: {
    normal: require("../../assets/images/dialog/dialogue_avatar2_normal_lv25.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar2_laugh_lv25.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar2_sad_lv25.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar2_sick_lv25.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar2_tired_lv25.png"),
  },
  avatar2: {
    normal: require("../../assets/images/dialog/dialogue_avatar2_normal.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar2_laugh.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar2_sad.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar2_sick.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar2_tired.png"),
  },
  avatar4: {
    normal: require("../../assets/images/dialog/dialogue_avatar4_normal.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar4_laugh.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar4_sad.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar4_sick.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar4_tired.png"),
  },
  avatar4Level25: {
    normal: require("../../assets/images/dialog/dialogue_avatar4_normal_lv25.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar4_laugh_lv25.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar4_sad_lv25.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar4_sick_lv25.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar4_tired_lv25.png"),
  },
  avatar3Level25: {
    normal: require("../../assets/images/dialog/dialogue_avatar3_normal_lv25.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar3_laugh_lv25.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar3_sad_lv25.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar3_sick_lv25.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar3_tired_lv25.png"),
  },
  avatar3: {
    normal: require("../../assets/images/dialog/dialogue_avatar3_normal.png"),
    laugh: require("../../assets/images/dialog/dialogue_avatar3_laugh.png"),
    sad: require("../../assets/images/dialog/dialogue_avatar3_sad.png"),
    sick: require("../../assets/images/dialog/dialogue_avatar3_sick.png"),
    tired: require("../../assets/images/dialog/dialogue_avatar3_tired.png"),
  },
} as const;

export function getPlayerDialogCharacter(
  avatarId: PlayerAvatarId,
  expression: DialogExpression,
  fallback: ImageSourcePropType,
  level = 1,
): ImageSourcePropType {
  if (avatarId === 1) return (level >= 25 ? DIALOG_CHARACTER_ASSETS.avatar1Level25 : DIALOG_CHARACTER_ASSETS.avatar1)[expression];
  if (avatarId === 2) return (level >= 25 ? DIALOG_CHARACTER_ASSETS.avatar2Level25 : DIALOG_CHARACTER_ASSETS.avatar2)[expression];
  if (avatarId === 3) return (level >= 25 ? DIALOG_CHARACTER_ASSETS.avatar3Level25 : DIALOG_CHARACTER_ASSETS.avatar3)[expression];
  if (avatarId === 4) return (level >= 25 ? DIALOG_CHARACTER_ASSETS.avatar4Level25 : DIALOG_CHARACTER_ASSETS.avatar4)[expression];
  return fallback;
}
