import type { ImageSourcePropType } from "react-native";

export const PLAYER_AVATAR_KEY = "@game:player_avatar_id";

export type PlayerAvatarId = 1 | 2 | 3 | 4;
export type PlayerAvatarMood = "normal" | "sad" | "sick" | "tired" | "laugh";

export const DEFAULT_PLAYER_AVATAR_ID: PlayerAvatarId = 1;

export const PLAYER_AVATAR_IDS: PlayerAvatarId[] = [1, 2, 3, 4];

export const PLAYER_AVATARS: Record<PlayerAvatarId, Record<PlayerAvatarMood, ImageSourcePropType>> = {
  1: {
    normal: require("../../assets/images/avatar1_normal.png"),
    sad: require("../../assets/images/avatar1_sad.png"),
    sick: require("../../assets/images/avatar1_sick.png"),
    tired: require("../../assets/images/avatar1_tired.png"),
    laugh: require("../../assets/images/avatar1_laugh.png"),
  },
  2: {
    normal: require("../../assets/images/avatar2_normal.png"),
    sad: require("../../assets/images/avatar2_sad.png"),
    sick: require("../../assets/images/avatar2_sick.png"),
    tired: require("../../assets/images/avatar2_tired.png"),
    laugh: require("../../assets/images/avatar2_laugh.png"),
  },
  4: {
    normal: require("../../assets/images/avatar4_normal.png"),
    laugh: require("../../assets/images/avatar4_laugh.png"),
    sad: require("../../assets/images/avatar4_sad.png"),
    sick: require("../../assets/images/avatar4_sick.png"),
    tired: require("../../assets/images/avatar4_tired.png"),
  },
  3: {
    normal: require("../../assets/images/avatar3_normal.png"),
    sad: require("../../assets/images/avatar3_sad.png"),
    sick: require("../../assets/images/avatar3_sick.png"),
    tired: require("../../assets/images/avatar3_tired.png"),
    laugh: require("../../assets/images/avatar3_laugh.png"),
  },
};

export const AVATAR1_LEVEL25_PORTRAITS: Record<PlayerAvatarMood, ImageSourcePropType> = {
  normal: require("../../assets/images/avatar1_normal_lv25.png"),
  laugh: require("../../assets/images/avatar1_laugh_lv25.png"),
  sad: require("../../assets/images/avatar1_sad_lv25.png"),
  sick: require("../../assets/images/avatar1_sick_lv25.png"),
  tired: require("../../assets/images/avatar1_tired_lv25.png"),
};

export const AVATAR2_LEVEL25_PORTRAITS: Record<PlayerAvatarMood, ImageSourcePropType> = {
  normal: require("../../assets/images/avatar2_normal_lv25.png"),
  laugh: require("../../assets/images/avatar2_laugh_lv25.png"),
  sad: require("../../assets/images/avatar2_sad_lv25.png"),
  sick: require("../../assets/images/avatar2_sick_lv25.png"),
  tired: require("../../assets/images/avatar2_tired_lv25.png"),
};

export const AVATAR3_LEVEL25_PORTRAITS: Record<PlayerAvatarMood, ImageSourcePropType> = {
  normal: require("../../assets/images/avatar3_normal_lv25.png"),
  laugh: require("../../assets/images/avatar3_laugh_lv25.png"),
  sad: require("../../assets/images/avatar3_sad_lv25.png"),
  sick: require("../../assets/images/avatar3_sick_lv25.png"),
  tired: require("../../assets/images/avatar3_tired_lv25.png"),
};

export const AVATAR4_LEVEL25_PORTRAITS: Record<PlayerAvatarMood, ImageSourcePropType> = {
  normal: require("../../assets/images/avatar4_normal_lv25.png"),
  laugh: require("../../assets/images/avatar4_laugh_lv25.png"),
  sad: require("../../assets/images/avatar4_sad_lv25.png"),
  sick: require("../../assets/images/avatar4_sick_lv25.png"),
  tired: require("../../assets/images/avatar4_tired_lv25.png"),
};

export function normalizePlayerAvatarId(value: unknown): PlayerAvatarId {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return parsed === 2 || parsed === 3 || parsed === 4 ? parsed : DEFAULT_PLAYER_AVATAR_ID;
}

export function getPlayerAvatarSource(
  avatarId: PlayerAvatarId,
  mood: PlayerAvatarMood,
  level = 1,
): ImageSourcePropType {
  if (avatarId === 2 && level >= 25) return AVATAR2_LEVEL25_PORTRAITS[mood];
  if (avatarId === 3 && level >= 25) return AVATAR3_LEVEL25_PORTRAITS[mood];
  if (avatarId === 4 && level >= 25) return AVATAR4_LEVEL25_PORTRAITS[mood];
  return (avatarId === 1 && level >= 25 ? AVATAR1_LEVEL25_PORTRAITS : PLAYER_AVATARS[avatarId])[mood];
}

export function getPlayerAvatarForStamina(
  avatarId: PlayerAvatarId,
  stamina: number,
  level = 1,
): ImageSourcePropType {
  if (stamina >= 90) return getPlayerAvatarSource(avatarId, "laugh", level);
  if (stamina >= 60) return getPlayerAvatarSource(avatarId, "normal", level);
  if (stamina >= 30) return getPlayerAvatarSource(avatarId, "sad", level);
  if (stamina >= 10) return getPlayerAvatarSource(avatarId, "tired", level);
  return getPlayerAvatarSource(avatarId, "sick", level);
}
