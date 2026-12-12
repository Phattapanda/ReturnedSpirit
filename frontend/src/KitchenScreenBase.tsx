import CalendarButton from "@/src/components/calendar-button";
import { incomeCopper } from "@/src/game/currency-system";
import GlossaryItemButton from "@/src/components/item-glossary";
import { OWNED_ITEM_KEYS, ownedItemsFromWrite } from "@/src/game/item-glossary";
import type { ScrollViewInstance, ViewInstance } from "react-native";
import ItemGradeBadge from "@/src/components/item-grade-badge";
import { loadWaterStorage, consumeStoredWater } from "@/src/game/water-storage";
import WaterLocationHeading from "@/src/components/water-location-heading";
import { getKitchenTableStackLimit, useMagicalPaint } from "@/src/game/magical-paint";
import React, { useState, useRef, useEffect } from "react";
import { useManagedTimers } from "@/src/hooks/use-managed-timers";
import { UI_NOTIFICATION_DURATION_MS } from "@/src/ui/timings";
import { View, TouchableOpacity, Pressable, Image, Modal, StyleSheet, ScrollView, TextInput, KeyboardAvoidingView, Platform, Keyboard, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import { useLanguage } from "@/src/i18n/use-language";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withRepeat,
  cancelAnimation,
  runOnJS,
} from "react-native-reanimated";
import { GestureDetector, Gesture } from "react-native-gesture-handler";
import SceneBackground from "@/src/components/SceneBackground";
import CurrencyHud from "@/src/components/CurrencyHud";
import CurrencyPrice from "@/src/components/currency-price";
import ItemDurabilityBadge from "@/src/components/item-durability-badge";
import SeasonedItemBadge from "@/src/components/seasoned-item-badge";
import ScrollActivationOverlay from "@/src/components/scroll-activation-overlay";
import { useAudioManager } from "@/src/audio/AudioProvider";
import { useHaptics } from "@/src/feedback/haptics-provider";
import PlayerBag, { BagIconButton } from "@/src/components/PlayerBag";
import InventorySortButton from "@/src/components/inventory-sort-button";
import StatusModal from "@/src/components/StatusModal";
import QuestBookButton from "@/src/components/quest-book";
import PortraitBubble, { portraitBubbleTop } from "@/src/components/portrait-bubble";
import { getRupertItemHint } from "@/src/game/rupert-item-hints";
import StoryDialogOverlay, { type StoryDialogChoice, type StoryDialogLine } from "@/src/components/story-dialog-overlay";
import CharacterDialogFrame from "@/src/components/character-dialog-frame";
import { COACHMAN_DIALOG_SCALE, DIALOG_CHARACTER_ASSETS, RUPERT_DIALOG_SCALE, getDialogExpressionForStamina, getPlayerDialogAspectRatio, getPlayerDialogCharacter, getPlayerDialogScale } from "@/src/assets/dialog-character-assets";
import {
  DiningGuestCountBadge,
  LocationStatusBadge,
  notifyLocationStatusChanged,
  useLocationStatusBadges,
} from "@/src/components/location-status-badges";
import { subscribeKitchenPlayerThought } from "@/src/game/kitchen-runtime-context";
import {
  PLAYER_BAG_KEY, DEFAULT_BAG, KITCHEN_TABLE_KEY, ITEM_ATTRIBUTE, ITEM_CATALOG,
  CONSUMABLE_CATEGORY,
  applyLifeRecovery, applyStaminaRecovery, canConsumeForStamina, canStack, getContainerStackLimit, isKitchenCrate,
  getGrantedStatusEffectId, hasItemAttribute, isConsumable, isEdible,
  getItemDurability, isItemDiscardable,
  getConsumableCategory,
  normalizeBagItem, normalizeItemId, normalizePlayerBagData,
  type PlayerBagData, type BagItem,
} from "@/src/game/item-system";
import {
  applyRecipeToolUse,
  COOKING_RECIPES,
  consumeRecipeIngredients,
  createCraftedItem,
  createRecipeOutputs,
  summarizeRecipeOutput,
  discoverRecipe,
  findCookingRecipe,
  findCookingRecipeBlockedByToolLevel,
  getCraftableRecipeCount,
  loadDiscoveredRecipes,
  RUPERT_MORTAR_RECIPE_DIALOG_SEEN_KEY,
} from "@/src/game/cooking-system";
import { planKitchenItemToBag } from "@/src/game/kitchen-bag-transfer";
import { planKitchenCraftOutputs } from "@/src/game/kitchen-craft-output";
import { readRecipeItem, rollRecipeDrops } from "@/src/game/recipe-item";
import {
  PLAYER_STATS_KEY,
  DEFAULT_PLAYER_STATS,
  calcEffectiveStaminaCost,
  getActiveStaminaBuffReduction,
  getEffectiveEndurance,
  getEffectiveLuck,
  normalizePlayerStats,
  type PlayerStats,
} from "@/src/game/player-stats";
import { applyTemporaryEffect } from "@/src/game/status-effect-system";
import { potionBuffPotency } from "@/src/game/potion-effectiveness";
import { loadLogbook, limitLogbook, type LogEntry, LOGBOOK_KEY } from "@/src/game/logbook";
import { createSnapshot, discardRuntimeAndRestore } from "@/src/game/save-manager";
import { completeRupertAlchemyIntro } from "@/src/game/rupert-alchemy-intro";
import { unlockWorkshopOfferAfterRupertDialogue } from "@/src/game/workshop-system";
import { setPlaytimePaused } from "@/src/game/playtime-tracker";
import {
  guestTutorialHasReached,
  guestTutorialKeepsRupertInDining,
  loadGuestTutorialIntroStep,
  saveGuestTutorialIntroStep,
} from "@/src/game/guest-tutorial";
import { ensureAssetReady } from "@/src/assets/AssetManager";
import {
  DEFAULT_POST_GUEST_TUTORIAL_STATE,
  ALE_QUEST_ITEMS,
  GUEST_AREA_CLEAN_STAMINA_COST,
  GUEST_AREA_CLEAN_STEPS_REQUIRED,
  OUTSIDE_CLEAN_STAMINA_COST,
  OUTSIDE_CLEAN_STEPS_REQUIRED,
  HONEY_MEAD_QUEST_ITEMS,
  LATER_PLOT_NAILS_COST,
  LATER_PLOT_STONE_COST,
  LATER_PLOT_WOOD_COST,
  PLOT_PREMIUM_FERTILIZER_COST,
  PLOT_STANDARD_FERTILIZER_COST,
  SECOND_PLOT_STONE_COST,
  SECOND_PLOT_WOOD_COST,
  cleanGuestAreaOnce,
  cleanOutsideTavernOnce,
  isPlotUnlocked,
  grantFarmerCarrotSeedOnce,
  isAleServiceAvailable,
  isGuestAreaComplete,
  isOutsideTavernCleanComplete,
  getKitchenTableRowCount,
  getKitchenTableSlotCount,
  loadPostGuestTutorialState,
  markSecondPlotThoughtSeen,
  markUpgradeIntroSeen,
  purchaseGardenPlotBuild,
  purchasePlotYieldUpgrade,
  purchaseTavernDrinkUpgrade,
  type TavernDrinkUpgradeId,
  type PostGuestTutorialState,
} from "@/src/game/post-guest-tutorial";
import { loadGuestState } from "@/src/game/guest-system";
import {
  SHARED_RESOURCE_DEFAULTS,
  SHARED_RESOURCES_KEY,
  type SharedResources,
} from "@/src/game/shared-resources";
import {
  DEFAULT_PLAYER_AVATAR_ID,
  PLAYER_AVATAR_KEY,
  getPlayerAvatarForStamina,
  normalizePlayerAvatarId,
  type PlayerAvatarId,
} from "@/src/game/player-avatar";
import {
  loadTitheState,
  setTithePhase,
  type TitheEventPhase,
} from "@/src/game/tithe-system";
import { loadExploreNavigationUnlocked } from "@/src/game/travel-system";
import { unlockQuestBook } from "@/src/game/questbook-system";
import { loadTavernQuestState, unlockRupertCoalQuest, notifyTavernQuestPrerequisitesChanged, subscribeTavernQuests } from "@/src/game/tavern-quest-system";
import { DEFAULT_GUEST_ROOM_STATE, GUEST_ROOM_MAX_STORED_DAYS, advanceGuestRoomState, collectGuestRoomIncome, getGuestRoomDailyIncome, getGuestRoomStoredIncome, isGuestRoomIncomeFull, loadGuestRoomState, subscribeGuestRoomState, type GuestRoomState } from "@/src/game/guest-room-system";
import {
  DEFAULT_SMALL_CRATE_STATE,
  KITCHEN_SMALL_CRATE_KEY,
  CRATE_DEFINITIONS, crateStorageKey, type CrateType,
  addItemToSmallCrate,
  loadSmallCrateState,
  moveCrateSlotToKitchen,
  saveSmallCrateState,
  type SmallCrateState,
} from "@/src/game/kitchen-small-crate";
import { nextInventorySortMode, sortInventorySlots, type InventorySortMode } from "@/src/game/inventory-sort";
import {
  acceptCoachmanEscort,
  declineCoachmanEscort,
  getCalendarDayNumber,
  loadCoachmanEscortState,
  markCoachmanOfferStarted,
  markRupertMonsterWarningSeen,
} from "@/src/game/coachman-escort-system";

// ─── Storage keys ─────────────────────────────────────────────────────────────

const SK = {
  TUTORIAL_DONE: "@tutorial:kitchen_done",
  PLAYER_NAME: "@game:player_name",
  STAMINA: "@game:stamina",
  LIFE: "@game:life",
  DAY_INDEX: "@game:day_index",
  GARDEN_ENTERED: "@garden:has_entered",
  HAS_SEEN_POST_GARDEN_DLG: "@kitchen:has_seen_post_garden_dialog",
  DORMITORY_UNLOCKED: "@kitchen:dormitory_unlocked",
  TUESDAY_MORNING_SHOWN: "@kitchen:tuesday_morning_shown",
  FIRST_SLEEP_DONE: "@room:first_sleep_completed",
  CRAFTING_READY: "@garden:crafting_tutorial_ready",
  SOUP_DEMO_SEEN: "@kitchen:soup_demo_seen",
  COOKING_DONE:   "@kitchen:cooking_tutorial_done",
  COOKING_STEP:   "@kitchen:cooking_tutorial_step",
  CRAFT_INGREDIENTS: "@kitchen:craft_ingredients",
  CRAFT_TOOL_SLOT:   "@kitchen:craft_tool_slot",
  SAVE_LOCATION:     "@game:save_location",
} as const;

// ─── Sizes & durations ────────────────────────────────────────────────────────

// SOUP_FLY_SIZE removed — now driven by soupFlySize shared value (measured from slot)
const FLY_MS = 350;
const RETURN_MS = 500;
const STA_MS = 900;
const FLOAT_MS = 2200;       // centralized float duration (slower/softer)
const FLOAT_RISE_PX = 32;    // how far floats rise
const FLOAT_FADE_IN_MS = 200;
const FLOAT_FADE_OUT_MS = 400;
const BUBBLE_INTRO_MS   = 3500;
const BUBBLE_INSPECT_MS = 4500;
const BUBBLE_REJECT_MS  = 4000;
const CONSUME_MS = 420;
const NEW_RECIPE_HOLD_MS = 1700;

// ─── Types ────────────────────────────────────────────────────────────────────

type TState =
  | "LOADING" | "IDLE"
  | "INTRO_DIALOG"
  | "SOUP_FLYING" | "SOUP_AVAILABLE"
  | "SOUP_ON_TABLE" | "TOOLTIP_VISIBLE"
  | "REJECTION_DIALOG" | "SOUP_RETURNING"
  | "CONSUMING" | "STAMINA_ANIMATING"
  | "POST_DIALOG" | "QUESTION_CHOICE"
  | "WHERE_AM_I" | "WHO_ARE_YOU"
  | "NAME_INPUT"
  | "FINAL_DIALOG" | "TUTORIAL_DONE"
  | "KITCHEN_DIALOG_FINISHED"
  | "WAITING_FOR_GARDEN_LOCATION_CLICK"
  | "POST_GARDEN_DIALOG"
  | "TUESDAY_KITCHEN_GARDEN_PROMPT"
  | "CRAFTING_TUTORIAL_READY"
  | "COOKING_UNPACK_WAIT"
  | "OLDPOT_FLYING"
  | "COOKING_CRAFT_READY"
  | "COOKING_CRAFT_DONE"
  | "COOKING_SHARE_EAT"
  | "COOKING_DONE"
  | "WAITING_FOR_DINING_LOCATION_CLICK";

type DLine = {
  id?: string;     // stable ID for logbook deduplication
  speaker: string;
  portrait: "normal" | "sad" | "laugh" | "player";
  text: string;
  highlightedPhrases?: readonly string[];
};

type PendingRecipePresentation = {
  name: string;
  outputId: string;
  showMortarDiscoveryDialog?: boolean;
};

type LRect = { x: number; y: number; w: number; h: number; cx?: number; cy?: number };

// Interaction policy for context bubbles
type BubblePolicy = "BLOCK_ALL" | "ALLOW_ITEM" | "LOCK_TUTORIAL" | "GARDEN_PROMPT";
interface BubbleConfig {
  text: string;
  speaker: string;
  policy: BubblePolicy;
  highlightedPhrases?: readonly string[];
}

function TranslatedDialogText({ text: original, phrases = [] }: { text: string; phrases?: readonly string[] }) {
  const { t } = useLanguage();
  const text = t(original);
  const filtered = phrases.filter(Boolean).map(t);
  if (filtered.length === 0) return text;
  const matcher = new RegExp(`(${filtered.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(matcher).map((part, index) => {
    const highlighted = filtered.some((phrase) => phrase.toLocaleLowerCase() === part.toLocaleLowerCase());
    return <Text key={`${index}-${part}`} style={highlighted ? styles.dialogHighlight : undefined}>{part}</Text>;
  });
}

function mergeLogbookEntries(current: LogEntry[], stored: LogEntry[]): LogEntry[] {
  const merged = new Map<string, LogEntry>();
  [...current, ...stored].forEach((entry) => {
    if (!merged.has(entry.id)) merged.set(entry.id, entry);
  });
  return limitLogbook([...merged.values()]
    .sort((left, right) => left.seq - right.seq));
}

// ─── Location data ────────────────────────────────────────────────────────────

const LOCS = [
  { id: "kitchen",   active: true,  locked: false },
  { id: "garden",    active: false, locked: true  },
  { id: "dining",    active: false, locked: true  },
  { id: "dormitory", active: false, locked: true  },
  { id: "mail",      active: false, locked: true  },
  { id: "explore",   active: false, locked: true  },
];

const BASE_KITCHEN_TABLE_SLOT_COUNT = 12;
// Keep crafting slots in a separate logical range so added Kitchen rows never
// collide with Ingredient/Tool gesture identifiers.
const CRAFT_INGREDIENT_SLOT_BASE = 100;
const CRAFT_TOOL_SLOT = CRAFT_INGREDIENT_SLOT_BASE + 3;
const CRAFT_TOOL_IDS = new Set([
  "oldpot",
  "cooking_pot",
  "fine_cooking_pot",
  "frying_pan",
  "mortar_and_pestle",
  "tool_kitchen_knife",
  "tool_rusty_butchering_knife",
  "tool_iron_butchering_knife",
  "tool_steel_butchering_knife",
]);

function isKitchenTableSlot(slot: number): boolean {
  return slot >= 0 && slot < CRAFT_INGREDIENT_SLOT_BASE;
}

function isCraftToolItem(item: BagItem | null | undefined): boolean {
  return !!item && CRAFT_TOOL_IDS.has(item.id);
}

function UpgradeRequirement({ label, have, need }: { label: string; have: number; need: number }) {
  return (
    <Text style={[styles.upgradeRequirement, have < need && styles.upgradeRequirementMissing]}>
      {label} {have}/{need}
    </Text>
  );
}

const IMG = {
  kitchen:     require("../assets/images/kitchen1.png"),
  soup_herb:   require("../assets/images/soup_herb.png"),
  rupert:      require("../assets/images/rupert.png"),
  rupertsad:   require("../assets/images/rupertsad.png"),
  rupertlaugh: require("../assets/images/rupertlaugh.png"),
  coachman:    require("../assets/images/coachman.png"),
  avLaugh:     require("../assets/images/avatar1_laugh.png"),
  avNormal:    require("../assets/images/avatar1_normal.png"),
  avSad:       require("../assets/images/avatar1_sad.png"),
  avTired:     require("../assets/images/avatar1_tired.png"),
  avSick:      require("../assets/images/avatar1_sick.png"),
  // Location bar icons
  loc_kitchen:   require("../assets/images/gotokitchen.png"),
  loc_garden:    require("../assets/images/gotogarden.png"),
  loc_dining:    require("../assets/images/gotodining.png"),
  loc_dormitory: require("../assets/images/gotodormitory.png"),
  loc_mail:      require("../assets/images/gotomail.png"),
  loc_explore:   require("../assets/images/goexplore.png"),
  loc_storage:   require("../assets/images/gotostorage.png"),
  staff:         require("../assets/images/staff.png"),
  oldpot:        require("../assets/images/oldpot.png"),
  garbage_bin:   require("../assets/images/garbage_bin.png"),
};

import { ITEM_IMAGES as SHARED_ITEM_IMAGES } from "@/src/assets/item-images";

// Share inventory images so new items also appear on the table and in crates.
const ITEM_IMAGES: Record<string, ImageSourcePropType> = {
  ...SHARED_ITEM_IMAGES,
  magical_paint: require("../assets/images/magical_paint.png"),
  recipe: require("../assets/images/recipe.png"),
  alchemy_recipe: require("../assets/images/alchemy_recipe.png"),
  bag_herb:    require("../assets/images/bag_herb.png"),
  bag_carrot:  require("../assets/images/bag_carrot.png"),
  bag_onion:   require("../assets/images/bag_onion.png"),
  bag_potato:  require("../assets/images/bag_potato.png"),
  bag_lettuce: require("../assets/images/bag_lettuce.png"),
  bag_cucumber: require("../assets/images/bag_cucumber.png"),
  bag_spinach: require("../assets/images/bag_spinach.png"),
  bag_tomato: require("../assets/images/bag_tomato.png"),
  bag_pumpkin: require("../assets/images/bag_pumpkin.png"),
  carrot:      require("../assets/images/carrot.png"),
  potato:      require("../assets/images/potato.png"),
  onion:       require("../assets/images/onion.png"),
  spinach:     require("../assets/images/spinach.png"),
  pumpkin:     require("../assets/images/pumpkin.png"),
  egg:         require("../assets/images/egg.png"),
  white_meat:  require("../assets/images/meat_white.png"),
  red_meat:    require("../assets/images/meat_red.png"),
  fish:        require("../assets/images/meat_fish.png"),
  ember_chicken_egg: require("../assets/images/egg_ember_chicken.png"),
  ember_chicken_meat: require("../assets/images/meat_ember_chicken.png"),
  elder_ember_comb: require("../assets/images/elder_ember_comb.png"),
  rooster_comb: require("../assets/images/elder_ember_comb.png"),
  ember_feather: require("../assets/images/ember_feather.png"),
  fang: require("../assets/images/fang.png"),
  fur: require("../assets/images/fur.png"),
  hide: require("../assets/images/hide.png"),
  weak_monster_core: require("../assets/images/monster_core_weak.png"),
  mushroom: require("../assets/images/mushroom.png"),
  mushroom_rare: require("../assets/images/mushroom_rare.png"),
  nuts: require("../assets/images/nuts.png"),
  slime_gel: require("../assets/images/slime_gel.png"),
  tusk: require("../assets/images/tusk.png"),
  wild_berries: require("../assets/images/wild_berries.png"),
  wolf_pelt: require("../assets/images/wolf_pelt.png"),
  bark: require("../assets/images/bark.png"),
  charred_wood: require("../assets/images/charred_wood.png"),
  leather: require("../assets/images/leather.png"),
  rope: require("../assets/images/rope.png"),
  torch: require("../assets/images/torch_normal.png"),
  return_bell: require("../assets/images/return_bell.png"),
  coal: require("../assets/images/coal.png"),
  ore_iron: require("../assets/images/ore_iron.png"),
  ore_copper: require("../assets/images/ore_copper.png"),
  ore_silver: require("../assets/images/ore_silver.png"),
  ore_gold: require("../assets/images/ore_gold.png"),
  ingot_iron: require("../assets/images/ingot_iron.png"),
  ingot_steel: require("../assets/images/ingot_steel.png"),
  ingot_copper: require("../assets/images/ingot_copper.png"),
  ingot_silver: require("../assets/images/ingot_silver.png"),
  ingot_gold: require("../assets/images/ingot_gold.png"),
  sap: require("../assets/images/sap.png"),
  syrup: require("../assets/images/syrup.png"),
  alchemy_powder_yellow: require("../assets/images/alchemy_powder_yellow.png"),
  alchemy_powder_red: require("../assets/images/alchemy_powder_red.png"),
  alchemy_powder_green: require("../assets/images/alchemy_powder_green.png"),
  alchemy_powder_blue: require("../assets/images/alchemy_powder_blue.png"),
  alchemy_powder_brown: require("../assets/images/alchemy_powder_brown.png"),
  alchemy_powder_white: require("../assets/images/alchemy_powder_white.png"),
  alchemy_powder_black: require("../assets/images/alchemy_powder_black.png"),
  malted_barley: require("../assets/images/quest_item.png"),
  quest_lost_adventurer_item: require("../assets/images/quest_item.png"),
  quest_guild_provisions: require("../assets/images/quest_item.png"),
  brewers_yeast: require("../assets/images/quest_item.png"),
  dried_hop_cones: require("../assets/images/quest_item.png"),
  raw_wildflower_honey: require("../assets/images/quest_item.png"),
  mead_yeast: require("../assets/images/quest_item.png"),
  grown_cinnamon_stalks_cloves: require("../assets/images/quest_item.png"),
  yeast_nutrients: require("../assets/images/quest_item.png"),
  tomato: require("../assets/images/tomato.png"),
  cucumber: require("../assets/images/cucumber.png"),
  lettuce: require("../assets/images/lettuce.png"),
  pan_fried_eggs: require("../assets/images/pan_fried_eggs.png"),
  pan_fishermans_fry: require("../assets/images/pan_fishermans_fry.png"),
  pan_meat_and_carrots: require("../assets/images/pan_meat_and_carrots.png"),
  pan_meat_skillet: require("../assets/images/pan_meat_skillet.png"),
  pan_mushroom_skillet: require("../assets/images/pan_mushroom_skillet.png"),
  pan_fried_potatoes: require("../assets/images/pan_fried_potatoes.png"),
  pan_ember_chicken_skillet: require("../assets/images/pan_ember_chicken_skillet.png"),
  pan_ember_egg_hash: require("../assets/images/pan_ember_egg_hash.png"),
  pan_farmhouse: require("../assets/images/farmhouse_pan.png"),
  pan_rare_mushroom_skillet: require("../assets/images/pan_rare_mushroom_skillet.png"),
  knife_garden_salad: require("../assets/images/knife_garden_salad.png"),
  knife_carrot_cucumber_salad: require("../assets/images/knife_carrot_cucumber_salad.png"),
  knife_fishermans_cold_plate: require("../assets/images/knife_fishermans_cold_plate.png"),
  snowberrysherbet: require("../assets/images/snowberry_sherbet.png"),
  cooking_pot: require("../assets/images/cooking_pot.png"),
  frying_pan: require("../assets/images/frying_pan.png"),
  mortar_and_pestle: require("../assets/images/mortar_and_pestle.png"),
  fine_cooking_pot: require("../assets/images/fine_cooking_pot.png"),
  snowberry: require("../assets/images/snowberry.png"),
  soup_herb: require("../assets/images/soup_herb.png"),
  soup_carrot: require("../assets/images/soup_carrot.png"),
  soup_potato: require("../assets/images/soup_potato.png"),
  soup_onion: require("../assets/images/soup_onion.png"),
  soup_carrot_potato: require("../assets/images/soup_carrot-potato.png"),
  stew_vegetable: require("../assets/images/stew_vegetable.png"),
  soup_ember_egg: require("../assets/images/soup_ember_egg.png"),
  stew_beef: require("../assets/images/stew_beef.png"),
  stew_chicken: require("../assets/images/stew_chicken.png"),
  stew_ember_chicken: require("../assets/images/stew_ember_chicken.png"),
  stew_fisherman: require("../assets/images/stew_fisherman.png"),
  water_jar: require("../assets/images/water_jar.png"),
  bucket:      require("../assets/images/bucket.png"),
  bucketwater: require("../assets/images/bucketwater.png"),
  empty_bottle: require("../assets/images/empty_bottle.png"),
  seed_herb:   require("../assets/images/seed_herb.png"),
  herbs:       require("../assets/images/herbs.png"),
  spices:      require("../assets/images/spices.png"),
  oldpot:      require("../assets/images/oldpot.png"),
  tool_rusty_butchering_knife: require("../assets/images/tool_rusty_butchering_knife.png"),
  tool_iron_butchering_knife: require("../assets/images/tool_iron_butchering_knife.png"),
  tool_steel_butchering_knife: require("../assets/images/tool_steel_butchering_knife.png"),
  armor_leather_bracers: require("../assets/images/armor_leather_bracers.png"),
  armor_leather_armor: require("../assets/images/armor_leather_armor.png"),
  weapon_iron_dagger: require("../assets/images/weapon_iron_dagger.png"),
  weapon_iron_shortsword: require("../assets/images/weapon_iron_shortsword.png"),
  crate1: require("../assets/images/crate1.png"),
  crate2: require("../assets/images/crate2.png"),
  crate3: require("../assets/images/crate3.png"),
  monster_carcass: require("../assets/images/monster_carcass.png"),
  potion_stamina_low_grade: require("../assets/images/potion_stamina_low_grade.png"),
  questbook: require("../assets/images/questbook.png"),
  recipe_book: require("../assets/images/recipe_book.png"),
  potion_healing_low_grade: require("../assets/images/potion_healing_low_grade.png"),
  potion_energy_low_grade: require("../assets/images/potion_energy_low_grade.png"),
  potion_strength: require("../assets/images/potion_strength.png"),
  potion_defense: require("../assets/images/potion_defense.png"),
  standard_fertilizer: require("../assets/images/fertilizer.png"),
  premium_fertilizer: require("../assets/premiumfertilizer.png"),
  seed_carrot: require("../assets/images/seed_carrot.png"),
  seed_onion: require("../assets/images/seed_onion.png"),
  seed_potato: require("../assets/images/seed_potato.png"),
  wood: require("../assets/images/wood.png"),
  stone: require("../assets/images/stone.png"),
  cloth: require("../assets/images/cloth.png"),
  nails: require("../assets/images/nails.png"),
  paint: require("../assets/images/paint.png"),
  antidote: require("../assets/images/antidote.png"),
  shard_mana: require("../assets/images/shard_mana.png"),
  stone_mana: require("../assets/images/stone_mana.png"),
  energydrink: require("../assets/images/energy Drink.png"),
  energypill: require("../assets/images/energy Pill.png"),
  healthymuffin: require("../assets/images/healthy muffin.png"),
  goldenapple: require("../assets/images/golden apple.png"),
  tool_kitchen_knife: require("../assets/images/cooking_knife.png"),
};

type RecipeCategoryId = "mortar" | "pot" | "pan" | "knife";

const RECIPE_CATEGORIES: readonly {
  id: RecipeCategoryId;
  label: string;
  image: ImageSourcePropType;
}[] = [
  { id: "mortar", label: "Mortar and Pestle Recipes", image: require("../assets/images/mortar_and_pestle.png") },
  { id: "pot", label: "Pot Recipes", image: require("../assets/images/oldpot.png") },
  { id: "pan", label: "Pan Recipes", image: require("../assets/images/frying_pan.png") },
  { id: "knife", label: "Knife Recipes", image: require("../assets/images/cooking_knife.png") },
] as const;

function recipeCategoryForTool(toolId: string | null): RecipeCategoryId | null {
  if (toolId === "mortar_and_pestle") return "mortar";
  if (!toolId) return null;
  if (toolId === "oldpot" || toolId === "cooking_pot" || toolId === "fine_cooking_pot") return "pot";
  if (toolId === "frying_pan") return "pan";
  if (toolId.includes("knife")) return "knife";
  return null;
}

function isRecipeVisibleInBook(recipeId: string, discoveredRecipeIds: readonly string[]): boolean {
  return discoveredRecipeIds.includes(recipeId);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function avatarSrc(avatarId: PlayerAvatarId, st: number, level: number) {
  return getPlayerAvatarForStamina(avatarId, st, level);
}
function rupertSrc(p: "normal" | "sad" | "laugh") {
  return p === "sad" ? IMG.rupertsad : p === "laugh" ? IMG.rupertlaugh : IMG.rupert;
}
function inRect(x: number, y: number, r: LRect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
function inExpandedRect(x: number, y: number, r: LRect, pad = 14): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

// ─── Dialog data (modal story only) ───────────────────────────────────────────

const D_UPGRADE_INTRO: DLine[] = [
  { id: "d_upgrade.0", speaker: "Rupert", portrait: "laugh", text: '"You handled your first guest well."' },
  { id: "d_upgrade.1", speaker: "Rupert", portrait: "normal", text: '"You can always talk to me if you want to change something."', highlightedPhrases: ["talk to me if you want to change something"] },
  { id: "d_upgrade.2", speaker: "Rupert", portrait: "normal", text: '"If we have more mouths to feed, we need a second garden bed."', highlightedPhrases: ["need a second garden bed"] },
  { id: "d_upgrade.3", speaker: "Rupert", portrait: "sad", text: '"The dining hall would need to be thoroughly cleaned to be ready for other guests again."', highlightedPhrases: ["cleaned to be ready for other guests"] },
  { id: "d_upgrade.4", speaker: "Rupert", portrait: "normal", text: '"Here, take this book. You can use it to organize your thoughts."' },
];

const D_POST_CONSUMPTION: DLine[] = [
  { id: "d_post.0", speaker: "Old Innkeeper", portrait: "laugh",  text: '"Well, you do look a little healthier now."' },
  { id: "d_post.1", speaker: "Old Innkeeper", portrait: "sad",    text: '"Please forgive me. I wish I could offer you something better."' },
];
const D_WHERE_AM_I: DLine[] = [
  { id: "d_where.0", speaker: "Old Innkeeper", portrait: "normal", text: '"Well... you are in my tavern. The old inn by the crossroads."' },
  { id: "d_where.1", speaker: "Old Innkeeper", portrait: "sad",    text: '"I found you outside, collapsed near the door. You were barely breathing."' },
  { id: "d_where.2", speaker: "Old Innkeeper", portrait: "normal", text: '"I brought you in and gave you what little I had. You have been asleep for hours."' },
  { id: "d_where.3", speaker: "Old Innkeeper", portrait: "laugh",  text: '"Consider this a safe haven for now. You are welcome here."' },
];
const D_WHO_INTRO: DLine[] = [
  { id: "d_who.0", speaker: "Old Innkeeper", portrait: "normal", text: '"Of course. Let me introduce myself. My name is Rupert."' },
];
const D_WHO_ASK: DLine = { id: "d_who.ask", speaker: "Rupert", portrait: "normal", text: '"What is your name?"' };
const dWhoConfirm = (name: string): DLine[] => [
  { id: "d_who.confirm", speaker: "Rupert", portrait: "laugh", text: `"Nice to meet you, ${name}."` },
];
const dFinal = (name: string): DLine[] => [
  { id: "d_final.0",  speaker: name,     portrait: "player",  text: '"You saved me."' },
  { id: "d_final.1",  speaker: "Rupert", portrait: "normal",  text: '"No need to thank me. No one should be left lying in the mud."' },
  { id: "d_final.2",  speaker: name,     portrait: "player",  text: '"I was on the road for days... I can barely remember the way."' },
  { id: "d_final.3",  speaker: "Rupert", portrait: "normal",  text: '"You can rest here until you feel better. You can use the spare room upstairs."' },
  { id: "d_final.4",  speaker: "Rupert", portrait: "sad",     text: '"Though the dust has likely made itself more at home there than any guests."' },
  { id: "d_final.5",  speaker: name,     portrait: "player",  text: '"You would really let me stay?"' },
  { id: "d_final.6",  speaker: "Rupert", portrait: "normal",  text: '"Why not? The tavern is big enough for two."' },
  { id: "d_final.7",  speaker: "Rupert", portrait: "sad",     text: '"I wish I could offer more comfort, but I\'m not as strong as I used to be."' },
  { id: "d_final.8",  speaker: name,     portrait: "player",  text: '"I\'ll help you with whatever needs doing - cleaning, fetching wood, repairs..."' },
  { id: "d_final.9",  speaker: "Rupert", portrait: "normal",  text: '"You want to work? For an old bed and a thin soup?"' },
  { id: "d_final.10", speaker: name,     portrait: "player",  text: '"For a roof over my head. For your kindness."' },
  { id: "d_final.11", speaker: "Rupert", portrait: "laugh",   text: '"All right, all right. If you really want to help... I\'m an old man who\'s happy to have some company."' },
  { id: "d_final.12", speaker: name,     portrait: "player",  text: '"Thank you."' },
];

const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;

const dPostGarden = (name: string): DLine[] => [
  { id: "d_post_garden.0", speaker: "Rupert", portrait: "laugh",  text: '"Thank you for your help."' },
  { id: "d_post_garden.1", speaker: name,     portrait: "player", text: '"You\'re welcome. Let me know if anything else needs to be done."' },
  { id: "d_post_garden.2", speaker: "Rupert", portrait: "normal", text: '"Oh, no. You\'ve had a long journey, and you\'ve only just begun to recover."' },
  { id: "d_post_garden.3", speaker: "Rupert", portrait: "normal", text: '"Let\'s call it a day."' },
];

const D_OLDPOT_DELIVER: DLine[] = [
  { id: "d_oldpot.0", speaker: "Rupert", portrait: "normal", text: '"Good. You have all the ingredients we need."' },
  { id: "d_oldpot.1", speaker: "Rupert", portrait: "laugh",  text: '"Let me grab the old pot from the shelf. It has been waiting long enough."' },
];

const D_CRAFT_SUCCESS: DLine[] = [
  { id: "d_craft.0", speaker: "Rupert", portrait: "laugh", text: '"Well done! The herb soup is ready."' },
];

const D_RUPERT_ALCHEMY_INTRO: DLine[] = [
  { id: "d_rupert_alchemy.0", speaker: "Rupert", portrait: "normal", text: '"I see that you were successful in the Forest Dungeon?"' },
  { id: "d_rupert_alchemy.1", speaker: "Rupert", portrait: "normal", text: '"Oh, this is part of a monster. This type of ingredient can be used for alchemy."' },
  { id: "d_rupert_alchemy.2", speaker: "Rupert", portrait: "sad", text: '"I\'m not very familiar with this, but you can buy recipes in the city."' },
];

const D_RUPERT_MORTAR_RECIPE_DISCOVERY: DLine[] = [
  {
    id: "d_rupert_mortar_recipe.0",
    speaker: "Rupert",
    portrait: "laugh",
    text: '"It seems you have a knack for alchemy. With others, it just turns into sludge."',
    highlightedPhrases: ["alchemy"],
  },
  {
    id: "d_rupert_mortar_recipe.1",
    speaker: "Rupert",
    portrait: "normal",
    text: '"If you like, you can use the outbuilding if you need a workshop of your own. The local carpenter can help you with that."',
    highlightedPhrases: ["workshop", "carpenter"],
  },
];

const HARVEST_BAG_CONTENTS = {
  bag_herb: { itemId: "herbs", singular: "herb", plural: "herbs" },
  bag_carrot: { itemId: "carrot", singular: "carrot", plural: "carrots" },
  bag_onion: { itemId: "onion", singular: "onion", plural: "onions" },
  bag_potato: { itemId: "potato", singular: "potato", plural: "potatoes" },
  bag_lettuce: { itemId: "lettuce", singular: "lettuce", plural: "lettuce" },
  bag_cucumber: { itemId: "cucumber", singular: "cucumber", plural: "cucumbers" },
  bag_spinach: { itemId: "spinach", singular: "spinach", plural: "spinach" },
  bag_tomato: { itemId: "tomato", singular: "tomato", plural: "tomatoes" },
  bag_pumpkin: { itemId: "pumpkin", singular: "pumpkin", plural: "pumpkins" },
} as const;

type HarvestBagId = keyof typeof HARVEST_BAG_CONTENTS;

function isHarvestBagId(itemId: string): itemId is HarvestBagId {
  return itemId in HARVEST_BAG_CONTENTS;
}

const COOKING_RECIPE_INGREDIENT_IDS = new Set(
  COOKING_RECIPES.flatMap((recipe) => recipe.ingredients.map((ingredient) => ingredient.id)),
);

/** Ingredients, prepared dishes, recipe intermediates, Kitchen vessels and usable stacked supplies can be split one item at a time. */
function isKitchenSplittableStack(item: BagItem): boolean {
  return item.id === "return_bell" ||
    item.id === "bucket" ||
    item.id === "monster_carcass" ||
    getConsumableCategory(item) === CONSUMABLE_CATEGORY.POTION ||
    isEdible(item) ||
    hasItemAttribute(item, ITEM_ATTRIBUTE.INGREDIENT) ||
    COOKING_RECIPE_INGREDIENT_IDS.has(item.id);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function KitchenScreen({
  entryStamina,
  rupertAlchemyIntroRequested = false,
}: {
  entryStamina?: number;
  rupertAlchemyIntroRequested?: boolean;
}) {
  const { t } = useLanguage();
  const {
    setManagedTimeout: setTimeout,
    clearManagedTimeout: clearTimeout,
    setManagedInterval: setInterval,
    clearManagedInterval: clearInterval,
  } = useManagedTimers();
  const router = useRouter();
  const { guestCount, harvestReady, mailboxUnread, merchantPresent, receptionistPresent, sleepReady } = useLocationStatusBadges();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [playerAvatarId, setPlayerAvatarId] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR_ID);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PLAYER_AVATAR_KEY)
      .then((raw) => { if (active) setPlayerAvatarId(normalizePlayerAvatarId(raw)); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // ── Audio
  const audioManager = useAudioManager();
  const { triggerHaptic } = useHaptics();
  const { crossfadeTo } = audioManager;

  // Restore the Kitchen theme whenever this retained stack screen regains focus.
  useFocusEffect(
    React.useCallback(() => {
      crossfadeTo('kitchen', 3000);
    }, [crossfadeTo]),
  );

  // ── Menu modals
  const [showMenu, setShowMenu] = useState(false);
  const [emptyWaterPulse, setEmptyWaterPulse] = useState(0);

  useEffect(() => {
    void setPlaytimePaused(showMenu);
    return () => { void setPlaytimePaused(false); };
  }, [showMenu]);
  const [showRecipes, setShowRecipes] = useState(false);
  const [ownedRecipeCategories, setOwnedRecipeCategories] = useState<Set<RecipeCategoryId>>(new Set());
  async function openRecipes() {
    // Include stored tools, not just the tool currently placed in the crafting slot.
    const stored = await AsyncStorage.multiGet([...OWNED_ITEM_KEYS]);
    const categories = stored.flatMap(([key, raw]) => raw ? ownedItemsFromWrite(key, raw) : [])
      .map(item => recipeCategoryForTool(item.id))
      .filter((category): category is RecipeCategoryId => category !== null);
    setOwnedRecipeCategories(new Set(categories));
    setRecipeCategory(null);
    setShowRecipes(true);
  }
  const [recipeCategory, setRecipeCategory] = useState<RecipeCategoryId | null>(null);
  const [recipeSlotSize, setRecipeSlotSize] = useState(44);
  const [discoveredRecipeIds, setDiscoveredRecipeIds] = useState<string[]>([]);
  const discoveredRecipeIdsRef = useRef<string[]>([]);
  const [newRecipePresentation, setNewRecipePresentation] = useState<PendingRecipePresentation | null>(null);
  const pendingNewRecipeRef = useRef<PendingRecipePresentation | null>(null);
  const mortarRecipeDialogSeenRef = useRef(false);
  const newRecipeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const newRecipeScale = useSharedValue(1.18);
  const newRecipeOpacity = useSharedValue(0);
  const [showUpgrades, setShowUpgrades] = useState(false);
  const [upgradeCategory, setUpgradeCategory] = useState<"overview" | "garden" | "tavern" | "guest_rooms">("overview");
  const rupertUpgradeScrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    rupertUpgradeScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [upgradeCategory]);

  useEffect(() => {
    let active = true;
    loadDiscoveredRecipes().then((ids) => {
      if (!active) return;
      discoveredRecipeIdsRef.current = ids;
      setDiscoveredRecipeIds(ids);
    }).catch(() => {});
    return () => {
      active = false;
      if (newRecipeTimerRef.current) clearTimeout(newRecipeTimerRef.current);
    };
  }, [clearTimeout]);

  const newRecipeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: newRecipeOpacity.value,
    transform: [{ scale: newRecipeScale.value }],
  }));

  function showNewRecipePresentation(recipe: { name: string; outputId: string }) {
    if (newRecipeTimerRef.current) clearTimeout(newRecipeTimerRef.current);
    setNewRecipePresentation(recipe);
    newRecipeScale.value = 1.18;
    newRecipeOpacity.value = 0;
    newRecipeOpacity.value = withTiming(1, { duration: 120 });
    newRecipeScale.value = withSpring(1, { damping: 14, stiffness: 190 });
    audioManager.playSoundEffect("new-recipe-found", { maxDurationMs: 6000 });
    newRecipeTimerRef.current = setTimeout(() => {
      newRecipeScale.value = withTiming(0.1, { duration: 240 });
      newRecipeOpacity.value = withTiming(0, { duration: 220 }, (done) => {
        if (done) runOnJS(setNewRecipePresentation)(null);
      });
      newRecipeTimerRef.current = null;
    }, NEW_RECIPE_HOLD_MS);
  }
  const [upgradeBusy, setUpgradeBusy] = useState(false);
  const [upgradeMessage, setUpgradeMessage] = useState<string | null>(null);
  const [aleQuestUnlocked, setAleQuestUnlocked] = useState(false);
  useEffect(() => {
    if (!upgradeMessage) return;
    const timer = setTimeout(() => setUpgradeMessage(null), UI_NOTIFICATION_DURATION_MS);
    return () => clearTimeout(timer);
  }, [upgradeMessage, setTimeout, clearTimeout]);
  useEffect(() => {
    let active = true;
    void loadTavernQuestState().then((state) => { if (active) setAleQuestUnlocked(state.claimed.serve_water); });
    const unsubscribe = subscribeTavernQuests((state) => { if (active) setAleQuestUnlocked(state.claimed.serve_water); });
    return () => { active = false; unsubscribe(); };
  }, []);
  const [guestCalendarDaySerial, setGuestCalendarDaySerial] = useState(0);

  // ── Game state
  const [staminaCurrent, setStaminaCurrent] = useState(20);
  const [staminaDisplay, setStaminaDisplay] = useState(20);
  const staminaCurrentRef = useRef(20);
  const [lifeCurrent, setLifeCurrent] = useState(0);
  const [dayIdx, setDayIdx] = useState(0);
  const dayIdxRef = useRef(0);
  useEffect(() => { dayIdxRef.current = dayIdx; }, [dayIdx]);
  const [dormitoryUnlocked, setDormitoryUnlocked] = useState(false);
  const [gardenActive, setGardenActive] = useState(false);
  const [diningUnlocked, setDiningUnlocked] = useState(false);
  const [coreTravelUnlocked, setCoreTravelUnlocked] = useState(false);
  const [exploreUnlocked, setExploreUnlocked] = useState(false);
  const playerNameRef = useRef("Adventurer");
  const [rupertPortrait, setRupertPortrait] = useState<"normal" | "sad" | "laugh">("normal");
  // Start hidden until persisted placement is resolved. This prevents a one-frame
  // Rupert flash when Kitchen regains focus during the guest-service sequence.
  const [rupertInDining, setRupertInDining] = useState(true);
  const [postGuestState, setPostGuestState] = useState<PostGuestTutorialState>(DEFAULT_POST_GUEST_TUTORIAL_STATE);
  const [guestRoomState, setGuestRoomState] = useState<GuestRoomState>(DEFAULT_GUEST_ROOM_STATE);
  const [sharedResources, setSharedResources] = useState<SharedResources>({ ...SHARED_RESOURCE_DEFAULTS });
  const [gardenFertilizerQuantities, setGardenFertilizerQuantities] = useState({ standard: 0, premium: 0 });
  const postGuestIntroStartedRef = useRef(false);
  const focusCountRef = useRef(0);

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      loadExploreNavigationUnlocked().then((exploreAvailable) => {
        if (active) setExploreUnlocked(exploreAvailable);
      }).catch(() => {});
      return () => { active = false; };
    }, []),
  );
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      loadSmallCrateState(smallCrateRef.current.crateType ?? "crate1").then((state) => {
        if (!active) return;
        smallCrateRef.current = state;
        setSmallCrate(state);
      }).catch(() => {});
      return () => { active = false; };
    }, []),
  );
  // ── Bag & Stats
  const [playerBag, setPlayerBag] = useState<PlayerBagData>(DEFAULT_BAG);
  const playerBagRef = useRef<PlayerBagData>(DEFAULT_BAG);
  const kitchenBagTransferBusyRef = useRef(false);
  function updatePlayerBagState(nextBag: PlayerBagData) {
    playerBagRef.current = nextBag;
    setPlayerBag(nextBag);
  }
  const [playerStats, setPlayerStats] = useState<PlayerStats>(DEFAULT_PLAYER_STATS);
  const [bagOpen, setBagOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  // ── Kitchen table items (items unpacked from bag; separate from soupSlot)
  const [tableItems, setTableItems] = useState<(BagItem | null)[]>(Array(BASE_KITCHEN_TABLE_SLOT_COUNT).fill(null));
  // Mirror for stable gesture closure (refs always reflect latest value)
  const tableItemsRef = useRef<(BagItem | null)[]>(Array(BASE_KITCHEN_TABLE_SLOT_COUNT).fill(null));
  const [smallCrate, setSmallCrate] = useState<SmallCrateState>(DEFAULT_SMALL_CRATE_STATE);
  const smallCrateRef = useRef<SmallCrateState>(DEFAULT_SMALL_CRATE_STATE);
  const [smallCrateOpen, setSmallCrateOpen] = useState(false);
  const [smallCrateNextSortMode, setSmallCrateNextSortMode] = useState<InventorySortMode>("type");
  const [crateDropHovered, setCrateDropHovered] = useState(false);
  const crateDropHoveredRef = useRef(false);
  const [garbageDropHovered, setGarbageDropHovered] = useState(false);
  const garbageDropHoveredRef = useRef(false);
  const [discardKitchenTarget, setDiscardKitchenTarget] = useState<{ slot: number; item: BagItem } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  // Refs for craft state — read by the stable cooking pan gesture (avoids stale closures)
  const craftIngSlotsRef = useRef<(BagItem | null)[]>([null, null, null]);
  const craftToolRef     = useRef<BagItem | null>(null);
  const [kitchenDetailItem, setKitchenDetailItem] = useState<BagItem | null>(null);
  // Unpack animation: last unpacked slot + scale SV
  const lastUnpackedSlot = useRef<number | null>(null);
  const unpackScale = useSharedValue(0);

  // ── Cooking tutorial state
  const [craftIngSlots, setCraftIngSlots] = useState<(BagItem | null)[]>([null, null, null]);
  const [craftTool, setCraftTool] = useState<BagItem | null>(null);
  const [craftResult, setCraftResult] = useState<BagItem | null>(null);
  const [scrollActivationKey, setScrollActivationKey] = useState(0);
  const craftingLocked = useRef(false);
  const craftingInteractionLockedSV = useSharedValue(0);
  const cookingTutorialCompletedRef = useRef(false);
  const [selectedHarvestBag, setSelectedHarvestBag] = useState<{ slot: number; itemId: HarvestBagId } | null>(null);
  const [selectedSplitStack, setSelectedSplitStack] = useState<{ slot: number; itemId: string } | null>(null);
  const [selectedSoupSlot, setSelectedSoupSlot] = useState<number | null>(null);
  const [bagPulseActive, setBagPulseActive] = useState(false);
  const bagOpenedOnceDuringCooking = useRef(false);
  const cookingShareDoneRef = useRef(false);
  const cookingEatDoneRef = useRef(false);
  const [flyingItemId, setFlyingItemId] = useState<string>("soup_herb");
  // Refs to pass table state safely into Reanimated worklet callbacks
  const cookingFlyTargetSlot = useRef<number>(-1);
  const cookingPendingTable  = useRef<(BagItem | null)[]>([]);
  const craftFlightOutputs = useRef<BagItem[]>([]);
  const craftFlightTargetSlots = useRef<number[]>([]);
  const craftFlightTable = useRef<(BagItem | null)[]>([]);
  const craftOutputFlightActiveRef = useRef(false);
  const craftFlightBatchRef = useRef(0);
  // Cooking drag-and-drop: each occupied input slot owns its GestureDetector,
  // mirroring the reliable Day-1 soup pattern. The source slot is therefore known
  // before the gesture starts; no global hit-test/source discovery is needed.
  const cookingDraggedSlotRef = useRef<number>(-1);
  const [cookingDragActiveSlot, setCookingDragActiveSlot] = useState<number>(-1);
  const cookingDragItemIdRef = useRef<string>("");

  // ── Tutorial state
  const [ts, setTs] = useState<TState>("LOADING");
  const tsRef = useRef<TState>("LOADING");

  // ── Soup
  const [soupSlot, setSoupSlot] = useState<number | null>(null);
  const soupSlotRef = useRef<number | null>(null);
  const soupReturnTargetSlotRef = useRef(0);
  const [soupDragging, setSoupDragging] = useState(false);
  const consumedOnce = useRef(false);
  const inputLocked = useRef(false);

  // ── Dialog
  const [dlgActive, setDlgActive] = useState(false);
  const [dlgLines, setDlgLines] = useState<DLine[]>([]);
  const [dlgIdx, setDlgIdx] = useState(0);
  const dlgDoneRef = useRef<(() => void) | null>(null);
  const rupertAlchemyIntroStartedRef = useRef(false);
  const lastAdvanceTimeRef = useRef(0); // anti-rapid-tap debounce
  const [escortDialogMode, setEscortDialogMode] = useState<"coal" | "rupert" | "offer" | "counteroffer" | "accepted" | "declined" | null>(null);
  const [escortDialogLines, setEscortDialogLines] = useState<StoryDialogLine[]>([]);
  const [escortDialogIndex, setEscortDialogIndex] = useState(0);

  // ── Context Speech Bubble
  const [bubble, setBubble] = useState<BubbleConfig | null>(null);
  const bubbleDoneRef = useRef<(() => void) | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tithePhase, setLocalTithePhase] = useState<TitheEventPhase>("idle");
  const titheKitchenStartingRef = useRef(false);

  const startCivilServantKitchenEvent = React.useCallback(async () => {
    if (titheKitchenStartingRef.current) return;
    const tithe = await loadTitheState();
    setLocalTithePhase(tithe.phase);
    if (tithe.phase !== "awaiting_kitchen" && tithe.phase !== "kitchen_dialog") return;

    titheKitchenStartingRef.current = true;
    setRupertInDining(false);
    if (tithe.phase === "awaiting_kitchen") {
      await setTithePhase("kitchen_dialog");
      setLocalTithePhase("kitchen_dialog");
      audioManager.playSoundEffect("knock", { maxDurationMs: 5000 });
      await new Promise<void>((resolve) => setTimeout(resolve, 500));
    }
    showBubble(
      '"Oh, it\'s that time again."',
      "Rupert",
      "ALLOW_ITEM",
      null,
      () => {
        void setTithePhase("awaiting_dining").then(() => {
          setLocalTithePhase("awaiting_dining");
          titheKitchenStartingRef.current = false;
        });
      },
      `civil-servant-kitchen-${tithe.currentEventDay ?? "current"}`,
    );
  // showBubble is intentionally resolved from the current render; this callback is focus-triggered.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioManager]);

  useFocusEffect(
    React.useCallback(() => {
      const timer = setTimeout(() => { void startCivilServantKitchenEvent(); }, 450);
      return () => clearTimeout(timer);
    }, [startCivilServantKitchenEvent, setTimeout, clearTimeout]),
  );

  // ── Logbook
  const [logbook, setLogbook] = useState<LogEntry[]>([]);
  const [showLogbook, setShowLogbook] = useState(false);
  const logbookScrollRef = useRef<ScrollViewInstance>(null);
  const logbookWriteQueueRef = useRef<Promise<void>>(Promise.resolve());

  function openEscortDialog(mode: NonNullable<typeof escortDialogMode>, lines: StoryDialogLine[]) {
    setEscortDialogMode(mode);
    setEscortDialogLines(lines.map((line) => line.speaker === "Coachman"
      ? { ...line, characterScale: line.characterScale ?? COACHMAN_DIALOG_SCALE }
      : line));
    setEscortDialogIndex(0);
  }

  function coachmanOfferLines(): StoryDialogLine[] {
    const playerName = playerNameRef.current;
    return [
      { speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: `Good morning, ${playerName}. You’re probably wondering why I’m here.` },
      { speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: "Well, you might have heard the rumors about monsters nearby." },
      { speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: "You look strong—would you mind escorting me to town? Just for safety’s sake." },
      { speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: "I’ll give you an Iron Shortsword and Leather Armor if you agree. A small price for my life." },
    ];
  }

  async function beginCoachmanKitchenOffer() {
    await markCoachmanOfferStarted();
    openEscortDialog("offer", coachmanOfferLines());
  }

  async function finishEscortKitchenDialog() {
    if (escortDialogMode === "coal") await unlockRupertCoalQuest();
    if (escortDialogMode === "rupert") {
      await markRupertMonsterWarningSeen();
      setEscortDialogMode(null);
      if (await getCalendarDayNumber() >= 10) setTimeout(() => { void beginCoachmanKitchenOffer(); }, 300);
      return;
    }
    setEscortDialogMode(null);
  }

  function advanceEscortKitchenDialog() {
    if (escortDialogIndex < escortDialogLines.length - 1) setEscortDialogIndex((index) => index + 1);
    else void finishEscortKitchenDialog();
  }

  useFocusEffect(React.useCallback(() => {
    if (ts !== "IDLE" || dlgActive || bubble || escortDialogMode) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const [escort, quests] = await Promise.all([loadCoachmanEscortState(), loadTavernQuestState()]);
        if (cancelled || escort.phase !== "complete" || !escort.guildIntroductionSeen || quests.coalQuestUnlocked) return;
        openEscortDialog("coal", [
          { speaker: "Rupert", portrait: DIALOG_CHARACTER_ASSETS.rupert.laugh, characterScale: RUPERT_DIALOG_SCALE, text: `Welcome back, ${playerNameRef.current}. I heard the news! You defeated a Wild Wolf on your own!` },
          { speaker: "Rupert", portrait: DIALOG_CHARACTER_ASSETS.rupert.normal, characterScale: RUPERT_DIALOG_SCALE, text: "Actually, you can find a lot around here, if you take a walk and search the area. But I hadn't suggested that to you yet because of the news about roaming monsters.", highlightedPhrases: ["search the area"] },
          { speaker: "Rupert", portrait: DIALOG_CHARACTER_ASSETS.rupert.laugh, characterScale: RUPERT_DIALOG_SCALE, text: "The concerns were apparently unfounded." },
          { speaker: "Rupert", portrait: DIALOG_CHARACTER_ASSETS.rupert.normal, characterScale: RUPERT_DIALOG_SCALE, text: "I actually need some coal. If you find any, I’d appreciate it if you let me have it. A warm tavern is much cozier.", highlightedPhrases: ["coal"] },
        ]);
      })();
    }, 800);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [ts, dlgActive, bubble, escortDialogMode]));

  function skipEscortKitchenDialog() {
    if (escortDialogIndex < escortDialogLines.length - 1) {
      setEscortDialogIndex(escortDialogLines.length - 1);
    }
  }

  async function acceptEscortOffer(withCopperBonus: boolean) {
    await acceptCoachmanEscort(withCopperBonus);
    const rawTable = await AsyncStorage.getItem(KITCHEN_TABLE_KEY);
    if (rawTable) {
      const nextTable = (JSON.parse(rawTable) as (BagItem | null)[]).map(normalizeBagItem);
      tableItemsRef.current = nextTable;
      setTableItems(nextTable);
    }
    openEscortDialog("accepted", [{ speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: "Thank you. Talk to me outside the tavern when you’re ready." }]);
  }

  function escortDialogChoices(): readonly StoryDialogChoice[] {
    const lastLine = escortDialogIndex === escortDialogLines.length - 1;
    if (!lastLine) return [];
    if (escortDialogMode === "offer") return [
      { label: "YES", onPress: () => { void acceptEscortOffer(false); } },
      { label: "NO", onPress: () => openEscortDialog("counteroffer", [{ speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: "What about 50 Copper Coins on top?" }]) },
    ];
    if (escortDialogMode === "counteroffer") return [
      { label: "YES", onPress: () => { void acceptEscortOffer(true); } },
      { label: "NO", onPress: () => { void declineCoachmanEscort().then(() => openEscortDialog("declined", [{ speaker: "Coachman", portrait: DIALOG_CHARACTER_ASSETS.coachman, text: "Okay, I understand if you don’t want to put yourself in danger, too. I’m sure I’ll run into adventurers along the way; I can ask them." }])); } },
    ];
    return [];
  }

  useEffect(() => {
    if (
      !rupertAlchemyIntroRequested ||
      rupertAlchemyIntroStartedRef.current ||
      ts !== "IDLE" ||
      dlgActive ||
      bubble ||
      escortDialogMode
    ) return;
    rupertAlchemyIntroStartedRef.current = true;
    showDialog(D_RUPERT_ALCHEMY_INTRO, () => { void completeRupertAlchemyIntro(); });
  // This one-time route event intentionally waits until every earlier Kitchen tutorial overlay is finished.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubble, dlgActive, escortDialogMode, rupertAlchemyIntroRequested, ts]);

  useEffect(() => {
    if (ts !== "IDLE" || dlgActive || bubble || escortDialogMode) return;
    const timer = setTimeout(() => {
      void (async () => {
        const [dayNumber, escort] = await Promise.all([getCalendarDayNumber(), loadCoachmanEscortState()]);
        if (dayNumber >= 8 && escort.phase === "locked") {
          openEscortDialog("rupert", [{
            speaker: "Rupert",
            portrait: DIALOG_CHARACTER_ASSETS.rupert.sad,
            characterScale: RUPERT_DIALOG_SCALE,
            text: `Good morning, ${playerNameRef.current}. I’ve heard that monsters are prowling around nearby—monsters that usually only live in the heart of the forest. Please be careful out there.`,
          }]);
        } else if (dayNumber >= 10 && (escort.phase === "rupert_warned" || escort.phase === "offer_pending")) {
          await beginCoachmanKitchenOffer();
        }
      })();
    }, 650);
    return () => clearTimeout(timer);
  // The day event intentionally waits for every older Kitchen tutorial overlay.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubble, dayIdx, dlgActive, escortDialogMode, ts]);

  // ── Soup demo animation (visual-only, one-time)
  const [soupDemoActive, setSoupDemoActive] = useState(false);
  const soupDemoSeenRef = useRef(false);
  const demoX     = useSharedValue(0);
  const demoY     = useSharedValue(0);
  const demoVis   = useSharedValue(0);
  const demoScale = useSharedValue(1);
  const demoStyle = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: demoX.value - 28,
    top:  demoY.value - 28,
    width: 56, height: 56,
    opacity: demoVis.value,
    transform: [{ scale: demoScale.value }],
    zIndex: 402,
  }));

  // ── Player thought bubble
  const [playerBubble, setPlayerBubble] = useState<string | null>(null);
  const playerBubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function showPlayerBubble(text: string) {
    if (playerBubbleTimer.current) clearTimeout(playerBubbleTimer.current);
    const thought = text.trim().replace(/^["“”]+|["“”]+$/g, "");
    setPlayerBubble(thought);
    playerBubbleTimer.current = setTimeout(() => setPlayerBubble(null), 2500);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Bag → Table unpack (tap on bag item in kitchen context)
  // ─────────────────────────────────────────────────────────────────────────
  async function handleBagToTable(bagSlotIdx: number, item: BagItem) {
    if (craftingLocked.current) return;
    setBagOpen(false);
    const currentBag = playerBagRef.current;
    const sourceItem = currentBag.slots[bagSlotIdx];
    if (!sourceItem || sourceItem.id !== item.id || sourceItem.quantity <= 0) return;
    const TABLE_STACK_LIMIT = sourceItem.id === "scroll" || sourceItem.id.endsWith("_scroll") ? 1 : getKitchenTableStackLimit(postGuestState);

    const unlockedTableSlotCount = getKitchenTableSlotCount(postGuestState);
    const currentTable = Array.from(
      { length: Math.max(unlockedTableSlotCount, tableItemsRef.current.length) },
      (_, index) => tableItemsRef.current[index] ?? null,
    );
    if (currentTable.length !== tableItemsRef.current.length) {
      tableItemsRef.current = currentTable;
      setTableItems(currentTable);
      await AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(currentTable)).catch(() => {});
    }
    let transfer = sourceItem.quantity;

    // Fill compatible existing stacks first
    for (let i = 0; i < currentTable.length; i++) {
      if (soupSlotRef.current === i) continue;
      const t = currentTable[i];
      if (
        t && canStack(t, sourceItem) &&
        t.quantity < TABLE_STACK_LIMIT
      ) {
        const add = Math.min(transfer, TABLE_STACK_LIMIT - t.quantity);
        currentTable[i] = { ...t, quantity: t.quantity + add };
        transfer -= add;
        if (transfer <= 0) break;
      }
    }

    // Then use empty slots
    let firstNewSlot: number | null = null;
    if (transfer > 0) {
      for (let i = 0; i < currentTable.length; i++) {
        if (soupSlotRef.current === i) continue;
        if (!currentTable[i]) {
          const add = Math.min(transfer, TABLE_STACK_LIMIT);
          currentTable[i] = { ...sourceItem, quantity: add, equipped: false };
          if (firstNewSlot === null) firstNewSlot = i;
          transfer -= add;
          if (transfer <= 0) break;
        }
      }
    }

    const transferred = sourceItem.quantity - transfer;
    if (transferred <= 0) {
      showPlayerBubble('"No free space available."');
      return;
    }

    // Update bag (remove transferred qty)
    const newBag: PlayerBagData = {
      ...currentBag,
      slots: currentBag.slots.map((s, idx) => {
        if (idx !== bagSlotIdx || !s) return s;
        const remaining = s.quantity - transferred;
        return remaining > 0 ? { ...s, quantity: remaining } : null;
      }),
    };

    tableItemsRef.current = currentTable;
    setTableItems(currentTable);
    updatePlayerBagState(newBag);
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    await AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(currentTable)).catch(() => {});
    await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(newBag)).catch(() => {});

    // Bounce animation on target slot
    if (firstNewSlot !== null) {
      lastUnpackedSlot.current = firstNewSlot;
      unpackScale.value = 0;
      unpackScale.value = withSpring(1, { damping: 14, stiffness: 280 });
    }
    // Check cooking tutorial progress after successful transfer
    checkCookingProgress(currentTable);
  }

  async function handleManualSave() {
    setShowMenu(false);
    if (tsRef.current !== "IDLE") {
      showPlayerBubble('"I should finish this first."');
      return;
    }
    try {
      const rawSlot  = await AsyncStorage.getItem("@game:active_slot");
      const rawSlots = await AsyncStorage.getItem("game_slots");
      if (!rawSlot || !rawSlots) { showPlayerBubble('"Nothing to save yet."'); return; }
      const slotNum = parseInt(rawSlot, 10);
      const slots   = JSON.parse(rawSlots);
      const updated = slots.map((s: { slot: number }) =>
        s.slot === slotNum
          ? { ...s, dayIdx, stamina: staminaCurrent, life: lifeCurrent, lastSaved: new Date().toISOString() }
          : s,
      );
      await AsyncStorage.setItem("game_slots", JSON.stringify(updated));
      await AsyncStorage.setItem(SK.SAVE_LOCATION, "kitchen");
      await createSnapshot(slotNum, "manual");
      showPlayerBubble('"Game saved."');
    } catch {
      showPlayerBubble('"Save failed."');
    }
  }

  // ── Main Menu — discard unsaved runtime state first
  async function handleMainMenu() {
    setShowMenu(false);
    audioManager.stopGameplayMusic(1500);
    try {
      const rawSlot = await AsyncStorage.getItem("@game:active_slot");
      if (rawSlot) {
        await discardRuntimeAndRestore(parseInt(rawSlot, 10));
      }
    } catch { /* non-critical */ }
    if (router.canGoBack()) router.dismissAll();
    else router.replace("/");
  }

  // ── Header height (for bubble positioning)
  const [headerH, setHeaderH] = useState(0);

  // ── Questions
  const [askedWhere, setAskedWhere] = useState(false);
  const [askedWho, setAskedWho] = useState(false);
  const askedWhereRef = useRef(false);
  const askedWhoRef = useRef(false);
  const [rupertNamed, setRupertNamed] = useState(false);

  // ── Name input
  const [nameInputOpen, setNameInputOpen] = useState(false);
  const [nameInputVal, setNameInputVal] = useState("");

  // ── Tooltip
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [tooltipItemName, setTooltipItemName] = useState("Herb Soup");
  const [tooltipItemDesc, setTooltipItemDesc] = useState("Restores 20 Stamina.");
  const [staminaGainDisplay, setStaminaGainDisplay] = useState(20);
  const cookingTooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Height of location bar for info panel positioning
  const [locationBarH, setLocationBarH] = useState(60);
  // Slot index currently under the dragging soup (for drop-zone highlight)
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const hoveredSlotRef = useRef<number | null>(null);
  const [bagDropHovered, setBagDropHovered] = useState(false);
  const bagDropHoveredRef = useRef(false);

  // ── Stamina animation counter timer
  const staminaCountTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const normalConsumeUnlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasNavigatedToGardenRef = useRef(false);
  const hasNavigatedToDiningRef = useRef(false);

  // ── Shared animation values
  const barWidthSV   = useSharedValue(0);
  const staminaSV    = useSharedValue(20);    // drives bar width (0-max)
  const staminaMaxSV = useSharedValue(DEFAULT_PLAYER_STATS.maximumStamina); // drives bar denominator
  const plusY        = useSharedValue(0);
  const plusOp       = useSharedValue(0);
  const soupX        = useSharedValue(0);     // flying / dragging soup center X
  const soupY        = useSharedValue(0);     // flying / dragging soup center Y
  const soupVis      = useSharedValue(0);     // 0=hidden, 1=visible
  const soupScale    = useSharedValue(1);     // shrinks during consume
  // Drag offset: keeps item under same relative finger position (no jump on pickup)
  const dragOffsetX  = useSharedValue(0);
  const dragOffsetY  = useSharedValue(0);
  // Responsive fly size — updated from measured slot width in measureAll
  const soupFlySize  = useSharedValue(44);
  const gardenPulse  = useSharedValue(1);
  const diningPulse  = useSharedValue(1);

  function updateStaminaCurrent(nextStamina: number) {
    staminaCurrentRef.current = nextStamina;
    setStaminaCurrent(nextStamina);
  }

  function animateStaminaCounter(startStamina: number, endStamina: number) {
    if (staminaCountTimer.current) clearInterval(staminaCountTimer.current);
    if (startStamina === endStamina) {
      staminaCountTimer.current = null;
      setStaminaDisplay(endStamina);
      return;
    }
    const steps = 20;
    const stepMs = STA_MS / steps;
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      setStaminaDisplay(Math.round(startStamina + ((endStamina - startStamina) * count) / steps));
      if (count >= steps) {
        clearInterval(timer);
        if (staminaCountTimer.current === timer) staminaCountTimer.current = null;
        setStaminaDisplay(endStamina);
      }
    }, stepMs);
    staminaCountTimer.current = timer;
  }

  useEffect(() => () => {
    craftFlightBatchRef.current += 1;
    craftOutputFlightActiveRef.current = false;
    if (staminaCountTimer.current) clearInterval(staminaCountTimer.current);
    if (normalConsumeUnlockTimer.current) clearTimeout(normalConsumeUnlockTimer.current);
  }, [clearInterval, clearTimeout]);

  // Room navigation supplies the current stamina synchronously. Apply it before
  // paint so a retained Kitchen never flashes the previous portrait expression.
  // AsyncStorage remains the source of truth for cold starts and save restores.
  const normalizedEntryStamina = Number.isFinite(entryStamina) ? Math.max(0, entryStamina!) : undefined;
  const lastAppliedEntryStaminaRef = useRef<number | undefined>(undefined);
  const portraitStamina = normalizedEntryStamina !== undefined && lastAppliedEntryStaminaRef.current !== normalizedEntryStamina
    ? normalizedEntryStamina
    : staminaCurrent;

  React.useLayoutEffect(() => {
    if (normalizedEntryStamina === undefined || lastAppliedEntryStaminaRef.current === normalizedEntryStamina) return;
    lastAppliedEntryStaminaRef.current = normalizedEntryStamina;
    updateStaminaCurrent(normalizedEntryStamina);
    setStaminaDisplay(normalizedEntryStamina);
    staminaSV.value = normalizedEntryStamina;
  }, [normalizedEntryStamina, staminaSV]);

  useFocusEffect(
    React.useCallback(() => {
      let active = true;

      Promise.all([
        AsyncStorage.getItem(SK.STAMINA),
        AsyncStorage.getItem(PLAYER_AVATAR_KEY),
      ]).then(([rawStamina, rawAvatarId]) => {
        if (!active) return;
        if (rawStamina !== null && normalizedEntryStamina === undefined) {
          const stamina = Math.max(Number.parseInt(rawStamina, 10) || 0, 0);
          updateStaminaCurrent(stamina);
          setStaminaDisplay(stamina);
          staminaSV.value = stamina;
        }
        setPlayerAvatarId(normalizePlayerAvatarId(rawAvatarId));
      }).catch(() => {});

      return () => {
        active = false;
      };
    }, [normalizedEntryStamina, staminaSV]),
  );
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      void Promise.all([loadGuestState(), loadGuestRoomState()]).then(async ([guestState, loaded]) => {
        const state = await advanceGuestRoomState(guestState.calendarDaySerial).catch(() => loaded);
        if (active) setGuestRoomState(state);
      });
      const unsubscribe = subscribeGuestRoomState((state) => { if (active) setGuestRoomState(state); });
      return () => { active = false; unsubscribe(); };
    }, []),
  );

  // ── Layout measurement refs (declared early: used in cookingTablePanGesture worklet below) ──
  const rootRef            = useRef<ViewInstance>(null);
  const playerPortraitRef  = useRef<ViewInstance>(null);
  const rupertPortraitRef  = useRef<ViewInstance>(null);
  const bagIconRef         = useRef<ViewInstance>(null);
  const questGardenTargetRef = useRef<ViewInstance>(null);
  const questBookTargetRef = useRef<ViewInstance>(null);
  const smallCratePanelRef = useRef<ViewInstance>(null);
  const garbageBinRef      = useRef<ViewInstance>(null);
  const tableSlotRefs      = useRef<(ViewInstance | null)[]>(Array(30).fill(null));
  const craftSlotRefs = useRef<(ViewInstance | null)[]>(Array(4).fill(null));  // 0-2 ingredients, 3 = tool
  const craftResultSlotRef = useRef<ViewInstance>(null);
  const layouts = useRef<{
    player: LRect | null; rupert: LRect | null; bag: LRect | null;
    cratePanel: LRect | null; garbage: LRect | null;
    tableSlots: (LRect | null)[]; craftSlots: (LRect | null)[];
  }>({ player: null, rupert: null, bag: null, cratePanel: null, garbage: null, tableSlots: Array(30).fill(null), craftSlots: Array(4).fill(null) });

  // Cooking item gestures are created per occupied slot further below, next to
  // the existing Day-1 soup gesture helpers.

  // ── Animated styles
  const staminaFillStyle = useAnimatedStyle(() => ({
    width: Math.min(1, staminaSV.value / staminaMaxSV.value) * barWidthSV.value,
  }));
  const plusFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: plusY.value }],
    opacity: plusOp.value,
  }));
  const flyStyle = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: soupX.value - soupFlySize.value / 2,
    top:  soupY.value - soupFlySize.value / 2,
    width: soupFlySize.value,
    height: soupFlySize.value,
    opacity: soupVis.value,
    transform: [{ scale: soupScale.value }],
    zIndex: 300,
  }));
  const gardenPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: gardenPulse.value }],
  }));
  const diningPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: diningPulse.value }],
  }));

  // ─────────────────────────────────────────────────────────────────────────
  // Sync tsRef with state
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => { tsRef.current = ts; }, [ts]);
  // Sync staminaMaxSV when playerStats.maximumStamina changes (e.g. after Status upgrade)
  useEffect(() => { staminaMaxSV.value = playerStats.maximumStamina; }, [playerStats.maximumStamina]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sync bag/table refs so drag callbacks always read current contents
  useEffect(() => { playerBagRef.current = playerBag; }, [playerBag]);
  useEffect(() => {
    // Output flights deliberately render partial presentation frames. Those
    // frames must never replace the complete, already-persisted craft result.
    if (!craftOutputFlightActiveRef.current) tableItemsRef.current = tableItems;
  }, [tableItems]);
  useEffect(() => {
    const unlockedSlotCount = getKitchenTableSlotCount(postGuestState);
    if (tableItemsRef.current.length >= unlockedSlotCount) return;
    const expandedTable = Array.from(
      { length: unlockedSlotCount },
      (_, index) => tableItemsRef.current[index] ?? null,
    );
    tableItemsRef.current = expandedTable;
    setTableItems(expandedTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(expandedTable)).catch(() => {});
  }, [postGuestState]);
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      Promise.all([
        loadPostGuestTutorialState(),
        AsyncStorage.getItem(KITCHEN_TABLE_KEY),
      ]).then(([state, rawTable]) => {
        if (!active) return;
        let storedTable: (BagItem | null)[] = [];
        try { storedTable = rawTable ? JSON.parse(rawTable) : []; } catch { /* keep empty */ }
        const slotCount = getKitchenTableSlotCount(state);
        const refreshedTable = Array.from({ length: Math.max(slotCount, storedTable.length) }, (_, index) => storedTable[index] ?? null);
        setPostGuestState(state);
        tableItemsRef.current = refreshedTable;
        setTableItems(refreshedTable);
      }).catch(() => {});
      return () => { active = false; };
    }, []),
  );
  useEffect(() => { smallCrateRef.current = smallCrate; }, [smallCrate]);
  // Sync craft refs so the stable gesture always reads current craft state
  useEffect(() => { craftIngSlotsRef.current = craftIngSlots; }, [craftIngSlots]);
  useEffect(() => { craftToolRef.current = craftTool; }, [craftTool]);

  // Pulse garden button when waiting for garden location click (both initial visit and Tuesday morning)
  useEffect(() => {
    if (ts === "WAITING_FOR_GARDEN_LOCATION_CLICK" || ts === "TUESDAY_KITCHEN_GARDEN_PROMPT") {
      gardenPulse.value = withRepeat(withTiming(1.06, { duration: 700 }), -1, true);
    } else {
      cancelAnimation(gardenPulse);
      gardenPulse.value = withTiming(1, { duration: 200 });
    }
    return () => cancelAnimation(gardenPulse);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ts]);

  // Dining gets its own story pulse after the knock/Rupert prompt.
  useEffect(() => {
    if (ts === "WAITING_FOR_DINING_LOCATION_CLICK" || tithePhase === "awaiting_dining") {
      diningPulse.value = withRepeat(withTiming(1.06, { duration: 700 }), -1, true);
    } else {
      cancelAnimation(diningPulse);
      diningPulse.value = withTiming(1, { duration: 200 });
    }
    return () => cancelAnimation(diningPulse);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ts, tithePhase]);

  // Resume the small Kitchen side of the guest intro after an app restart.
  useEffect(() => {
    if (ts !== "IDLE") return;
    let active = true;
    (async () => {
      const cookingDone = await AsyncStorage.getItem(SK.COOKING_DONE);
      cookingTutorialCompletedRef.current = cookingDone === "true";
      if (cookingDone !== "true") {
        if (active) setRupertInDining(false);
        return;
      }
      const step = await loadGuestTutorialIntroStep();
      if (!active || tsRef.current !== "IDLE") return;
      setDiningUnlocked(guestTutorialHasReached(step, "dining_prompt"));
      setCoreTravelUnlocked(guestTutorialHasReached(step, "service_complete"));
      setRupertInDining(guestTutorialKeepsRupertInDining(step));
      if (step === "service_complete") {
        void maybeStartPostGuestUpgradeIntro(300);
      }
      if (step === "not_started" || step === "knock") {
        void startGuestTutorialIntro();
      } else if (step === "dining_prompt") {
        setTutState("WAITING_FOR_DINING_LOCATION_CLICK");
      }
    })().catch(() => {});
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ts]);

  // ─────────────────────────────────────────────────────────────────────────
  // Initial load
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        // Load logbook
        const lb = await loadLogbook();
        // Tutorial bubbles can start while this asynchronous read is in flight.
        // Merge instead of replacing so their newly added entries survive.
        setLogbook((current) => mergeLogbookEntries(current, lb));

        // Load soup demo seen flag
        const demoSeen = await AsyncStorage.getItem(SK.SOUP_DEMO_SEEN);
        if (demoSeen === "true") soupDemoSeenRef.current = true;

        const done = await AsyncStorage.getItem(SK.TUTORIAL_DONE);
        const initialCookingDone = await AsyncStorage.getItem(SK.COOKING_DONE);
        cookingTutorialCompletedRef.current = initialCookingDone === "true";
        if (initialCookingDone === "true") {
          const initialGuestStep = await loadGuestTutorialIntroStep();
          setDiningUnlocked(guestTutorialHasReached(initialGuestStep, "dining_prompt"));
          setCoreTravelUnlocked(guestTutorialHasReached(initialGuestStep, "service_complete"));
          setRupertInDining(guestTutorialKeepsRupertInDining(initialGuestStep));
        } else {
          setRupertInDining(false);
        }
        const name = await AsyncStorage.getItem(SK.PLAYER_NAME);
        const storedName = name?.trim() || "Adventurer";
        playerNameRef.current = storedName;

        // Load life (persist initial value if absent)
        const rawLife = await AsyncStorage.getItem(SK.LIFE);
        const lf = rawLife ? Math.min(Math.max(parseInt(rawLife, 10), 0), 30) : 10;
        setLifeCurrent(lf);
        if (!rawLife) AsyncStorage.setItem(SK.LIFE, "10").catch(() => {});

        // Load day
        const rawDay = await AsyncStorage.getItem(SK.DAY_INDEX);
        if (rawDay !== null) setDayIdx(parseInt(rawDay, 10));

        // Load bag
        const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
        if (rawBag) { try { updatePlayerBagState(normalizePlayerBagData(JSON.parse(rawBag))); } catch { /* default */ } }
        const rawStats = await AsyncStorage.getItem(PLAYER_STATS_KEY);
        let loadedMaxStamina = DEFAULT_PLAYER_STATS.maximumStamina;
        if (rawStats) {
          try {
            const parsedStats = normalizePlayerStats(JSON.parse(rawStats));
            setPlayerStats(parsedStats);
            loadedMaxStamina = parsedStats.maximumStamina ?? DEFAULT_PLAYER_STATS.maximumStamina;
            staminaMaxSV.value = loadedMaxStamina;
          } catch { /* default */ }
        }
        // Load Kitchen table capacity before its items so upgraded rows appear
        // immediately and every existing item keeps its original slot.
        const initialPostGuestState = await loadPostGuestTutorialState();
        setPostGuestState(initialPostGuestState);
        const initialTableSlotCount = getKitchenTableSlotCount(initialPostGuestState);
        const rawTable = await AsyncStorage.getItem(KITCHEN_TABLE_KEY);
        if (rawTable) {
          try {
            const parsedTable = (JSON.parse(rawTable) as (BagItem | null)[]).map(normalizeBagItem);
            setTableItems(Array.from({ length: Math.max(initialTableSlotCount, parsedTable.length) }, (_, index) => parsedTable[index] ?? null));
          } catch { /* default */ }
        } else {
          setTableItems(Array(initialTableSlotCount).fill(null));
        }

        // Load craft slot state (cooking tutorial persistence)
        const rawCraftIng = await AsyncStorage.getItem(SK.CRAFT_INGREDIENTS);
        if (rawCraftIng) { try { setCraftIngSlots((JSON.parse(rawCraftIng) as (BagItem | null)[]).map(normalizeBagItem)); } catch {} }
        const rawCraftTool = await AsyncStorage.getItem(SK.CRAFT_TOOL_SLOT);
        if (rawCraftTool) { try { setCraftTool(normalizeBagItem(JSON.parse(rawCraftTool))); } catch {} }

        if (done === "true") {
          const rawSta = await AsyncStorage.getItem(SK.STAMINA);
          const sta = rawSta ? Math.max(parseInt(rawSta, 10), 0) : 40;
          updateStaminaCurrent(sta);
          setStaminaDisplay(sta);
          staminaSV.value = sta;

          const enteredGarden = await AsyncStorage.getItem(SK.GARDEN_ENTERED);
          if (enteredGarden === "true") {
            setGardenActive(true);
            // Restore dormitory unlock
            const dormUnlocked = await AsyncStorage.getItem(SK.DORMITORY_UNLOCKED);
            if (dormUnlocked === "true") setDormitoryUnlocked(true);
            // Check if post-garden dialog still needs to be shown
            const seenPostGarden = await AsyncStorage.getItem(SK.HAS_SEEN_POST_GARDEN_DLG);
            if (seenPostGarden !== "true") {
              setTutState("POST_GARDEN_DIALOG");
              setTimeout(() => {
                showDialog(dPostGarden(playerNameRef.current), onPostGardenDialogDone);
              }, 400);
            } else {
              // Check if cooking tutorial should start (initial load after app restart)
              const initCraftingReady = await AsyncStorage.getItem(SK.CRAFTING_READY);
              const initCookingDone   = await AsyncStorage.getItem(SK.COOKING_DONE);
              cookingTutorialCompletedRef.current = initCookingDone === "true";
              let initReadyToCook = initCraftingReady === "true" && initCookingDone !== "true";
              if (!initReadyToCook && initCookingDone !== "true") {
                const rawHarv2 = await AsyncStorage.getItem("@garden:has_harvested_tutorial_herbs");
                const rawWat2  = await AsyncStorage.getItem("@garden:has_fetched_tutorial_water");
                if (rawHarv2 === "true" && rawWat2 === "true" && rawBag) {
                  try {
                    const freshBag2 = normalizePlayerBagData(JSON.parse(rawBag));
                    const hHB = freshBag2.slots.some(s => s?.id === "bag_herb");
                    const hBW = (await loadWaterStorage()).amount > 0;
                    if (hHB && hBW) {
                      await AsyncStorage.setItem(SK.CRAFTING_READY, "true");
                      initReadyToCook = true;
                    }
                  } catch { /* ignore */ }
                }
              }
              if (initReadyToCook) {
                setTutState("CRAFTING_TUTORIAL_READY");
                setTimeout(() => {
                  showBubble(
                    '"Good work. Now let\'s begin preparing the ingredients."',
                    "Rupert", "BLOCK_ALL", null,
                    async () => {
                      const cookingDoneInit = await AsyncStorage.getItem(SK.COOKING_DONE);
                      if (cookingDoneInit !== "true") {
                        const rawIng2 = await AsyncStorage.getItem(SK.CRAFT_INGREDIENTS);
                        if (rawIng2) { try { setCraftIngSlots((JSON.parse(rawIng2) as (BagItem | null)[]).map(normalizeBagItem)); } catch {} }
                        const rawTool2 = await AsyncStorage.getItem(SK.CRAFT_TOOL_SLOT);
                        if (rawTool2) { try { setCraftTool(normalizeBagItem(JSON.parse(rawTool2))); } catch {} }
                        const rawStep2 = await AsyncStorage.getItem(SK.COOKING_STEP);
                        const step2 = rawStep2 ? parseInt(rawStep2, 10) : 0;
                        if (step2 >= 3) {
                          setTutState("COOKING_SHARE_EAT");
                          const rawTbl2 = await AsyncStorage.getItem(KITCHEN_TABLE_KEY);
                          const tbl2: (BagItem | null)[] = rawTbl2 ? JSON.parse(rawTbl2) : Array(BASE_KITCHEN_TABLE_SLOT_COUNT).fill(null);
                          const soupIdx2 = tbl2.findIndex(it => it?.id === "soup_herb");
                          if (soupIdx2 >= 0) { setSoupSlot(soupIdx2); soupSlotRef.current = soupIdx2; }
                        } else if (step2 >= 2) {
                          setTutState("COOKING_CRAFT_READY");
                          setTimeout(() => showBubble(
                            '"The recipe is very simple: you just have to boil two herbs in a cooking pot. You can use the water directly from the water storage."',
                            "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.craft_remind",
                            ["two herbs in a cooking pot"],
                          ), 400);
                        } else {
                          startCookingTutorial();
                        }
                      } else {
                        setTs("IDLE");
                        tsRef.current = "IDLE";
                      }
                    },
                    "bubble.crafting.good_work",
                  );
                }, 800);
              } else {
                setTutState("IDLE");
                await maybeStartTuesdayMorningTutorial(800);
              }
            }
          } else {
            // Show garden prompt bubble
            setTutState("WAITING_FOR_GARDEN_LOCATION_CLICK");
            setTimeout(() => {
              showBubble(
                '"Actually, I\'m out of herbs. Follow me to the garden. I\'ll show you the beds."',
                "Rupert",
                "GARDEN_PROMPT",
                null,
                () => {},
                "bubble.garden.follow_me",
                ["Follow me to the garden"],
              );
            }, 800);
          }
        } else {
          setTimeout(() => {
            if (tsRef.current === "LOADING") {
              startTutorial();
            }
          }, 600);
        }
      } catch {
        setTs("IDLE");
        tsRef.current = "IDLE";
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshPostGuestResources() {
    const [state, guestState, rawResources, rawGardenInventory] = await Promise.all([
      loadPostGuestTutorialState(),
      loadGuestState(),
      AsyncStorage.getItem(SHARED_RESOURCES_KEY),
      AsyncStorage.getItem("@garden:inventory"),
    ]);
    setPostGuestState(state);
    setGuestCalendarDaySerial(guestState.calendarDaySerial);
    if (rawResources) {
      try { setSharedResources({ ...SHARED_RESOURCE_DEFAULTS, ...JSON.parse(rawResources) }); }
      catch { setSharedResources({ ...SHARED_RESOURCE_DEFAULTS }); }
    } else {
      setSharedResources({ ...SHARED_RESOURCE_DEFAULTS });
    }
    try {
      const inventory = rawGardenInventory ? JSON.parse(rawGardenInventory) as { id?: unknown; quantity?: unknown }[] : [];
      const quantityFor = (id: string) => inventory.reduce((total, item) => (
        item.id === id ? total + Math.max(0, Number(item.quantity) || 0) : total
      ), 0);
      setGardenFertilizerQuantities({
        standard: quantityFor("standard_fertilizer"),
        premium: quantityFor("premium_fertilizer"),
      });
    } catch {
      setGardenFertilizerQuantities({ standard: 0, premium: 0 });
    }
    return state;
  }

  async function maybeStartPostGuestUpgradeIntro(delayMs = 300): Promise<boolean> {
    if (tsRef.current !== "IDLE" || postGuestIntroStartedRef.current) return false;
    const guestStep = await loadGuestTutorialIntroStep();
    if (guestStep !== "service_complete") return false;

    // Migration-safe: an already completed Part 10 save still receives the gift once.
    await grantFarmerCarrotSeedOnce();
    let state = await refreshPostGuestResources();
    if (!state.secondPlotThoughtSeen) {
      showPlayerBubble('"I could use a second garden bed for the carrot seed."');
      state = await markSecondPlotThoughtSeen();
      setPostGuestState(state);
      delayMs = Math.max(delayMs, 2900);
    }
    if (state.upgradeIntroSeen) return false;

    postGuestIntroStartedRef.current = true;
    setTimeout(() => {
      if (tsRef.current !== "IDLE") {
        postGuestIntroStartedRef.current = false;
        return;
      }
      showDialog(D_UPGRADE_INTRO, flyQuestBookFromRupert);
    }, delayMs);
    return true;
  }

  async function finishQuestBookGift() {
    try {
      const next = await markUpgradeIntroSeen();
      setPostGuestState(next);
      await unlockQuestBook();
    } finally {
      soupVis.value = 0;
      postGuestIntroStartedRef.current = false;
    }
  }

  function flyQuestBookFromRupert() {
    setTimeout(() => {
      measureCenterInRoot(rupertPortraitRef.current, layouts.current.rupert, (start) => {
        measureCenterInRoot(questBookTargetRef.current, null, (target) => {
          if (!start || !target) {
            void finishQuestBookGift();
            return;
          }
          setFlyingItemId("questbook");
          soupFlySize.value = Math.max(52, target.h * 1.35);
          soupX.value = start.x;
          soupY.value = start.y;
          soupScale.value = 1;
          soupVis.value = 1;
          soupX.value = withTiming(target.x, { duration: 900 });
          soupScale.value = withTiming(0.78, { duration: 900 });
          soupY.value = withTiming(target.y, { duration: 900 }, (finished) => {
            if (finished) runOnJS(finishQuestBookGift)();
          });
        });
      });
    }, 100);
  }

  async function handleRupertUpgradeTap() {
    if (rupertInDining || !postGuestState.upgradeIntroSeen || dlgActive) return;
    await refreshPostGuestResources();
    const latestGuestRooms = await loadGuestRoomState();
    setGuestRoomState(latestGuestRooms);
    setUpgradeMessage(null);
    setUpgradeCategory("overview");
    setShowUpgrades(true);
  }

  function closeRupertUpgrades() {
    setShowUpgrades(false);
    setUpgradeCategory("overview");
  }

  function selectUpgradeCategory(category: "overview" | "garden" | "tavern" | "guest_rooms") {
    setUpgradeMessage(null);
    setUpgradeCategory(category);
  }

  async function handleCollectGuestRoomIncome() {
    if (upgradeBusy) return;
    setUpgradeBusy(true);
    try {
      const result = await collectGuestRoomIncome();
      setGuestRoomState(result.state);
      setUpgradeMessage(result.ok ? `Collected ${result.collectedCopper} Copper Coins.` : "There is no Guest Room income to collect yet.");
    } finally {
      setUpgradeBusy(false);
    }
  }

  async function handleGardenPlotBuild(plotNumber: 2 | 3 | 4) {
    if (upgradeBusy || isPlotUnlocked(postGuestState, plotNumber)) return;
    setUpgradeBusy(true);
    setUpgradeMessage(null);
    try {
      const result = await purchaseGardenPlotBuild(plotNumber);
      setPostGuestState(result.state);
      void notifyTavernQuestPrerequisitesChanged();
      setSharedResources(result.resources);
      if (!result.ok) {
        setUpgradeMessage(result.reason === "prerequisite_locked"
          ? `Build the ${plotNumber - 1}${plotNumber - 1 === 2 ? "nd" : "rd"} Plot first.`
          : plotNumber === 2 ? "Need 4 Wood and 4 Stone." : "Need 8 Wood, 8 Stone and 4 Nails.");
      } else if (result.alreadyUnlocked) {
        setUpgradeMessage("Already unlocked.");
      } else {
        setUpgradeMessage(`${plotNumber === 2 ? "2nd" : plotNumber === 3 ? "3rd" : "4th"} Plot unlocked.`);
        audioManager.playSoundEffect("upgrade-building", { maxDurationMs: 6000 });
      }
    } finally {
      setUpgradeBusy(false);
    }
  }

  async function handlePlotYieldUpgrade(plotNumber: 1 | 2 | 3 | 4) {
    if (upgradeBusy) return;
    setUpgradeBusy(true);
    setUpgradeMessage(null);
    try {
      const result = await purchasePlotYieldUpgrade(plotNumber);
      setPostGuestState(result.state);
      if (!result.ok) {
        setUpgradeMessage(result.reason === "plot_locked"
          ? "Build this plot first."
          : `Need 5× ${result.level === 0 ? "Standard" : "Premium"} Fertilizer.`);
      } else if (result.alreadyMaxed) {
        setUpgradeMessage("This plot already has the maximum yield upgrade.");
      } else {
        const fertilizerKey = result.level === 1 ? "standard" : "premium";
        setGardenFertilizerQuantities((current) => ({
          ...current,
          [fertilizerKey]: Math.max(0, current[fertilizerKey] - 5),
        }));
        setUpgradeMessage(`Plot upgraded. Minimum Yield is now ${result.level === 1 ? 7 : 10}.`);
        audioManager.playSoundEffect("upgrade-building", { maxDurationMs: 6000 });
      }
    } finally {
      setUpgradeBusy(false);
    }
  }

  async function handleOutsideTavernClean() {
    if (upgradeBusy || isOutsideTavernCleanComplete(postGuestState)) return;
    triggerHaptic("choice");
    setUpgradeBusy(true);
    setUpgradeMessage(null);
    try {
      const result = await cleanOutsideTavernOnce();
      setPostGuestState(result.state);
      updateStaminaCurrent(result.remainingStamina);
      setStaminaDisplay(result.remainingStamina);
      staminaSV.value = result.remainingStamina;
      if (!result.ok) {
        setUpgradeMessage(result.reason === "not_available"
          ? "This upgrade becomes available the day after the guest area is ready."
          : `Need ${result.staminaCost} Stamina to clean.`);
      } else if (result.alreadyComplete) {
        setUpgradeMessage("Already completed.");
      } else if (result.completedNow) {
        setUpgradeMessage("The outside of the tavern is clean. More guests can visit from tomorrow.");
        audioManager.playSoundEffect("upgrade-building", { maxDurationMs: 6000 });
      } else {
        setUpgradeMessage(`Cleaned ${result.state.outsideCleanSteps}/${OUTSIDE_CLEAN_STEPS_REQUIRED}.`);
      }
    } finally {
      setUpgradeBusy(false);
    }
  }

  async function handleTavernDrinkUpgrade(upgradeId: TavernDrinkUpgradeId) {
    if (upgradeBusy) return;
    const alreadyUnlocked = upgradeId === "serve_ale"
      ? postGuestState.aleServiceUnlocked
      : postGuestState.honeyMeadServiceUnlocked;
    if (alreadyUnlocked) return;
    setUpgradeBusy(true);
    setUpgradeMessage(null);
    try {
      const result = await purchaseTavernDrinkUpgrade(upgradeId);
      setPostGuestState(result.state);
      updatePlayerBagState(result.playerBag);
      if (!result.ok) {
        setUpgradeMessage(result.reason === "prerequisite_locked"
          ? upgradeId === "serve_ale" ? "Get the guest area ready first." : "Unlock Standard Ale first."
          : `Missing: ${result.missingItems.join(", ")}.`);
      } else if (result.alreadyUnlocked) {
        setUpgradeMessage("Already unlocked.");
      } else {
        const drinkName = upgradeId === "serve_ale" ? "Standard Ale" : "Honey Mead";
        setUpgradeMessage(upgradeId === "serve_ale"
          ? "Standard Ale will be served in the Dining Hall from tomorrow."
          : `${drinkName} is now served in the Dining Hall.`);
        audioManager.playSoundEffect("upgrade-building", { maxDurationMs: 6000 });
      }
    } finally {
      setUpgradeBusy(false);
    }
  }

  async function handleGuestAreaClean() {
    if (upgradeBusy || isGuestAreaComplete(postGuestState)) return;
    triggerHaptic("choice");
    setUpgradeBusy(true);
    setUpgradeMessage(null);
    try {
      const result = await cleanGuestAreaOnce();
      notifyLocationStatusChanged();
      setPostGuestState(result.state);
      void notifyTavernQuestPrerequisitesChanged();
      updateStaminaCurrent(result.remainingStamina);
      setStaminaDisplay(result.remainingStamina);
      staminaSV.value = result.remainingStamina;
      if (!result.ok) {
        setUpgradeMessage(`Need ${result.staminaCost} Stamina to clean.`);
      } else if (result.completedNow) {
        setUpgradeMessage("The guest area is ready. Guests can visit from tomorrow.");
        audioManager.playSoundEffect("upgrade-building", { maxDurationMs: 6000 });
      } else {
        setUpgradeMessage(`Cleaned ${result.state.guestAreaCleanSteps}/${GUEST_AREA_CLEAN_STEPS_REQUIRED}.`);
      }
    } finally {
      setUpgradeBusy(false);
    }
  }

  /** Start the Day-2 Kitchen prompt once the Kitchen is in a stable IDLE state. */
  async function maybeStartTuesdayMorningTutorial(delayMs = 600): Promise<boolean> {
    if (tsRef.current !== "IDLE") return false;

    const [tuesdayShown, rawDay2, firstSleepDone] = await Promise.all([
      AsyncStorage.getItem(SK.TUESDAY_MORNING_SHOWN),
      AsyncStorage.getItem(SK.DAY_INDEX),
      AsyncStorage.getItem(SK.FIRST_SLEEP_DONE),
    ]);
    const currentDay = rawDay2 ? parseInt(rawDay2, 10) : 0;
    if (firstSleepDone !== "true" || currentDay < 1 || tuesdayShown === "true") return false;

    // Persist before presenting the prompt so a second focus cannot start it twice.
    await AsyncStorage.setItem(SK.TUESDAY_MORNING_SHOWN, "true");
    setGardenActive(true);
    setTutState("TUESDAY_KITCHEN_GARDEN_PROMPT");
    setTimeout(() => {
      showBubble(
        '"Good morning. Let’s go to the garden. We also need some water."',
        "Rupert",
        "GARDEN_PROMPT",
        null,
        () => {},
        "bubble.tuesday.good_morning",
        ["Let’s go to the garden"],
      );
    }, delayMs);
    return true;
  }

  // Return-from-screen: refresh stats and detect post-garden dialog
  useFocusEffect(
    React.useCallback(() => {
      focusCountRef.current += 1;
      // Reset navigation guards so rooms can be re-entered after returning.
      hasNavigatedToGardenRef.current = false;
      hasNavigatedToDiningRef.current = false;
      if (focusCountRef.current <= 1) return; // Skip initial mount (handled by useEffect above)

      (async () => {
        try {
          const guestStep = await loadGuestTutorialIntroStep();
setDiningUnlocked(guestTutorialHasReached(guestStep, "dining_prompt"));
setCoreTravelUnlocked(guestTutorialHasReached(guestStep, "service_complete"));
setRupertInDining(guestTutorialKeepsRupertInDining(guestStep));

const cur = tsRef.current;
if (cur !== "IDLE") return; // Navigation was refreshed; leave active gameplay state untouched.

          // Refresh stats (may have changed in dormitory after sleep)
          const rawSta = await AsyncStorage.getItem(SK.STAMINA);
          if (rawSta) {
            const sta = Math.max(parseInt(rawSta, 10), 0);
            updateStaminaCurrent(sta);
            setStaminaDisplay(sta);
            staminaSV.value = sta;
          }
          const rawLife = await AsyncStorage.getItem(SK.LIFE);
          if (rawLife) setLifeCurrent(Math.min(Math.max(parseInt(rawLife, 10), 0), 30));
          const rawDay = await AsyncStorage.getItem(SK.DAY_INDEX);
          if (rawDay !== null) setDayIdx(parseInt(rawDay, 10));

          // Refresh bag/stats
          const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
          if (rawBag) { try { updatePlayerBagState(normalizePlayerBagData(JSON.parse(rawBag))); } catch { /* default */ } }
          const rawStats = await AsyncStorage.getItem(PLAYER_STATS_KEY);
          if (rawStats) {
            try {
              const parsedStats = normalizePlayerStats(JSON.parse(rawStats));
              setPlayerStats(parsedStats);
              staminaMaxSV.value = parsedStats.maximumStamina ?? DEFAULT_PLAYER_STATS.maximumStamina;
            } catch { /* default */ }
          }

          // Check dormitory unlock (might have changed)
          const dormUnlocked = await AsyncStorage.getItem(SK.DORMITORY_UNLOCKED);
          if (dormUnlocked === "true") setDormitoryUnlocked(true);

          if (guestStep === "service_complete") {
            if (await maybeStartPostGuestUpgradeIntro(250)) return;
          }

          // Tuesday morning prompt also runs on the initial Kitchen mount via the same helper.
          if (await maybeStartTuesdayMorningTutorial(600)) return;

          // Check post-garden dialog needs to show (first return from garden)
          const seenPostGarden = await AsyncStorage.getItem(SK.HAS_SEEN_POST_GARDEN_DLG);
          if (seenPostGarden !== "true") {
            const enteredGarden = await AsyncStorage.getItem(SK.GARDEN_ENTERED);
            if (enteredGarden === "true") {
              setGardenActive(true);
              setTutState("POST_GARDEN_DIALOG");
              setTimeout(() => {
                showDialog(dPostGarden(playerNameRef.current), onPostGardenDialogDone);
              }, 300);
            }
          } else {
            // Ensure garden button is active after garden entered
            const enteredGarden = await AsyncStorage.getItem(SK.GARDEN_ENTERED);
            if (enteredGarden === "true") setGardenActive(true);

            // Check if returning from Tuesday garden ready for crafting
            let craftingReady = await AsyncStorage.getItem(SK.CRAFTING_READY);
            const cookingAlreadyDone = await AsyncStorage.getItem(SK.COOKING_DONE);
            cookingTutorialCompletedRef.current = cookingAlreadyDone === "true";
            // Fallback: auto-detect readiness directly from inventory
            // (handles Android back button, stale garden state, any navigation path)
            if (craftingReady !== "true" && cookingAlreadyDone !== "true") {
              const rawHarv = await AsyncStorage.getItem("@garden:has_harvested_tutorial_herbs");
              const rawWat  = await AsyncStorage.getItem("@garden:has_fetched_tutorial_water");
              if (rawHarv === "true" && rawWat === "true") {
                const freshRawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
                if (freshRawBag) {
                  try {
                    const freshBag = normalizePlayerBagData(JSON.parse(freshRawBag));
                    const hasHB = freshBag.slots.some(s => s?.id === "bag_herb");
                    const hasBW = (await loadWaterStorage()).amount > 0;
                    if (hasHB && hasBW) {
                      await AsyncStorage.setItem(SK.CRAFTING_READY, "true");
                      craftingReady = "true";
                    }
                  } catch { /* ignore */ }
                }
              }
            }
            if (craftingReady === "true" && cookingAlreadyDone !== "true" && tsRef.current !== "CRAFTING_TUTORIAL_READY") {
              setTutState("CRAFTING_TUTORIAL_READY");
              setTimeout(() => {
                showBubble(
                  '"Good work. Now let\'s begin preparing the ingredients."',
                  "Rupert",
                  "BLOCK_ALL",
                  null,
                  async () => {
                    const cookingDone = await AsyncStorage.getItem(SK.COOKING_DONE);
                    if (cookingDone !== "true") {
                      // Load craft state if restoring mid-tutorial
                      const rawIng = await AsyncStorage.getItem(SK.CRAFT_INGREDIENTS);
                      if (rawIng) { try { setCraftIngSlots((JSON.parse(rawIng) as (BagItem | null)[]).map(normalizeBagItem)); } catch {} }
                      const rawTool = await AsyncStorage.getItem(SK.CRAFT_TOOL_SLOT);
                      if (rawTool) { try { setCraftTool(normalizeBagItem(JSON.parse(rawTool))); } catch {} }
                      // Check saved tutorial step for restore
                      const rawStep = await AsyncStorage.getItem(SK.COOKING_STEP);
                      const step = rawStep ? parseInt(rawStep, 10) : 0;
                      if (step >= 3) {
                        setTutState("COOKING_SHARE_EAT");
                        const rawTbl = await AsyncStorage.getItem(KITCHEN_TABLE_KEY);
                        const tbl: (BagItem | null)[] = rawTbl ? JSON.parse(rawTbl) : Array(BASE_KITCHEN_TABLE_SLOT_COUNT).fill(null);
                        const soupIdx = tbl.findIndex(it => it?.id === "soup_herb");
                        if (soupIdx >= 0) { setSoupSlot(soupIdx); soupSlotRef.current = soupIdx; }
                      } else if (step >= 2) {
                        setTutState("COOKING_CRAFT_READY");
                        setTimeout(() => showBubble(
                          '"The recipe is very simple: you just have to boil two herbs in a cooking pot. You can use the water directly from the water storage."',
                          "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.craft_remind",
                          ["two herbs in a cooking pot"],
                        ), 400);
                      } else {
                        startCookingTutorial();
                      }
                    } else {
                      setTutState("IDLE");
                    }
                  },
                  "bubble.crafting.good_work",
                );
              }, 500);
            }
          }
        } catch { /* ignore */ }
      })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  // Measure layouts 500ms after mount (before tutorial needs them at 600ms)
  useEffect(() => {
    const t = setTimeout(measureAll, 500);
    return () => {
      clearTimeout(t);
      if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-measure after screen-size changes (foldable/orientation)
  useEffect(() => {
    const t = setTimeout(measureAll, 0);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H, insets.top, insets.bottom]);

  // ─────────────────────────────────────────────────────────────────────────
  // Layout measurement
  // ─────────────────────────────────────────────────────────────────────────
  function measureAll() {
    playerPortraitRef.current?.measureInWindow((x, y, w, h) => {
      layouts.current.player = { x, y, w, h };
    });
    rupertPortraitRef.current?.measureInWindow((x, y, w, h) => {
      layouts.current.rupert = { x, y, w, h };
    });
    bagIconRef.current?.measureInWindow((x, y, w, h) => {
      layouts.current.bag = { x, y, w, h };
    });
    tableSlotRefs.current.forEach((r, i) => {
      r?.measureInWindow((x, y, w, h) => {
        layouts.current.tableSlots[i] = { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
        // Derive responsive fly-size from first slot width (matches in-slot 80%)
        if (i === 0 && w > 0) soupFlySize.value = w * 0.80;
      });
    });
    craftSlotRefs.current.forEach((r, i) => {
      r?.measureInWindow((x, y, w, h) => {
        layouts.current.craftSlots[i] = { x, y, w, h };
      });
    });
  }

  type RootCenter = { x: number; y: number; w: number; h: number };

  /**
   * The shared flying overlay is positioned relative to the Kitchen root.
   * measureInWindow values are still cached for pointer hit-testing, while
   * automatic flights use this root-local center to avoid safe-area offsets.
   */
  function measureCenterInRoot(
    view: ViewInstance | null,
    fallback: LRect | null,
    onMeasured: (center: RootCenter | null) => void,
  ) {
    const root = rootRef.current;
    const fallbackToCachedRect = () => {
      if (!fallback) {
        onMeasured(null);
        return;
      }
      const finish = (rootX: number, rootY: number) => {
        onMeasured({
          x: fallback.x + fallback.w / 2 - rootX,
          y: fallback.y + fallback.h / 2 - rootY,
          w: fallback.w,
          h: fallback.h,
        });
      };
      if (root) root.measureInWindow((rootX, rootY) => finish(rootX, rootY));
      else finish(0, 0);
    };

    if (!view || !root) {
      fallbackToCachedRect();
      return;
    }

    view.measureLayout(
      root,
      (x, y, w, h) => onMeasured({ x: x + w / 2, y: y + h / 2, w, h }),
      fallbackToCachedRect,
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Tutorial helpers
  // ─────────────────────────────────────────────────────────────────────────
  function setTutState(s: TState) {
    tsRef.current = s;
    setTs(s);
  }

  function startTutorial() {
    setTutState("INTRO_DIALOG");
    showBubble(
      '"Here, I made you some soup to warm you up."',
      "Old Innkeeper",
      "BLOCK_ALL",
      BUBBLE_INTRO_MS,
      onIntroDone,
      "bubble.intro.here_soup",
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Dialog engine
  // ─────────────────────────────────────────────────────────────────────────
  function showDialog(lines: DLine[], onDone: () => void) {
    dlgDoneRef.current = onDone;
    setDlgLines(lines);
    setDlgIdx(0);
    const firstPortrait = lines[0]?.portrait;
    if (firstPortrait && firstPortrait !== "player") {
      setRupertPortrait(firstPortrait);
    }
    // Log first line immediately
    const first = lines[0];
    if (first?.id && first.speaker !== "player") {
      logDialogLine(first.id, first.speaker, first.text);
    }
    setDlgActive(true);
  }

  function finalizeDialog() {
    setDlgActive(false);
    const cb = dlgDoneRef.current;
    dlgDoneRef.current = null;
    cb?.();
  }

  function advanceDialog() {
    if (inputLocked.current) return;
    const now = Date.now();
    if (now - lastAdvanceTimeRef.current < 300) return; // prevent rapid-tap line skip
    lastAdvanceTimeRef.current = now;
    const nextIdx = dlgIdx + 1;
    if (nextIdx < dlgLines.length) {
      setDlgIdx(nextIdx);
      const next = dlgLines[nextIdx];
      // Log next line to logbook
      if (next.id && next.speaker !== "player") {
        logDialogLine(next.id, next.speaker, next.text);
      }
      // Only update portrait state when it actually changes (avoid unnecessary image reload)
      if (next.portrait !== "player" && next.portrait !== rupertPortrait) {
        setRupertPortrait(next.portrait);
      }
    } else {
      finalizeDialog();
    }
  }

  function skipDialogToLastLine() {
    if (inputLocked.current || dlgIdx >= dlgLines.length - 1) return;
    const lastIndex = dlgLines.length - 1;
    for (let index = dlgIdx + 1; index <= lastIndex; index += 1) {
      const line = dlgLines[index];
      if (line.id && line.speaker !== "player") logDialogLine(line.id, line.speaker, line.text);
    }
    const last = dlgLines[lastIndex];
    if (last.portrait !== "player" && last.portrait !== rupertPortrait) setRupertPortrait(last.portrait);
    setDlgIdx(lastIndex);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Context Speech Bubble engine
  // ─────────────────────────────────────────────────────────────────────────
  function showBubble(
    text: string,
    speaker: string,
    policy: BubblePolicy,
    autoMs: number | null,
    onClose: () => void,
    logId?: string,
    highlightedPhrases?: readonly string[],
  ) {
    if (bubbleTimer.current) {
      clearTimeout(bubbleTimer.current);
      bubbleTimer.current = null;
    }
    bubbleDoneRef.current = onClose;
    setBubble({ text, speaker, policy, highlightedPhrases });
    // Log to logbook (only non-player speakers)
    if (logId) {
      logDialogLine(logId, speaker, text);
    }
    if (autoMs) {
      bubbleTimer.current = setTimeout(() => {
        bubbleTimer.current = null;
        dismissBubble();
      }, autoMs);
    }
  }

  /** Log a dialog or bubble line to the logbook (dedup by ID) */
  function logDialogLine(id: string, speaker: string, text: string) {
    const dayNames = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
    const day = dayNames[dayIdxRef.current] ?? "MO";
    setLogbook(prev => {
      if (prev.some(e => e.id === id)) return prev; // already logged
      const entry: LogEntry = { id, speaker, text, day, location: "kitchen", seq: (prev.at(-1)?.seq ?? -1) + 1 };
      const updated = limitLogbook([...prev, entry]);
      logbookWriteQueueRef.current = logbookWriteQueueRef.current
        .catch(() => undefined)
        .then(() => AsyncStorage.setItem(LOGBOOK_KEY, JSON.stringify(updated)))
        .catch(() => undefined);
      return updated;
    });
  }

  function dismissBubble() {
    if (bubbleTimer.current) {
      clearTimeout(bubbleTimer.current);
      bubbleTimer.current = null;
    }
    setBubble(null);
    const cb = bubbleDoneRef.current;
    bubbleDoneRef.current = null;
    if (cb) cb();
  }

  /** Close bubble without firing the onClose callback (used when soup interaction overrides) */
  function dismissBubbleNoCallback() {
    if (bubbleTimer.current) {
      clearTimeout(bubbleTimer.current);
      bubbleTimer.current = null;
    }
    bubbleDoneRef.current = null;
    setBubble(null);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Tutorial flow
  // ─────────────────────────────────────────────────────────────────────────
  function onIntroDone() {
    measureAll();
    setTimeout(async () => {
      // Defensive: ensure soup_herb is decoded before fly animation starts
      await ensureAssetReady('soup_herb');
      setTutState("SOUP_FLYING");
      flySoupToTable();
    }, 200);
  }

  function flySoupToTable() {
    measureCenterInRoot(
      rupertPortraitRef.current,
      layouts.current.rupert,
      (from) => {
        measureCenterInRoot(
          tableSlotRefs.current[0],
          layouts.current.tableSlots[0],
          (to) => {
            if (!from || !to) {
              onSoupLanded();
              return;
            }

            if (to.w > 0) soupFlySize.value = to.w * 0.80;
            soupX.value = from.x;
            soupY.value = from.y;
            soupScale.value = 1;
            soupVis.value = withTiming(1, { duration: 180 });
            soupX.value = withTiming(to.x, { duration: FLY_MS });
            soupY.value = withTiming(to.y, { duration: FLY_MS }, (done) => {
              if (done) runOnJS(onSoupLanded)();
            });
          },
        );
      },
    );
  }

  function onSoupLanded() {
    // Commit the centered slot image first, then fade the overlay above it.
    // This avoids the empty frame and visible jump seen on Android/Expo Go.
    setSoupSlot(0);
    soupSlotRef.current = 0;
    setTutState("SOUP_AVAILABLE");
    requestAnimationFrame(() => {
      soupVis.value = withTiming(0, { duration: 120 });
    });
    showBubble(
      '"Take your time. You can inspect the soup first, if you like."',
      "Old Innkeeper",
      "ALLOW_ITEM",
      BUBBLE_INSPECT_MS,
      () => {
        // Second bubble: "Pull it closer to you to eat."
        showBubble(
          '"Pull it closer to you to eat."',
          "Rupert",
          "ALLOW_ITEM",
          null,
          () => setTutState("SOUP_ON_TABLE"),
          "bubble.soup.drag_hint",
        );
        // Start demo animation simultaneously (only once)
        startSoupDemoAnim();
      },
      "bubble.soup.take_your_time",
    );
  }

  /** Visual-only soup eating demo animation (one-time, does not consume item). */
  function startSoupDemoAnim() {
    if (soupDemoSeenRef.current) return;

    const slot0 = layouts.current.tableSlots[0];
    const player = layouts.current.player;
    if (!slot0 || !player) {
      // Layout info not available: skip animation silently (flag stays false)
      return;
    }

    measureCenterInRoot(tableSlotRefs.current[0], slot0, (from) => {
      measureCenterInRoot(playerPortraitRef.current, player, (to) => {
        if (!from || !to || soupDemoSeenRef.current) return;
        // Only set flag AFTER confirming layout is available (animation will actually play)
        soupDemoSeenRef.current = true;
        AsyncStorage.setItem(SK.SOUP_DEMO_SEEN, "true").catch(() => {});
        setSoupDemoActive(true); // hide real soup in slot during demo
        demoX.value = from.x;
        demoY.value = from.y;
        demoVis.value = 1;
        demoScale.value = 1;
        // Fly soup from slot 0 to the measured player portrait center.
        demoX.value = withTiming(to.x, { duration: 700 });
        demoY.value = withTiming(to.y, { duration: 700 });
        demoScale.value = withTiming(0.5, { duration: 700 });
        demoVis.value = withTiming(0, { duration: 700 }, (done) => {
          if (!done) return;
          // Reset visible soup back to slot 0 (real soup reappears)
          runOnJS(setSoupDemoActive)(false);
        });
      });
    });
  }

  /**
   * Post-craft tutorial soup interaction. This is intentionally separate from the
   * Day-1 soup gesture so the proven Day-1 behavior remains untouched.
   */
  function onCookingSoupDragBegin(sourceSlot: number, absX: number, absY: number) {
    if (craftingLocked.current) return;
    if (tsRef.current !== "COOKING_SHARE_EAT") return;
    const item = tableItemsRef.current[sourceSlot];
    if (!item || item.id !== "soup_herb") return;

    // Selection belongs to the item, never to the physical slot it used to occupy.
    setSelectedSoupSlot(null);
    setSelectedHarvestBag(null);
    setSelectedSplitStack(null);
    setTooltipVisible(false);

    setSoupSlot(sourceSlot);
    soupSlotRef.current = sourceSlot;
    setCookingDragActiveSlot(-1);
    setFlyingItemId("soup_herb");

    // Same anti-flicker handoff as the generic Cooking drag: leave the source
    // bowl visible until the Herb Soup overlay image has been committed.
    requestAnimationFrame(() => {
      if (soupSlotRef.current !== sourceSlot || tsRef.current !== "COOKING_SHARE_EAT") return;
      setSoupDragging(true);
      soupVis.value = 1;
    });

    const slotRef = tableSlotRefs.current[sourceSlot];
    const applyOffset = (cx: number, cy: number) => {
      dragOffsetX.value = cx - absX;
      dragOffsetY.value = cy - absY;
      soupX.value = cx;
      soupY.value = cy;
    };

    if (slotRef) {
      slotRef.measureInWindow((x, y, w, h) => {
        if (w > 0) soupFlySize.value = w * 0.80;
        layouts.current.tableSlots[sourceSlot] = {
          x, y, w, h, cx: x + w / 2, cy: y + h / 2,
        };
        applyOffset(x + w / 2, y + h / 2);
      });
      return;
    }

    const cached = layouts.current.tableSlots[sourceSlot];
    applyOffset(
      cached ? (cached.cx ?? cached.x + cached.w / 2) : absX,
      cached ? (cached.cy ?? cached.y + cached.h / 2) : absY,
    );
  }

  function splitCookingSoupStack(sourceSlot: number) {
    if (!isKitchenItemInteractionState(tsRef.current)) return;
    const shareTutorial = tsRef.current === "COOKING_SHARE_EAT";
    const currentTable = tableItemsRef.current;
    const stack = currentTable[sourceSlot];
    if (!stack || stack.id !== "soup_herb" || stack.quantity <= 1) return;

    const freeSlot = currentTable.findIndex((item, idx) => idx !== sourceSlot && item === null);
    if (freeSlot < 0) {
      showPlayerBubble('\"I need some room on the table.\"');
      return;
    }

    const newTable = currentTable.slice();
    newTable[sourceSlot] = { ...stack, quantity: stack.quantity - 1 };
    newTable[freeSlot] = { ...stack, quantity: 1 };
    tableItemsRef.current = newTable;
    setTableItems(newTable);
    if (shareTutorial) {
      setSoupSlot(sourceSlot);
      soupSlotRef.current = sourceSlot;
    }
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    // Keep the source stack selected so each following tap splits another bowl.
    setSelectedSoupSlot(sourceSlot);

    if (shareTutorial) {
      showBubble(
        '\"That smells delicious. Please pass me a bowl and dig in, too.\"',
        "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.share_after_split",
      );
    }
  }

  function handleCookingSoupTap(sourceSlot: number) {
    if (craftingLocked.current) return;
    if (!isKitchenItemInteractionState(tsRef.current)) return;
    const stack = tableItemsRef.current[sourceSlot];
    if (!stack || stack.id !== "soup_herb") return;

    if (selectedSoupSlot !== sourceSlot) {
      setSelectedSoupSlot(sourceSlot);
      setSelectedHarvestBag(null);
      setSelectedSplitStack(null);
      const catalogEntry = ITEM_CATALOG["soup_herb"];
      showCookingTooltip(catalogEntry?.name ?? "Herb Soup", catalogEntry?.description ?? "Restores 15 Stamina.");
      return;
    }

    if (stack.quantity <= 1) {
      const catalogEntry = ITEM_CATALOG[stack.id];
      showCookingTooltip(catalogEntry?.name ?? stack.name, catalogEntry?.description ?? "");
      return;
    }

    splitCookingSoupStack(sourceSlot);
  }

  function createCookingSoupGesture(sourceSlot: number, quantity: number) {
    const cookingSoupTap = Gesture.Tap()
      .maxDeltaX(8).maxDeltaY(8)
      .onEnd(() => {
        if (craftingInteractionLockedSV.value === 0) runOnJS(handleCookingSoupTap)(sourceSlot);
      });

    const cookingSoupLongPress = Gesture.LongPress()
      .minDuration(500)
      .onStart(() => {
        if (craftingInteractionLockedSV.value !== 0) return;
        runOnJS(setKitchenDetailItem)({
          id: "soup_herb",
          itemType: "soup_herb",
          name: "Herb Soup",
          quantity,
          attributes: ["edible"],
        });
      });

    const cookingSoupPan = Gesture.Pan()
      .minDistance(10)
      .onStart((e) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        cancelAnimation(soupX);
        cancelAnimation(soupY);
        cancelAnimation(soupVis);
        cancelAnimation(soupScale);
        // Do not reveal the shared overlay with the previous item's React source.
        // onCookingSoupDragBegin switches it to Herb Soup, then reveals next frame.
        soupVis.value = 0;
        soupScale.value = 1;
        runOnJS(onCookingSoupDragBegin)(sourceSlot, e.absoluteX, e.absoluteY);
      })
      .onUpdate((e) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        const itemX = e.absoluteX + dragOffsetX.value;
        const itemY = e.absoluteY + dragOffsetY.value;
        soupX.value = itemX;
        soupY.value = itemY;
        runOnJS(updateHoveredSlot)(itemX, itemY);
      })
      .onEnd((e) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        runOnJS(handleDrop)(
          e.absoluteX + dragOffsetX.value,
          e.absoluteY + dragOffsetY.value,
        );
      })
      .onFinalize((_, success) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        if (!success) {
          soupVis.value = withTiming(0, { duration: 100 });
          runOnJS(onGestureCancelled)();
        }
      });

    return Gesture.Race(cookingSoupPan, cookingSoupLongPress, cookingSoupTap);
  }

  // ── Soup tap (tooltip)
  function handleSoupTap() {
    const cur = tsRef.current;
    // Cooking tutorial states: tooltip tap just dismisses
    if (cur === "COOKING_UNPACK_WAIT" || cur === "COOKING_CRAFT_READY" || cur === "COOKING_SHARE_EAT") {
      setTooltipVisible(false);
      return;
    }
    if (cur === "SOUP_AVAILABLE") {
      // Close ALLOW_ITEM bubble without callback → open tooltip immediately
      dismissBubbleNoCallback();
      tsRef.current = "TOOLTIP_VISIBLE";
      setTs("TOOLTIP_VISIBLE");
      setTooltipItemName("Herb Soup");
      setTooltipItemDesc("Restores 20 Stamina.");
      setTooltipVisible(true);
      return;
    }
    if (cur === "SOUP_ON_TABLE") {
      setTooltipItemName("Herb Soup");
      setTooltipItemDesc("Restores 20 Stamina.");
      setTooltipVisible(true);
      setTutState("TOOLTIP_VISIBLE");
    } else if (cur === "TOOLTIP_VISIBLE") {
      setTooltipVisible(false);
      setTutState("SOUP_ON_TABLE");
    }
  }

  /** Show a compact item tooltip that auto-dismisses after 3.5 s. */
  function showCookingTooltip(name: string, desc: string) {
    if (cookingTooltipTimer.current) clearTimeout(cookingTooltipTimer.current);
    setTooltipItemName(name);
    setTooltipItemDesc(desc);
    setTooltipVisible(true);
    cookingTooltipTimer.current = setTimeout(() => setTooltipVisible(false), 3500);
  }

  // ── Drag start (called from gesture onStart via runOnJS)
  function onDragBegin(absX: number, absY: number) {
    const cur = tsRef.current;
    if (cur === "SOUP_AVAILABLE") {
      // Close ALLOW_ITEM bubble without callback → continue drag as SOUP_ON_TABLE
      dismissBubbleNoCallback();
      tsRef.current = "SOUP_ON_TABLE";
      setTs("SOUP_ON_TABLE");
    } else if (cur !== "SOUP_ON_TABLE" && cur !== "TOOLTIP_VISIBLE") {
      return;
    }
    if (tsRef.current === "TOOLTIP_VISIBLE") {
      setTooltipVisible(false);
      setTutState("SOUP_ON_TABLE");
      tsRef.current = "SOUP_ON_TABLE";
    }

    // NOTE: cancelAnimation already done in the panGesture.onStart worklet on UI thread
    // Here we only do JS-thread work: state updates + offset calculation

    // Identify current slot ref
    const curSlot = soupSlotRef.current ?? 0;
    const slotRef = isKitchenTableSlot(curSlot)
      ? tableSlotRefs.current[curSlot]
      : craftSlotRefs.current[curSlot - CRAFT_INGREDIENT_SLOT_BASE];

    // Measure the slot LIVE at the moment of drag-start for up-to-date window coordinates
    // (handles foldables, orientation changes, screen-resize)
    const applyOffset = (itemCenterX: number, itemCenterY: number) => {
      dragOffsetX.value = itemCenterX - absX;
      dragOffsetY.value = itemCenterY - absY;
      soupX.value = itemCenterX;
      soupY.value = itemCenterY;
      // Also cache the fresh measurement
      if (isKitchenTableSlot(curSlot)) {
        if (layouts.current.tableSlots[curSlot]) {
          const prev = layouts.current.tableSlots[curSlot]!;
          layouts.current.tableSlots[curSlot] = {
            ...prev,
            x: itemCenterX - prev.w / 2,
            y: itemCenterY - prev.h / 2,
          };
        }
      } else {
        const ci = curSlot - CRAFT_INGREDIENT_SLOT_BASE;
        if (layouts.current.craftSlots[ci]) {
          const prev = layouts.current.craftSlots[ci]!;
          layouts.current.craftSlots[ci] = {
            ...prev,
            x: itemCenterX - prev.w / 2,
            y: itemCenterY - prev.h / 2,
          };
        }
      }
    };

    if (slotRef) {
      slotRef.measureInWindow((x, y, w, h) => {
        // Also update soupFlySize in case screen changed
        if (isKitchenTableSlot(curSlot) && w > 0) soupFlySize.value = w * 0.80;
        applyOffset(x + w / 2, y + h / 2);
      });
    } else {
      // Fallback: use cached layout or touch position
      const cached = isKitchenTableSlot(curSlot)
        ? layouts.current.tableSlots[curSlot]
        : layouts.current.craftSlots[curSlot - CRAFT_INGREDIENT_SLOT_BASE];
      applyOffset(
        cached ? cached.x + cached.w / 2 : absX,
        cached ? cached.y + cached.h / 2 : absY,
      );
    }
    setSoupDragging(true);
  }

  // ── Drag end
  function handleDrop(itemX: number, itemY: number) {
    // Clear drop-zone highlight immediately
    hoveredSlotRef.current = null;
    setHoveredSlot(null);
    const lp = layouts.current.player;
    const lr = layouts.current.rupert;

    // Cooking tutorial share/eat path
    if (tsRef.current === "COOKING_SHARE_EAT") {
      const curSlot = soupSlotRef.current;
      const currentSoup = curSlot !== null && isKitchenTableSlot(curSlot)
        ? tableItemsRef.current[curSlot]
        : null;
      const stackedSoup = currentSoup?.id === "soup_herb" && currentSoup.quantity > 1;
      const droppedOnRupert = !!lr && inRect(itemX, itemY, lr);
      const droppedOnPlayer = !!lp && inRect(itemX, itemY, lp);

      if (stackedSoup && (droppedOnRupert || droppedOnPlayer)) {
        returnDragToSlot(itemX, itemY);
        showBubble(
          '"We wanted to share."',
          "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.share_stack_reject",
        );
        return;
      }
      if (droppedOnRupert) { onCookingShareWithRupert(); return; }
      if (droppedOnPlayer) { onCookingEatSoup(itemX, itemY); return; }
      endDragClean(); return;
    }

    if (tsRef.current !== "SOUP_ON_TABLE") {
      endDragClean();
      return;
    }
    const lts = layouts.current.tableSlots;
    const lcs = layouts.current.craftSlots;

    if (lp && inRect(itemX, itemY, lp)) {
      // Consume!
      onDropOnPlayer(itemX, itemY);
    } else if (lr && inRect(itemX, itemY, lr)) {
      // Rejection
      onDropOnRupert();
    } else {
      // Check valid table slot
      let target = -1;
      for (let i = 0; i < lts.length; i++) {
        if (lts[i] && inRect(itemX, itemY, lts[i]!)) { target = i; break; }
      }
      // Check valid craft slot (0-2 only)
      if (target === -1) {
        // Day-1 Herb Soup may be moved into ingredient slots 0-2 only.
        // The Tool slot is not a valid destination for this tutorial item.
        for (let i = 0; i < 3; i++) {
          if (lcs[i] && inRect(itemX, itemY, lcs[i]!)) { target = CRAFT_INGREDIENT_SLOT_BASE + i; break; }
        }
      }
      if (target >= 0 && target !== soupSlotRef.current) {
        // Move to new slot
        setSoupSlot(target); soupSlotRef.current = target;
        endDragClean();
      } else {
        // Return to current slot
        returnDragToSlot(itemX, itemY);
      }
    }
  }

  function endDragClean() {
    soupVis.value = withTiming(0, { duration: 100 });
    setSoupDragging(false);
    hoveredSlotRef.current = null;
    setHoveredSlot(null);
  }

  function returnDragToSlot(fromX: number, fromY: number) {
    const curSlot = soupSlotRef.current ?? 0;
    const rect = isKitchenTableSlot(curSlot)
      ? layouts.current.tableSlots[curSlot]
      : layouts.current.craftSlots[curSlot - CRAFT_INGREDIENT_SLOT_BASE];
    if (!rect) { endDragClean(); return; }
    const toX = rect.x + rect.w / 2;
    const toY = rect.y + rect.h / 2;
    soupX.value = fromX;
    soupY.value = fromY;
    soupX.value = withTiming(toX, { duration: RETURN_MS });
    soupY.value = withTiming(toY, { duration: RETURN_MS }, (done) => {
      if (!done) return; // animation cancelled by new drag — do not touch dragging state
      soupVis.value = withTiming(0, { duration: 120 });
      runOnJS(setSoupDragging)(false);
    });
  }

  function firstFreeTableSlotForReturnedSoup() {
    const freeSlot = tableItemsRef.current.findIndex((item) => item === null);
    if (freeSlot >= 0) return freeSlot;
    const currentSlot = soupSlotRef.current;
    return currentSlot !== null && isKitchenTableSlot(currentSlot) ? currentSlot : 0;
  }

  function holdSoupAtRupert() {
    measureCenterInRoot(
      rupertPortraitRef.current,
      layouts.current.rupert,
      (center) => {
        if (!center) return;
        soupX.value = center.x;
        soupY.value = center.y;
        soupScale.value = 1;
        soupVis.value = withTiming(1, { duration: 120 });
      },
    );
  }

  function onDropOnRupert() {
    // Keep the source slot hidden for the complete rejection/return sequence.
    // endDragClean() would set soupDragging=false and create the duplicate bowl.
    setSoupDragging(true);
    hoveredSlotRef.current = null;
    setHoveredSlot(null);
    soupVis.value = withTiming(0, { duration: 100 }, (done) => {
      if (done) runOnJS(holdSoupAtRupert)();
    });

    setTutState("REJECTION_DIALOG");
    showBubble(
      '"Thanks, but I\'ve already eaten. It\'s for you. You need it, believe me."',
      "Old Innkeeper",
      "LOCK_TUTORIAL",
      BUBBLE_REJECT_MS,
      () => {
        setTutState("SOUP_RETURNING");
        returnSoupFromRupert();
      },
    );
  }

  function returnSoupFromRupert() {
    const targetSlot = firstFreeTableSlotForReturnedSoup();
    soupReturnTargetSlotRef.current = targetSlot;
    setSoupDragging(true);

    measureCenterInRoot(
      rupertPortraitRef.current,
      layouts.current.rupert,
      (from) => {
        measureCenterInRoot(
          tableSlotRefs.current[targetSlot],
          layouts.current.tableSlots[targetSlot],
          (to) => {
            if (!from || !to) {
              onSoupReturned(targetSlot);
              return;
            }

            if (to.w > 0) soupFlySize.value = to.w * 0.80;
            soupX.value = from.x;
            soupY.value = from.y;
            soupScale.value = 1;
            soupVis.value = 1;
            soupX.value = withTiming(to.x, { duration: RETURN_MS });
            soupY.value = withTiming(to.y, { duration: RETURN_MS }, (done) => {
              if (done) runOnJS(onSoupReturned)(targetSlot);
            });
          },
        );
      },
    );
  }

  function onSoupReturned(targetSlot = soupReturnTargetSlotRef.current) {
    // Restore exactly one centered slot image before removing the fly overlay.
    setSoupSlot(targetSlot);
    soupSlotRef.current = targetSlot;
    setSoupDragging(false);
    setTutState("SOUP_ON_TABLE");
    requestAnimationFrame(() => {
      soupVis.value = withTiming(0, { duration: 120 });
    });
  }

  function onDropOnPlayer(absX: number, absY: number) {
    if (!canConsumeForStamina("soup_herb", staminaCurrent, playerStats.maximumStamina)) {
      showPlayerBubble('"I\'m not hungry."');
      returnDragToSlot(absX, absY);
      return;
    }
    if (consumedOnce.current) { endDragClean(); return; }
    consumedOnce.current = true;
    inputLocked.current = true;
    setSoupSlot(null); soupSlotRef.current = null;
    setSoupDragging(false);
    setTutState("CONSUMING");

    // Play eat sound
    audioManager.playSoundEffect('eat', { maxDurationMs: 4000 });

    // Animate soup to player portrait center, shrinking
    measureCenterInRoot(playerPortraitRef.current, layouts.current.player, (target) => {
      const toX = target?.x ?? absX;
      const toY = target?.y ?? absY;
      // soupX/soupY are already at item visual center from pan gesture update.
      soupVis.value = 1; soupScale.value = 1;
      soupX.value = withTiming(toX, { duration: CONSUME_MS });
      soupY.value = withTiming(toY, { duration: CONSUME_MS });
      soupScale.value = withTiming(0.1, { duration: CONSUME_MS });
      soupVis.value = withTiming(0, { duration: CONSUME_MS }, (done) => {
        if (done) runOnJS(onConsumed)();
      });
    });
  }

  function onConsumed() {
    const newSta = applyStaminaRecovery("soup_herb", staminaCurrent, playerStats.maximumStamina);
    setStaminaGainDisplay(Math.max(0, newSta - staminaCurrent));
    // Update portrait immediately (tired → sad) before animation
    updateStaminaCurrent(newSta);
    setTutState("STAMINA_ANIMATING");

    // Animate stamina bar
    staminaSV.value = withTiming(newSta, { duration: STA_MS }, (done) => {
      if (done) runOnJS(onStaminaDone)(newSta);
    });

    // +20 float — slower/softer
    plusY.value = 0;
    plusOp.value = 0;
    plusOp.value = withTiming(1, { duration: FLOAT_FADE_IN_MS });
    plusY.value = withTiming(-FLOAT_RISE_PX, { duration: FLOAT_MS });
    setTimeout(() => {
      plusOp.value = withTiming(0, { duration: FLOAT_FADE_OUT_MS });
    }, FLOAT_MS - FLOAT_FADE_OUT_MS);

    // Animate stamina display text counter
    const startSta = staminaCurrent;
    const endSta   = newSta;
    animateStaminaCounter(startSta, endSta);
  }

  function onStaminaDone(newSta: number) {
    // staminaCurrent already set in onConsumed for immediate portrait change
    setStaminaDisplay(newSta);
    inputLocked.current = false;
    setTimeout(() => {
      setTutState("POST_DIALOG");
      showDialog(D_POST_CONSUMPTION, () => {
        setRupertPortrait("normal");
        setTutState("QUESTION_CHOICE");
      });
    }, 350);
  }

  // ── Question choices
  function selectWhereAmI() {
    if (inputLocked.current) return;
    triggerHaptic("choice");
    setAskedWhere(true); askedWhereRef.current = true;
    setTutState("WHERE_AM_I");
    showDialog(D_WHERE_AM_I, () => {
      setRupertPortrait("normal");
      checkBothAnswered();
    });
  }

  function selectWhoAreYou() {
    if (inputLocked.current) return;
    triggerHaptic("choice");
    setTutState("WHO_ARE_YOU");
    showDialog(D_WHO_INTRO, () => {
      setRupertNamed(true);
      // Show "What is your name?" + name input
      setDlgLines([D_WHO_ASK]);
      setDlgIdx(0);
      setRupertPortrait("normal");
      setDlgActive(true);
      dlgDoneRef.current = () => {
        setNameInputVal(playerNameRef.current);
        setNameInputOpen(true);
        setTutState("NAME_INPUT");
      };
    });
  }

  function confirmName() {
    const trimmed = nameInputVal.trim();
    if (!trimmed) return;
    Keyboard.dismiss();
    setNameInputOpen(false);
    setTutState("WHO_ARE_YOU"); // leave NAME_INPUT so normal dialog can render
    playerNameRef.current = trimmed;
    // Save name
    AsyncStorage.setItem(SK.PLAYER_NAME, trimmed).catch(() => {});
    // Also update game_slots if possible
    (async () => {
      try {
        const rawSlot = await AsyncStorage.getItem("@game:active_slot");
        const rawSlots = await AsyncStorage.getItem("game_slots");
        if (rawSlot && rawSlots) {
          const slotNum = parseInt(rawSlot, 10);
          const slots = JSON.parse(rawSlots);
          const updated = slots.map((s: { slot: number; name: string }) =>
            s.slot === slotNum ? { ...s, name: trimmed } : s
          );
          await AsyncStorage.setItem("game_slots", JSON.stringify(updated));
        }
      } catch {}
    })();

    setAskedWho(true); askedWhoRef.current = true;
    showDialog(dWhoConfirm(trimmed), () => {
      setRupertPortrait("normal");
      checkBothAnswered();
    });
  }

  function checkBothAnswered() {
    if (askedWhereRef.current && askedWhoRef.current) {
      setTimeout(() => {
        setTutState("FINAL_DIALOG");
        showDialog(dFinal(playerNameRef.current), onFinalDialogDone);
      }, 200);
    } else {
      setTutState("QUESTION_CHOICE");
    }
  }

  function onFinalDialogDone() {
    setRupertPortrait("normal");
    setTutState("KITCHEN_DIALOG_FINISHED");
    // Persist tutorial completion
    AsyncStorage.setItem(SK.TUTORIAL_DONE, "true").catch(() => {});
    AsyncStorage.setItem(SK.STAMINA, String(staminaCurrent)).catch(() => {});
    // Mark save slot as tutorial-done so load-game restores it correctly
    (async () => {
      try {
        const rawSlot = await AsyncStorage.getItem("@game:active_slot");
        const rawSlots = await AsyncStorage.getItem("game_slots");
        if (rawSlot && rawSlots) {
          const slotNum = parseInt(rawSlot, 10);
          const slots = JSON.parse(rawSlots);
          const updated = slots.map((s: { slot: number }) =>
            s.slot === slotNum ? { ...s, tutorialDone: true } : s
          );
          await AsyncStorage.setItem("game_slots", JSON.stringify(updated));
        }
      } catch {}
    })();
    // Transition to garden prompt after short pause
    setTimeout(() => {
      setTutState("WAITING_FOR_GARDEN_LOCATION_CLICK");
      showBubble(
        '"Actually, I\'m out of herbs. Follow me to the garden. I\'ll show you the beds."',
        "Rupert",
        "GARDEN_PROMPT",
        null,
        () => {},
        "bubble.garden.follow_me",
        ["Follow me to the garden"],
      );
    }, 400);
  }

  function handleGardenTap() {
    const cur = tsRef.current;
    // Both initial garden visit and Tuesday morning prompt navigate to garden
    if (cur !== "WAITING_FOR_GARDEN_LOCATION_CLICK" && cur !== "TUESDAY_KITCHEN_GARDEN_PROMPT") return;
    if (hasNavigatedToGardenRef.current) return;
    hasNavigatedToGardenRef.current = true;
    cancelAnimation(gardenPulse);
    gardenPulse.value = withTiming(1, { duration: 150 });
    dismissBubbleNoCallback();
    // Only mark GARDEN_ENTERED on first visit
    if (cur === "WAITING_FOR_GARDEN_LOCATION_CLICK") {
      AsyncStorage.setItem(SK.GARDEN_ENTERED, "true").catch(() => {});
    }
    setGardenActive(true);
    // Set kitchen to IDLE so it's clean when user returns
    setTutState("IDLE");
    // Footstep sound for outdoor transition
    audioManager.playSoundEffect('footstep', { maxDurationMs: 4000 });
    router.replace("/garden");
  }

  async function handleDiningTap() {
    if (tithePhase === "awaiting_dining") {
      if (hasNavigatedToDiningRef.current) return;
      hasNavigatedToDiningRef.current = true;
      dismissBubbleNoCallback();
      const next = await setTithePhase("in_dining");
      setLocalTithePhase(next.phase);
      audioManager.playSoundEffect("footstep", { maxDurationMs: 4000 });
      router.replace("/dining");
      return;
    }
    if (tsRef.current !== "WAITING_FOR_DINING_LOCATION_CLICK") return;
    if (hasNavigatedToDiningRef.current) return;
    hasNavigatedToDiningRef.current = true;
    cancelAnimation(diningPulse);
    diningPulse.value = withTiming(1, { duration: 150 });
    dismissBubbleNoCallback();
    await saveGuestTutorialIntroStep("dining_intro").catch(() => {});
    setTutState("IDLE");
    audioManager.playSoundEffect('footstep', { maxDurationMs: 4000 });
    router.replace("/dining");
  }

  function onPostGardenDialogDone() {
    setRupertPortrait("normal");
    setTutState("IDLE");
    setDormitoryUnlocked(true);
    AsyncStorage.setItem(SK.HAS_SEEN_POST_GARDEN_DLG, "true").catch(() => {});
    AsyncStorage.setItem(SK.DORMITORY_UNLOCKED, "true").catch(() => {});
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Cooking Tutorial
  // ─────────────────────────────────────────────────────────────────────────

  function startCookingTutorial() {
    // Items may already have been transferred or unpacked before Rupert speaks.
    // Keep the table intact: those items have already been removed from the bag.
    setTutState("COOKING_UNPACK_WAIT");
    tsRef.current = "COOKING_UNPACK_WAIT";
    // The Player Bag pulse belongs only to the original bag-receiving tutorial.
    // Cooking may ask the player to open it, but must not reintroduce that pulse.
    setBagPulseActive(false);
    bagOpenedOnceDuringCooking.current = false;
    cookingShareDoneRef.current = false;
    cookingEatDoneRef.current = false;
    AsyncStorage.setItem(SK.COOKING_STEP, "1").catch(() => {});
    checkCookingProgress(tableItemsRef.current);
    setTimeout(() => {
      if (tsRef.current !== "COOKING_UNPACK_WAIT") return;
      showBubble(
      '"Please take the Herb Bag out of your bag and put it on the table."',
      "Rupert", "ALLOW_ITEM", null,
      () => {
        if (tsRef.current !== "COOKING_UNPACK_WAIT") return;
        showBubble(
        '"You can unpack the Herb Bag on the table."',
        "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.unpack_herb_bag",
        ["unpack the Herb Bag on the table"],
        );
      },
      "bubble.cooking.unpack_request",
      ["take the Herb Bag out of your bag"],
      );
    }, 400);
  }

  /** Called after any table change during COOKING_UNPACK_WAIT with the updated table. */
  function checkCookingProgress(currentTable: (BagItem | null)[]) {
    if (tsRef.current !== "COOKING_UNPACK_WAIT") return;
    let herbQty = 0;
    for (const item of currentTable) {
      if (!item) continue;
      if (item.id === "herbs") herbQty += item.quantity;
    }
    if (herbQty >= 2) {
      setTutState("OLDPOT_FLYING");
      tsRef.current = "OLDPOT_FLYING";
      if (bubbleTimer.current) { clearTimeout(bubbleTimer.current); bubbleTimer.current = null; }
      setBubble(null);
      setTimeout(() => showDialog(D_OLDPOT_DELIVER, () => flyOldpotToTable(currentTable)), 300);
    }
  }

  function flyOldpotToTable(currentTable: (BagItem | null)[]) {
    // Find free table slot
    let freeSlot = -1;
    for (let i = 0; i < currentTable.length; i++) {
      if (!currentTable[i] && soupSlotRef.current !== i) { freeSlot = i; break; }
    }
    // Store state in refs for worklet callback safety
    cookingFlyTargetSlot.current = freeSlot;
    cookingPendingTable.current  = currentTable;

    if (freeSlot < 0) {
      placeOldpotOnTable();
      return;
    }

    void ensureAssetReady("oldpot").then(() => {
      setFlyingItemId("oldpot");
      requestAnimationFrame(() => measureCenterInRoot(
        rupertPortraitRef.current,
        layouts.current.rupert,
        (from) => measureCenterInRoot(
          tableSlotRefs.current[freeSlot],
          layouts.current.tableSlots[freeSlot],
          (to) => {
            if (!from || !to) {
              placeOldpotOnTable();
              return;
            }
            if (to.w > 0) soupFlySize.value = to.w * 0.80;
            soupX.value = from.x;
            soupY.value = from.y;
            soupScale.value = 1;
            soupVis.value = withTiming(1, { duration: 180 });
            soupX.value = withTiming(to.x, { duration: FLY_MS });
            soupY.value = withTiming(to.y, { duration: FLY_MS }, (done) => {
              if (done) runOnJS(onOldpotLanded)();
            });
          },
        ),
      ));
    });
  }

  function isKitchenItemInteractionState(state: TState) {
    return state === "IDLE" ||
      state === "COOKING_UNPACK_WAIT" ||
      state === "COOKING_CRAFT_READY" ||
      state === "COOKING_SHARE_EAT" ||
      state === "COOKING_DONE";
  }

  function setCraftingInteractionLocked(locked: boolean) {
    craftingLocked.current = locked;
    craftingInteractionLockedSV.value = locked ? 1 : 0;
  }

  function canUseRecipeSlots(state: TState) {
    return state === "COOKING_CRAFT_READY" ||
      (cookingTutorialCompletedRef.current && (state === "IDLE" || state === "COOKING_DONE"));
  }

  function getCookingItemAtSlot(slot: number): BagItem | null {
    if (isKitchenTableSlot(slot)) return tableItemsRef.current[slot] ?? null;
    if (slot >= CRAFT_INGREDIENT_SLOT_BASE && slot < CRAFT_TOOL_SLOT) return craftIngSlotsRef.current[slot - CRAFT_INGREDIENT_SLOT_BASE] ?? null;
    if (slot === CRAFT_TOOL_SLOT) return craftToolRef.current;
    return null;
  }

  function showCookingItemDetails(slot: number) {
    if (craftingLocked.current) return;
    const item = getCookingItemAtSlot(slot);
    if (item) setKitchenDetailItem({ ...item });
  }

  useEffect(() => subscribeKitchenPlayerThought((text) => {
    if (playerBubbleTimer.current) clearTimeout(playerBubbleTimer.current);
    const thought = text.trim().replace(/^["“”]+|["“”]+$/g, "");
    setPlayerBubble(thought);
    playerBubbleTimer.current = setTimeout(() => setPlayerBubble(null), 2500);
  }), [setTimeout, clearTimeout]);

  /** Split one harvested bag from a compatible stack before it can be unpacked. */
  function splitHarvestBag(slot: number, bag: BagItem) {
    if (bag.quantity <= 1) return;
    const splitTable = tableItemsRef.current.slice();
    const splitSlot = splitTable.findIndex((entry, index) => index !== slot && entry === null);
    if (splitSlot < 0) {
      showPlayerBubble('"No free space available."');
      return;
    }

    splitTable[slot] = { ...bag, quantity: bag.quantity - 1 };
    splitTable[splitSlot] = { ...bag, quantity: 1 };
    tableItemsRef.current = splitTable;
    setTableItems(splitTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(splitTable)).catch(() => {});
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });

    if (!isHarvestBagId(bag.id)) return;
    const contents = bag.containedQuantity ?? 0;
    const bagSpec = HARVEST_BAG_CONTENTS[bag.id];
    setSelectedHarvestBag({ slot: splitSlot, itemId: bag.id });
    showCookingTooltip(
      ITEM_CATALOG[bag.id]?.name ?? bag.name,
      `Contains: ${contents} ${contents === 1 ? bagSpec.singular : bagSpec.plural}`,
    );
  }

  async function handleCookingItemTap(slot: number) {
    if (craftingLocked.current) return;
    const item = getCookingItemAtSlot(slot);
    if (!item) return;
    const cur = tsRef.current;
    const onTable = isKitchenTableSlot(slot);

    if (onTable && isKitchenCrate(item.id) && isKitchenItemInteractionState(cur)) {
      const nextOpen = !smallCrateOpen || (smallCrateRef.current.crateType ?? "crate1") !== item.id;
      setCraftingInteractionLocked(true);
      try {
        const state = await loadSmallCrateState(item.id);
        smallCrateRef.current = state;
        setSmallCrate(state);
      } finally { setCraftingInteractionLocked(false); }
      setSmallCrateOpen(nextOpen);
      setTooltipVisible(false);
      if (nextOpen) {
        requestAnimationFrame(() => smallCratePanelRef.current?.measureInWindow((x, y, w, h) => {
          layouts.current.cratePanel = { x, y, w, h };
        }));
      }
      return;
    }

    // Harvest bags stay usable containers after the tutorial: the first tap
    // selects one, and each following tap unpacks one ingredient.
    if (onTable && isHarvestBagId(item.id) && isKitchenItemInteractionState(cur)) {
      const remaining = item.containedQuantity ?? 0;
      const bagSpec = HARVEST_BAG_CONTENTS[item.id];
      const bagName = ITEM_CATALOG[item.id]?.name ?? item.name;
      const isSelected = selectedHarvestBag?.slot === slot && selectedHarvestBag.itemId === item.id;
      if (!isSelected) {
        setSelectedHarvestBag({ slot, itemId: item.id });
        setSelectedSplitStack(null);
        setSelectedSoupSlot(null);
        showCookingTooltip(bagName, `Contains: ${remaining} ${remaining === 1 ? bagSpec.singular : bagSpec.plural}`);
      } else {
        if (item.quantity > 1) {
          splitHarvestBag(slot, item);
          return;
        }
        unpackOneHarvestBag(slot, item);
        const afterQty = remaining - 1;
        if (afterQty > 0) {
          showCookingTooltip(bagName, `Contains: ${afterQty} ${afterQty === 1 ? bagSpec.singular : bagSpec.plural}`);
        } else {
          setTooltipVisible(false);
        }
      }
      return;
    }

    // Herb Soup follows the same select-then-split interaction as Herbs.
    if (onTable && item.id === "soup_herb" && isKitchenItemInteractionState(cur)) {
      handleCookingSoupTap(slot);
      return;
    }

    // Stackable ingredients and vessels stay selected after a split. Every following tap splits one
    // more item until the player selects or drags a different item.
    const isSplittableStack = isKitchenSplittableStack(item);
    if (onTable && isSplittableStack && isKitchenItemInteractionState(cur)) {
      const isAlreadySelected = selectedSplitStack?.slot === slot && selectedSplitStack.itemId === item.id;
      const catalogEntry = ITEM_CATALOG[item.id];
      if (!isAlreadySelected) {
        setSelectedSplitStack({ slot, itemId: item.id });
        setSelectedHarvestBag(null);
        setSelectedSoupSlot(null);
        showCookingTooltip(catalogEntry?.name ?? item.name, catalogEntry?.description ?? "");
      } else {
        if (item.quantity <= 1) {
          showCookingTooltip(catalogEntry?.name ?? item.name, catalogEntry?.description ?? "");
          return;
        }
        const splitTable = tableItemsRef.current.slice();
        splitTable[slot] = { ...item, quantity: item.quantity - 1 };
        let splitPlaced = false;
        for (let si = 0; si < splitTable.length; si++) {
          if (si === slot) continue;
          if (!splitTable[si]) {
            splitTable[si] = { ...item, quantity: 1 };
            splitPlaced = true;
            break;
          }
        }
        if (!splitPlaced) { showPlayerBubble('"No free space available."'); return; }
        tableItemsRef.current = splitTable;
        setTableItems(splitTable);
        AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(splitTable)).catch(() => {});
        audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
        setSelectedSplitStack({ slot, itemId: item.id });
        showCookingTooltip(catalogEntry?.name ?? item.name, catalogEntry?.description ?? "");
        if (cur === "COOKING_UNPACK_WAIT") checkCookingProgress(splitTable);
      }
      return;
    }

    setSelectedHarvestBag(null);
    setSelectedSplitStack(null);
    setSelectedSoupSlot(null);
    const catalogEntry = ITEM_CATALOG[item.id];
    if (isHarvestBagId(item.id)) {
      const remaining = item.containedQuantity ?? 0;
      const bagSpec = HARVEST_BAG_CONTENTS[item.id];
      showCookingTooltip(
        ITEM_CATALOG[item.id]?.name ?? item.name,
        `Contains: ${remaining} ${remaining === 1 ? bagSpec.singular : bagSpec.plural}`,
      );
    } else if (catalogEntry) {
      showCookingTooltip(catalogEntry.name, catalogEntry.description);
    } else {
      showCookingTooltip(item.name, "");
    }
  }

  function updateBagDropHover(next: boolean) {
    if (bagDropHoveredRef.current === next) return;
    bagDropHoveredRef.current = next;
    setBagDropHovered(next);
  }

  function updateCrateDropHover(next: boolean) {
    if (crateDropHoveredRef.current === next) return;
    crateDropHoveredRef.current = next;
    setCrateDropHovered(next);
  }

  function updateGarbageDropHover(next: boolean) {
    if (garbageDropHoveredRef.current === next) return;
    garbageDropHoveredRef.current = next;
    setGarbageDropHovered(next);
  }

  /** Update hovered slot during a generic kitchen item drag. */
  function updateCookingHoveredSlot(itemX: number, itemY: number, pointerX: number, pointerY: number) {
    const srcSlot = cookingDraggedSlotRef.current;
    const cur = tsRef.current;
    const lts = layouts.current.tableSlots;
    const lcs = layouts.current.craftSlots;
    const bagRect = layouts.current.bag;
    const draggedItem = getCookingItemAtSlot(srcSlot);
    const cratePanel = layouts.current.cratePanel;
    const garbage = layouts.current.garbage;

    if (garbage && inExpandedRect(itemX, itemY, garbage, 8)) {
      updateGarbageDropHover(true);
      updateCrateDropHover(false);
      updateBagDropHover(false);
      if (hoveredSlotRef.current !== null) { hoveredSlotRef.current = null; setHoveredSlot(null); }
      return;
    }
    updateGarbageDropHover(false);

    if (!isKitchenCrate(draggedItem?.id) && smallCrateOpen && cratePanel &&
        (inRect(itemX, itemY, cratePanel) || inRect(pointerX, pointerY, cratePanel))) {
      updateCrateDropHover(true);
      updateBagDropHover(false);
      if (hoveredSlotRef.current !== null) { hoveredSlotRef.current = null; setHoveredSlot(null); }
      return;
    }
    updateCrateDropHover(false);

    if (playerBagRef.current.unlocked && bagRect && inExpandedRect(itemX, itemY, bagRect)) {
      updateBagDropHover(true);
      if (hoveredSlotRef.current !== null) {
        hoveredSlotRef.current = null;
        setHoveredSlot(null);
      }
      return;
    }
    updateBagDropHover(false);

    let next: number | null = null;

    // Ingredient slots stay available for normal cooking after the tutorial.
    if (!isKitchenCrate(draggedItem?.id) && canUseRecipeSlots(cur)) {
      for (let i = 0; i < 3; i++) {
        if (CRAFT_INGREDIENT_SLOT_BASE + i === srcSlot) continue;
        if (lcs[i] && inRect(itemX, itemY, lcs[i]!)) { next = CRAFT_INGREDIENT_SLOT_BASE + i; break; }
      }
    }
    // Once crafting is finished (and in normal Kitchen IDLE), the Tool slot remains a
    // normal movable slot, but ingredient slots do not silently re-enable crafting.
    if (isCraftToolItem(draggedItem) && next === null && cur !== "COOKING_UNPACK_WAIT" && srcSlot !== CRAFT_TOOL_SLOT &&
        lcs[3] && inRect(itemX, itemY, lcs[3]!)) {
      next = CRAFT_TOOL_SLOT;
    }
    if (next === null) {
      for (let i = 0; i < lts.length; i++) {
        if (i === srcSlot) continue;
        if (lts[i] && inRect(itemX, itemY, lts[i]!)) { next = i; break; }
      }
    }
    if (next !== hoveredSlotRef.current) {
      hoveredSlotRef.current = next;
      setHoveredSlot(next);
    }
  }

  /** Begin a generic kitchen drag whose source slot is already known. */
  function onCookingDragStarted(slotIdx: number, itemId: string, absX: number, absY: number) {
    if (craftingLocked.current) return;
    const cur = tsRef.current;
    if (!isKitchenItemInteractionState(cur)) return;
    if (cur === "COOKING_UNPACK_WAIT" && !isKitchenTableSlot(slotIdx)) return;
    if (getCookingItemAtSlot(slotIdx)?.id !== itemId) return;

    // Tap-selection is transient. Once an item moves, no later occupant of that
    // physical slot may inherit the old yellow/green selection frame.
    setSelectedHarvestBag(null);
    setSelectedSplitStack(null);
    setSelectedSoupSlot(null);
    setTooltipVisible(false);

    cookingDraggedSlotRef.current = slotIdx;
    // This gesture is a drag, even if it ends near its starting point. Do not
    // let the root's outside-tap handler close the crate before the drop runs.
    touchStartRef.current = null;
    cookingDragItemIdRef.current = itemId;
    setCookingDragActiveSlot(slotIdx);
    setFlyingItemId(itemId);
    updateBagDropHover(false);
    updateCrateDropHover(false);
    updateGarbageDropHover(false);
    bagIconRef.current?.measureInWindow((x, y, w, h) => {
      layouts.current.bag = { x, y, w, h };
    });
    garbageBinRef.current?.measureInWindow((x, y, w, h) => {
      layouts.current.garbage = { x, y, w, h };
    });
    if (smallCrateOpen) smallCratePanelRef.current?.measureInWindow((x, y, w, h) => {
      layouts.current.cratePanel = { x, y, w, h };
    });

    // Keep the source visible until React has committed the new overlay image.
    requestAnimationFrame(() => {
      if (cookingDraggedSlotRef.current !== slotIdx || !isKitchenItemInteractionState(tsRef.current)) return;
      setSoupDragging(true);
      soupVis.value = 1;
    });

    const slotRef = isKitchenTableSlot(slotIdx)
      ? tableSlotRefs.current[slotIdx]
      : craftSlotRefs.current[slotIdx === CRAFT_TOOL_SLOT ? 3 : slotIdx - CRAFT_INGREDIENT_SLOT_BASE];

    const applyOffset = (cx: number, cy: number) => {
      dragOffsetX.value = cx - absX;
      dragOffsetY.value = cy - absY;
      soupX.value = cx;
      soupY.value = cy;
    };

    if (slotRef) {
      slotRef.measureInWindow((x, y, w, h) => {
        if (w > 0) soupFlySize.value = w * 0.80;
        const rect = { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
        if (isKitchenTableSlot(slotIdx)) layouts.current.tableSlots[slotIdx] = rect;
        else layouts.current.craftSlots[slotIdx === CRAFT_TOOL_SLOT ? 3 : slotIdx - CRAFT_INGREDIENT_SLOT_BASE] = rect;
        applyOffset(rect.cx!, rect.cy!);
      });
      return;
    }

    const cached = isKitchenTableSlot(slotIdx)
      ? layouts.current.tableSlots[slotIdx]
      : layouts.current.craftSlots[slotIdx === CRAFT_TOOL_SLOT ? 3 : slotIdx - CRAFT_INGREDIENT_SLOT_BASE];
    applyOffset(
      cached ? (cached.cx ?? cached.x + cached.w / 2) : absX,
      cached ? (cached.cy ?? cached.y + cached.h / 2) : absY,
    );
  }

  function onCookingDragCancelled() {
    cookingDraggedSlotRef.current = -1;
    cookingDragItemIdRef.current = "";
    setSoupDragging(false);
    setCookingDragActiveSlot(-1);
    hoveredSlotRef.current = null;
    setHoveredSlot(null);
    updateBagDropHover(false);
    updateCrateDropHover(false);
    updateGarbageDropHover(false);
  }

  /**
   * Every generic Kitchen item uses the same interaction contract:
   * drag, long-press details, and short-tap item action/info.
   */
  function createCookingItemGesture(sourceSlot: number, itemId: string) {
    const itemTap = Gesture.Tap()
      .maxDeltaX(8).maxDeltaY(8)
      .onEnd(() => {
        if (craftingInteractionLockedSV.value === 0) runOnJS(handleCookingItemTap)(sourceSlot);
      });

    const itemLongPress = Gesture.LongPress()
      .minDuration(500)
      .onStart(() => {
        if (craftingInteractionLockedSV.value === 0) runOnJS(showCookingItemDetails)(sourceSlot);
      });

    const itemPan = Gesture.Pan()
      .minDistance(10)
      .onStart((e) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        cancelAnimation(soupX);
        cancelAnimation(soupY);
        cancelAnimation(soupVis);
        cancelAnimation(soupScale);
        // Keep the shared overlay hidden until JS has switched to this exact item.
        soupVis.value = 0;
        soupScale.value = 1;
        runOnJS(onCookingDragStarted)(sourceSlot, itemId, e.absoluteX, e.absoluteY);
      })
      .onUpdate((e) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        const itemX = e.absoluteX + dragOffsetX.value;
        const itemY = e.absoluteY + dragOffsetY.value;
        soupX.value = itemX;
        soupY.value = itemY;
        runOnJS(updateCookingHoveredSlot)(itemX, itemY, e.absoluteX, e.absoluteY);
      })
      .onEnd((e) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        runOnJS(handleCookingItemDrop)(
          sourceSlot,
          itemId,
          e.absoluteX + dragOffsetX.value,
          e.absoluteY + dragOffsetY.value,
          e.absoluteX,
          e.absoluteY,
        );
      })
      .onFinalize((_, success) => {
        if (craftingInteractionLockedSV.value !== 0) return;
        if (!success) {
          soupVis.value = withTiming(0, { duration: 100 });
          runOnJS(onCookingDragCancelled)();
        }
      });

    return Gesture.Race(itemPan, itemLongPress, itemTap);
  }

  async function returnCookingItemToBag(srcSlot: number) {
    if (kitchenBagTransferBusyRef.current) return;
    const sourceItem = getCookingItemAtSlot(srcSlot);
    if (isKitchenCrate(sourceItem?.id)) {
      showPlayerBubble('"Crates stay in the Kitchen."');
      return;
    }
    const plan = planKitchenItemToBag(srcSlot, playerBagRef.current, {
      tableItems: tableItemsRef.current,
      craftIngredients: craftIngSlotsRef.current,
      craftTool: craftToolRef.current,
    });

    if (!plan.canTransfer) {
      showPlayerBubble('"My bag is full."');
      return;
    }

    kitchenBagTransferBusyRef.current = true;
    tableItemsRef.current = plan.tableItems;
    craftIngSlotsRef.current = plan.craftIngredients;
    craftToolRef.current = plan.craftTool;

    updatePlayerBagState(plan.bag);
    setTableItems(plan.tableItems);
    setCraftIngSlots(plan.craftIngredients);
    setCraftTool(plan.craftTool);
    setSelectedHarvestBag(null);
    setSelectedSplitStack(null);
    setSelectedSoupSlot(null);
    setTooltipVisible(false);

    try {
      await Promise.all([
        AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(plan.bag)),
        AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(plan.tableItems)),
        AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(plan.craftIngredients)),
        AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(plan.craftTool)),
      ]);
    } catch {
      showPlayerBubble('"I could not store that safely. Please try again."');
    } finally {
      kitchenBagTransferBusyRef.current = false;
    }

    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    if (plan.remainderQty > 0) {
      showPlayerBubble('"That is all I can fit."');
    }
    if (canUseRecipeSlots(tsRef.current)) {
      setTimeout(updateCraftResultPreview, 50);
    }
  }

  /** Consume exactly one supported food or potion during normal post-tutorial play. */
  async function consumeKitchenItemOnPlayer(srcSlot: number, absX: number, absY: number) {
    if (inputLocked.current) return;
    const item = getCookingItemAtSlot(srcSlot);
    const consumable = item ? isConsumable(item) : false;
    if (!item || (!isEdible(item) && !consumable)) return;
    if (!canConsumeForStamina(item, staminaCurrentRef.current, playerStats.maximumStamina)) {
      showPlayerBubble(consumable ? '"I don\'t need that right now."' : '"I\'m not hungry."');
      return;
    }

    inputLocked.current = true;
    const remainingQty = Math.max(0, item.quantity - 1);
    const returnsBottle = getConsumableCategory(item) === CONSUMABLE_CATEGORY.POTION;
    const emptyBottle: BagItem = { id: "empty_bottle", itemType: "empty_bottle", name: ITEM_CATALOG.empty_bottle.name, quantity: 1 };
    const replacement: BagItem | null = remainingQty > 0 ? { ...item, quantity: remainingQty } : returnsBottle ? emptyBottle : null;

    const nextTable = tableItemsRef.current.slice();
    const nextIngredients = craftIngSlotsRef.current.slice() as (BagItem | null)[];
    let nextTool = craftToolRef.current;

    if (isKitchenTableSlot(srcSlot)) nextTable[srcSlot] = replacement;
    else if (srcSlot >= CRAFT_INGREDIENT_SLOT_BASE && srcSlot < CRAFT_TOOL_SLOT) nextIngredients[srcSlot - CRAFT_INGREDIENT_SLOT_BASE] = replacement;
    else if (srcSlot === CRAFT_TOOL_SLOT) nextTool = replacement;
    else {
      inputLocked.current = false;
      return;
    }

    if (returnsBottle && remainingQty > 0) {
      let bottlePlaced = false;
      const tableLimit = getKitchenTableStackLimit(postGuestState);
      const tableStack = nextTable.findIndex((slot) => !!slot && canStack(slot, emptyBottle) && slot.quantity < tableLimit);
      if (tableStack >= 0) { nextTable[tableStack] = { ...nextTable[tableStack]!, quantity: nextTable[tableStack]!.quantity + 1 }; bottlePlaced = true; }
      if (!bottlePlaced) {
        const tableEmpty = nextTable.findIndex((slot) => !slot);
        if (tableEmpty >= 0) { nextTable[tableEmpty] = emptyBottle; bottlePlaced = true; }
      }
      if (!bottlePlaced) {
        const ingredientStack = nextIngredients.findIndex((slot) => !!slot && canStack(slot, emptyBottle) && slot.quantity < tableLimit);
        if (ingredientStack >= 0) { nextIngredients[ingredientStack] = { ...nextIngredients[ingredientStack]!, quantity: nextIngredients[ingredientStack]!.quantity + 1 }; bottlePlaced = true; }
      }
      if (!bottlePlaced) {
        const ingredientEmpty = nextIngredients.findIndex((slot) => !slot);
        if (ingredientEmpty >= 0) { nextIngredients[ingredientEmpty] = emptyBottle; bottlePlaced = true; }
      }
      if (!bottlePlaced) {
        inputLocked.current = false;
        showPlayerBubble('"I need to make room for the Empty Bottle first."');
        return;
      }
    }

    tableItemsRef.current = nextTable;
    craftIngSlotsRef.current = nextIngredients;
    craftToolRef.current = nextTool;
    setTableItems(nextTable);
    setCraftIngSlots(nextIngredients);
    setCraftTool(nextTool);
    setSelectedSoupSlot(null);
    setTooltipVisible(false);

    await Promise.all([
      AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(nextTable)),
      AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(nextIngredients)),
      AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(nextTool)),
    ]).catch(() => {});

    audioManager.playSoundEffect('eat', { maxDurationMs: 4000 });
    setFlyingItemId(item.id);
    soupX.value = absX;
    soupY.value = absY;
    soupScale.value = 1;
    soupVis.value = 1;
    measureCenterInRoot(playerPortraitRef.current, layouts.current.player, (target) => {
      soupX.value = withTiming(target?.x ?? absX, { duration: CONSUME_MS });
      soupY.value = withTiming(target?.y ?? absY, { duration: CONSUME_MS });
      soupScale.value = withTiming(0.1, { duration: CONSUME_MS });
      soupVis.value = withTiming(0, { duration: CONSUME_MS }, (done) => {
        if (done) runOnJS(onNormalSoupConsumed)();
      });
    });
    // A new gesture can cancel the shared overlay animation. Never let that leave
    // Kitchen input locked until the player changes rooms.
    if (normalConsumeUnlockTimer.current) clearTimeout(normalConsumeUnlockTimer.current);
    normalConsumeUnlockTimer.current = setTimeout(onNormalSoupConsumed, CONSUME_MS + 120);

    const oldSta = staminaCurrentRef.current;
    const newSta = applyStaminaRecovery(item, oldSta, playerStats.maximumStamina, playerStats.effectiveness);
    setStaminaGainDisplay(Math.max(0, newSta - oldSta));
    updateStaminaCurrent(newSta);
    staminaSV.value = withTiming(newSta, { duration: STA_MS });
    AsyncStorage.setItem(SK.STAMINA, String(newSta)).catch(() => {});

    const newLife = applyLifeRecovery(item, lifeCurrent, playerStats.maximumLife, playerStats.effectiveness);
    if (newLife !== lifeCurrent) {
      setLifeCurrent(newLife);
      AsyncStorage.setItem(SK.LIFE, String(newLife)).catch(() => {});
    }

    const grantedEffectId = getGrantedStatusEffectId(item);
    if (grantedEffectId) {
      const nextStats = {
        ...playerStats,
        statusEffects: applyTemporaryEffect(playerStats.statusEffects, grantedEffectId, undefined, getItemBuffPotency(item, playerStats.effectiveness)),
      };
      setPlayerStats(nextStats);
      AsyncStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(nextStats)).catch(() => {});
    }

    const gained = Math.max(0, newSta - oldSta);
    if (gained > 0) {
      plusY.value = 0;
      plusOp.value = 0;
      plusOp.value = withTiming(1, { duration: FLOAT_FADE_IN_MS });
      plusY.value = withTiming(-FLOAT_RISE_PX, { duration: FLOAT_MS });
      setTimeout(() => {
        plusOp.value = withTiming(0, { duration: FLOAT_FADE_OUT_MS });
      }, FLOAT_MS - FLOAT_FADE_OUT_MS);

      animateStaminaCounter(oldSta, newSta);
    } else {
      setStaminaDisplay(newSta);
    }

    if (canUseRecipeSlots(tsRef.current)) setTimeout(updateCraftResultPreview, 50);
  }

  function onNormalSoupConsumed() {
    if (normalConsumeUnlockTimer.current) clearTimeout(normalConsumeUnlockTimer.current);
    normalConsumeUnlockTimer.current = null;
    inputLocked.current = false;
    setSoupDragging(false);
  }

  /** Drop a generic Kitchen item. Source is supplied by the item's own GestureDetector. */
  function handleCookingItemDrop(srcSlot: number, expectedItemId: string, absX: number, absY: number, pointerX: number, pointerY: number) {
    cookingDraggedSlotRef.current = -1;
    cookingDragItemIdRef.current = "";
    setSoupDragging(false);
    setCookingDragActiveSlot(-1);
    setHoveredSlot(null);
    hoveredSlotRef.current = null;
    updateBagDropHover(false);
    updateCrateDropHover(false);
    updateGarbageDropHover(false);
    soupVis.value = withTiming(0, { duration: 100 });

    if (craftingLocked.current) return;
    const cur = tsRef.current;
    if (!isKitchenItemInteractionState(cur)) return;
    if (cur === "COOKING_UNPACK_WAIT" && !isKitchenTableSlot(srcSlot)) return;

    const draggedItem = getCookingItemAtSlot(srcSlot);
    if (!draggedItem || draggedItem.id !== expectedItemId) return;
    const rupertRect = layouts.current.rupert;
    if (!rupertInDining && !dlgActive && (cur === "IDLE" || cur === "COOKING_DONE") && rupertRect &&
        (inRect(absX, absY, rupertRect) || inRect(pointerX, pointerY, rupertRect))) {
      showBubble(getRupertItemHint(draggedItem), "Rupert", "ALLOW_ITEM", null, () => {});
      return;
    }
    const garbageRect = layouts.current.garbage;
    if (garbageRect && inExpandedRect(absX, absY, garbageRect, 8)) {
      if (!isItemDiscardable(draggedItem)) {
        showPlayerBubble(hasItemAttribute(draggedItem, ITEM_ATTRIBUTE.QUEST_ITEM) ? '"I should keep this Quest Item."' : '"I should keep this tool."');
        return;
      }
      setDiscardKitchenTarget({ slot: srcSlot, item: { ...draggedItem } });
      return;
    }

    const cratePanelRect = layouts.current.cratePanel;
    if (!isKitchenCrate(draggedItem.id) && smallCrateOpen && cratePanelRect &&
        (inRect(absX, absY, cratePanelRect) || inRect(pointerX, pointerY, cratePanelRect))) {
      void transferCookingItemToCrate(srcSlot);
      return;
    }
    const playerRect = layouts.current.player;
    if (rupertInDining && draggedItem?.id === "soup_herb" && playerRect && inRect(absX, absY, playerRect)) {
      showPlayerBubble('"I need to cook herb soup for the guest."');
      return;
    }
    if (draggedItem && (isEdible(draggedItem) || isConsumable(draggedItem)) && playerRect && inRect(absX, absY, playerRect)) {
      void consumeKitchenItemOnPlayer(srcSlot, absX, absY);
      return;
    }

    const bagRect = layouts.current.bag;
    if (playerBagRef.current.unlocked && bagRect && inExpandedRect(absX, absY, bagRect)) {
      void returnCookingItemToBag(srcSlot);
      return;
    }

    const lcs = layouts.current.craftSlots;
    const lts = layouts.current.tableSlots;
    let destSlot = -1;

    // Ingredient slots remain valid destinations after the tutorial for normal cooking.
    if (!isKitchenCrate(draggedItem.id) && canUseRecipeSlots(cur)) {
      for (let i = 0; i < 3; i++) {
        if (lcs[i] && inRect(absX, absY, lcs[i]!)) { destSlot = CRAFT_INGREDIENT_SLOT_BASE + i; break; }
      }
    }
    // Tool is available after Rupert introduces it, including after crafting / normal IDLE.
    if (isCraftToolItem(draggedItem) && destSlot < 0 && cur !== "COOKING_UNPACK_WAIT" && lcs[3] && inRect(absX, absY, lcs[3]!)) {
      destSlot = CRAFT_TOOL_SLOT;
    }
    if (destSlot < 0) {
      for (let i = 0; i < lts.length; i++) {
        if (lts[i] && inRect(absX, absY, lts[i]!)) { destSlot = i; break; }
      }
    }

    if (destSlot < 0 || destSlot === srcSlot) return;

    const curTable = tableItemsRef.current;
    const curIng = craftIngSlotsRef.current;
    const curTool = craftToolRef.current;
    const getItem = (slot: number): BagItem | null => {
      if (isKitchenTableSlot(slot)) return curTable[slot];
      if (slot >= CRAFT_INGREDIENT_SLOT_BASE && slot < CRAFT_TOOL_SLOT) return curIng[slot - CRAFT_INGREDIENT_SLOT_BASE];
      if (slot === CRAFT_TOOL_SLOT) return curTool;
      return null;
    };

    const srcItem = getItem(srcSlot);
    if (!srcItem) return;
    const destItem = getItem(destSlot);
    if ((isKitchenCrate(srcItem.id) && !isKitchenTableSlot(destSlot)) || (isKitchenCrate(destItem?.id) && !isKitchenTableSlot(srcSlot) && isKitchenCrate(srcItem.id))) return;
    if (isKitchenCrate(destItem?.id) && !isKitchenCrate(srcItem.id)) {
      void transferCookingItemToCrate(srcSlot, destItem.id);
      return;
    }

    const newTable = curTable.slice();
    const newIng = curIng.slice() as (BagItem | null)[];
    let newTool = curTool;

    const setItemAtSlot = (slot: number, item: BagItem | null) => {
      if (isKitchenTableSlot(slot)) newTable[slot] = item;
      else if (slot >= CRAFT_INGREDIENT_SLOT_BASE && slot < CRAFT_TOOL_SLOT) newIng[slot - CRAFT_INGREDIENT_SLOT_BASE] = item;
      else if (slot === CRAFT_TOOL_SLOT) newTool = item;
    };

    // Any source (including recipe slots) can merge into a compatible table
    // stack. A full target leaves the source intact; overflow stays at source.
    // Drops onto recipe slots retain their existing swap behavior.
    const canMergeOnTable =
      isKitchenTableSlot(destSlot) &&
      destItem !== null &&
      canStack(srcItem, destItem);

    if (canMergeOnTable) {
      const maxStack = getKitchenTableStackLimit(postGuestState);
      const capacity = Math.max(0, maxStack - destItem.quantity);
      if (capacity <= 0) return;

      const movedQty = Math.min(srcItem.quantity, capacity);
      const remainingQty = srcItem.quantity - movedQty;

      setItemAtSlot(destSlot, { ...destItem, quantity: destItem.quantity + movedQty });
      setItemAtSlot(srcSlot, remainingQty > 0 ? { ...srcItem, quantity: remainingQty } : null);
    } else {
      // Non-compatible items keep the established drag-and-drop swap behavior.
      setItemAtSlot(srcSlot, destItem);
      setItemAtSlot(destSlot, srcItem);
    }

    tableItemsRef.current = newTable;
    craftIngSlotsRef.current = newIng;
    craftToolRef.current = newTool;

    setTableItems(newTable);
    setCraftIngSlots(newIng);
    setCraftTool(newTool);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(newIng)).catch(() => {});
    AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(newTool)).catch(() => {});

    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    if (canUseRecipeSlots(cur)) setTimeout(updateCraftResultPreview, 50);
    if (cur === "COOKING_UNPACK_WAIT") checkCookingProgress(newTable);
  }

  /** Called from worklet on oldpot landing. */
  function onOldpotLanded() {
    // Commit the centered slot image before fading the overlay above it. This
    // mirrors the smooth Herb Soup landing and avoids an empty intermediate frame.
    placeOldpotOnTable();
    requestAnimationFrame(() => {
      soupVis.value = withTiming(0, { duration: 120 }, (done) => {
        if (done) runOnJS(setFlyingItemId)("soup_herb");
      });
    });
  }

  function placeOldpotOnTable() {
    const targetSlot   = cookingFlyTargetSlot.current;
    const currentTable = cookingPendingTable.current;
    const newTable = [...currentTable];
    if (targetSlot >= 0 && targetSlot < newTable.length && isKitchenTableSlot(targetSlot)) {
      newTable[targetSlot] = { id: "oldpot", itemType: "oldpot", name: "Old Pot", quantity: 1, attributes: ["tool"] };
    }
    setTableItems(newTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    AsyncStorage.setItem(SK.COOKING_STEP, "2").catch(() => {});
    setTutState("COOKING_CRAFT_READY");
    tsRef.current = "COOKING_CRAFT_READY";
    setTimeout(() => showBubble(
      '"The recipe is very simple: you just have to boil two herbs in a cooking pot. You can use the water directly from the water storage."',
      "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.craft_instruction",
      ["two herbs in a cooking pot"],
    ), 300);
  }

  /** Unpack one ingredient from a harvested produce bag on the table. */
  function unpackOneHarvestBag(bagSlot: number, harvestBag: BagItem) {
    if (!isHarvestBagId(harvestBag.id)) return;
    const bagSpec = HARVEST_BAG_CONTENTS[harvestBag.id];
    const qty = harvestBag.containedQuantity ?? 0;
    if (qty <= 0) { showPlayerBubble('"The bag is empty."'); return; }

    const newTable = tableItemsRef.current.slice();
    const newQty = qty - 1;
    if (newQty <= 0) {
      newTable[bagSlot] = null;
      setSelectedHarvestBag(null);
    } else {
      newTable[bagSlot] = { ...harvestBag, containedQuantity: newQty };
    }

    const tableStackLimit = getKitchenTableStackLimit(postGuestState);
    let placed = false;
    for (let i = 0; i < newTable.length; i++) {
      if (i === bagSlot) continue;
      const t = newTable[i];
      if (t && t.id === bagSpec.itemId && (t.grade ?? "D") === (harvestBag.grade ?? "D") && t.quantity < tableStackLimit) {
        newTable[i] = { ...t, quantity: t.quantity + 1 };
        placed = true;
        break;
      }
    }
    if (!placed) {
      for (let i = 0; i < newTable.length; i++) {
        if (i === bagSlot) continue;
        if (!newTable[i]) {
          newTable[i] = {
            id: bagSpec.itemId,
            grade: harvestBag.grade ?? "D",
            itemType: bagSpec.itemId,
            name: ITEM_CATALOG[bagSpec.itemId]?.name ?? bagSpec.singular,
            quantity: 1,
            attributes: ["ingredient"],
          };
          placed = true;
          break;
        }
      }
    }
    if (!placed) { showPlayerBubble('"No free space available."'); return; }

    tableItemsRef.current = newTable;
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    setTableItems(newTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    checkCookingProgress(newTable);
  }

  /** Return an ingredient slot item back to the table. */
  function returnCraftIngToTable(ingIdx: number) {
    const item = craftIngSlots[ingIdx];
    if (!item) return;
    const newTable = tableItems.slice();
    const freeSlot = newTable.findIndex(s => s === null);
    if (freeSlot < 0) { showPlayerBubble('"No free table space."'); return; }
    newTable[freeSlot] = item;
    const newIng = craftIngSlots.slice() as (BagItem | null)[];
    newIng[ingIdx] = null;
    setCraftIngSlots(newIng);
    setTableItems(newTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(newIng)).catch(() => {});
    setCraftResult(null);
  }

  /** Return the tool slot item back to the table. */
  function returnCraftToolToTable() {
    const item = craftTool;
    if (!item) return;
    const newTable = tableItems.slice();
    const freeSlot = newTable.findIndex(s => s === null);
    if (freeSlot < 0) { showPlayerBubble('"No free table space."'); return; }
    newTable[freeSlot] = item;
    setCraftTool(null);
    setTableItems(newTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(null)).catch(() => {});
    setCraftResult(null);
  }

  /** Recompute the recipe result preview from current craft state. */
  function createCraftResultPreview(
    ingredients: readonly (BagItem | null)[],
    tool: BagItem | null,
  ): BagItem | null {
    const recipe = findCookingRecipe(ingredients, tool);
    if (!recipe) {
      const blockedRecipe = findCookingRecipeBlockedByToolLevel(ingredients, tool);
      // An insufficient pot still reveals that the ingredients form a dish. The
      // result renderer intentionally shows this preview as a question mark because
      // findCookingRecipe continues to reject the currently inserted tool.
      return blockedRecipe ? createCraftedItem(blockedRecipe.outputId, blockedRecipe.outputQuantity) : null;
    }
    const craftCount = getCraftableRecipeCount(ingredients, recipe, tool);
    if (craftCount < 1) return null;
    // Butchering is random; never roll loot merely to display a preview.
    if (!recipe.id.startsWith("butcher_")) {
      return summarizeRecipeOutput(createRecipeOutputs(recipe, craftCount, getKitchenTableStackLimit(postGuestState),
        getEffectiveLuck(playerStats), tool, playerStats.effectiveness, ingredients), recipe.outputId);
    }
    const preview = createCraftedItem(recipe.outputId, recipe.outputQuantity * craftCount);
    return recipe.seasonedStage
      ? { ...preview, name: `Seasoned ${preview.name}`, seasonedStage: recipe.seasonedStage }
      : preview;
  }

  async function transferCookingItemToCrate(srcSlot: number, targetType: CrateType = smallCrateRef.current.crateType ?? "crate1") {
    if (craftingLocked.current) return;
    setCraftingInteractionLocked(true);
    try {
    const targetState = await loadSmallCrateState(targetType);
    const sourceItem = getCookingItemAtSlot(srcSlot);
    if (!sourceItem || isKitchenCrate(sourceItem.id)) return;
    const plan = addItemToSmallCrate(sourceItem, targetState);
    if (plan.transferred <= 0) {
      showPlayerBubble('"This crate is full."');
      return;
    }

    const replacement = plan.remainder > 0 ? { ...sourceItem, quantity: plan.remainder } : null;
    const nextTable = tableItemsRef.current.slice();
    const nextIngredients = craftIngSlotsRef.current.slice() as (BagItem | null)[];
    let nextTool = craftToolRef.current;
    if (isKitchenTableSlot(srcSlot)) nextTable[srcSlot] = replacement;
    else if (srcSlot >= CRAFT_INGREDIENT_SLOT_BASE && srcSlot < CRAFT_TOOL_SLOT) nextIngredients[srcSlot - CRAFT_INGREDIENT_SLOT_BASE] = replacement;
    else if (srcSlot === CRAFT_TOOL_SLOT) nextTool = replacement;
    else return;

    smallCrateRef.current = plan.state;
    tableItemsRef.current = nextTable;
    craftIngSlotsRef.current = nextIngredients;
    craftToolRef.current = nextTool;
    setSmallCrate(plan.state);
    setTableItems(nextTable);
    setCraftIngSlots(nextIngredients);
    setCraftTool(nextTool);
    await Promise.all([
      saveSmallCrateState(plan.state),
      AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(nextTable)),
      AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(nextIngredients)),
      AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(nextTool)),
    ]).catch(() => {});
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    if (plan.remainder > 0) showPlayerBubble('"That is all I can fit."');
    if (canUseRecipeSlots(tsRef.current)) setTimeout(updateCraftResultPreview, 50);
    } finally { setCraftingInteractionLocked(false); }
  }

  async function returnCrateSlotToKitchen(crateSlot: number) {
    if (craftingLocked.current) return;
    setCraftingInteractionLocked(true);
    try {
    const plan = moveCrateSlotToKitchen(crateSlot, smallCrateRef.current, tableItemsRef.current, getKitchenTableStackLimit(postGuestState));
    if (plan.transferred <= 0) {
      showPlayerBubble('"No free space available."');
      return;
    }
    smallCrateRef.current = plan.state;
    tableItemsRef.current = plan.kitchenSlots;
    setSmallCrate(plan.state);
    setTableItems(plan.kitchenSlots);
    await Promise.all([
      saveSmallCrateState(plan.state),
      AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(plan.kitchenSlots)),
    ]).catch(() => {});
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    } finally { setCraftingInteractionLocked(false); }
  }

  async function confirmKitchenDiscard() {
    if (craftingLocked.current) return;
    setCraftingInteractionLocked(true);
    try {
    const target = discardKitchenTarget;
    setDiscardKitchenTarget(null);
    if (!target) return;
    const current = getCookingItemAtSlot(target.slot);
    if (!current || current.id !== target.item.id) return;
    if (!isItemDiscardable(current)) {
      showPlayerBubble(hasItemAttribute(current, ITEM_ATTRIBUTE.QUEST_ITEM) ? '"I should keep this Quest Item."' : '"I should keep this tool."');
      return;
    }
    const discardedCrate = isKitchenCrate(current.id) ? await loadSmallCrateState(current.id) : null;
    const crateSize = discardedCrate ? CRATE_DEFINITIONS[discardedCrate.crateType ?? "crate1"].slots : 6;
    if (discardedCrate && discardedCrate.count > 1 && discardedCrate.slots.slice(-crateSize).some(Boolean)) {
      showPlayerBubble('"Empty the last crate slots before removing a crate."');
      return;
    }

    const nextTable = tableItemsRef.current.slice();
    const nextIngredients = craftIngSlotsRef.current.slice() as (BagItem | null)[];
    let nextTool = craftToolRef.current;
    if (isKitchenTableSlot(target.slot)) nextTable[target.slot] = null;
    else if (target.slot >= CRAFT_INGREDIENT_SLOT_BASE && target.slot < CRAFT_TOOL_SLOT) nextIngredients[target.slot - CRAFT_INGREDIENT_SLOT_BASE] = null;
    else if (target.slot === CRAFT_TOOL_SLOT) nextTool = null;
    else return;

    const tasks: Promise<unknown>[] = [
      AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(nextTable)),
      AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(nextIngredients)),
      AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(nextTool)),
    ];
    if (discardedCrate) {
      const nextCount = Math.max(0, discardedCrate.count - 1);
      const nextCrateState: SmallCrateState = nextCount > 0
        ? { ...discardedCrate, owned: true, count: nextCount, slots: discardedCrate.slots.slice(0, nextCount * crateSize) }
        : { ...DEFAULT_SMALL_CRATE_STATE, crateType: discardedCrate.crateType, slots: Array(crateSize).fill(null) };
      smallCrateRef.current = nextCrateState;
      setSmallCrate(nextCrateState);
      setSmallCrateOpen(false);
      tasks.push(saveSmallCrateState(nextCrateState));
    }
    tableItemsRef.current = nextTable;
    craftIngSlotsRef.current = nextIngredients;
    craftToolRef.current = nextTool;
    setTableItems(nextTable);
    setCraftIngSlots(nextIngredients);
    setCraftTool(nextTool);
    await Promise.all(tasks).catch(() => {});
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });
    if (canUseRecipeSlots(tsRef.current)) setTimeout(updateCraftResultPreview, 50);
    } finally { setCraftingInteractionLocked(false); }
  }

  function updateCraftResultPreview() {
    setCraftResult(createCraftResultPreview(craftIngSlotsRef.current, craftToolRef.current));
  }

  function finishCraft(tutorialCraft: boolean, completedTable: (BagItem | null)[]) {
    craftOutputFlightActiveRef.current = false;
    const committedTable = completedTable.map((item) => item ? { ...item } : null);
    craftFlightTable.current = committedTable;
    tableItemsRef.current = committedTable;
    setTableItems(committedTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(committedTable)).catch(() => {});

    const newlyDiscoveredRecipe = pendingNewRecipeRef.current;
    pendingNewRecipeRef.current = null;
    if (newlyDiscoveredRecipe) showNewRecipePresentation(newlyDiscoveredRecipe);

    if (!tutorialCraft) {
      setTutState("IDLE");
      tsRef.current = "IDLE";
      setCraftResult(createCraftResultPreview(craftIngSlotsRef.current, craftToolRef.current));
      setTimeout(() => { setCraftingInteractionLocked(false); }, 350);
      if (newlyDiscoveredRecipe?.showMortarDiscoveryDialog) {
        setTimeout(() => showDialog(D_RUPERT_MORTAR_RECIPE_DISCOVERY, () => {
          void AsyncStorage.setItem(RUPERT_MORTAR_RECIPE_DIALOG_SEEN_KEY, "true")
            .then(unlockWorkshopOfferAfterRupertDialogue)
            .catch(() => {});
        }), NEW_RECIPE_HOLD_MS + 450);
      }
      return;
    }

    AsyncStorage.setItem(SK.COOKING_STEP, "3").catch(() => {});
    setTutState("COOKING_CRAFT_DONE");
    tsRef.current = "COOKING_CRAFT_DONE";
    setTimeout(() => showDialog(D_CRAFT_SUCCESS, () => {
      setTutState("COOKING_SHARE_EAT");
      tsRef.current = "COOKING_SHARE_EAT";
      setFlyingItemId("soup_herb");
      // Track the first soup for compatibility with the existing tutorial flow.
      // In COOKING_SHARE_EAT every soup stack gets its own GestureDetector below.
      const soup1 = completedTable.findIndex(it => it?.id === "soup_herb");
      if (soup1 >= 0) { setSoupSlot(soup1); soupSlotRef.current = soup1; }
      showBubble(
        '"We made enough for two. Can you please split them into two bowls?"',
        "Rupert", "ALLOW_ITEM", null, () => {}, "bubble.cooking.split_soup_request", ["split them"],
      );
    }), newlyDiscoveredRecipe ? NEW_RECIPE_HOLD_MS + 450 : 400);
    setTimeout(() => { setCraftingInteractionLocked(false); }, 2000);
  }

  // These callbacks run on JS. Worklets only send primitive identifiers back;
  // capturing refs or a completed table in a worklet snapshots an earlier batch.
  function completeCraftOutput(outputIndex: number, tutorialCraft: boolean, batch: number) {
    if (batch !== craftFlightBatchRef.current || !craftOutputFlightActiveRef.current) return;
    if (outputIndex + 1 < craftFlightOutputs.current.length) {
      flyNextCraftOutput(outputIndex + 1, tutorialCraft, batch);
    } else {
      finishCraft(tutorialCraft, craftFlightTable.current);
    }
  }

  function landCraftOutput(outputIndex: number, tutorialCraft: boolean, batch: number) {
    if (batch !== craftFlightBatchRef.current || !craftOutputFlightActiveRef.current) return;
    const output = craftFlightOutputs.current[outputIndex];
    const targetSlot = craftFlightTargetSlots.current[outputIndex];
    if (!output || targetSlot === undefined) return;
    const landedTable = craftFlightTable.current.slice();
    landedTable[targetSlot] = output;
    craftFlightTable.current = landedTable;
    setTableItems(landedTable);
    soupVis.value = withTiming(0, { duration: 120 }, (done) => {
      if (done) runOnJS(completeCraftOutput)(outputIndex, tutorialCraft, batch);
    });
  }

  function flyNextCraftOutput(outputIndex: number, tutorialCraft: boolean, batch: number) {
    if (batch !== craftFlightBatchRef.current || !craftOutputFlightActiveRef.current) return;
    const output = craftFlightOutputs.current[outputIndex];
    const targetSlot = craftFlightTargetSlots.current[outputIndex];
    if (!output || targetSlot === undefined) {
      finishCraft(tutorialCraft, craftFlightTable.current);
      return;
    }

    measureCenterInRoot(craftResultSlotRef.current, null, (from) => {
      measureCenterInRoot(
        tableSlotRefs.current[targetSlot],
        layouts.current.tableSlots[targetSlot],
        (to) => {
          if (batch !== craftFlightBatchRef.current || !craftOutputFlightActiveRef.current) return;
          if (!from || !to) {
            landCraftOutput(outputIndex, tutorialCraft, batch);
            return;
          }

          setFlyingItemId(output.id);
          // The previous crafted batch normally ends with the empty Bucket.
          // Wait for React to render this output's image before revealing the
          // shared flying overlay, otherwise the stale Bucket flashes first.
          requestAnimationFrame(() => {
            if (batch !== craftFlightBatchRef.current || !craftOutputFlightActiveRef.current) return;
            if (to.w > 0) soupFlySize.value = to.w * 0.80;
            soupX.value = from.x;
            soupY.value = from.y;
            soupScale.value = 1;
            soupVis.value = 1;
            soupX.value = withTiming(to.x, { duration: FLY_MS });
            soupY.value = withTiming(to.y, { duration: FLY_MS }, (done) => {
              if (done) runOnJS(landCraftOutput)(outputIndex, tutorialCraft, batch);
            });
          });
        },
      );
    });
  }

  function startCraftOutputFlight(
    outputs: BagItem[],
    targetSlots: number[],
    initialTable: (BagItem | null)[],
    tutorialCraft: boolean,
  ) {
    const batch = ++craftFlightBatchRef.current;
    craftFlightOutputs.current = outputs;
    craftFlightTargetSlots.current = targetSlots;
    craftFlightTable.current = initialTable;
    craftOutputFlightActiveRef.current = true;
    // Commit the complete craft transaction before starting its presentation.
    // Room navigation can unmount the animation at any frame; persisting every
    // output now prevents later byproducts (notably Empty Bucket) from vanishing.
    const completedTable = initialTable.slice();
    outputs.forEach((output, index) => {
      const targetSlot = targetSlots[index];
      if (targetSlot !== undefined) completedTable[targetSlot] = output;
    });
    tableItemsRef.current = completedTable;
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(completedTable)).catch(() => {});
    // The result remains visible until the overlay has been positioned over it.
    requestAnimationFrame(() => {
      if (batch !== craftFlightBatchRef.current || !craftOutputFlightActiveRef.current) return;
      setCraftResult(null);
      flyNextCraftOutput(0, tutorialCraft, batch);
    });
  }

  async function handleUseMagicalPaint(slot: number, source = KITCHEN_TABLE_KEY) {
    if (craftingLocked.current) return;
    setCraftingInteractionLocked(true);
    try {
      const result = await useMagicalPaint(source, slot, "kitchen");
      if (!result) return;
      setPostGuestState(result.state);
      if (result.bag) { updatePlayerBagState(result.bag); setBagOpen(false); }
      else { tableItemsRef.current = result.slots; setTableItems(result.slots); }
      setKitchenDetailItem(null);
      showPlayerBubble("Kitchen Table stack limit increased by 5.");
    } finally { setCraftingInteractionLocked(false); }
  }

  async function handleReadTableRecipe() {
    if (craftingLocked.current) return;
    setCraftingInteractionLocked(true);
    try {
      const slot = tableItemsRef.current.findIndex((item) => item?.id === "recipe");
      if (slot < 0) return;
      const result = await readRecipeItem(KITCHEN_TABLE_KEY, slot);
      if (!result) return;
      setKitchenDetailItem(null);
      if (result.allKnown) { showPlayerBubble("You know all possible recipes"); return; }
      tableItemsRef.current = result.slots;
      setTableItems(result.slots);
      discoveredRecipeIdsRef.current = result.ids;
      setDiscoveredRecipeIds(result.ids);
      showNewRecipePresentation(result.recipe);
    } catch { setKitchenDetailItem(null); showPlayerBubble("I can't read this right now."); }
    finally { setCraftingInteractionLocked(false); }
  }

  async function handleSortSmallCrate() {
    if (craftingLocked.current) return;
    setCraftingInteractionLocked(true);
    try {
    const nextState = { ...smallCrateRef.current, slots: sortInventorySlots(smallCrateRef.current.slots, smallCrateNextSortMode) };
    smallCrateRef.current = nextState;
    setSmallCrate(nextState);
    setSmallCrateNextSortMode((current) => nextInventorySortMode(current));
    await saveSmallCrateState(nextState);
    } finally { setCraftingInteractionLocked(false); }
  }

  async function handleCraft() {
    if (craftingLocked.current) return;
    if (!craftResult) return;
    setCraftingInteractionLocked(true);
    const tutorialCraft = !cookingTutorialCompletedRef.current;

    // Validate again at execution time so a stale preview cannot consume items.
    const currentIngredients = craftIngSlotsRef.current;
    const currentTool = craftToolRef.current;
    const recipe = findCookingRecipe(currentIngredients, currentTool);
    if (!recipe) {
      setCraftingInteractionLocked(false);
      if (findCookingRecipeBlockedByToolLevel(currentIngredients, currentTool)) {
        showPlayerBubble('"I need a better pot for that."');
      } else {
        setCraftResult(null);
        showPlayerBubble('"There is no recipe for that."');
      }
      return;
    }

    const availableCraftCount = getCraftableRecipeCount(craftIngSlotsRef.current, recipe, craftToolRef.current);
    const waterRequired = recipe.waterRequired ?? 0;
    const water = await loadWaterStorage();
    if (waterRequired > 0 && water.amount < waterRequired) {
      setCraftingInteractionLocked(false);
      showPlayerBubble("I need water to cook");
      return;
    }
    const craftCount = Math.min(tutorialCraft ? 1 : availableCraftCount, waterRequired > 0 ? Math.floor(water.amount / waterRequired) : availableCraftCount);
    if (craftCount < 1) {
      setCraftingInteractionLocked(false);
      setCraftResult(null);
      showPlayerBubble('"There is no recipe for that."');
      return;
    }

    const outputs = createRecipeOutputs(recipe, craftCount, getKitchenTableStackLimit(postGuestState), getEffectiveLuck(playerStats), currentTool, playerStats.effectiveness, currentIngredients);
    let recipeDrops = rollRecipeDrops(recipe, craftCount);
    while (recipeDrops > 0) {
      const quantity = Math.min(recipeDrops, getKitchenTableStackLimit(postGuestState));
      outputs.push(createCraftedItem("recipe", quantity));
      recipeDrops -= quantity;
    }
    const newTable = tableItemsRef.current.slice();
    const outputPlan = planKitchenCraftOutputs(
      newTable,
      outputs,
      getKitchenTableStackLimit(postGuestState),
      soupSlotRef.current,
    );
    if (!outputPlan) {
      setCraftingInteractionLocked(false);
      showPlayerBubble('"No free space available."');
      return;
    }

    const newIng = consumeRecipeIngredients(craftIngSlotsRef.current, recipe, craftCount);
    if (!newIng) {
      setCraftingInteractionLocked(false);
      showPlayerBubble('"There is no recipe for that."');
      return;
    }

    if (waterRequired > 0 && !(await consumeStoredWater(waterRequired * craftCount))) {
      setCraftingInteractionLocked(false);
      showPlayerBubble("I need water to cook");
      return;
    }
    if (waterRequired > 0 && (await loadWaterStorage()).amount === 0) {
      setEmptyWaterPulse(value => value + 1);
    }
    triggerHaptic("craft");
    audioManager.playSoundEffect('cookingpot', { maxDurationMs: 6000 });

    // Keep refs synchronous with state so the next interaction sees the new contents.
    const newTool = applyRecipeToolUse(craftToolRef.current, recipe, craftCount);
    craftIngSlotsRef.current = newIng;
    craftToolRef.current = newTool;

    setCraftIngSlots(newIng);
    setCraftTool(newTool);
    AsyncStorage.setItem(SK.CRAFT_INGREDIENTS, JSON.stringify(newIng)).catch(() => {});
    AsyncStorage.setItem(SK.CRAFT_TOOL_SLOT, JSON.stringify(newTool)).catch(() => {});
    if (!recipe.hiddenFromRecipeBook && !discoveredRecipeIdsRef.current.includes(recipe.id)) {
      let showMortarDiscoveryDialog = false;
      if (recipe.toolId === "mortar_and_pestle" && !mortarRecipeDialogSeenRef.current) {
        const wasAlreadySeen = await AsyncStorage.getItem(RUPERT_MORTAR_RECIPE_DIALOG_SEEN_KEY)
          .then((value) => value === "true")
          .catch(() => false);
        if (!wasAlreadySeen) {
          showMortarDiscoveryDialog = true;
          mortarRecipeDialogSeenRef.current = true;
        } else {
          mortarRecipeDialogSeenRef.current = true;
        }
      }
      pendingNewRecipeRef.current = { name: recipe.name, outputId: recipe.outputId, showMortarDiscoveryDialog };
      const reservedIds = [...discoveredRecipeIdsRef.current, recipe.id];
      discoveredRecipeIdsRef.current = reservedIds;
      setDiscoveredRecipeIds(reservedIds);
    }
    if (!recipe.hiddenFromRecipeBook) {
      discoverRecipe(recipe.id).then((ids) => {
        discoveredRecipeIdsRef.current = ids;
        setDiscoveredRecipeIds(ids);
      }).catch(() => {});
    }
    if (recipe.enhancementKind) setScrollActivationKey((current) => current + 1);
    startCraftOutputFlight(outputPlan.flightOutputs, outputPlan.targetSlots, newTable, tutorialCraft);
  }

  function onCookingShareWithRupert() {
    endDragClean();
    cookingShareDoneRef.current = true;
    const curSlot = soupSlotRef.current;
    const newTable = tableItemsRef.current.slice();
    if (curSlot !== null && isKitchenTableSlot(curSlot)) newTable[curSlot] = null;
    tableItemsRef.current = newTable;
    setSoupSlot(null); soupSlotRef.current = null;
    setTableItems(newTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    audioManager.playSoundEffect('eat', { maxDurationMs: 4000 });
    showBubble(
      '"Thank you."',
      "Rupert", "ALLOW_ITEM", 3000,
      () => afterOneCookingAction(newTable),
      "bubble.cooking.share_done",
    );
  }

  function onCookingEatSoup(absX: number, absY: number) {
    if (!canConsumeForStamina("soup_herb", staminaCurrent, playerStats.maximumStamina)) {
      showPlayerBubble('"I\'m not hungry."');
      returnDragToSlot(absX, absY);
      return;
    }
    if (cookingEatDoneRef.current) { endDragClean(); return; }
    cookingEatDoneRef.current = true;
    const curSlot = soupSlotRef.current;
    const newTable = tableItemsRef.current.slice();
    if (curSlot !== null && isKitchenTableSlot(curSlot)) newTable[curSlot] = null;
    tableItemsRef.current = newTable;
    setSoupSlot(null); soupSlotRef.current = null;
    setSoupDragging(false);
    setTableItems(newTable);
    AsyncStorage.setItem(KITCHEN_TABLE_KEY, JSON.stringify(newTable)).catch(() => {});
    // Store for worklet callback
    cookingPendingTable.current = newTable;

    audioManager.playSoundEffect('eat', { maxDurationMs: 4000 });
    measureCenterInRoot(playerPortraitRef.current, layouts.current.player, (target) => {
      soupVis.value = 1; soupScale.value = 1;
      soupX.value = withTiming(target?.x ?? absX, { duration: CONSUME_MS });
      soupY.value = withTiming(target?.y ?? absY, { duration: CONSUME_MS });
      soupScale.value = withTiming(0.1, { duration: CONSUME_MS });
      soupVis.value = withTiming(0, { duration: CONSUME_MS }, (done) => {
        if (done) runOnJS(onCookingEatConsumed)();
      });
    });

    const newSta = applyStaminaRecovery("soup_herb", staminaCurrent, playerStats.maximumStamina);
    setStaminaGainDisplay(Math.max(0, newSta - staminaCurrent));
    updateStaminaCurrent(newSta);
    staminaSV.value = withTiming(newSta, { duration: STA_MS });
    plusY.value = 0; plusOp.value = 0;
    plusOp.value = withTiming(1, { duration: FLOAT_FADE_IN_MS });
    plusY.value = withTiming(-FLOAT_RISE_PX, { duration: FLOAT_MS });
    setTimeout(() => { plusOp.value = withTiming(0, { duration: FLOAT_FADE_OUT_MS }); }, FLOAT_MS - FLOAT_FADE_OUT_MS);
    // counter
    const startSta = staminaCurrent;
    const endSta = newSta;
    animateStaminaCounter(startSta, endSta);
    AsyncStorage.setItem(SK.STAMINA, String(newSta)).catch(() => {});
  }

  function onCookingEatConsumed() {
    afterOneCookingAction(cookingPendingTable.current);
  }

  function afterOneCookingAction(updatedTable: (BagItem | null)[]) {
    const shareDone = cookingShareDoneRef.current;
    const eatDone   = cookingEatDoneRef.current;
    if (shareDone && eatDone) { setTimeout(finishCookingTutorial, 500); return; }
    const remainingSlot = updatedTable.findIndex(it => it?.id === "soup_herb");
    if (remainingSlot < 0) { setTimeout(finishCookingTutorial, 500); return; }
    setSoupSlot(remainingSlot); soupSlotRef.current = remainingSlot;
    if (shareDone && !eatDone) {
      showBubble('"Now eat yours while it’s still warm."', "Rupert", "ALLOW_ITEM", 6000, () => {}, "bubble.cooking.eat_instruction", ["eat yours"]);
    } else {
      showBubble('"Please pass me the other bowl."', "Rupert", "ALLOW_ITEM", 6000, () => {}, "bubble.cooking.share_instruction");
    }
  }

  async function startGuestTutorialIntro() {
    setTutState("COOKING_DONE");
    tsRef.current = "COOKING_DONE";
    await saveGuestTutorialIntroStep("knock").catch(() => {});
    audioManager.playSoundEffect('knock', { maxDurationMs: 4000 });
    setTimeout(() => {
      showBubble(
        '"Oh, who is knocking here so early in the morning?"',
        "Rupert", "BLOCK_ALL", null,
        () => {
          showBubble(
            '"Let’s check out the front door in the Dining Hall."',
            "Rupert", "BLOCK_ALL", null,
            () => {
              saveGuestTutorialIntroStep("dining_prompt").catch(() => {});
              setDiningUnlocked(true);
              setTutState("WAITING_FOR_DINING_LOCATION_CLICK");
            },
            "bubble.guest.dining_prompt",
            ["Dining Hall"],
          );
        },
        "bubble.guest.knock",
      );
    }, 350);
  }

  function finishCookingTutorial() {
    setSoupSlot(null); soupSlotRef.current = null;
    setTutState("COOKING_DONE");
    tsRef.current = "COOKING_DONE";
    cookingTutorialCompletedRef.current = true;
    AsyncStorage.setItem(SK.COOKING_DONE, "true").catch(() => {});
    AsyncStorage.setItem(SK.COOKING_STEP, "4").catch(() => {});
    showBubble(
      '"There. That should give you some strength. You have done well today."',
      "Rupert", "BLOCK_ALL", null,
      () => { void startGuestTutorialIntro(); },
      "bubble.cooking.done",
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Pan + Tap gesture for soup
  // ─────────────────────────────────────────────────────────────────────────

  // Called when gesture is cancelled/failed (success=false in onFinalize)
  // Only for cases where the drag was interrupted mid-flight (no onEnd called)
  function onGestureCancelled() {
    setSoupDragging(false);
    hoveredSlotRef.current = null;
    setHoveredSlot(null);
  }

  // Update highlighted slot under dragging soup (only when slot actually changes → minimal re-renders)
  function updateHoveredSlot(itemX: number, itemY: number) {
    const lts = layouts.current.tableSlots;
    const lcs = layouts.current.craftSlots;
    let next: number | null = null;
    for (let i = 0; i < lts.length; i++) {
      if (lts[i] && inRect(itemX, itemY, lts[i]!)) {
        next = i !== soupSlotRef.current ? i : null; break;
      }
    }
    if (next === null) {
      // Day-1 Herb Soup may use ingredient slots 0-2, but never the Tool slot (index 3).
      for (let i = 0; i < 3; i++) {
        if (lcs[i] && inRect(itemX, itemY, lcs[i]!)) {
          const t = CRAFT_INGREDIENT_SLOT_BASE + i; next = t !== soupSlotRef.current ? t : null; break;
        }
      }
    }
    if (next !== hoveredSlotRef.current) {
      hoveredSlotRef.current = next;
      setHoveredSlot(next);
    }
  }

  const tapGesture = Gesture.Tap()
    .maxDeltaX(8).maxDeltaY(8)
    .onEnd(() => { runOnJS(handleSoupTap)(); });

  const soupLongPress = Gesture.LongPress()
    .minDuration(500)
    .onStart(() => {
      // Show detailed item info for herb soup
      runOnJS(setKitchenDetailItem)({
        id: "soup_herb",
        itemType: "soup_herb",
        name: "Herb Soup",
        quantity: 1,
      });
    });

  const panGesture = Gesture.Pan()
    .minDistance(10)
    .onStart((e) => {
      // Run cancelAnimation on UI thread (worklet) for reliable native behavior
      cancelAnimation(soupX);
      cancelAnimation(soupY);
      cancelAnimation(soupVis);
      cancelAnimation(soupScale);
      // Show flying item immediately at touch point (offset corrected by onDragBegin via runOnJS)
      soupVis.value = 1;
      soupScale.value = 1;
      runOnJS(onDragBegin)(e.absoluteX, e.absoluteY);
    })
    .onUpdate((e) => {
      // Compute item center (touch + pickup offset) for smooth no-jump drag
      const itemX = e.absoluteX + dragOffsetX.value;
      const itemY = e.absoluteY + dragOffsetY.value;
      soupX.value = itemX;
      soupY.value = itemY;
      // Update drop-zone highlight (only when hovered slot changes — minimal re-renders)
      runOnJS(updateHoveredSlot)(itemX, itemY);
    })
    .onEnd((e) => {
      // Pass item center (not raw touch) so drop detection uses visual position
      runOnJS(handleDrop)(
        e.absoluteX + dragOffsetX.value,
        e.absoluteY + dragOffsetY.value,
      );
    })
    .onFinalize((_, success) => {
      // Only clean up if gesture was cancelled (not a normal end via onEnd)
      // success=false: finger was yanked away, parent scroll took over, etc.
      if (!success) {
        soupVis.value = withTiming(0, { duration: 100 });
        runOnJS(onGestureCancelled)();
      }
    });

  const soupGesture = Gesture.Race(panGesture, soupLongPress, tapGesture);

  // ─────────────────────────────────────────────────────────────────────────
  // Render helpers
  // ─────────────────────────────────────────────────────────────────────────
  const tutActive = ts !== "IDLE" && ts !== "LOADING" && ts !== "TUTORIAL_DONE";
  const tutInteractable = ts === "SOUP_ON_TABLE" || ts === "TOOLTIP_VISIBLE" || ts === "SOUP_AVAILABLE" || ts === "COOKING_CRAFT_READY" || ts === "COOKING_SHARE_EAT";
  const showDlgOverlay = dlgActive || ts === "QUESTION_CHOICE" || ts === "NAME_INPUT";

  // Current dialog line
  const curLine = dlgActive ? dlgLines[dlgIdx] : null;
  const speakerName = curLine
    ? (rupertNamed && curLine.speaker === "Old Innkeeper" ? "Rupert" : curLine.speaker)
    : null;
  const kitchenDialogPlayerSpeaking = curLine?.portrait === "player";
  const kitchenDialogCharacter = kitchenDialogPlayerSpeaking
    ? getPlayerDialogCharacter(playerAvatarId, getDialogExpressionForStamina(staminaCurrent), avatarSrc(playerAvatarId, staminaCurrent, playerStats.level), playerStats.level)
    : DIALOG_CHARACTER_ASSETS.rupert[rupertPortrait];
  const kitchenDialogSpeaker = ts === "NAME_INPUT" ? "Rupert" : speakerName;

  function renderSoupInSlot(slotIdx: number) {
    // Post-craft soup stacks are rendered from tableItems so every bowl can own
    // its own gesture. Keep the original renderer exclusively for the Day-1 flow.
    if (ts === "COOKING_SHARE_EAT") return null;

    // Check only if this slot owns the soup — NOT !soupDragging.
    // The GestureDetector must stay mounted throughout the entire drag lifecycle.
    // If we unmount it when soupDragging=true, RNGH loses the gesture mid-drag
    // and onUpdate/onEnd never fire → soup freezes.
    const soupHere = soupSlot === slotIdx;
    if (!soupHere) return null;

    if (tutInteractable && !soupDemoActive) {
      return (
        <GestureDetector gesture={soupGesture}>
          <View style={styles.soupSlotTouch}>
            {/* Image hidden while dragging or during demo — flying overlay takes over visually.
                The GestureDetector wrapper stays mounted so onUpdate/onEnd complete. */}
            {!soupDragging && !soupDemoActive && (
              <Image source={IMG.soup_herb} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
            )}
          </View>
        </GestureDetector>
      );
    }
    return (
      <View style={styles.soupSlotTouch} pointerEvents="none">
        {!soupDragging && !soupDemoActive && (
          <Image source={IMG.soup_herb} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
        )}
      </View>
    );
  }

  /** Render a normal Kitchen table item with consistent interactions. */
  function renderTableItemInSlot(slotIdx: number) {
    const item = tableItems[slotIdx];
    if (!item) return null;
    const imgSrc = ITEM_IMAGES[item.id] ?? null;

    const isSelectedHarvestBag = isHarvestBagId(item.id) &&
      selectedHarvestBag?.slot === slotIdx && selectedHarvestBag.itemId === item.id;
    const isSelectedSplitStack = selectedSplitStack?.slot === slotIdx && selectedSplitStack.itemId === item.id;
    const isSelectedSoup      = selectedSoupSlot === slotIdx && item.id === "soup_herb";
    const showHarvestBagTapHint = isKitchenItemInteractionState(ts) && isSelectedHarvestBag;

    // Herb Soup keeps its dedicated share/eat tutorial behavior after crafting.
    if (ts === "COOKING_SHARE_EAT" && item.id === "soup_herb") {
      const isBeingDragged =
        soupDragging && cookingDragActiveSlot < 0 && soupSlot === slotIdx;
      const gesture = createCookingSoupGesture(slotIdx, item.quantity);
      return (
        <GestureDetector gesture={gesture}>
          <View
            style={[
              styles.soupSlotTouch,
              isSelectedSoup && { borderWidth: 2, borderColor: "#7EC87E", borderRadius: 6 },
            ]}
          >
            {!isBeingDragged && imgSrc && (
              <Image source={imgSrc} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
            )}
            {!isBeingDragged && <><ItemGradeBadge item={item} /><SeasonedItemBadge visible={item.seasonedStage !== undefined || !!item.weaponEnhanced || !!item.armorEnhanced} /></>}
            {!isBeingDragged && <ItemDurabilityBadge item={item} />}
            {!isBeingDragged && item.quantity > 1 && (
              <Text style={styles.tableItemQty}>{item.quantity}</Text>
            )}
            {!isBeingDragged && isSelectedSoup && item.quantity > 1 && (
              <View style={{ position: "absolute", bottom: 2, right: 2, backgroundColor: "#7EC87E", borderRadius: 8, paddingHorizontal: 4, paddingVertical: 1 }}>
                <Text style={{ color: "#2C1810", fontSize: 8, fontWeight: "700" }}>SPLIT</Text>
              </View>
            )}
          </View>
        </GestureDetector>
      );
    }

    if (isKitchenItemInteractionState(ts)) {
      const isBeingDragged = soupDragging && cookingDragActiveSlot === slotIdx;
      const gesture = createCookingItemGesture(slotIdx, item.id);
      return (
        <GestureDetector gesture={gesture}>
          <View
            style={[
              styles.soupSlotTouch,
              isSelectedHarvestBag && { borderWidth: 2, borderColor: "#E8B84B", borderRadius: 6 },
              isSelectedSplitStack && { borderWidth: 2, borderColor: "#7EC87E", borderRadius: 6 },
              isSelectedSoup    && { borderWidth: 2, borderColor: "#7EC87E", borderRadius: 6 },
            ]}
          >
            {!isBeingDragged && imgSrc && (
              <Image source={imgSrc} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
            )}
            {!isBeingDragged && <><ItemGradeBadge item={item} /><SeasonedItemBadge visible={item.seasonedStage !== undefined || !!item.weaponEnhanced || !!item.armorEnhanced} /></>}
            {!isBeingDragged && <ItemDurabilityBadge item={item} />}
            {!isBeingDragged && item.quantity > 1 && (
              <Text style={styles.tableItemQty}>{item.quantity}</Text>
            )}
            {!isBeingDragged && showHarvestBagTapHint && (
              <View style={{ position: "absolute", bottom: 2, right: 2, backgroundColor: "#E8B84B", borderRadius: 8, paddingHorizontal: 4, paddingVertical: 1 }}>
                <Text style={{ color: "#2C1810", fontSize: 8, fontWeight: "700" }}>{item.quantity > 1 ? "SPLIT" : "TAP"}</Text>
              </View>
            )}
            {!isBeingDragged && isKitchenSplittableStack(item) && isSelectedSplitStack && item.quantity > 1 && (
              <View style={{ position: "absolute", bottom: 2, right: 2, backgroundColor: "#7EC87E", borderRadius: 8, paddingHorizontal: 4, paddingVertical: 1 }}>
                <Text style={{ color: "#2C1810", fontSize: 8, fontWeight: "700" }}>SPLIT</Text>
              </View>
            )}
            {!isBeingDragged && item.id === "soup_herb" && isSelectedSoup && item.quantity > 1 && (
              <View style={{ position: "absolute", bottom: 2, right: 2, backgroundColor: "#7EC87E", borderRadius: 8, paddingHorizontal: 4, paddingVertical: 1 }}>
                <Text style={{ color: "#2C1810", fontSize: 8, fontWeight: "700" }}>SPLIT</Text>
              </View>
            )}
          </View>
        </GestureDetector>
      );
    }

    // Other story states stay non-draggable, but inspection never disappears.
    return (
      <Pressable
        style={styles.soupSlotTouch}
        onPress={() => {
          const catalogEntry = ITEM_CATALOG[item.id];
          if (catalogEntry) showCookingTooltip(catalogEntry.name, catalogEntry.description);
        }}
        onLongPress={() => setKitchenDetailItem(item)}
        delayLongPress={500}
      >
        {imgSrc && (
          <Image source={imgSrc} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
        )}
        <><ItemGradeBadge item={item} /><SeasonedItemBadge visible={item.seasonedStage !== undefined || !!item.weaponEnhanced || !!item.armorEnhanced} /></>
        <ItemDurabilityBadge item={item} />
        {item.quantity > 1 && <Text style={styles.tableItemQty}>{item.quantity}</Text>}
      </Pressable>
    );
  }
  const guestAreaComplete = isGuestAreaComplete(postGuestState);
  const aleServiceAvailable = isAleServiceAvailable(postGuestState, guestCalendarDaySerial);
  const guestAreaCleanCost = calcEffectiveStaminaCost(
    GUEST_AREA_CLEAN_STAMINA_COST,
    getEffectiveEndurance(playerStats),
    getActiveStaminaBuffReduction(playerStats),
  );
  const canCleanGuestArea = !guestAreaComplete && staminaCurrent >= guestAreaCleanCost;
  const outsideCleanComplete = isOutsideTavernCleanComplete(postGuestState);
  const outsideCleanCost = calcEffectiveStaminaCost(OUTSIDE_CLEAN_STAMINA_COST, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
  const canCleanOutside = !outsideCleanComplete && staminaCurrent >= outsideCleanCost;
  const tableAndChairsAvailable = postGuestState.tableAndChairsCompletedDaySerial !== null || (
    guestAreaComplete &&
    postGuestState.guestAreaCompletedDaySerial !== null &&
    guestCalendarDaySerial > postGuestState.guestAreaCompletedDaySerial
  );
  const countBagItem = (itemId: string) => {
    const normalizedId = normalizeItemId(itemId);
    return playerBag.slots.reduce((total, item) => (
      item && normalizeItemId(item.id) === normalizedId ? total + item.quantity : total
    ), 0);
  };
  const hasQuestItems = (requirements: readonly { id: string }[]) => requirements.every((required) => {
    const requiredId = normalizeItemId(required.id);
    return countBagItem(requiredId) > 0;
  });

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      enabled={nameInputOpen}
    >
      <View
        ref={rootRef}
        style={styles.root}
        onTouchStart={(event) => {
          touchStartRef.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
        }}
        onTouchEnd={(event) => {
          if (!smallCrateOpen || !touchStartRef.current) return;
          const x = event.nativeEvent.pageX;
          const y = event.nativeEvent.pageY;
          const distance = Math.hypot(x - touchStartRef.current.x, y - touchStartRef.current.y);
          touchStartRef.current = null;
          if (distance > 8) return;
          const panel = layouts.current.cratePanel;
          if (panel && inRect(x, y, panel)) return;
          const tappedCrate = tableItemsRef.current.some((item, index) => {
            const rect = layouts.current.tableSlots[index];
            return isKitchenCrate(item?.id) && rect && inRect(x, y, rect);
          });
          if (tappedCrate) return;
          setSmallCrateOpen(false);
          updateCrateDropHover(false);
        }}
      >
      {/* ── Hidden portrait preload – forces RN/browser to decode all portrait images
           immediately on mount. Combined with AssetManager preload in game-loading.tsx
           this guarantees zero-delay portrait display. ── */}
      {/* ── Hidden portrait preload – forces RN/browser to decode all portrait images
          and the main item image so that they are in the GPU cache before being
          actually displayed (circle, dialog, detail-modal). */}
      <View style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
        <Image source={IMG.rupert}      style={{ width: 1, height: 1 }} />
        <Image source={IMG.rupertsad}   style={{ width: 1, height: 1 }} />
        <Image source={IMG.rupertlaugh} style={{ width: 1, height: 1 }} />
        <Image source={IMG.avNormal}    style={{ width: 1, height: 1 }} />
        <Image source={IMG.avLaugh}     style={{ width: 1, height: 1 }} />
        <Image source={IMG.avSad}       style={{ width: 1, height: 1 }} />
        <Image source={IMG.avTired}     style={{ width: 1, height: 1 }} />
        <Image source={IMG.avSick}      style={{ width: 1, height: 1 }} />
        <Image source={IMG.soup_herb}    style={{ width: 1, height: 1 }} />
        <Image source={IMG.oldpot}      style={{ width: 1, height: 1 }} />
      </View>

      {/* ── Background (responsive, no cover zoom) ── */}
      <SceneBackground source={IMG.kitchen} topOffset={headerH} />
      <View style={[StyleSheet.absoluteFill, { top: headerH }, styles.bgOverlay]} />

      {/* ── Header */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
        <View style={styles.headerTopRow}>
          <View style={styles.leftHeader}>
            {/* Stamina bar */}
            <View style={styles.statBarOuter}>
              <Ionicons name="flash" size={15} color="#C4943A" />
              <View style={styles.statBarTrackWrap}>
                <View
                  style={styles.statBarTrack}
                  onLayout={(e) => {
                    const w = e.nativeEvent.layout.width;
                    barWidthSV.value = w;
                  }}
                >
                  <Animated.View style={[styles.statBarFill, styles.staminaFill, staminaFillStyle]}>
                    <View style={styles.staminaReflex} />
                  </Animated.View>
                </View>
                {/* Always starts just below the right end of the Stamina bar. */}
                <Animated.View style={[styles.plusFloat, plusFloatStyle]} pointerEvents="none">
                  <Text style={styles.plusFloatText}>+{staminaGainDisplay}</Text>
                </Animated.View>
              </View>
              <Text style={styles.statBarText}>{staminaDisplay}/{playerStats.maximumStamina}</Text>
            </View>
            {/* Life bar */}
            <View style={styles.statBarOuter}>
              <Ionicons name="heart" size={13} color="#CC2200" />
              <View style={styles.statBarTrack}>
                <View style={[styles.statBarFill, styles.lifeFill, { width: `${Math.max(0, Math.min(1, lifeCurrent / Math.max(1, playerStats.maximumLife))) * 100}%` }]} />
              </View>
              <Text style={styles.statBarText}>{lifeCurrent}/{playerStats.maximumLife}</Text>
            </View>
          </View>
          <View ref={questBookTargetRef} collapsable={false}>
            <QuestBookButton gardenTargetRef={questGardenTargetRef} bagTargetRef={bagIconRef} onBagUpdated={updatePlayerBagState} />
          </View>
          <View style={styles.rightHeaderColumn}>
            <View style={styles.rightHeader}>
              <CalendarButton style={styles.dayBadge} textStyle={styles.dayText} label={DAYS[dayIdx]} />
              <TouchableOpacity
                style={styles.menuRoundBtn}
                onPress={() => setShowMenu(true)}
                activeOpacity={0.8}
                disabled={tutActive && !(ts === "COOKING_UNPACK_WAIT" || ts === "COOKING_CRAFT_READY" || ts === "COOKING_SHARE_EAT" || ts === "COOKING_DONE" || ts === "CRAFTING_TUTORIAL_READY" || ts === "WAITING_FOR_GARDEN_LOCATION_CLICK" || ts === "TUESDAY_KITCHEN_GARDEN_PROMPT" || ts === "POST_GARDEN_DIALOG" || ts === "WAITING_FOR_DINING_LOCATION_CLICK")}
              >
                <Ionicons name="menu" size={22} color="#F5E6C8" />
              </TouchableOpacity>
            </View>
            <CurrencyHud inline compact />
          </View>
        </View>
        <WaterLocationHeading name="Kitchen" emptyPulse={emptyWaterPulse} />
      </View>

      {/* ── Scrollable content */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={{ paddingBottom: 74 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        bounces={false}
        scrollEnabled={!tutActive}
      >
        {/* Portrait row */}
        <View style={styles.portraitRow}>
          <TouchableOpacity ref={playerPortraitRef} style={styles.circleWrap} onPress={() => setStatusOpen(true)} activeOpacity={0.8}>
            <Image
              key={`${playerAvatarId}-${getDialogExpressionForStamina(portraitStamina)}`}
              source={avatarSrc(playerAvatarId, portraitStamina, playerStats.level)}
              style={[styles.circleImg, styles.playerPortraitImage]}
              resizeMode="cover"
              resizeMethod="resize"
            />
          </TouchableOpacity>
          <TouchableOpacity
            ref={rupertPortraitRef as any}
            style={[styles.circleWrap, rupertInDining && styles.rupertAway]}
            disabled={rupertInDining || !postGuestState.upgradeIntroSeen || dlgActive}
            onPress={handleRupertUpgradeTap}
            activeOpacity={postGuestState.upgradeIntroSeen ? 0.78 : 1}
          >
            {!rupertInDining && (
              <Image source={rupertSrc(rupertPortrait)} style={[styles.circleImg, styles.npcPortraitImage]} resizeMode="cover" resizeMethod="resize" />
            )}
            {!rupertInDining && isGuestRoomIncomeFull(guestRoomState) && <View style={styles.rupertAlertBadge}><Text style={styles.rupertAlertText}>!</Text></View>}
          </TouchableOpacity>
          <View ref={bagIconRef} collapsable={false} style={styles.bagDropTarget}>
            <BagIconButton bag={playerBag}
              unlocked={playerBag.unlocked}
              bagId={playerBag.bagId}
              onPress={() => {
                if (craftingLocked.current) return;
                setBagOpen(true);
                if (ts === "COOKING_UNPACK_WAIT" && !bagOpenedOnceDuringCooking.current) {
                  bagOpenedOnceDuringCooking.current = true;
                  setBagPulseActive(false);
                }
              }}
              pulsing={bagPulseActive}
              style={styles.circleWrap}
            />
            {bagDropHovered && <View pointerEvents="none" style={styles.bagDropHighlight} />}
          </View>
        </View>

        {/* Craft grid + Table grid. During COOKING_CRAFT_READY each occupied input slot
             owns its own Pan gesture, matching the reliable Day-1 soup architecture. */}
        {(() => {
          const previewRecipe = findCookingRecipe(craftIngSlots, craftTool);
          const previewDiscovered = !!previewRecipe && (previewRecipe.hiddenFromRecipeBook || discoveredRecipeIds.includes(previewRecipe.id));
          const craftGrid = (
            <View style={styles.gridContainer}>
              <View style={styles.gridRow}>
                {/* Ingredient slots 0-2 */}
                {[0, 1, 2].map((i) => {
                  const craftItem = craftIngSlots[i];
                  const craftImgSrc = craftItem ? (ITEM_IMAGES[craftItem.id] ?? null) : null;
                  const craftBeingDragged = soupDragging && cookingDragActiveSlot === (CRAFT_INGREDIENT_SLOT_BASE + i);
                  return (
                    <View
                      key={i}
                      ref={(r) => { craftSlotRefs.current[i] = r; }}
                      style={[
                        styles.craftSlot,
                        hoveredSlot === (CRAFT_INGREDIENT_SLOT_BASE + i) && soupDragging && styles.slotHovered,
                      ]}
                    >
                      {craftItem ? (
                        isKitchenItemInteractionState(ts) ? (
                          <GestureDetector gesture={createCookingItemGesture(CRAFT_INGREDIENT_SLOT_BASE + i, craftItem.id)}>
                            <View style={styles.soupSlotTouch}>
                              {!craftBeingDragged && craftImgSrc && (
                                <Image source={craftImgSrc} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
                              )}
                              {!craftBeingDragged && <><ItemGradeBadge item={craftItem} /><SeasonedItemBadge visible={craftItem.seasonedStage !== undefined || !!craftItem.weaponEnhanced || !!craftItem.armorEnhanced} /></>}
                              {!craftBeingDragged && <ItemDurabilityBadge item={craftItem} />}
                              {!craftBeingDragged && craftItem.quantity > 1 && (
                                <Text style={styles.tableItemQty}>{craftItem.quantity}</Text>
                              )}
                            </View>
                          </GestureDetector>
                        ) : (
                          <Pressable style={styles.soupSlotTouch} onPress={() => returnCraftIngToTable(i)}>
                            <View style={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}>
                              {craftImgSrc && <Image source={craftImgSrc} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />}
                              <><ItemGradeBadge item={craftItem} /><SeasonedItemBadge visible={craftItem.seasonedStage !== undefined || !!craftItem.weaponEnhanced || !!craftItem.armorEnhanced} /></>
                              <ItemDurabilityBadge item={craftItem} />
                              {craftItem.quantity > 1 && <Text style={styles.tableItemQty}>{craftItem.quantity}</Text>}
                            </View>
                          </Pressable>
                        )
                      ) : (
                        renderSoupInSlot(CRAFT_INGREDIENT_SLOT_BASE + i)
                      )}
                    </View>
                  );
                })}
                {/* Tool slot */}
                <View
                  ref={(r) => { craftSlotRefs.current[3] = r; }}
                  style={[styles.craftSlot, styles.craftSlotTool, hoveredSlot === CRAFT_TOOL_SLOT && soupDragging && styles.toolSlotHovered]}
                >
                  {!craftTool && <Image source={require("../assets/images/tool_hand.png")} style={styles.baseHandTool} resizeMode="contain" resizeMethod="resize" />}
                  {craftTool && isKitchenItemInteractionState(ts) ? (
                    <GestureDetector gesture={createCookingItemGesture(CRAFT_TOOL_SLOT, craftTool.id)}>
                      <View style={styles.soupSlotTouch}>
                        {!(soupDragging && cookingDragActiveSlot === CRAFT_TOOL_SLOT) && ITEM_IMAGES[craftTool.id] && (
                          <Image source={ITEM_IMAGES[craftTool.id]} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
                        )}
                        {!(soupDragging && cookingDragActiveSlot === CRAFT_TOOL_SLOT) && <ItemDurabilityBadge item={craftTool} />}
                        {!(soupDragging && cookingDragActiveSlot === CRAFT_TOOL_SLOT) && craftTool.quantity > 1 && (
                          <Text style={styles.tableItemQty}>{craftTool.quantity}</Text>
                        )}
                      </View>
                    </GestureDetector>
                  ) : craftTool ? (
                    <Pressable style={styles.soupSlotTouch} onPress={returnCraftToolToTable}>
                      {ITEM_IMAGES[craftTool.id] && (
                        <Image source={ITEM_IMAGES[craftTool.id]} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
                      )}
                      <ItemDurabilityBadge item={craftTool} />
                    </Pressable>
                  ) : null}
                </View>
                {/* Result / Recipe slot — output only, never a drag target */}
                <View ref={craftResultSlotRef} collapsable={false} style={styles.craftResultSlotFrame} onLayout={(event) => {
                  const { width, height } = event.nativeEvent.layout;
                  const measured = Math.min(width, height);
                  if (measured > 0 && measured !== recipeSlotSize) setRecipeSlotSize(measured);
                }}>
                  <TouchableOpacity
                    style={[
                      styles.craftSlot,
                      styles.craftResultSlotFill,
                      styles.craftSlotRecipe,
                      craftResult
                        ? { borderColor: "#5A9F5A", borderWidth: 1.5 }
                        : styles.craftSlotRecipeBookPlaceholder,
                    ]}
                    activeOpacity={0.7}
                    onPress={() => {
                      if (!craftResult && !tutActive) {
                        void openRecipes();
                      }
                    }}
                    disabled={!!craftResult}
                  >
                    {craftResult ? (
                      <View style={styles.craftResultContent}>
                        {!previewDiscovered ? (
                          <Ionicons name="help" size={30} color="#E7C77A" />
                        ) : ITEM_IMAGES[craftResult.id] ? (
                          <>
                            <Image source={ITEM_IMAGES[craftResult.id]} style={styles.soupInSlotImg} resizeMode="contain" resizeMethod="resize" />
                            <><ItemGradeBadge item={craftResult} /><SeasonedItemBadge visible={craftResult.seasonedStage !== undefined || !!craftResult.weaponEnhanced || !!craftResult.armorEnhanced} /></>
                          </>
                        ) : null}
                        {previewDiscovered && craftResult.quantity > 1 && <Text style={styles.tableItemQty}>{craftResult.quantity}</Text>}
                      </View>
                    ) : (
                      <Image source={ITEM_IMAGES.recipe_book} style={[styles.recipeBookSlotImage, { width: recipeSlotSize * 0.78 + 23, height: recipeSlotSize * 0.78 + 23 }]} resizeMode="contain" resizeMethod="resize" />
                    )}
                  </TouchableOpacity>
                </View>
                {/* CRAFT button */}
                <TouchableOpacity
                  style={[styles.craftSlot, styles.craftSlotCraft, !craftResult && { opacity: 0.45 }]}
                  activeOpacity={0.7}
                  onPress={handleCraft}
                  disabled={!craftResult}
                >
                  <Text style={styles.craftBoldText}>CRAFT</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
          const tableGrid = (
            <View style={[styles.gridContainer, styles.tableContainer]}>
              {Array.from({ length: getKitchenTableRowCount(postGuestState) }, (_, row) => row).map((row) => (
                <View key={row} style={styles.gridRow}>
                  {[0, 1, 2, 3, 4, 5].map((col) => {
                    const idx = row * 6 + col;
                    return (
                      <View
                        key={col}
                        ref={(r) => { tableSlotRefs.current[idx] = r; }}
                        style={[
                          styles.tableSlot,
                          hoveredSlot === idx && soupDragging && styles.slotHovered,
                        ]}
                      >
                        {renderSoupInSlot(idx) ?? renderTableItemInSlot(idx)}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          );
          return <View>{craftGrid}{tableGrid}</View>;
        })()}
      </ScrollView>

      {smallCrateOpen && smallCrate.owned && (
        <View
          ref={smallCratePanelRef}
          collapsable={false}
          onLayout={() => requestAnimationFrame(() => smallCratePanelRef.current?.measureInWindow((x, y, w, h) => {
            layouts.current.cratePanel = { x, y, w, h };
          }))}
          style={[styles.smallCratePanel, { top: headerH + 8 }, crateDropHovered && styles.storageDropHovered]}
        >
          <View style={styles.smallCrateHeader}>
            <View style={styles.smallCrateTitleRow}>
              <Image source={ITEM_IMAGES[smallCrate.crateType ?? "crate1"]} style={styles.smallCrateTitleImage} resizeMode="contain" />
              <Text style={styles.smallCrateTitle}>{smallCrate.count > 1 ? `${smallCrate.count} × ` : ""}<Text>{CRATE_DEFINITIONS[smallCrate.crateType ?? "crate1"].name}</Text></Text>
            </View>
            <View style={styles.smallCrateHeaderActions}>
              <InventorySortButton mode={smallCrateNextSortMode} onPress={() => { void handleSortSmallCrate(); }} disabled={!smallCrate.slots.some(Boolean)} />
              <TouchableOpacity onPress={() => setSmallCrateOpen(false)} style={styles.smallCrateClose} hitSlop={10}>
                <Ionicons name="close" size={20} color="#F5E6C8" />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={styles.smallCrateGrid}>
            {smallCrate.slots.map((item, index) => (
              <TouchableOpacity
                key={index}
                style={styles.smallCrateSlot}
                disabled={!item}
                onPress={() => { void returnCrateSlotToKitchen(index); }}
                activeOpacity={0.75}
              >
                {item && ITEM_IMAGES[item.id] ? (
                  <>
                    <Image source={ITEM_IMAGES[item.id]} style={styles.smallCrateItemImage} resizeMode="contain" />
                    <><ItemGradeBadge item={item} /><SeasonedItemBadge visible={item.seasonedStage !== undefined || !!item.weaponEnhanced || !!item.armorEnhanced} /></>
                  </>
                ) : null}
                <ItemDurabilityBadge item={item} />
                {item && !ITEM_IMAGES[item.id] && <Text style={styles.smallCrateFallback} numberOfLines={2}>{item.name}</Text>}
                {item && item.quantity > 1 && <Text style={styles.smallCrateQuantity}>{item.quantity}</Text>}
              </TouchableOpacity>
            ))}
          </ScrollView>
          <Text style={styles.smallCrateHint}><Text>Slots</Text>: {smallCrate.slots.length} · <Text>Maximum stack size</Text>: {CRATE_DEFINITIONS[smallCrate.crateType ?? "crate1"].stack}</Text>
          <Text style={styles.smallCrateHint}>Drag items here to store them · Tap an item to return it</Text>
        </View>
      )}

      <View
        ref={garbageBinRef}
        collapsable={false}
        onLayout={() => requestAnimationFrame(() => garbageBinRef.current?.measureInWindow((x, y, w, h) => {
          layouts.current.garbage = { x, y, w, h };
        }))}
        style={[styles.garbageBinSlot, { bottom: locationBarH + 10 }, garbageDropHovered && styles.storageDropHovered]}
      >
        <Image source={IMG.garbage_bin} style={styles.garbageBinImage} resizeMode="contain" />
      </View>

      {/* ── Location bar */}
      <View
        style={[styles.locationBar, { paddingBottom: insets.bottom + 4 }]}
        onLayout={(e) => setLocationBarH(e.nativeEvent.layout.height)}
      >
        {LOCS.map((loc) => {
          const isGardenPrompt = ts === "WAITING_FOR_GARDEN_LOCATION_CLICK" || ts === "TUESDAY_KITCHEN_GARDEN_PROMPT";
          const isDiningPrompt = ts === "WAITING_FOR_DINING_LOCATION_CLICK";
          const isCurrent = loc.id === "kitchen";
          const isGardenBtn = loc.id === "garden";
          const isDormBtn = loc.id === "dormitory";
          const isDiningBtn = loc.id === "dining";
          const isMailBtn = loc.id === "mail";
          const enabledInGardenPrompt = isGardenPrompt && isGardenBtn;
          const enabledInDiningPrompt = isDiningPrompt && isDiningBtn;
          const titheTravelLocked = tithePhase === "kitchen_dialog" || tithePhase === "awaiting_dining";
          const enabledForTithe = tithePhase === "awaiting_dining" && isDiningBtn;

          const ordinarilyActive =
            loc.active ||
            enabledInGardenPrompt ||
            enabledInDiningPrompt ||
            enabledForTithe ||
            (coreTravelUnlocked && (isGardenBtn || isDormBtn || isDiningBtn || isMailBtn)) ||
            (isGardenBtn && gardenActive) ||
            (isDormBtn && dormitoryUnlocked) ||
            (isDiningBtn && diningUnlocked);
          const availableThroughExploreUnlock = loc.id === "explore" && exploreUnlocked;
          const isEffectivelyActive = titheTravelLocked ? enabledForTithe : (ordinarilyActive || availableThroughExploreUnlock);

          // Resolve location image (mail has no custom PNG → fallback icon)
          const locImgKey = `loc_${loc.id}` as keyof typeof IMG;
          const locImg = IMG[locImgKey] ?? null;

          const renderLocContent = (active: boolean) =>
            locImg ? (
              <Image
                source={locImg}
                style={[styles.locBtnImg, !active && styles.locBtnImgLocked]}
                resizeMode="contain" resizeMethod="resize"
               
              />
            ) : (
              <Ionicons name="help-outline" size={22} color={active ? "#F5E6C8" : "#3A3535"} />
            );

          if (enabledInGardenPrompt) {
  return (
    <TouchableOpacity
      key={loc.id}
      ref={questGardenTargetRef}
      style={[styles.locBtn, styles.locBtnActive, styles.locBtnGardenHighlight]}
      onPress={handleGardenTap}
      activeOpacity={0.8}
    >
      <Animated.View style={gardenPulseStyle}>{renderLocContent(true)}</Animated.View>
      {harvestReady && <LocationStatusBadge kind="harvest" />}
    </TouchableOpacity>
  );
}

if (enabledInDiningPrompt || enabledForTithe) {
  return (
    <TouchableOpacity
      key={loc.id}
      style={[styles.locBtn, styles.locBtnActive]}
      onPress={() => { void handleDiningTap(); }}
      activeOpacity={0.8}
    >
      <Animated.View style={diningPulseStyle}>{renderLocContent(true)}</Animated.View>
      <DiningGuestCountBadge count={guestCount} />
    </TouchableOpacity>
  );
}

          // In Tuesday kitchen state, dormitory tap shows thought bubble
          if (ts === "TUESDAY_KITCHEN_GARDEN_PROMPT" && isDormBtn) {
            return (
              <TouchableOpacity
                key={loc.id}
                style={[styles.locBtn, styles.locBtnLocked]}
                onPress={() => showPlayerBubble('"I need to go to the garden."')}
                activeOpacity={0.8}
              >
                {renderLocContent(false)}
              </TouchableOpacity>
            );
          }

          let locOnPress: (() => void) | undefined;
if (isDiningBtn && diningUnlocked) {
  // Dining stays reachable throughout the guest tutorial, including
  // the return trip with Herb Soup.
  locOnPress = () => {
    audioManager.playSoundEffect('footstep', { maxDurationMs: 4000 });
    router.replace("/dining");
  };
} else if (!tutActive && isEffectivelyActive) {
  if (isGardenBtn && (gardenActive || coreTravelUnlocked)) {
    locOnPress = () => {
      audioManager.playSoundEffect('footstep', { maxDurationMs: 4000 });
      router.replace("/garden");
    };
  } else if (isDormBtn && (dormitoryUnlocked || coreTravelUnlocked)) {
    locOnPress = rupertInDining
      ? () => showPlayerBubble('"I need to cook herb soup for the guest."')
      : () => {
          audioManager.playSoundEffect('walking-on-wood', { maxDurationMs: 5000 });
          router.replace("/dormitory");
        };
  } else if (isMailBtn && coreTravelUnlocked) {
    locOnPress = () => {
      audioManager.playSoundEffect("footstep", { maxDurationMs: 4000 });
      router.replace("/mail");
    };
  } else if (loc.id === "explore" && exploreUnlocked) {
    locOnPress = () => {
      audioManager.playSoundEffect("footstep", { maxDurationMs: 4000 });
      router.replace({ pathname: "/outside-tavern", params: { returnTo: "kitchen" } });
    };
  }
}

const blockedByTutorial = (tutActive && !(isDiningBtn && diningUnlocked)) || (titheTravelLocked && !enabledForTithe);
          return (
            <TouchableOpacity
              key={loc.id}
              ref={isGardenBtn ? questGardenTargetRef : undefined}
              style={[
                styles.locBtn,
                isCurrent
                  ? styles.locBtnCurrent
                  : (isEffectivelyActive ? styles.locBtnActive : styles.locBtnLocked),
              ]}
              disabled={!isEffectivelyActive || blockedByTutorial}
              onPress={locOnPress}
              activeOpacity={0.8}
            >
              {renderLocContent(isEffectivelyActive)}
              {isDiningBtn && <DiningGuestCountBadge count={guestCount} />}
              {isGardenBtn && harvestReady && <LocationStatusBadge kind="harvest" />}
              {loc.id === "dormitory" && sleepReady && <LocationStatusBadge kind="sleep" />}
              {loc.id === "mail" && mailboxUnread && <LocationStatusBadge kind="mail" />}
              {loc.id === "explore" && (receptionistPresent ? <LocationStatusBadge kind="receptionist" /> : merchantPresent ? <LocationStatusBadge kind="merchant" /> : null)}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Flying / dragging item (absolute, always rendered) */}
      <Animated.View style={flyStyle} pointerEvents="none">
        <Image
          source={ITEM_IMAGES[flyingItemId] ?? IMG.soup_herb}
          style={{ width: "100%", height: "100%" }}
          resizeMode="contain"
          resizeMethod="resize"
        />
      </Animated.View>

      {/* ── Item Info Panel (compact, non-modal, above location bar) */}
      {tooltipVisible && (
        <View
          style={[styles.infoPanel, { bottom: locationBarH + 80 }]}
          pointerEvents="box-none"
        >
          <TouchableOpacity
            style={styles.infoPanelCard}
            onPress={handleSoupTap}
            activeOpacity={0.85}
          >
            <Text style={styles.infoPanelName}>{tooltipItemName}</Text>
            <Text style={styles.infoPanelDesc}>{tooltipItemDesc}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Tutorial blocking overlay (non-interactive states) */}
      {tutActive && !showDlgOverlay && !tutInteractable && ts !== "WAITING_FOR_GARDEN_LOCATION_CLICK" && ts !== "WAITING_FOR_DINING_LOCATION_CLICK" && (
        <View
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: locationBarH }}
          pointerEvents="box-only"
        />
      )}
      {/* ── Story prompt dim overlay — visual only, no touch blocking */}
      {(ts === "WAITING_FOR_GARDEN_LOCATION_CLICK" || ts === "WAITING_FOR_DINING_LOCATION_CLICK") && headerH > 0 && (
        <View
          style={{
            position: "absolute",
            top: headerH,
            left: 0,
            right: 0,
            bottom: locationBarH,
            backgroundColor: "rgba(0,0,0,0.52)",
            zIndex: 50,
          }}
          pointerEvents="none"
        />
      )}

      {/* ── Dialog / Question / Name-Input overlay */}
      {showDlgOverlay && (
        <CharacterDialogFrame
          visible
          characterSource={kitchenDialogCharacter}
          playerCharacter={kitchenDialogPlayerSpeaking}
          characterScale={kitchenDialogPlayerSpeaking ? getPlayerDialogScale(playerAvatarId, getDialogExpressionForStamina(staminaCurrent)) : RUPERT_DIALOG_SCALE}
          characterAspectRatio={kitchenDialogPlayerSpeaking ? getPlayerDialogAspectRatio(playerAvatarId) : undefined}
          speakerName={kitchenDialogSpeaker}
          onSkip={dlgActive ? (dlgIdx < dlgLines.length - 1 ? skipDialogToLastLine : advanceDialog) : undefined}
          actions={ts === "NAME_INPUT" && nameInputOpen ? (
            <View style={styles.nameDialogActions}>
              <TextInput
                style={styles.nameInput}
                value={nameInputVal}
                onChangeText={setNameInputVal}
                placeholder={t("Your name...")}
                placeholderTextColor="#A89880"
                maxLength={24}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={confirmName}
              />
              <TouchableOpacity style={[styles.continueBtn, styles.confirmBtn, !nameInputVal.trim() && styles.btnDisabled]} onPress={confirmName} disabled={!nameInputVal.trim()} activeOpacity={0.8}>
                <Text style={styles.continueTxt}>Confirm</Text>
              </TouchableOpacity>
            </View>
          ) : ts === "QUESTION_CHOICE" && !dlgActive && !nameInputOpen ? (
            <View style={styles.kitchenChoiceStack}>
              {!askedWhere ? <TouchableOpacity style={styles.choiceBtn} onPress={selectWhereAmI} activeOpacity={0.8}><Text style={styles.choiceTxt}>Where am I?</Text></TouchableOpacity> : null}
              {!askedWho ? <TouchableOpacity style={styles.choiceBtn} onPress={selectWhoAreYou} activeOpacity={0.8}><Text style={styles.choiceTxt}>Who are you?</Text></TouchableOpacity> : null}
            </View>
          ) : dlgActive && curLine ? (
            <TouchableOpacity style={[styles.continueBtn, styles.kitchenDialogContinue]} onPress={advanceDialog} activeOpacity={0.8}>
              <Text style={styles.continueTxt}>Continue</Text>
              <Ionicons name="chevron-forward" size={16} color="#F5E6C8" style={styles.kitchenContinueIcon} />
            </TouchableOpacity>
          ) : null}
        >
          {ts === "NAME_INPUT" && nameInputOpen ? <Text style={styles.dlgText}>{D_WHO_ASK.text}</Text> : curLine ? <Text style={styles.dlgText}><TranslatedDialogText text={curLine.text} phrases={curLine.highlightedPhrases} /></Text> : null}
        </CharacterDialogFrame>
      )}

      {/* ── Context Speech Bubble */}
      {bubble && (() => {
        const rupertL = layouts.current.rupert;
        // Position just below portraits (rupertL.y + rupertL.h gives portrait bottom in window)
        const bubbleTopPos = rupertL
          ? portraitBubbleTop(rupertL.y + rupertL.h, "speech")
          : (headerH > 0 ? headerH + 140 : insets.top + 202);
        const arrowCenterX = rupertL ? rupertL.x + rupertL.w / 2 : W * 0.5;
        return (
          <Pressable
            style={[StyleSheet.absoluteFill, { zIndex: bubble.policy === "ALLOW_ITEM" || bubble.policy === "GARDEN_PROMPT" ? 400 : 401 }]}
            onPress={dismissBubble}
            key="context-bubble"
          >
            <PortraitBubble
              anchorX={arrowCenterX}
              screenWidth={W}
              speaker={bubble.speaker}
              text={bubble.text}
              top={bubbleTopPos}
              variant="speech"
              highlightedPhrases={bubble.highlightedPhrases}
            />
          </Pressable>
        );
      })()}

      {/* ── Demo soup animation overlay (above bubble, zIndex 402) */}
      {soupDemoActive && (
        <Animated.View style={demoStyle} pointerEvents="none">
          <Image source={require("../assets/images/soup_herb.png")} style={{ width: 56, height: 56 }} resizeMode="contain" resizeMethod="resize" />
        </Animated.View>
      )}

      <StoryDialogOverlay
        visible={escortDialogMode !== null}
        line={escortDialogLines[escortDialogIndex] ?? null}
        choices={escortDialogChoices()}
        onContinue={advanceEscortKitchenDialog}
        onSkip={escortDialogIndex < escortDialogLines.length - 1 ? skipEscortKitchenDialog : advanceEscortKitchenDialog}
      />

      {/* ── Menu Modal */}
      <Modal visible={showMenu || showLogbook} transparent animationType="fade" onRequestClose={() => { setShowMenu(false); setShowLogbook(false); }}>
        {showMenu && <View style={styles.modalOverlay}>
          <View style={styles.menuPanel}>
            <Text style={styles.panelTitle}>Menu</Text>
            <View style={styles.divider} />
            {[
              { icon: "play" as const,          label: "Resume",    action: () => setShowMenu(false) },
              { icon: "book-outline" as const,   label: "Logbook",   action: () => {
                setShowMenu(false);
                // Never replace freshly logged tutorial lines with a storage read
                // that began before their queued write finished.
                loadLogbook().then((stored) => {
                  setLogbook((current) => mergeLogbookEntries(current, stored));
                }).catch(() => {});
                setShowLogbook(true);
              } },
              { icon: "save-outline" as const,   label: "Save",      action: handleManualSave },
              { icon: "home-outline" as const,   label: "Main Menu", action: handleMainMenu },
              { icon: "mail-outline" as const, label: "Support", action: () => { setShowMenu(false); router.push("/support"); } },
              { icon: "library-outline" as const, label: "Glossary", action: () => { setShowMenu(false); router.push("/glossary"); } },
              { icon: "library-outline" as const, label: "Bestiary", action: () => { setShowMenu(false); router.push("/bestiary"); } },
              { icon: "settings-outline" as const, label: "Settings", action: () => { setShowMenu(false); router.push("/settings"); } },
            ].map((item) => (
              <TouchableOpacity key={item.label} style={styles.menuRow} onPress={item.action} activeOpacity={0.7}>
                <Ionicons name={item.icon} size={20} color="#C4943A" />
                <Text style={styles.menuRowText}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>}

        {showLogbook && (<View style={styles.modalOverlay}>
          <View style={[styles.menuPanel, { height: "80%", width: W * 0.88 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.panelTitle}>Logbook</Text>
              <TouchableOpacity onPress={() => setShowLogbook(false)}>
                <Ionicons name="close" size={22} color="#C4943A" />
              </TouchableOpacity>
            </View>
            <View style={styles.divider} />
            <ScrollView
              ref={logbookScrollRef}
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={() => {
                if (showLogbook && logbook.length > 0) {
                  logbookScrollRef.current?.scrollToEnd({ animated: false });
                }
              }}
            >
              {logbook.length === 0 ? (
                <Text style={{ color: "rgba(240,232,213,0.45)", fontFamily: "Oldenburg", fontSize: 13, textAlign: "center", marginTop: 16 }}>
                  No entries yet.
                </Text>
              ) : (
                logbook.map((entry) => (
                  <View key={entry.id} style={{ marginBottom: 14 }}>
                    <Text style={{ color: "rgba(196,148,58,0.7)", fontFamily: "Oldenburg", fontSize: 11, marginBottom: 2 }}>
                      {entry.day} · {entry.location.charAt(0).toUpperCase() + entry.location.slice(1)}
                    </Text>
                    <Text style={{ color: "#C4943A", fontFamily: "Oldenburg", fontSize: 12, marginBottom: 2 }}>
                      {entry.speaker}
                    </Text>
                    <Text style={{ color: "#F0E8D5", fontFamily: "Oldenburg", fontSize: 13, lineHeight: 19, fontStyle: "italic" }}>
                      {entry.text}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>)}
      </Modal>

      {/* ── Rupert Upgrades Modal */}
      <Modal visible={showUpgrades} transparent animationType="fade" onRequestClose={closeRupertUpgrades}>
        <View style={styles.modalOverlay}>
          <View style={styles.upgradePanel}>
            <View style={styles.upgradeTitleRow}>
              <Image source={IMG.rupert} style={styles.upgradeRupert} resizeMode="cover" resizeMethod="resize" />
              <View style={{ flex: 1 }}>
                <Text style={styles.panelTitle}>Rupert · Upgrades</Text>
                <Text style={styles.upgradeSubtitle}>
                  {upgradeCategory === "overview" ? "Choose an area" : upgradeCategory === "guest_rooms" ? "Guest Rooms" : upgradeCategory.charAt(0).toUpperCase() + upgradeCategory.slice(1)}
                </Text>
              </View>
            </View>
            <View style={styles.divider} />

            <ScrollView
              ref={rupertUpgradeScrollRef}
              style={styles.rupertUpgradeScroll}
              contentContainerStyle={styles.rupertUpgradeScrollContent}
              contentInsetAdjustmentBehavior="automatic"
              showsVerticalScrollIndicator
            >
              {upgradeCategory === "overview" && (
                <View style={styles.upgradeCategoryList}>
                  {([
                    { id: "garden", title: "Garden", description: "Plots and crop yield", image: IMG.loc_garden, disabled: false },
                    { id: "tavern", title: "Tavern", description: "Guest area, furniture and drinks", image: IMG.loc_dining, disabled: false },
                    { id: "guest_rooms", title: "Guest Rooms", description: "Manage rooms for overnight guests", image: IMG.loc_dormitory, disabled: guestRoomState.phase !== "complete" },
                    { id: "manage_staff", title: "Manage Staff", description: "Hire and organize tavern staff", image: IMG.staff, disabled: true },
                  ] as const).map((category) => (
                    <TouchableOpacity
                      key={category.id}
                      style={[styles.upgradeCategoryCard, category.disabled && styles.upgradeCategoryCardDisabled]}
                      disabled={category.disabled}
                      onPress={() => {
                        if (!category.disabled) selectUpgradeCategory(category.id);
                      }}
                      activeOpacity={0.78}
                    >
                      <View style={styles.upgradeCategoryIcon}>
                        <Image source={category.image} style={styles.upgradeCategoryImage} resizeMode="contain" resizeMethod="resize" />
                      </View>
                      <View style={styles.upgradeCategoryText}>
                        <Text style={styles.upgradeCategoryTitle}>{category.title}</Text>
                        <Text style={styles.upgradeCategoryDescription}>{category.description}</Text>
                      </View>
                      {category.id === "guest_rooms" && isGuestRoomIncomeFull(guestRoomState) && <View style={styles.guestRoomAlertBadge}><Text style={styles.guestRoomAlertText}>!</Text></View>}
                      {category.disabled ? (
                        <View style={styles.upgradeCategoryLockedStatus}>
                          <Ionicons name="lock-closed-outline" size={15} color="rgba(240,232,213,0.58)" />
                          <Text style={styles.upgradeCategoryLockedText}>Coming soon</Text>
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={20} color="rgba(232,184,75,0.72)" />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {upgradeCategory !== "overview" && (
                <TouchableOpacity style={styles.upgradeCategoryBack} onPress={() => selectUpgradeCategory("overview")} activeOpacity={0.76}>
                  <Ionicons name="arrow-back" size={18} color="#E8B84B" />
                  <Text style={styles.upgradeCategoryBackText}>All upgrades</Text>
                </TouchableOpacity>
              )}

              {upgradeCategory === "garden" && <Text style={styles.upgradeSectionTitle}>Garden</Text>}

              {upgradeCategory === "guest_rooms" && <Text style={styles.upgradeSectionTitle}>Guest Rooms</Text>}

              {upgradeCategory === "guest_rooms" && guestRoomState.phase === "complete" && (
                <View style={[styles.upgradeCard, isGuestRoomIncomeFull(guestRoomState) && styles.guestRoomIncomeFull]}>
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text style={styles.upgradeName}>{guestRoomState.roomLevel === 2 ? "Good Basic Room" : "Small Basic Room"}</Text>
                    {guestRoomState.upgradePhase === "building"
                      ? <Text style={styles.upgradeCost}>Under construction · Guests cannot stay in this room.</Text>
                      : <Text style={styles.upgradeOwned}>Daily Income: {incomeCopper(getGuestRoomDailyIncome(guestRoomState), playerStats.incomeBonusPercent)} Copper Coins</Text>}
                    <Text style={styles.upgradeOwned}>Stored Income: {incomeCopper(getGuestRoomStoredIncome(guestRoomState), playerStats.incomeBonusPercent)} Copper Coins</Text>
                    <Text style={styles.upgradeCost}>{guestRoomState.storedIncomeDays}/{GUEST_ROOM_MAX_STORED_DAYS} days stored</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.upgradeBuildBtn, guestRoomState.storedIncomeDays <= 0 && styles.upgradeBuildBtnDisabled]}
                    disabled={upgradeBusy || guestRoomState.storedIncomeDays <= 0}
                    onPress={() => { void handleCollectGuestRoomIncome(); }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.upgradeBuildText}>{upgradeBusy ? "..." : "Collect"}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {upgradeCategory === "garden" && ([2, 3, 4] as const).map((plotNumber) => {
                const unlocked = isPlotUnlocked(postGuestState, plotNumber);
                const prerequisiteUnlocked = isPlotUnlocked(postGuestState, (plotNumber - 1) as 1 | 2 | 3);
                const hasResources = plotNumber === 2
                  ? sharedResources.wood >= SECOND_PLOT_WOOD_COST && sharedResources.stone >= SECOND_PLOT_STONE_COST
                  : sharedResources.wood >= LATER_PLOT_WOOD_COST && sharedResources.stone >= LATER_PLOT_STONE_COST && sharedResources.nails >= LATER_PLOT_NAILS_COST;
                const unavailable = !unlocked && (!prerequisiteUnlocked || !hasResources);
                const ordinal = plotNumber === 2 ? "2nd" : plotNumber === 3 ? "3rd" : "4th";
                return (
                  <View key={`build-${plotNumber}`} style={[styles.upgradeCard, unavailable && styles.upgradeCardUnavailable, unlocked && styles.upgradeCardCompleted]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.upgradeName}>Build {ordinal} Plot</Text>
                      <View style={styles.upgradeRequirements}>
                        <UpgradeRequirement label="Wood" have={sharedResources.wood} need={plotNumber === 2 ? SECOND_PLOT_WOOD_COST : LATER_PLOT_WOOD_COST} />
                        <UpgradeRequirement label="Stone" have={sharedResources.stone} need={plotNumber === 2 ? SECOND_PLOT_STONE_COST : LATER_PLOT_STONE_COST} />
                        {plotNumber > 2 && <UpgradeRequirement label="Nails" have={sharedResources.nails} need={LATER_PLOT_NAILS_COST} />}
                      </View>
                      {!prerequisiteUnlocked && <Text style={styles.upgradeLockedText}>Requires the previous plot.</Text>}
                    </View>
                    <TouchableOpacity
                      style={[styles.upgradeBuildBtn, unlocked && styles.upgradeBuildBtnDone, unavailable && styles.upgradeBuildBtnDisabled]}
                      disabled={upgradeBusy || unlocked || unavailable}
                      onPress={() => { void handleGardenPlotBuild(plotNumber); }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.upgradeBuildText}>{unlocked ? "Unlocked" : upgradeBusy ? "..." : "Build"}</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}

              {upgradeCategory === "garden" && ([1, 2, 3, 4] as const).filter((plotNumber) => isPlotUnlocked(postGuestState, plotNumber)).map((plotNumber) => {
                const plotId = `garden_plot_0${plotNumber}`;
                const level = postGuestState.plotYieldUpgradeLevels[plotId] ?? 0;
                const completed = level >= 2;
                const hasFertilizer = level === 0
                  ? gardenFertilizerQuantities.standard >= PLOT_STANDARD_FERTILIZER_COST
                  : gardenFertilizerQuantities.premium >= PLOT_PREMIUM_FERTILIZER_COST;
                const ordinal = plotNumber === 1 ? "1st" : plotNumber === 2 ? "2nd" : plotNumber === 3 ? "3rd" : "4th";
                return (
                  <View key={`yield-${plotNumber}`} style={[styles.upgradeCard, !completed && !hasFertilizer && styles.upgradeCardUnavailable, completed && styles.upgradeCardCompleted]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.upgradeName}>Upgrade {ordinal} Plot</Text>
                      {completed ? <Text style={styles.upgradeCost}>Maximum level</Text> : (
                        <View style={styles.upgradeRequirements}>
                          <UpgradeRequirement
                            label={level === 0 ? "Standard Fertilizer" : "Premium Fertilizer"}
                            have={level === 0 ? gardenFertilizerQuantities.standard : gardenFertilizerQuantities.premium}
                            need={level === 0 ? PLOT_STANDARD_FERTILIZER_COST : PLOT_PREMIUM_FERTILIZER_COST}
                          />
                        </View>
                      )}
                      <Text style={styles.upgradeOwned}>Minimum Yield: {level === 0 ? 5 : level === 1 ? 7 : 10}</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.upgradeBuildBtn, completed && styles.upgradeBuildBtnDone, !completed && !hasFertilizer && styles.upgradeBuildBtnDisabled]}
                      disabled={upgradeBusy || completed || !hasFertilizer}
                      onPress={() => { void handlePlotYieldUpgrade(plotNumber); }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.upgradeBuildText}>{level >= 2 ? "Maxed" : upgradeBusy ? "..." : "Upgrade"}</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}

              {upgradeCategory === "tavern" && <Text style={styles.upgradeSectionTitle}>Tavern</Text>}

              {upgradeCategory === "tavern" && <View style={[styles.upgradeCard, !guestAreaComplete && !canCleanGuestArea && styles.upgradeCardUnavailable, guestAreaComplete && styles.upgradeCardCompleted]}>
                <View style={styles.guestAreaUpgradeContent}>
                  <Text style={styles.upgradeName}>Get the guest area ready for guests.</Text>
                  <View style={styles.guestAreaProgressRow}>
                    {Array.from({ length: GUEST_AREA_CLEAN_STEPS_REQUIRED }).map((_, index) => (
                      <View key={index} style={[styles.guestAreaProgressStep, index < postGuestState.guestAreaCleanSteps && styles.guestAreaProgressStepFilled]} />
                    ))}
                  </View>
                  <Text style={styles.upgradeOwned}>{postGuestState.guestAreaCleanSteps}/{GUEST_AREA_CLEAN_STEPS_REQUIRED} cleaned</Text>
                </View>
                <TouchableOpacity
                  style={[styles.upgradeBuildBtn, guestAreaComplete && styles.upgradeBuildBtnDone, !guestAreaComplete && !canCleanGuestArea && styles.upgradeBuildBtnDisabled]}
                  disabled={upgradeBusy || guestAreaComplete || !canCleanGuestArea}
                  onPress={handleGuestAreaClean}
                  activeOpacity={0.8}
                >
                  <Text style={styles.upgradeBuildText}>{guestAreaComplete ? "Ready" : upgradeBusy ? "..." : "Clean"}</Text>
                  {!guestAreaComplete && <View style={styles.upgradeStaminaCostRow}><Text style={styles.upgradeStaminaCost}>-{guestAreaCleanCost}</Text><Ionicons name="flash" size={12} color="#E8B84B" /></View>}
                </TouchableOpacity>
              </View>}

              {upgradeCategory === "tavern" && tableAndChairsAvailable && (
                <View style={[
                  styles.upgradeCard,
                  !outsideCleanComplete && !canCleanOutside && styles.upgradeCardUnavailable,
                  outsideCleanComplete && styles.upgradeCardCompleted,
                ]}>
                  <View style={styles.guestAreaUpgradeContent}>
                    <Text style={styles.upgradeName}>Clean Outside of the Tavern</Text>
                    <View style={styles.guestAreaProgressRow}>
                      {Array.from({ length: OUTSIDE_CLEAN_STEPS_REQUIRED }).map((_, index) => (
                        <View key={index} style={[styles.guestAreaProgressStep, index < postGuestState.outsideCleanSteps && styles.guestAreaProgressStepFilled]} />
                      ))}
                    </View>
                    <Text style={styles.upgradeOwned}>{postGuestState.outsideCleanSteps}/{OUTSIDE_CLEAN_STEPS_REQUIRED} cleaned</Text>
                    <Text style={styles.upgradeOwned}>Attract more guests · Maximum guests +1</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.upgradeBuildBtn, outsideCleanComplete && styles.upgradeBuildBtnDone, !outsideCleanComplete && !canCleanOutside && styles.upgradeBuildBtnDisabled]}
                    disabled={upgradeBusy || outsideCleanComplete || !canCleanOutside}
                    onPress={() => { void handleOutsideTavernClean(); }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.upgradeBuildText}>{outsideCleanComplete ? "Complete" : upgradeBusy ? "..." : "Clean"}</Text>
                    {!outsideCleanComplete && <View style={styles.upgradeStaminaCostRow}><Text style={styles.upgradeStaminaCost}>-{outsideCleanCost}</Text><Ionicons name="flash" size={12} color="#E8B84B" /></View>}
                  </TouchableOpacity>
                </View>
              )}

              {upgradeCategory === "tavern" && guestAreaComplete && aleQuestUnlocked && (
                <View style={[styles.upgradeCard, !postGuestState.aleServiceUnlocked && !hasQuestItems(ALE_QUEST_ITEMS) && styles.upgradeCardUnavailable, postGuestState.aleServiceUnlocked && styles.upgradeCardCompleted]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.upgradeName}>Serve Ale</Text>
                    <View style={styles.upgradeRequirements}>
                      {ALE_QUEST_ITEMS.map((item) => <UpgradeRequirement key={item.id} label={item.name} have={countBagItem(item.id)} need={1} />)}
                    </View>
                    <View style={styles.upgradeOwnedRow}><Text style={styles.upgradeOwnedInline}>{postGuestState.aleServiceUnlocked && !aleServiceAvailable ? "Standard Ale · Available tomorrow ·" : "Standard Ale · Unlimited ·"}</Text><CurrencyPrice totalCopper={5} textStyle={styles.upgradeOwnedInline} /></View>
                  </View>
                  <TouchableOpacity
                    style={[styles.upgradeBuildBtn, postGuestState.aleServiceUnlocked && styles.upgradeBuildBtnDone, !postGuestState.aleServiceUnlocked && !hasQuestItems(ALE_QUEST_ITEMS) && styles.upgradeBuildBtnDisabled]}
                    disabled={upgradeBusy || postGuestState.aleServiceUnlocked || !hasQuestItems(ALE_QUEST_ITEMS)}
                    onPress={() => { void handleTavernDrinkUpgrade("serve_ale"); }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.upgradeBuildText}>{postGuestState.aleServiceUnlocked ? aleServiceAvailable ? "Unlocked" : "Tomorrow" : upgradeBusy ? "..." : "Unlock"}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {upgradeCategory === "tavern" && aleServiceAvailable && (
                <View style={[styles.upgradeCard, !postGuestState.honeyMeadServiceUnlocked && !hasQuestItems(HONEY_MEAD_QUEST_ITEMS) && styles.upgradeCardUnavailable, postGuestState.honeyMeadServiceUnlocked && styles.upgradeCardCompleted]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.upgradeName}>Serve Honey Mead</Text>
                    <View style={styles.upgradeRequirements}>
                      {HONEY_MEAD_QUEST_ITEMS.map((item) => <UpgradeRequirement key={item.id} label={item.name} have={countBagItem(item.id)} need={1} />)}
                    </View>
                    <View style={styles.upgradeOwnedRow}><Text style={styles.upgradeOwnedInline}>Honey Mead · Unlimited ·</Text><CurrencyPrice totalCopper={11} textStyle={styles.upgradeOwnedInline} /></View>
                  </View>
                  <TouchableOpacity
                    style={[styles.upgradeBuildBtn, postGuestState.honeyMeadServiceUnlocked && styles.upgradeBuildBtnDone, !postGuestState.honeyMeadServiceUnlocked && !hasQuestItems(HONEY_MEAD_QUEST_ITEMS) && styles.upgradeBuildBtnDisabled]}
                    disabled={upgradeBusy || postGuestState.honeyMeadServiceUnlocked || !hasQuestItems(HONEY_MEAD_QUEST_ITEMS)}
                    onPress={() => { void handleTavernDrinkUpgrade("serve_honey_mead"); }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.upgradeBuildText}>{postGuestState.honeyMeadServiceUnlocked ? "Unlocked" : upgradeBusy ? "..." : "Unlock"}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity style={styles.closeBtn} onPress={closeRupertUpgrades} activeOpacity={0.8}>
              <Text style={styles.closeBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
          {upgradeMessage && <View pointerEvents="none" style={styles.upgradeFloatingWrap}><Text style={styles.upgradeFloatingText}>{upgradeMessage}</Text></View>}
        </View>
      </Modal>

      {/* ── Recipes Modal */}
      <Modal visible={showRecipes} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.recipePanel}>
            <View style={styles.recipeTitleRow}>
              {recipeCategory ? (
                <TouchableOpacity style={styles.recipeBackButton} onPress={() => setRecipeCategory(null)} activeOpacity={0.75}>
                  <Ionicons name="chevron-back" size={22} color="#C4943A" />
                </TouchableOpacity>
              ) : (
                <Image source={ITEM_IMAGES.recipe_book} style={styles.recipeBookTitleImage} resizeMode="contain" resizeMethod="resize" />
              )}
              <Text style={styles.panelTitle}> {RECIPE_CATEGORIES.find((category) => category.id === recipeCategory)?.label ?? "Recipes"}</Text>
            </View>
            <View style={styles.divider} />
            <ScrollView style={styles.recipeList} contentContainerStyle={styles.recipeListContent}>
              {!recipeCategory ? (
                <View style={styles.recipeCategoryGrid}>
                  {RECIPE_CATEGORIES.map((category) => {
                    const allRecipes = COOKING_RECIPES.filter((recipe) => recipeCategoryForTool(recipe.toolId) === category.id);
                    const discoveredCount = allRecipes.filter((recipe) => isRecipeVisibleInBook(recipe.id, discoveredRecipeIds)).length;
                    return (
                      <TouchableOpacity key={category.id} style={styles.recipeCategoryCard} onPress={() => setRecipeCategory(category.id)} activeOpacity={0.75}>
                        {ownedRecipeCategories.has(category.id)
                          ? <Image source={category.image} style={styles.recipeCategoryImage} resizeMode="contain" resizeMethod="resize" />
                          : <View style={[styles.recipeCategoryImage, styles.recipeUnknownTool]}><Text style={styles.recipeQuestionMark}>?</Text></View>}
                        <Text style={styles.recipeCategoryName}>{category.label}</Text>
                        <Text style={styles.recipeCategoryCount}>{discoveredCount}/{allRecipes.length} discovered</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (() => {
                const allRecipes = COOKING_RECIPES.filter((recipe) => recipeCategoryForTool(recipe.toolId) === recipeCategory);
                const discoveredRecipes = allRecipes.filter((recipe) => isRecipeVisibleInBook(recipe.id, discoveredRecipeIds));
                if (discoveredRecipes.length === 0) {
                  return <Text style={styles.recipeEmpty}>{allRecipes.length === 0 ? "No recipes are currently available in this category." : "No recipes discovered in this category yet."}{"\n"}Try combining ingredients in the kitchen.</Text>;
                }
                return discoveredRecipes.map((recipe) => {
                  const recipeNumber = allRecipes.findIndex((candidate) => candidate.id === recipe.id) + 1;
                  return (
                    <View key={recipe.id} style={styles.recipeRow}>
                      {ITEM_IMAGES[recipe.outputId] ? (
                        <Image source={ITEM_IMAGES[recipe.outputId]} style={styles.recipeImage} resizeMode="contain" resizeMethod="resize" />
                      ) : (
                        <Ionicons name="restaurant-outline" size={30} color="#C4943A" />
                      )}
                      <View style={styles.recipeInfo}>
                        <Text style={styles.recipeName}>{recipeNumber}. {recipe.name}</Text>
                        <Text style={styles.recipeTags}>Stage {recipe.stage} · {recipe.rarity} · {recipe.unlock}</Text>
                        <Text style={styles.recipeIngredients}>
                          {recipe.ingredients.map((item) => `${item.quantity}× ${ITEM_CATALOG[item.id]?.name ?? item.id}`).join(" + ")}
                          {recipe.toolId ? ` · Tool: ${recipe.toolId === "oldpot" ? "Old Pot or better" : (ITEM_CATALOG[recipe.toolId]?.name ?? recipe.toolId)}` : ""}
                          {` → ${recipe.outputQuantity}× ${ITEM_CATALOG[recipe.outputId]?.name ?? recipe.outputId}`}
                        </Text>
                        {!!recipe.waterRequired && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={styles.recipeIngredients}>{recipe.waterRequired}</Text><Image source={require("../assets/images/water.png")} style={{ width: 22, height: 22 }} resizeMode="contain" /></View>}
                        <View style={styles.recipeEffectsRow}>
                          <CurrencyPrice totalCopper={recipe.sellPriceCopper} textStyle={styles.recipeEffects} />
                          <Text style={styles.recipeEffects}>· +{recipe.staminaRecovery} Stamina{recipe.lifeRecovery > 0 ? ` · +${recipe.lifeRecovery} Life` : ""}</Text>
                        </View>
                        <Text style={styles.recipeTags}>{recipe.tags.join(" · ")}</Text>
                        {recipe.buff && (
                          <Text style={styles.recipeEffects}>{recipe.buff.name} · {recipe.buff.durationDays} day</Text>
                        )}
                      </View>
                    </View>
                  );
                });
              })()}
            </ScrollView>
            <TouchableOpacity style={styles.closeBtn} onPress={() => { setShowRecipes(false); setRecipeCategory(null); }} activeOpacity={0.8}>
              <Text style={styles.closeBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Player Bag */}
      <PlayerBag
        bag={playerBag}
        visible={bagOpen}
        context="kitchen"
        onUseItem={(slot, item) => item.id === "magical_paint" ? handleUseMagicalPaint(slot, PLAYER_BAG_KEY) : undefined}
        onRecipeRead={(ids) => { discoveredRecipeIdsRef.current = ids; setDiscoveredRecipeIds(ids); }}
        dayIdx={dayIdx}
        onClose={() => setBagOpen(false)}
        onTransferItem={(bagSlotIdx, item) => handleBagToTable(bagSlotIdx, item)}
        onBagUpdated={(nextBag) => {
          updatePlayerBagState(nextBag);
        }}
        onStatsUpdated={(nextStats) => {
          setPlayerStats(nextStats);
          staminaMaxSV.value = nextStats.maximumStamina;
        }}
        onStaminaUpdated={(nextStamina) => {
          updateStaminaCurrent(nextStamina);
          setStaminaDisplay(nextStamina);
          staminaSV.value = nextStamina;
        }}
        onShowThoughtBubble={showPlayerBubble}
      />

      <Modal
        visible={discardKitchenTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDiscardKitchenTarget(null)}
      >
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setDiscardKitchenTarget(null)}>
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <View style={styles.garbageConfirmPanel}>
              <Image source={IMG.garbage_bin} style={styles.garbageConfirmImage} resizeMode="contain" />
              <Text style={styles.garbageConfirmTitle}>Dispose item?</Text>
              <Text style={styles.garbageConfirmText}>
                Do you really want to dispose {discardKitchenTarget ? (ITEM_CATALOG[discardKitchenTarget.item.id]?.name ?? discardKitchenTarget.item.name) : "this item"}?
                {isKitchenCrate(discardKitchenTarget?.item.id) ? " Everything stored inside will also be lost." : ""}
              </Text>
              <View style={styles.garbageConfirmButtons}>
                <TouchableOpacity style={[styles.garbageConfirmButton, styles.garbageCancelButton]} onPress={() => setDiscardKitchenTarget(null)}>
                  <Text style={styles.garbageCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.garbageConfirmButton, styles.garbageDeleteButton]} onPress={() => { void confirmKitchenDiscard(); }}>
                  <Text style={styles.garbageDeleteText}>Dispose</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ── Kitchen detail modal (long press on table items) */}
      {kitchenDetailItem && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setKitchenDetailItem(null)}>
          <TouchableOpacity
            style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.62)", justifyContent: "center", alignItems: "center" }}
            activeOpacity={1}
            onPress={() => setKitchenDetailItem(null)}
          >
            <TouchableOpacity activeOpacity={1} onPress={() => setKitchenDetailItem(null)}>
              <View style={styles.detailPanel}>
                <View style={styles.detailImageWrap}>
                  <Image source={ITEM_IMAGES[kitchenDetailItem.id] ?? ITEM_IMAGES.soup_herb} style={styles.detailImg} resizeMode="contain" resizeMethod="resize" />
                  <><ItemGradeBadge item={kitchenDetailItem} /><SeasonedItemBadge visible={kitchenDetailItem.seasonedStage !== undefined || !!kitchenDetailItem.weaponEnhanced || !!kitchenDetailItem.armorEnhanced} /></>
                </View>
                <Text style={styles.detailName}>{kitchenDetailItem.seasonedStage !== undefined || kitchenDetailItem.weaponEnhanced || kitchenDetailItem.armorEnhanced || kitchenDetailItem.id === "monster_carcass" ? kitchenDetailItem.name : (ITEM_CATALOG[kitchenDetailItem.id]?.name ?? kitchenDetailItem.name)}</Text>
                {kitchenDetailItem.containedItem && kitchenDetailItem.containedQuantity != null && (
                  <Text style={styles.detailContents}>Contains: {kitchenDetailItem.containedQuantity}× {kitchenDetailItem.containedItem}</Text>
                )}
                <Text style={styles.detailDesc}>{ITEM_CATALOG[kitchenDetailItem.id]?.description ?? ""}</Text>
                <GlossaryItemButton itemId={kitchenDetailItem.id} />
                {kitchenDetailItem.id === "magical_paint" && <TouchableOpacity style={styles.detailClose} onPress={() => { void handleUseMagicalPaint(tableItemsRef.current.findIndex(item => item?.id === "magical_paint")); }}><Text style={styles.detailName}>Use Magical Paint</Text></TouchableOpacity>}
                {kitchenDetailItem.id === "recipe" && <TouchableOpacity style={styles.detailClose} onPress={() => { void handleReadTableRecipe(); }}>
                  <Text style={styles.detailName}>Read recipe</Text>
                </TouchableOpacity>}
                {(() => {
                  const durability = getItemDurability(kitchenDetailItem);
                  return durability ? <Text style={styles.detailContents}>Durability: {durability.current}/{durability.maximum}</Text> : null;
                })()}
                {kitchenDetailItem.maxUses !== undefined ? <Text style={styles.detailContents}>Uses: {kitchenDetailItem.usesRemaining ?? kitchenDetailItem.maxUses}/{kitchenDetailItem.maxUses}</Text> : null}
                {(ITEM_CATALOG[kitchenDetailItem.id]?.attributes.includes("weapon") || ITEM_CATALOG[kitchenDetailItem.id]?.attributes.includes("armor")) && (
                  <Text style={styles.detailContents}>Carry it with you to equip.</Text>
                )}
                {(() => {
                  const attrs = ITEM_CATALOG[kitchenDetailItem.id]?.attributes ?? [];
                  if (!attrs.length) return null;
                  return (
                    <View style={{ alignItems: "center", gap: 4, marginTop: 4 }}>
                      <Text style={styles.detailAttrLabel}>Attributes</Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
                        {attrs.map((a) => (
                          <View key={a} style={styles.detailAttrTag}>
                            <Text style={styles.detailAttrText}>{a.charAt(0).toUpperCase() + a.slice(1)}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })()}
                <TouchableOpacity style={styles.detailClose} onPress={() => setKitchenDetailItem(null)}>
                  <Text style={styles.detailCloseText}>Close</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      )}

      {/* ── Status Modal */}
      <StatusModal
        visible={statusOpen}
        stats={playerStats}
        currentStamina={staminaCurrent}
        currentLife={lifeCurrent}
        onClose={() => setStatusOpen(false)}
        onStatsUpdated={(newStats, newLife) => {
          setPlayerStats(newStats);
          staminaMaxSV.value = newStats.maximumStamina;
          if (newLife !== null) setLifeCurrent(newLife);
          AsyncStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(newStats)).catch(() => {});
          if (newLife !== null) AsyncStorage.setItem(SK.LIFE, String(newLife)).catch(() => {});
        }}
      />

      {/* First-time recipe discovery celebration. It is intentionally rendered
          above gameplay only after the crafted output has reached the table. */}
      {newRecipePresentation && (
        <View style={[StyleSheet.absoluteFill, styles.newRecipeOverlay]} pointerEvents="none">
          <Animated.View style={[styles.newRecipeCelebration, newRecipeAnimatedStyle]}>
            <Text style={styles.newRecipeLabel}>NEW RECIPE</Text>
            <View
              style={[
                styles.newRecipeImageFrame,
                { width: Math.min(W * 0.48, 190), height: Math.min(W * 0.48, 190) },
              ]}
            >
              <Image
                source={ITEM_IMAGES[newRecipePresentation.outputId] ?? IMG.soup_herb}
                style={styles.newRecipeImage}
                resizeMode="contain"
                resizeMethod="resize"
              />
            </View>
            <Text style={styles.newRecipeName}>{newRecipePresentation.name}</Text>
          </Animated.View>
        </View>
      )}
      {!showUpgrades && upgradeMessage && <View pointerEvents="none" style={styles.upgradeFloatingWrap}><Text style={styles.upgradeFloatingText}>{upgradeMessage}</Text></View>}

      {/* ── Player thought bubble */}
      {playerBubble && (() => {
        const playerL = layouts.current.player;
        const topPos = playerL
          ? portraitBubbleTop(playerL.y + playerL.h)
          : (headerH > 0 ? headerH + 140 : insets.top + 202);
        const anchorX = playerL ? playerL.x + playerL.w / 2 : W * 0.18;
        return (
          <View style={[StyleSheet.absoluteFill, { zIndex: 410 }]} pointerEvents="none">
            <PortraitBubble anchorX={anchorX} screenWidth={W} text={playerBubble} top={topPos} />
          </View>
        );
      })()}
      <ScrollActivationOverlay activationKey={scrollActivationKey} />
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0A0500", position: "relative" },
  bgOverlay: { backgroundColor: "rgba(0,0,0,0.28)", zIndex: 0, pointerEvents: "none" as "none" },

  newRecipeOverlay: {
    zIndex: 850,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.20)",
  },
  newRecipeCelebration: { alignItems: "center", justifyContent: "center", gap: 8 },
  newRecipeLabel: {
    color: "#F5E6C8",
    fontSize: 18,
    fontFamily: "Oldenburg",
    letterSpacing: 2,
    textShadowColor: "#2A1000",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  newRecipeImageFrame: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 26,
    borderWidth: 2,
    borderColor: "rgba(245,230,200,0.85)",
    backgroundColor: "rgba(22,11,3,0.86)",
    padding: 12,
  },
  newRecipeImage: { width: "100%", height: "100%" },
  newRecipeName: {
    color: "#F5E6C8",
    fontSize: 16,
    fontFamily: "Oldenburg",
    textAlign: "center",
    textShadowColor: "#2A1000",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },

  // Header
  header: {
    flexDirection: "column",
    paddingLeft: 4,
    paddingRight: 12,
    paddingBottom: 6,
    backgroundColor: "rgba(14, 7, 1, 0.84)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(196, 148, 58, 0.22)",
    zIndex: 2,
  },
  headerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  leftHeader: { flex: 1, gap: 4, zIndex: 50, elevation: 20 },
  statBarOuter: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(10,5,0,0.82)", borderRadius: 18,
    borderWidth: 1.5, borderColor: "rgba(130,90,20,0.50)",
    paddingHorizontal: 6, paddingVertical: 3, gap: 4,
    overflow: "visible",
  },
  statBarTrackWrap: { flex: 1, height: 9, position: "relative", overflow: "visible" },
  statBarTrack: {
    flex: 1, height: 9, borderRadius: 5,
    backgroundColor: "#2A1800", overflow: "hidden",
  },
  statBarFill: { height: "100%", borderRadius: 5 },
  staminaFill: { backgroundColor: "#C4943A" },
  staminaReflex: {
    position: "absolute", top: 0, left: 0, right: 0, height: "45%",
    backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 4,
  },
  lifeFill: { backgroundColor: "#CC2200" },
  statBarText: { color: "#F0E8D5", fontSize: 11, fontFamily: "Oldenburg", minWidth: 40, textAlign: "right" },
  plusFloat: {
    position: "absolute", right: -8, top: 12,
    backgroundColor: "rgba(196,148,58,0.92)", borderRadius: 10,
    paddingHorizontal: 7, paddingVertical: 2, zIndex: 1000, elevation: 30,
  },
  plusFloatText: { color: "#FFF", fontSize: 12, fontFamily: "Oldenburg", fontWeight: "700" },
  locationName: { color: "#F0E8D5", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 1, textAlign: "center", marginTop: 4 },
  rightHeaderColumn: { alignItems: "flex-end", alignSelf: "flex-start", gap: 4, marginLeft: 2, transform: [{ translateY: -2 }] },
  rightHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  dayBadge: {
    width: 38, height: 38, borderRadius: 8,
    backgroundColor: "rgba(196,148,58,0.16)",
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)",
    alignItems: "center", justifyContent: "center",
  },
  dayText: { color: "#F5E6C8", fontSize: 13, fontFamily: "Oldenburg", letterSpacing: 0.5 },
  menuRoundBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: "rgba(196,148,58,0.16)",
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)",
    alignItems: "center", justifyContent: "center",
  },

  // Scroll
  scrollArea: { flex: 1, zIndex: 1 },

  // Portraits
  portraitRow: {
    flexDirection: "row", justifyContent: "center", alignItems: "center",
    gap: 22, paddingVertical: 12, backgroundColor: "rgba(14,7,1,0.65)",
  },
  circleWrap: {
    width: 96, height: 96, borderRadius: 48,
    overflow: "hidden", borderWidth: 2.5, borderColor: "#C4943A", backgroundColor: "#2C1810",
  },
  circleWrapLocked: { borderColor: "#3A3A3A", backgroundColor: "#1A1A1A", alignItems: "center", justifyContent: "center" },
  circleImg: { width: "100%", height: "100%" },
  playerPortraitImage: { transform: [{ scale: 1.06 }] },
  npcPortraitImage: { transform: [{ scale: 1.06 }] },
  rupertAlertBadge: { position: "absolute", right: -3, top: -4, width: 21, height: 21, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "#B52222", borderWidth: 2, borderColor: "#FFF4DC", zIndex: 5 },
  rupertAlertText: { color: "#FFF", fontFamily: "Oldenburg", fontSize: 14, lineHeight: 16 },
  rupertAway: { opacity: 0, borderColor: "transparent", backgroundColor: "transparent" },
  bagDropTarget: { width: 96, height: 96, borderRadius: 48, position: "relative" },
  bagDropHighlight: {
    ...StyleSheet.absoluteFill,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: "#F5E6C8",
    backgroundColor: "rgba(196,148,58,0.18)",
    zIndex: 5,
  },

  // Grid
  gridContainer: {
    marginHorizontal: 8, marginVertical: 5,
    backgroundColor: "rgba(10,6,1,0.90)", borderRadius: 12,
    borderWidth: 1, borderColor: "rgba(90,65,30,0.35)",
    paddingTop: 5, paddingHorizontal: 5, paddingBottom: 7,
    overflow: "visible",
  },
  tableContainer: { gap: 4 },
  gridRow: { flexDirection: "row", alignItems: "stretch", gap: 4 },
  craftSlot: {
    flex: 1, aspectRatio: 1,
    backgroundColor: "rgba(20,11,3,0.93)", borderRadius: 8,
    borderWidth: 1, borderColor: "rgba(90,65,30,0.42)",
    alignItems: "center", justifyContent: "center", minHeight: 44,
  },
  tableSlot: {
    flex: 1, aspectRatio: 1,
    backgroundColor: "rgba(20,11,3,0.93)", borderRadius: 8,
    borderWidth: 1, borderColor: "rgba(90,65,30,0.42)",
    minHeight: 44, alignItems: "center", justifyContent: "center",
  },
  craftSlotTool: { borderColor: "rgba(130,95,45,0.55)", backgroundColor: "rgba(25,14,4,0.95)" },
  toolSlotHovered: { borderColor: "#FFFFFF", borderWidth: 2, backgroundColor: "rgba(255,255,255,0.12)" },
  baseHandTool: { width: "72%", height: "72%", opacity: 0.78 },
  craftResultSlotFrame: { flex: 1, aspectRatio: 1, minHeight: 44, alignSelf: "stretch" },
  // Preserve the square's layout position and extend only the visible lower edge.
  craftResultSlotFill: { position: "absolute", top: 0, left: 0, right: 0, bottom: -2, minHeight: 44 },
  craftResultContent: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center", transform: [{ translateY: -1 }] },
  craftSlotRecipe: { borderColor: "rgba(130,95,45,0.55)", backgroundColor: "rgba(25,14,4,0.95)" },
  craftSlotRecipeBookPlaceholder: { borderColor: "rgba(25,14,4,0.95)" },
  // Keep the enlarged book low in the slot, with the requested 2 px upward adjustment.
  recipeBookSlotImage: { alignSelf: "center", transform: [{ translateY: 2 }] },
  craftSlotCraft: { borderWidth: 2, borderColor: "#C4943A", backgroundColor: "rgba(30,17,4,0.97)" },
  craftSlotText: { color: "rgba(200,165,90,0.70)", fontSize: 10, fontFamily: "Oldenburg", textAlign: "center" },
  craftBoldText: { color: "#F5E6C8", fontSize: 13, fontFamily: "Oldenburg", fontWeight: "bold", letterSpacing: 0.5, textAlign: "center" },

  tableItemQty: {
    position: "absolute", bottom: 2, right: 4,
    color: "#fff", fontSize: 10, fontFamily: "Oldenburg",
    textShadowColor: "#000", textShadowOffset: { width: 0.5, height: 0.5 }, textShadowRadius: 2,
  },

  // Detail modal
  detailPanel: {
    backgroundColor: "#1A0E05", borderRadius: 16, borderWidth: 1.5,
    borderColor: "rgba(196,148,58,0.55)", padding: 18, maxWidth: 300,
    alignItems: "center", gap: 8,
  },
  detailImg: { width: 60, height: 60 },
  detailImageWrap: { width: 60, height: 60, position: "relative" },
  detailName: { color: "#C4943A", fontSize: 15, fontFamily: "Oldenburg", textAlign: "center" },
  detailContents: { color: "#F0E8D5", fontSize: 12, fontFamily: "Oldenburg", textAlign: "center" },
  detailDesc: { color: "rgba(240,232,213,0.75)", fontSize: 12, fontFamily: "Oldenburg", textAlign: "center", marginBottom: 2 },
  detailAttrLabel: { color: "rgba(196,148,58,0.65)", fontSize: 10, fontFamily: "Oldenburg", letterSpacing: 0.8 },
  detailAttrTag: { backgroundColor: "rgba(196,148,58,0.12)", borderRadius: 6, borderWidth: 1, borderColor: "rgba(196,148,58,0.35)", paddingHorizontal: 8, paddingVertical: 3 },
  detailAttrText: { color: "#C4943A", fontSize: 11, fontFamily: "Oldenburg" },
  detailClose: { marginTop: 6, paddingHorizontal: 20, paddingVertical: 8, borderRadius: 8, backgroundColor: "rgba(196,148,58,0.18)", borderWidth: 1, borderColor: "rgba(196,148,58,0.4)" },
  detailCloseText: { color: "#C4943A", fontSize: 13, fontFamily: "Oldenburg" },

  // Soup in slot
  soupSlotTouch: { width: "80%", height: "80%", alignItems: "center", justifyContent: "center" },
  soupInSlotImg: { width: "100%", height: "100%" },

  // Location bar
  locationBar: {
    flexDirection: "row", gap: 5, paddingVertical: 8, paddingHorizontal: 8,
    backgroundColor: "#000000",
    borderTopWidth: 1, borderTopColor: "rgba(196,148,58,0.20)", zIndex: 2,
  },
  locBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 6, borderRadius: 10, borderWidth: 1, minHeight: 54 },
  locBtnActive: { backgroundColor: "rgba(196,148,58,0.22)", borderColor: "rgba(196,148,58,0.55)" },
  locBtnCurrent: { backgroundColor: "rgba(196,148,58,0.22)", borderColor: "#FFFFFF", borderWidth: 2 },
  locBtnLocked: { backgroundColor: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.07)" },
  locBtnGardenHighlight: { borderColor: "#C4943A", borderWidth: 2, backgroundColor: "rgba(196,148,58,0.30)" },
  locBtnImg: { width: 42, height: 42 },
  locBtnImgLocked: { opacity: 0.20 },

  smallCratePanel: {
    position: "absolute", left: 12, right: 12, zIndex: 230,
    borderRadius: 15, borderWidth: 1.5, borderColor: "rgba(196,148,58,0.78)",
    backgroundColor: "rgba(22,11,3,0.97)", padding: 10,
    shadowColor: "#000", shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.65, shadowRadius: 10, elevation: 18,
  },
  smallCrateHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 7 },
  smallCrateHeaderActions: { flexDirection: "row", alignItems: "center", gap: 5 },
  smallCrateTitleRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  smallCrateTitleImage: { width: 30, height: 24 },
  smallCrateTitle: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 14 },
  smallCrateClose: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  smallCrateGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  smallCrateSlot: {
    width: 72, height: 72, borderRadius: 10, borderWidth: 1.5,
    borderColor: "rgba(196,148,58,0.4)", backgroundColor: "rgba(30,15,3,0.92)",
    alignItems: "center", justifyContent: "center", overflow: "visible", position: "relative",
  },
  smallCrateItemImage: { width: "78%", height: "78%" },
  smallCrateFallback: { color: "#F0E8D5", fontFamily: "Oldenburg", fontSize: 9, textAlign: "center" },
  smallCrateQuantity: { position: "absolute", right: 4, bottom: 2, color: "#FFF", fontFamily: "Oldenburg", fontSize: 10, textShadowColor: "#000", textShadowRadius: 2 },
  smallCrateHint: { color: "rgba(240,232,213,0.52)", fontSize: 9, textAlign: "center", marginTop: 7 },
  garbageBinSlot: {
    position: "absolute", right: 12, width: 62, height: 62, zIndex: 225,
    borderRadius: 12, borderWidth: 1.5, borderColor: "rgba(196,148,58,0.55)",
    backgroundColor: "rgba(22,11,3,0.94)", alignItems: "center", justifyContent: "center",
  },
  garbageBinImage: { width: 50, height: 50 },
  storageDropHovered: { borderColor: "#F5F0C8", borderWidth: 2.5, backgroundColor: "rgba(196,148,58,0.28)" },
  garbageConfirmPanel: {
    width: 300, maxWidth: "88%", borderRadius: 18, borderWidth: 1.5,
    borderColor: "rgba(196,148,58,0.58)", backgroundColor: "#160B03", padding: 20,
    alignItems: "center", gap: 10,
  },
  garbageConfirmImage: { width: 62, height: 62 },
  garbageConfirmTitle: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 17 },
  garbageConfirmText: { color: "rgba(240,232,213,0.76)", fontSize: 12, lineHeight: 18, textAlign: "center" },
  garbageConfirmButtons: { flexDirection: "row", gap: 10, marginTop: 4 },
  garbageConfirmButton: { minWidth: 108, paddingVertical: 10, borderRadius: 10, alignItems: "center", borderWidth: 1 },
  garbageCancelButton: { borderColor: "rgba(196,148,58,0.44)", backgroundColor: "rgba(196,148,58,0.10)" },
  garbageDeleteButton: { borderColor: "rgba(205,76,54,0.78)", backgroundColor: "rgba(150,38,24,0.48)" },
  garbageCancelText: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 12 },
  garbageDeleteText: { color: "#FFE8E2", fontFamily: "Oldenburg", fontSize: 12 },

  // Item Info Panel (non-modal, compact, above location bar)
  infoPanel: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 200,
  },
  infoPanelCard: {
    backgroundColor: "rgba(240, 228, 192, 0.97)",
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 14,
    maxWidth: "78%",
    borderWidth: 1.5,
    borderColor: "rgba(196,148,58,0.70)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 8,
    alignItems: "center",
    gap: 3,
  },
  infoPanelName: {
    color: "#2A1000",
    fontSize: 15,
    fontFamily: "Oldenburg",
    letterSpacing: 0.5,
  },
  infoPanelDesc: {
    color: "rgba(42,16,0,0.65)",
    fontSize: 12,
    fontStyle: "italic",
  },

  // Drop-zone highlight: bright border + subtle glow when dragging item over valid slot
  slotHovered: {
    borderColor: "rgba(255,255,220,0.95)",
    borderWidth: 2.5,
    backgroundColor: "rgba(255,255,200,0.12)",
  },

  // Dialog overlay
  dlgBlocker: { zIndex: 500, justifyContent: "flex-end" },
  dialogPanel: {
    backgroundColor: "#160B03",
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 24, paddingTop: 76,
    alignItems: "center", gap: 12,
    borderTopWidth: 1.5, borderTopColor: "rgba(196,148,58,0.35)",
    shadowColor: "#000", shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.7, shadowRadius: 14,
    elevation: 30, zIndex: 501,
  },
  dlgPortraitWrap: {
    position: "absolute", top: -62,
    width: 124, height: 124, borderRadius: 62,
    overflow: "hidden", borderWidth: 3, borderColor: "#C4943A", backgroundColor: "#2C1810",
  },
  dlgPortrait: { width: 124, height: 124 },
  dlgSpeaker: { color: "#C4943A", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 1.2, marginTop: 2 },
  dlgBox: {
    backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 12,
    paddingVertical: 14, paddingHorizontal: 16, width: "100%",
    borderWidth: 1, borderColor: "rgba(196,148,58,0.18)",
  },
  dlgText: { color: "#F0E8D5", fontSize: 16, lineHeight: 25, fontFamily: "RobotoRegular", textAlign: "center" },
  dialogHighlight: { color: "#EF4B43", fontWeight: "900" },
  continueBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "rgba(196,148,58,0.18)", borderRadius: 12,
    paddingVertical: 13, paddingHorizontal: 26,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.35)", marginTop: 4,
  },
  kitchenDialogContinue: { width: "100%", minHeight: 44, justifyContent: "center", marginTop: 0 },
  kitchenContinueIcon: { position: "absolute", right: 18 },
  kitchenChoiceStack: { width: "100%", gap: 8 },
  nameDialogActions: { width: "100%", flexDirection: "row", gap: 8, alignItems: "center" },
  dialogActionRow: { width: "100%", flexDirection: "row", gap: 10, marginTop: 4 },
  dialogContinueBtn: { flex: 1, marginTop: 0 },
  skipDialogBtn: {
    minWidth: 96, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    borderRadius: 12, paddingVertical: 13, paddingHorizontal: 16,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.35)", backgroundColor: "rgba(255,255,255,0.035)",
  },
  skipDialogText: { color: "#C4943A", fontSize: 13, fontFamily: "Oldenburg" },
  confirmBtn: {
    flexGrow: 0,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    width: 118,
    minWidth: 118,
    minHeight: 50,
    paddingHorizontal: 14,
    marginTop: 0,
  },
  continueTxt: { color: "#F5E6C8", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 0.6 },
  btnDisabled: { opacity: 0.4 },
  choiceBtn: {
    width: "100%", backgroundColor: "rgba(196,148,58,0.13)",
    borderRadius: 12, paddingVertical: 13, paddingHorizontal: 20,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.30)", marginTop: 4,
    alignItems: "flex-start",
  },
  choiceTxt: { color: "#F5E6C8", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 0.4 },
  nameInput: {
    backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13, fontSize: 16, color: "#F0E8D5",
    borderWidth: 1, borderColor: "rgba(196,148,58,0.38)",
    flex: 1, minWidth: 0, marginTop: 0, fontFamily: "Oldenburg",
  },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.76)", alignItems: "center", justifyContent: "center" },
  menuPanel: {
    width: 264, backgroundColor: "#160B03", borderRadius: 20, padding: 24,
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)", gap: 2,
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 24,
  },
  panelTitle: { color: "#F5E6C8", fontSize: 18, fontFamily: "Oldenburg", letterSpacing: 1, textAlign: "center" },
  divider: { height: 1, backgroundColor: "rgba(196,148,58,0.22)", marginVertical: 10 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 13, paddingHorizontal: 6, borderRadius: 10 },
  menuRowText: { color: "#F0E8D5", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 0.4 },
  upgradePanel: {
    width: "90%", maxHeight: "84%", backgroundColor: "#160B03", borderRadius: 20, padding: 20,
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)",
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 24,
  },
  upgradeTitleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  upgradeRupert: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: "#C4943A" },
  upgradeSubtitle: { color: "rgba(240,232,213,0.48)", fontSize: 11, fontFamily: "Oldenburg", textAlign: "center", marginTop: 2 },
  rupertUpgradeScroll: { width: "100%", flexShrink: 1 },
  rupertUpgradeScrollContent: { gap: 10, paddingBottom: 8 },
  upgradeCategoryList: { gap: 10, paddingVertical: 4 },
  upgradeCategoryCard: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(196,148,58,0.30)",
  },
  upgradeCategoryCardDisabled: {
    opacity: 0.46,
    backgroundColor: "rgba(105,105,105,0.08)",
    borderColor: "rgba(180,180,180,0.22)",
  },
  upgradeCategoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(196,148,58,0.13)",
  },
  upgradeCategoryImage: { width: 36, height: 36 },
  upgradeCategoryText: { flex: 1, gap: 3 },
  upgradeCategoryTitle: { color: "#F5E6C8", fontSize: 15, fontFamily: "Oldenburg" },
  upgradeCategoryDescription: { color: "rgba(240,232,213,0.55)", fontSize: 11, lineHeight: 16 },
  upgradeCategoryLockedStatus: { alignItems: "center", justifyContent: "center", gap: 3 },
  upgradeCategoryLockedText: { color: "rgba(240,232,213,0.58)", fontSize: 8, fontFamily: "Oldenburg" },
  guestRoomAlertBadge: { width: 23, height: 23, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#B52222", borderWidth: 1.5, borderColor: "#FFB3A7" },
  guestRoomAlertText: { color: "#FFF", fontFamily: "Oldenburg", fontSize: 15, lineHeight: 17 },
  guestRoomIncomeFull: { borderColor: "#D94343", backgroundColor: "rgba(92,24,18,0.82)" },
  upgradeCategoryBack: {
    minHeight: 40,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderCurve: "continuous",
    backgroundColor: "rgba(196,148,58,0.10)",
    borderWidth: 1,
    borderColor: "rgba(196,148,58,0.24)",
  },
  upgradeCategoryBackText: { color: "#E8B84B", fontSize: 12, fontFamily: "Oldenburg" },
  upgradeSectionTitle: { color: "#F5E6C8", fontSize: 16, fontFamily: "Oldenburg", paddingTop: 4, paddingBottom: 2 },
  upgradeCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "rgba(255,255,255,0.04)", borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.24)",
  },
  upgradeCardUnavailable: {
    borderWidth: 1.5,
    borderColor: "rgba(214,67,52,0.92)",
  },
  upgradeCardCompleted: {
    opacity: 0.68,
    backgroundColor: "rgba(0,0,0,0.20)",
  },
  upgradeName: { color: "#C4943A", fontSize: 14, fontFamily: "Oldenburg", marginBottom: 5 },
  upgradeCost: { color: "#F0E8D5", fontSize: 12, fontFamily: "Oldenburg" },
  upgradeRequirements: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  upgradeRequirement: { color: "rgba(240,232,213,0.78)", fontSize: 12, fontFamily: "Oldenburg" },
  upgradeRequirementMissing: { color: "#E0523F", fontWeight: "700" },
  upgradePrice: { alignSelf: "flex-start", marginTop: 2 },
  upgradeOwned: { color: "rgba(240,232,213,0.52)", fontSize: 10, fontFamily: "Oldenburg", marginTop: 5 },
  upgradeOwnedRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 5 },
  upgradeOwnedInline: { color: "rgba(240,232,213,0.52)", fontSize: 10, fontFamily: "Oldenburg" },
  upgradeLockedText: { color: "#C76A52", fontSize: 10, fontFamily: "Oldenburg", marginTop: 5 },
  upgradeBuildBtn: {
    minWidth: 82, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: "rgba(196,148,58,0.20)", borderWidth: 1, borderColor: "rgba(196,148,58,0.48)",
    alignItems: "center",
  },
  upgradeBuildBtnDone: { opacity: 0.55 },
  upgradeBuildBtnDisabled: { opacity: 0.38 },
  upgradeBuildText: { color: "#F5E6C8", fontSize: 12, fontFamily: "Oldenburg" },
  guestAreaUpgradeCard: { marginTop: 10 },
  guestAreaUpgradeContent: { flex: 1 },
  guestAreaProgressRow: { flexDirection: "row", gap: 4, marginTop: 3 },
  guestAreaProgressStep: {
    flex: 1, height: 9, borderRadius: 5,
    backgroundColor: "rgba(196,148,58,0.12)",
    borderWidth: 1, borderColor: "rgba(196,148,58,0.34)",
  },
  guestAreaProgressStepFilled: { backgroundColor: "#C4943A", borderColor: "#E8B84B" },
  upgradeStaminaCostRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 3 },
  upgradeStaminaCost: { color: "#E8B84B", fontSize: 10, fontFamily: "Oldenburg" },
  upgradeMessage: { color: "#C4943A", fontSize: 11, fontFamily: "Oldenburg", textAlign: "center", marginTop: 10 },

  recipePanel: {
    width: "90%", maxHeight: "78%", backgroundColor: "#160B03", borderRadius: 20, padding: 20,
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)", alignItems: "center",
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 24,
  },
  recipeTitleRow: { width: "100%", minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  recipeBookTitleImage: { width: 36, height: 30 },
  upgradeFloatingWrap: { ...StyleSheet.absoluteFill, zIndex: 2100, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  upgradeFloatingText: { color: "#FFF1D2", fontFamily: "Oldenburg", fontSize: 12, textAlign: "center", paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: "#C4943A", backgroundColor: "rgba(28,13,3,0.96)" },
  recipeBackButton: { position: "absolute", left: 0, width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  recipeList: { width: "100%", maxHeight: 430 },
  recipeListContent: { gap: 10, paddingVertical: 4 },
  recipeCategoryGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 10 },
  recipeCategoryCard: {
    width: "48%", minHeight: 142, alignItems: "center", justifyContent: "center", gap: 5,
    padding: 10, borderRadius: 14, borderWidth: 1, borderColor: "rgba(196,148,58,0.32)",
    backgroundColor: "rgba(48,27,7,0.68)",
  },
  recipeCategoryImage: { width: 76, height: 76 },
  recipeUnknownTool: { alignItems: "center", justifyContent: "center" },
  recipeQuestionMark: { color: "#E7C77A", fontFamily: "Oldenburg", fontSize: 64, lineHeight: 76, textAlign: "center" },
  recipeCategoryName: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 12, textAlign: "center" },
  recipeCategoryCount: { color: "rgba(196,148,58,0.78)", fontSize: 9, fontVariant: ["tabular-nums"] },
  recipeRow: {
    width: "100%", minHeight: 78, flexDirection: "row", alignItems: "center", gap: 12,
    padding: 10, borderRadius: 12, borderWidth: 1, borderColor: "rgba(196,148,58,0.28)",
    backgroundColor: "rgba(48,27,7,0.62)",
  },
  recipeImage: { width: 48, height: 48 },
  recipeInfo: { flex: 1, gap: 4 },
  recipeName: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 13 },
  recipeIngredients: { color: "rgba(240,232,213,0.68)", fontSize: 10, lineHeight: 15 },
  recipeEffects: { color: "#C4943A", fontFamily: "Oldenburg", fontSize: 9, lineHeight: 13 },
  recipeEffectsRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  recipeTags: { color: "rgba(130,185,107,0.82)", fontSize: 9, lineHeight: 13 },
  recipeEmpty: { color: "rgba(240,232,213,0.5)", fontSize: 14, fontStyle: "italic", textAlign: "center", lineHeight: 22, marginVertical: 20 },
  closeBtn: {
    alignSelf: "center",
    alignItems: "center",
    minWidth: 132,
    backgroundColor: "rgba(196,148,58,0.16)", borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 24,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.35)", marginTop: 12,
  },
  closeBtnText: { color: "#F5E6C8", fontSize: 14, fontFamily: "Oldenburg", letterSpacing: 0.5 },

});
import { getItemBuffPotency } from "@/src/game/item-system";
