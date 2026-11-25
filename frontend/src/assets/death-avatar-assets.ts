import type { PlayerAvatarId } from "@/src/game/player-avatar";
const DEATH_AVATARS = {
  1: { normal: require("../../assets/images/death_avatar1.png"), level25: require("../../assets/images/death_avatar1_lvl25.png") },
  2: { normal: require("../../assets/images/death_avatar2.png"), level25: require("../../assets/images/death_avatar2_lvl25.png") },
  3: { normal: require("../../assets/images/death_avatar3.png"), level25: require("../../assets/images/death_avatar3_lvl25.png") },
  4: { normal: require("../../assets/images/death_avatar4.png"), level25: require("../../assets/images/death_avatar4_lvl25.png") },
} as const;
export function getDeathAvatarSource(avatarId: PlayerAvatarId, level: number) {
  return level >= 25 ? DEATH_AVATARS[avatarId].level25 : DEATH_AVATARS[avatarId].normal;
}
