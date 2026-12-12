import CalendarButton from "@/src/components/calendar-button";
import { GARDEN_STORAGE_ITEM_LIMIT, GARDEN_STORAGE_FULL_MESSAGE } from "@/src/game/garden-storage-limits";
import { notifyTavernQuestPrerequisitesChanged } from "@/src/game/tavern-quest-system";
import type { ScrollViewInstance, ViewInstance } from "react-native";
import { useWaterStorage } from "@/src/hooks/use-water-storage";
import WaterLocationHeading from "@/src/components/water-location-heading";
import { loadWaterStorage, refillWaterStorage, consumeStoredWater } from "@/src/game/water-storage";
import React, { useState, useRef, useEffect } from "react";
import { useManagedTimers } from "@/src/hooks/use-managed-timers";
import { UI_NOTIFICATION_DURATION_MS } from "@/src/ui/timings";
import { View, TouchableOpacity, Modal, StyleSheet, ScrollView, Platform, Keyboard, Pressable, Animated as RNAnimated, Image, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from "react-native-reanimated";

import GardenPlot, { GardenPlotData } from "@/src/components/GardenPlot";
import ScrollActivationOverlay from "@/src/components/scroll-activation-overlay";
import { expendScrollUse } from "@/src/game/scroll-system";
import SeedSelectionModal from "@/src/components/seed-selection-modal";
import SceneBackground from "@/src/components/SceneBackground";
import CurrencyHud from "@/src/components/CurrencyHud";
import { useAudioManager } from "@/src/audio/AudioProvider";
import {
  SHARED_RESOURCE_DEFAULTS,
  RESOURCE_NAMES,
  CORE_MATERIAL_IDS,
  SHARED_RESOURCES_KEY,
  type SharedResources,
} from "@/src/game/shared-resources";
import PlayerBag, { BagIconButton } from "@/src/components/PlayerBag";
import { loadLogbook, limitLogbook, type LogEntry, LOGBOOK_KEY } from "@/src/game/logbook";
import ActivityBar from "@/src/components/ActivityBar";
import StatusModal from "@/src/components/StatusModal";
import QuestBookButton from "@/src/components/quest-book";
import PortraitBubble, { portraitBubbleTop } from "@/src/components/portrait-bubble";
import {
  DiningGuestCountBadge,
  LocationStatusBadge,
  notifyLocationStatusChanged,
  useLocationStatusBadges,
} from "@/src/components/location-status-badges";
import {
  PLAYER_BAG_KEY, DEFAULT_BAG, planAddToBag,
  BAG_INSPECTED_KEY,
  normalizePlayerBagData,
  type PlayerBagData, type BagItem,
} from "@/src/game/item-system";
import {
  PLAYER_STATS_KEY, DEFAULT_PLAYER_STATS,
  calcEffectiveStaminaCost,
  getActiveStaminaBuffReduction,
  getEffectiveEndurance,
  normalizePlayerStats,
  type PlayerStats,
} from "@/src/game/player-stats";
import type { ActivityId } from "@/src/game/activity-config";
import { createSnapshot, discardRuntimeAndRestore } from "@/src/game/save-manager";
import {
  guestTutorialHasReached,
  guestTutorialKeepsRupertInDining,
  guestTutorialRupertHasLeftGarden,
  loadGuestTutorialIntroStep,
} from "@/src/game/guest-tutorial";
import { loadPostGuestTutorialState } from "@/src/game/post-guest-tutorial";
import { ensureAssetReady } from "@/src/assets/AssetManager";
import {
  subscribeGardenPlayerThought,
  subscribeGardenRuntimeRefresh,
} from "@/src/game/garden-runtime-context";
import { commitHarvestBag } from "@/src/game/garden-harvest";
import { addKarmaPoints } from "@/src/game/progression";
import { recordTitheHarvest } from "@/src/game/tithe-system";
import { setPlaytimePaused } from "@/src/game/playtime-tracker";
import { loadExploreNavigationUnlocked } from "@/src/game/travel-system";
import {
  createGardenPlotFromSeed,
  createEmptyGardenPlot,
  createHarvestBagForCrop,
  gardenPlotStorageKey,
  normalizeGardenSeedId,
  type GardenPlotNumber,
} from "@/src/game/garden-crop-system";
import {
  getGardenFertilizerConfig,
  normalizeGardenFertilizerId,
} from "@/src/game/garden-fertilizer-system";
import { normalizeGardenInventory } from "@/src/game/tavern-return-storage";
import {
  DEFAULT_PLAYER_AVATAR_ID,
  PLAYER_AVATAR_KEY,
  getPlayerAvatarForStamina,
  normalizePlayerAvatarId,
  type PlayerAvatarId,
} from "@/src/game/player-avatar";

// ─── Storage keys ─────────────────────────────────────────────────────────────

const GSK = {
  STAMINA:            "@game:stamina",
  LIFE:               "@game:life",
  PLAYER_NAME:        "@game:player_name",
  DAY_INDEX:          "@game:day_index",
  STAMINA_SPENT_TODAY:"@game:stamina_spent_today",
  HAS_ENTERED:        "@garden:has_entered",
  HAS_SEEN_INTRO:     "@garden:has_seen_introduction",
  HAS_WATERED:        "@garden:has_watered_tutorial",
  HAS_PULLED_WEEDS:   "@garden:has_pulled_weeds_tutorial",
  HAS_FERTILIZED:     "@garden:has_fertilized_tutorial",
  MIN_TASK_DONE:      "@garden:minimum_task_complete",
  TUT_COMPLETE:       "@garden:tutorial_complete",
  TUT_STATE:          "@garden:tutorial_state",
  PLOT_DATA:          "@garden:plot_01_data",
  INVENTORY:          "@garden:inventory",
  SEL_FERTILIZER:     "@garden:selected_fertilizer",
  // Tuesday flags
  BAG_UNLOCKED:       "@garden:inventory_bag_unlocked",
  HAS_HARVESTED:      "@garden:has_harvested_tutorial_herbs",
  HARVEST_YIELD:      "@garden:harvested_tutorial_yield",
  HAS_BUCKET:         "@garden:has_received_bucket",
  ACTIVITY_BAR:       "@garden:activity_bar_unlocked",
  HAS_WATER:          "@garden:has_fetched_tutorial_water",
  CRAFTING_READY:     "@garden:crafting_tutorial_ready",
  SAVE_LOCATION:      "@game:save_location",
} as const;

// ─── Types ────────────────────────────────────────────────────────────────────

type GTState =
  | "LOADING"
  | "GARDEN_PLOT_APPEARING"
  | "GARDEN_INTRO_DIALOG_1"
  | "GARDEN_INTRO_DIALOG_2"
  | "GARDEN_INTRO_DIALOG_3"
  | "GARDEN_PLOT_INTERACTIVE"
  | "GARDEN_MINIMUM_TASK_COMPLETE"
  | "GARDEN_TUTORIAL_COMPLETE"
  | "IDLE"
  // Tuesday flow
  | "INVENTORY_BAG_GIFT"
  | "WAITING_FOR_BAG_INSPECTION"
  | "TUTORIAL_HARVEST_AVAILABLE"
  | "TUTORIAL_HARVEST_IN_PROGRESS"
  | "TUTORIAL_HARVEST_COMPLETE"
  | "BUCKET_GIFT"
  | "ACTIVITY_BAR_UNLOCKED"
  | "WAITING_FOR_WELL_ACTION"
  | "TUTORIAL_WATER_FETCHED"
  | "GARDEN_REPLANTING_AVAILABLE"
  | "READY_TO_RETURN_TO_KITCHEN"
  | "RETURNING_TO_KITCHEN_FOR_CRAFTING";

type BubblePolicy = "BLOCK_ALL" | "ALLOW_ITEM" | "GARDEN_PROMPT";
interface BubbleConfig {
  text: string;
  speaker: string;
  policy: BubblePolicy;
  highlightedPhrases?: readonly string[];
}

type LRect = { x: number; y: number; w: number; h: number };

// ─── Garden Inventory types ────────────────────────────────────────────────────

export type InventoryItem = {
  id: string;
  itemType: string;
  name: string;
  quantity: number;
  // For bag_herb type (future crafting)
  containedItem?: string;
  containedQuantity?: number;
};

// ─── Location data ────────────────────────────────────────────────────────────

const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;

// ─── Assets ───────────────────────────────────────────────────────────────────

const IMG = {
  garden:      require("../assets/images/garden1.webp"),
  rupert:      require("../assets/images/rupert.png"),
  rupertsad:   require("../assets/images/rupertsad.png"),
  rupertlaugh: require("../assets/images/rupertlaugh.png"),
  avLaugh:     require("../assets/images/avatar1_laugh.png"),
  avNormal:    require("../assets/images/avatar1_normal.png"),
  avSad:       require("../assets/images/avatar1_sad.png"),
  avTired:     require("../assets/images/avatar1_tired.png"),
  avSick:      require("../assets/images/avatar1_sick.png"),
  bag_herb:    require("../assets/images/bag_herb.png"),
  bag_carrot:  require("../assets/images/bag_carrot.png"),
  bag_onion:   require("../assets/images/bag_onion.png"),
  bag_potato:  require("../assets/images/bag_potato.png"),
  bag_lettuce: require("../assets/images/bag_lettuce.png"),
  bag_cucumber: require("../assets/images/bag_cucumber.png"),
  bag_spinach: require("../assets/images/bag_spinach.png"),
  bag_tomato: require("../assets/images/bag_tomato.png"),
  bag_pumpkin: require("../assets/images/bag_pumpkin.png"),
  bucket:      require("../assets/images/bucket.png"),
  bucketwater: require("../assets/images/bucketwater.png"),
  getwater:    require("../assets/images/getwater.png"),
  getwood:     require("../assets/images/getwood.png"),
  getstone:    require("../assets/images/getstone.png"),
  wood:        require("../assets/images/wood.png"),
  stone:       require("../assets/images/stone.png"),
  workout1:    require("../assets/images/workout1.png"),
  workout2:    require("../assets/images/workout2.png"),
  // Location bar icons
  loc_kitchen:   require("../assets/images/gotokitchen.png"),
  loc_dining:    require("../assets/images/gotodining.png"),
  loc_dormitory: require("../assets/images/gotodormitory.png"),
  loc_mail:      require("../assets/images/gotomail.png"),
  loc_explore:   require("../assets/images/goexplore.png"),
  loc_storage:   require("../assets/images/gotostorage.png"),
  standard_fertilizer: require("../assets/images/fertilizer.png"),
  premium_fertilizer: require("../assets/premiumfertilizer.png"),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function avatarSrc(avatarId: PlayerAvatarId, st: number, level: number) {
  return getPlayerAvatarForStamina(avatarId, st, level);
}
function rupertSrc(p: "normal" | "sad" | "laugh") {
  return p === "sad" ? IMG.rupertsad : p === "laugh" ? IMG.rupertlaugh : IMG.rupert;
}

// ─── Default data ─────────────────────────────────────────────────────────────

const DEFAULT_INVENTORY: InventoryItem[] = [
  { id: "seed_herb",           itemType: "seed",        name: "Herb Seed",            quantity: 5 },
  { id: "standard_fertilizer", itemType: "fertilizer",  name: "Standard Fertilizer",  quantity: 5 },
];

function normalizeGardenInventoryIds(value: unknown): InventoryItem[] {
  const compacted = normalizeGardenInventory(value) as InventoryItem[];
  const normalized: InventoryItem[] = [];
  const stackIndexes = new Map<string, number>();

  for (const item of compacted) {
    let nextItem = item;
    if (item.itemType === "seed") {
      nextItem = { ...item, id: normalizeGardenSeedId(item.id) ?? item.id };
    } else if (item.itemType === "fertilizer") {
      nextItem = { ...item, id: normalizeGardenFertilizerId(item.id) ?? item.id };
    }

    if (nextItem.itemType === "seed" || nextItem.itemType === "fertilizer") {
      const stackKey = `${nextItem.itemType}:${nextItem.id}`;
      const existingIndex = stackIndexes.get(stackKey);
      if (existingIndex !== undefined) {
        normalized[existingIndex].quantity = Math.min(
          Number.MAX_SAFE_INTEGER,
          normalized[existingIndex].quantity + nextItem.quantity,
        );
        continue;
      }
      stackIndexes.set(stackKey, normalized.length);
    }
    normalized.push(nextItem);
  }
  return normalized;
}

const TUTORIAL_PLOT_INITIAL: GardenPlotData = {
  id: "garden_plot_01",
  plotType: "small",
  upgradeLevel: 1,
  yieldUpgradeLevel: 0,
  status: "growing",
  cropType: "herb",
  cropAsset: "bed_herb",
  seedItemId: "seed_herb",
  totalGrowthDays: 2,
  completedGrowthDays: 1,
  remainingGrowthDays: 1,
  progressPercent: 50,
  wateredToday: false,
  weedsPulledToday: false,
  fertilizedToday: false,
  fertilizerTypeUsedToday: null,
  consecutiveUnwateredDays: 0,
  baseYield: 5,
  accumulatedWeedYieldBonus: 0,
  accumulatedFertilizerYieldBonus: 0,
  readyToHarvest: false,
  withered: false,
};

// ─── Timings ──────────────────────────────────────────────────────────────────

const STA_MS         = 800;
const FLOAT_MS       = 2200;   // centralized float duration (slower/softer)
const FLOAT_RISE_PX  = 32;     // px to rise
const FLOAT_FADE_IN  = 200;    // ms fade-in
const FLOAT_FADE_OUT = 400;    // ms fade-out

// ─── Component ────────────────────────────────────────────────────────────────

export default function GardenScreen() {
  const {
    setManagedTimeout: setTimeout,
    clearManagedTimeout: clearTimeout,
    setManagedInterval: setInterval,
    clearManagedInterval: clearInterval,
  } = useManagedTimers();
  const router = useRouter();
  const { guestCount, mailboxUnread, merchantPresent, receptionistPresent, sleepReady } = useLocationStatusBadges();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [playerAvatarId, setPlayerAvatarId] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR_ID);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PLAYER_AVATAR_KEY)
      .then((raw) => { if (active) setPlayerAvatarId(normalizePlayerAvatarId(raw)); })
      .catch(() => {});
    return () => { active = false; };
  }, [clearTimeout, clearInterval]);

  // ── Audio
  const audioManager = useAudioManager();
  const { crossfadeTo } = audioManager;

  // Restore the Garden theme whenever this retained stack screen regains focus.
  useFocusEffect(
    React.useCallback(() => {
      crossfadeTo('garden', 3000);
    }, [crossfadeTo]),
  );

  // ── HUD state
  const [staminaCurrent, setStaminaCurrent] = useState(40);
  const [staminaDisplay, setStaminaDisplay] = useState(40);
  const staminaCurrentRef = useRef(40);
  const [lifeCurrent, setLifeCurrent] = useState(15);
  // Daily stamina-spend tracker (reset to 0 each new day after sleep)
  const [staminaSpentToday, setStaminaSpentToday] = useState(0);
  const staminaSpentTodayRef = useRef(0);

  // ── Day
  const [dayIdx, setDayIdx] = useState(0);

  // ── Logbook (shared with kitchen.tsx via AsyncStorage)
  const [logbook, setLogbook] = useState<LogEntry[]>([]);
  const [showLogbook, setShowLogbook] = useState(false);
  const [emptyWaterPulse, setEmptyWaterPulse] = useState(0);
  const logbookScrollRef = useRef<ScrollViewInstance>(null);

  // ── Portraits
  const [rupertPortrait, setRupertPortrait] = useState<"normal" | "sad" | "laugh">("normal");
  // Guest-service restrictions end at service_complete, but Rupert never returns
  // to the Garden portrait slot after leaving to greet the first guest.
  const [rupertInDining, setRupertInDining] = useState(false);
  const [rupertAwayFromGarden, setRupertAwayFromGarden] = useState(true);
  const [secondPlotUnlocked, setSecondPlotUnlocked] = useState(false);
  const [thirdPlotUnlocked, setThirdPlotUnlocked] = useState(false);
  const [fourthPlotUnlocked, setFourthPlotUnlocked] = useState(false);
  const [plotYieldUpgradeLevels, setPlotYieldUpgradeLevels] = useState<Record<string, number>>({});
  const [diningUnlocked, setDiningUnlocked] = useState(false);
  const [coreTravelUnlocked, setCoreTravelUnlocked] = useState(false);
  const [exploreUnlocked, setExploreUnlocked] = useState(false);

  // Guest progression refresh: Dining opens at dining_prompt;
  // Dormitory becomes normal travel after service_complete.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      Promise.all([loadGuestTutorialIntroStep(), loadExploreNavigationUnlocked()])
        .then(([step, exploreAvailable]) => {
if (!active) return;
setDiningUnlocked(guestTutorialHasReached(step, "dining_prompt"));
setCoreTravelUnlocked(guestTutorialHasReached(step, "service_complete"));
setRupertInDining(guestTutorialKeepsRupertInDining(step));
setRupertAwayFromGarden(guestTutorialRupertHasLeftGarden(step));
setExploreUnlocked(exploreAvailable);
        })
        .catch(() => {});
      return () => { active = false; };
    }, []),
  );

  // ── Tutorial state machine
  const [gts, setGts] = useState<GTState>("LOADING");
  const gtsRef = useRef<GTState>("LOADING");

  // ── Plot
  const [plotData, setPlotData] = useState<GardenPlotData>(TUTORIAL_PLOT_INITIAL);
  const [harvestScrollRevision, setHarvestScrollRevision] = useState(0);
  const [scrollActivationKey, setScrollActivationKey] = useState(0);
  const harvestScrollBusyRef = useRef(false);

  // ── Inventory + fertilizer
  const [inventory, setInventory] = useState<InventoryItem[]>(DEFAULT_INVENTORY);
  const [selectedFertilizer, setSelectedFertilizer] = useState<string>("standard_fertilizer");

  const actionLocked = useRef(false);
  const staminaCountTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Player bag ref (prevents stale closures in async gift flows)
  const playerBagRef = useRef<PlayerBagData>(DEFAULT_BAG);

  // ── Shared resources (for Materials display in storage)
  const [sharedResources, setSharedResources] = useState<SharedResources>(SHARED_RESOURCE_DEFAULTS);

  // ── Player Bag & Stats (Tuesday+)
  const [playerBag, setPlayerBag] = useState<PlayerBagData>(DEFAULT_BAG);
  const [playerStats, setPlayerStats] = useState<PlayerStats>(DEFAULT_PLAYER_STATS);
  const [bagOpen, setBagOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [activityBarVisible, setActivityBarVisible] = useState(false);
  const harvestLocked = useRef(false);
  const wellLocked = useRef(false);
  const woodLocked = useRef(false);
  const stoneLocked = useRef(false);
  const bagGiftLocked = useRef(false);
  const questGardenTargetRef = useRef<ViewInstance>(null);
  const bucketGiftLocked = useRef(false);

  // ── Flying item overlay (harvest, bucket, well animations)
  const rootRef         = useRef<ViewInstance>(null);
  const bagIconViewRef  = useRef<ViewInstance>(null);
  const cropAreaViewRef = useRef<ViewInstance>(null);
  const auxiliaryCropAreaRefs = useRef<Record<number, ViewInstance | null>>({ 2: null, 3: null, 4: null });
  const [activityBarH, setActivityBarH] = useState(70);

  // Single flying item overlay — always rendered (opacity driven by animation)
  type FlyTarget = { ex: number; ey: number; onDone?: () => void };
  const [flyImg, setFlyImg] = useState<ImageSourcePropType | null>(null);
  const pendingFlyRef = useRef<FlyTarget | null>(null);
  const flyX        = useSharedValue(0);
  const flyY        = useSharedValue(0);
  const flyScale    = useSharedValue(1);
  const flyOpacity  = useSharedValue(0);

  // ── Action flash overlays (getwater / getwood / getstone)
  type ActionFlash = {
    key: string;
    image: number;
    opacityAnim: RNAnimated.Value;
    translateYAnim: RNAnimated.Value;
    plusText?: string;  // optional green reward text (e.g. "+1")
  };
  const [actionFlashes, setActionFlashes] = useState<ActionFlash[]>([]);

  // ── Workout overlay state
  const [workoutState, setWorkoutState] = useState<"none" | "phase1" | "phase2">("none");
  const workoutLocked = useRef(false);

  const flyAnimStyle = useAnimatedStyle(() => ({
    position: "absolute" as const,
    left: flyX.value - 28,
    top:  flyY.value - 28,
    width: 56,
    height: 56,
    opacity:   flyOpacity.value,
    transform: [{ scale: flyScale.value }],
    zIndex: 600,
  }));

  // Seed planting modal
  const [seedModalVisible, setSeedModalVisible] = useState(false);
  const [selectedSeedId, setSelectedSeedId] = useState<string | null>(null);
  const [plantBusy, setPlantBusy] = useState(false);
  // Float anim (well/activity)
  const [floatMsg, setFloatMsg] = useState<string | null>(null);
  // Bag inspected state
  const [bagInspected, setBagInspected] = useState(false);

  // ── UI modals
  const [showMenu, setShowMenu] = useState(false);

  useEffect(() => {
    void setPlaytimePaused(showMenu);
    return () => { void setPlaytimePaused(false); };
  }, [showMenu]);
  const [showStorage, setShowStorage] = useState(false);
  const waterStorage = useWaterStorage();
  const [waterStorageInspected, setWaterStorageInspected] = useState(false);
  const storagePulse = useRef(new RNAnimated.Value(1)).current;
  useEffect(() => {
    if (gts !== "WAITING_FOR_WELL_ACTION" || waterStorageInspected) return;
    const animation = RNAnimated.loop(RNAnimated.sequence([
      RNAnimated.timing(storagePulse, { toValue: 1.15, duration: 600, useNativeDriver: true }),
      RNAnimated.timing(storagePulse, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]));
    animation.start();
    return () => { animation.stop(); storagePulse.setValue(1); };
  }, [gts, waterStorageInspected, storagePulse]);
  const [showTearOut, setShowTearOut] = useState(false);

  // ── Bubble (Rupert speech bubble)
  const [bubble, setBubble] = useState<BubbleConfig | null>(null);
  const bubbleDoneRef = useRef<(() => void) | null>(null);
  const bubbleTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Player thought bubble
  const [playerBubble, setPlayerBubble] = useState<string | null>(null);
  const playerBubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Header/layout heights (for bubble positioning)
  const [headerH, setHeaderH] = useState(0);
  const [locationBarH, setLocationBarH] = useState(60);

  // ── Portrait layout refs
  const playerPortraitRef  = useRef<ViewInstance>(null);
  const rupertPortraitRef  = useRef<ViewInstance>(null);
  const portraitLayouts = useRef<{ player: LRect | null; rupert: LRect | null }>({
    player: null, rupert: null,
  });

  // ── Animated values
  const barWidthSV   = useSharedValue(0);
  const staminaSV    = useSharedValue(40);
  const staminaMaxSV = useSharedValue(DEFAULT_PLAYER_STATS.maximumStamina);
  const plotOpacity  = useSharedValue(0);
  const staFloatY    = useSharedValue(0);
  const staFloatOp   = useSharedValue(0);
  const [floatText, setFloatText] = useState("-2");

  // ── Animated styles
  const staminaFillStyle = useAnimatedStyle(() => ({
    width: Math.min(1, staminaSV.value / staminaMaxSV.value) * barWidthSV.value,
  }));
  const plotOpacityStyle = useAnimatedStyle(() => ({ opacity: plotOpacity.value }));
  const staFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: staFloatY.value }],
    opacity: staFloatOp.value,
  }));

  // ─────────────────────────────────────────────────────────────────────────
  // Sync gtsRef
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => { gtsRef.current = gts; }, [gts]);
  useEffect(() => { staminaCurrentRef.current = staminaCurrent; }, [staminaCurrent]);
  useEffect(() => { staminaSpentTodayRef.current = staminaSpentToday; }, [staminaSpentToday]);
  useEffect(() => {
    staminaMaxSV.value = playerStats.maximumStamina;
  }, [playerStats.maximumStamina, staminaMaxSV]);
  // Keep bag ref in sync to prevent stale closures in async gift flows
  useEffect(() => { playerBagRef.current = playerBag; }, [playerBag]);

  // 2nd Plot actions persist their own plot data directly. Sync only the shared
  // Garden values they can affect so the room never needs to remount/reset scroll.
  useEffect(() => {
    let active = true;

    const syncRuntimeValues = () => {
      void (async () => {
        const [rawStats, rawSta, rawSpent, rawInv, rawBag] = await Promise.all([
          AsyncStorage.getItem(PLAYER_STATS_KEY),
          AsyncStorage.getItem(GSK.STAMINA),
          AsyncStorage.getItem(GSK.STAMINA_SPENT_TODAY),
          AsyncStorage.getItem(GSK.INVENTORY),
          AsyncStorage.getItem(PLAYER_BAG_KEY),
        ]);
        if (!active) return;

        let nextStats = DEFAULT_PLAYER_STATS;
        if (rawStats) {
          try { nextStats = normalizePlayerStats(JSON.parse(rawStats)); } catch { /* default */ }
        }
        setPlayerStats(nextStats);
        staminaMaxSV.value = nextStats.maximumStamina;

        if (rawSta !== null) {
          const nextStamina = Math.max(parseInt(rawSta, 10) || 0, 0);
          staminaCurrentRef.current = nextStamina;
          setStaminaCurrent(nextStamina);
          setStaminaDisplay(nextStamina);
          staminaSV.value = nextStamina;
        }

        if (rawSpent !== null) {
          const nextSpent = Math.max(0, parseInt(rawSpent, 10) || 0);
          staminaSpentTodayRef.current = nextSpent;
          setStaminaSpentToday(nextSpent);
        }

        if (rawInv) {
          try {
            const repairedInventory = normalizeGardenInventoryIds(rawInv);
            setInventory(repairedInventory);
            if (JSON.stringify(repairedInventory) !== rawInv) {
              await AsyncStorage.setItem(GSK.INVENTORY, JSON.stringify(repairedInventory));
            }
          } catch { /* keep current */ }
        }

        if (rawBag) {
          try {
            const nextBag = normalizePlayerBagData(JSON.parse(rawBag));
            playerBagRef.current = nextBag;
            setPlayerBag(nextBag);
          } catch { /* keep current */ }
        }
      })().catch(() => {});
    };

    const unsubscribe = subscribeGardenRuntimeRefresh(syncRuntimeValues);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [staminaMaxSV, staminaSV]);

  // ─────────────────────────────────────────────────────────────────────────
  // Fly animation: starts AFTER React renders the image (prevents invisible start)
  // Phases: appear → hold → fly → shrink+fade
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!flyImg || !pendingFlyRef.current) return;
    const { ex, ey, onDone } = pendingFlyRef.current;
    pendingFlyRef.current = null;

    const APPEAR_MS = 280;  // fade-in at source
    const HOLD_MS   = 200;  // hold before flight
    const FLY_MS    = 1100; // flight to destination
    const SHRINK_MS = 300;  // fade/shrink at destination

    // Phase 1: Appear at source
    flyOpacity.value = 0;
    flyScale.value   = 1.0;
    flyOpacity.value = withTiming(1, { duration: APPEAR_MS });

    // Phase 2+3: Hold then fly
    const t1 = setTimeout(() => {
      flyX.value     = withTiming(ex, { duration: FLY_MS });
      flyY.value     = withTiming(ey, { duration: FLY_MS });
      flyScale.value = withTiming(0.1, { duration: FLY_MS });

      // Phase 4: Shrink/fade near end of flight
      const t2 = setTimeout(() => {
        flyOpacity.value = withTiming(0, { duration: SHRINK_MS }, (done) => {
          if (done) {
            runOnJS(setFlyImg)(null);
            if (onDone) runOnJS(onDone)();
          }
        });
      }, FLY_MS - SHRINK_MS);
      return () => clearTimeout(t2);
    }, APPEAR_MS + HOLD_MS);
    return () => clearTimeout(t1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyImg]);

  // ─────────────────────────────────────────────────────────────────────────
  // Keyboard (for any future input, consistent with kitchen)
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s = Keyboard.addListener(showEvt, () => {});
    const h = Keyboard.addListener(hideEvt, () => {});
    return () => { s.remove(); h.remove(); };
  }, []);

  // ─────────────────────────────────────────────────────────────────────────
  // Mount: load saved garden state
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const guestTutorialStep = await loadGuestTutorialIntroStep();
        setRupertInDining(guestTutorialKeepsRupertInDining(guestTutorialStep));
        setRupertAwayFromGarden(guestTutorialRupertHasLeftGarden(guestTutorialStep));
        const postGuestState = await loadPostGuestTutorialState();
        setSecondPlotUnlocked(postGuestState.secondPlotUnlocked);
        setThirdPlotUnlocked(postGuestState.thirdPlotUnlocked);
        setFourthPlotUnlocked(postGuestState.fourthPlotUnlocked);
        setPlotYieldUpgradeLevels(postGuestState.plotYieldUpgradeLevels);

        // Load logbook (shared with kitchen.tsx)
        const lb = await loadLogbook();
        setLogbook(lb);

        // Load player stats before current values so upgraded maxima are respected.
        let loadedStats = DEFAULT_PLAYER_STATS;
        const rawStats = await AsyncStorage.getItem(PLAYER_STATS_KEY);
        if (rawStats) {
          try { loadedStats = normalizePlayerStats(JSON.parse(rawStats)); } catch { /* default */ }
        }
        setPlayerStats(loadedStats);
        staminaMaxSV.value = loadedStats.maximumStamina;

        // Load stamina
        const rawSta = await AsyncStorage.getItem(GSK.STAMINA);
        const sta = rawSta ? Math.max(parseInt(rawSta, 10), 0) : 40;
        staminaCurrentRef.current = sta;
        setStaminaCurrent(sta);
        setStaminaDisplay(sta);
        staminaSV.value = sta;

        // Load daily stamina spend tracker
        const rawSpent = await AsyncStorage.getItem(GSK.STAMINA_SPENT_TODAY);
        const spent = rawSpent ? Math.max(0, parseInt(rawSpent, 10)) : 0;
        staminaSpentTodayRef.current = spent;
        setStaminaSpentToday(spent);

        // Load life
        const rawLife = await AsyncStorage.getItem(GSK.LIFE);
        const lf = rawLife ? Math.min(Math.max(parseInt(rawLife, 10), 0), loadedStats.maximumLife) : 15;
        setLifeCurrent(lf);

        // Load shared resources (for Materials display)
        const rawRes = await AsyncStorage.getItem(SHARED_RESOURCES_KEY);
        if (rawRes) {
          try { setSharedResources({ ...SHARED_RESOURCE_DEFAULTS, ...JSON.parse(rawRes) }); } catch { /* default */ }
        }

        // Load player bag
        const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
        if (rawBag) { try { setPlayerBag(normalizePlayerBagData(JSON.parse(rawBag))); } catch { /* default */ } }

        // Bag pulse is a one-time tutorial cue. Once the bag was inspected after
        // receiving it, every later Garden visit must restore that persisted state.
        const inspectedBag = await AsyncStorage.getItem(BAG_INSPECTED_KEY);
        setBagInspected(inspectedBag === "true");

        // Load day
        const rawDay = await AsyncStorage.getItem(GSK.DAY_INDEX);
        const di = rawDay !== null ? parseInt(rawDay, 10) : 0;
        setDayIdx(di);

        // Load inventory
        const rawInv = await AsyncStorage.getItem(GSK.INVENTORY);
        if (rawInv) {
          try {
            const repairedInventory = normalizeGardenInventoryIds(rawInv);
            setInventory(repairedInventory);
            if (JSON.stringify(repairedInventory) !== rawInv) {
              await AsyncStorage.setItem(GSK.INVENTORY, JSON.stringify(repairedInventory));
            }
          } catch { /* use default */ }
        } else {
          const initialInventory = DEFAULT_INVENTORY.map((item) => ({ ...item }));
          await AsyncStorage.setItem(GSK.INVENTORY, JSON.stringify(initialInventory));
          setInventory(initialInventory);
        }

        // Load selected fertilizer
        const rawFert = await AsyncStorage.getItem(GSK.SEL_FERTILIZER);
        if (rawFert) setSelectedFertilizer(normalizeGardenFertilizerId(rawFert) ?? "standard_fertilizer");

        // Load plot data
        const rawPlot = await AsyncStorage.getItem(GSK.PLOT_DATA);
        if (rawPlot) {
          try {
            setPlotData({
              ...JSON.parse(rawPlot),
              yieldUpgradeLevel: postGuestState.plotYieldUpgradeLevels.garden_plot_01 ?? 0,
            });
          } catch { /* use default */ }
        } else {
          setPlotData((current) => ({
            ...current,
            yieldUpgradeLevel: postGuestState.plotYieldUpgradeLevels.garden_plot_01 ?? 0,
          }));
        }

        // Check intro seen
        const seenIntro = await AsyncStorage.getItem(GSK.HAS_SEEN_INTRO);
        if (seenIntro !== "true") {
          // First visit: plot appears, then intro bubbles
          setGardenState("GARDEN_PLOT_APPEARING");
          plotOpacity.value = 0;
          setTimeout(() => {
            plotOpacity.value = withTiming(1, { duration: 700 }, (done) => {
              if (done) runOnJS(showIntroBubble1)();
            });
          }, 300);
        } else {
          // Returning: restore tutorial state
          const rawTutState = await AsyncStorage.getItem(GSK.TUT_STATE);
          const tutComplete  = await AsyncStorage.getItem(GSK.TUT_COMPLETE);
          plotOpacity.value = 1;

          // ── Tuesday flow detection ──────────────────────────────────────────
          const bagUnlocked = await AsyncStorage.getItem(GSK.BAG_UNLOCKED);
          const hasHarvested = await AsyncStorage.getItem(GSK.HAS_HARVESTED);
          const hasBucket = await AsyncStorage.getItem(GSK.HAS_BUCKET);
          const activityBar = await AsyncStorage.getItem(GSK.ACTIVITY_BAR);
          const hasWater = await AsyncStorage.getItem(GSK.HAS_WATER);
          const cookingDone = await AsyncStorage.getItem("@kitchen:cooking_tutorial_done");

          // Once the Cooking Tutorial is finished, every old Tuesday Garden gate is over.
          // Keep unlocked UI, but restore the room as ordinary free-play instead of
          // demanding another Bucket of Water on every later visit.
          if (cookingDone === "true") {
            setActivityBarVisible(activityBar === "true");
            if (bagUnlocked === "true") {
              setPlayerBag(prev => ({ ...prev, unlocked: true }));
            }
            setGardenState("IDLE");
          } else if (activityBar === "true") {
            setActivityBarVisible(true);
            // Restore bag unlock
            if (bagUnlocked === "true") {
              setPlayerBag(prev => ({ ...prev, unlocked: true }));
            }
            if (hasWater === "true") {
              setGardenState("TUTORIAL_WATER_FETCHED");
            } else {
              setGardenState("WAITING_FOR_WELL_ACTION");
            }
          } else if (hasBucket === "true") {
            // Has bucket but no activity bar yet? Restart bucket gift
            if (bagUnlocked === "true") {
              setPlayerBag(prev => ({ ...prev, unlocked: true }));
            }
            setActivityBarVisible(true);
            setGardenState("ACTIVITY_BAR_UNLOCKED");
          } else if (hasHarvested === "true") {
            if (bagUnlocked === "true") setPlayerBag(prev => ({ ...prev, unlocked: true }));
            setGardenState("TUTORIAL_HARVEST_COMPLETE");
            // Trigger bucket gift if not done
            setTimeout(() => startBucketGiftFlow(), 800);
          } else if (bagUnlocked === "true" || di >= 1) {
            // Either already unlocked (bag inspection pending/done) OR first Tuesday entry
            if (bagUnlocked === "true") {
              setPlayerBag(prev => ({ ...prev, unlocked: true }));
              const inspected = await AsyncStorage.getItem(BAG_INSPECTED_KEY);
              if (inspected === "true") {
                setBagInspected(true);
                setGardenState("TUTORIAL_HARVEST_AVAILABLE");
              } else {
                setGardenState("WAITING_FOR_BAG_INSPECTION");
              }
            } else {
              // First Tuesday entry – start bag gift
              setGardenState("INVENTORY_BAG_GIFT");
              // Tuesday: bag gift fires immediately on garden entry
              setTimeout(() => startBagGiftFlow(), 150);
            }
          } else if (tutComplete === "true") {
            setGardenState("IDLE");
          } else if (rawTutState === "GARDEN_MINIMUM_TASK_COMPLETE") {
            setGardenState("GARDEN_MINIMUM_TASK_COMPLETE");
          } else {
            setGardenState("GARDEN_PLOT_INTERACTIVE");
          }
        }
      } catch {
        setGardenState("GARDEN_PLOT_INTERACTIVE");
        plotOpacity.value = 1;
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup
  useEffect(() => {
    return () => {
      if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
      if (playerBubbleTimer.current) clearTimeout(playerBubbleTimer.current);
      if (staminaCountTimer.current) clearInterval(staminaCountTimer.current);
    };
  }, [clearTimeout, clearInterval]);

  // ─────────────────────────────────────────────────────────────────────────
  // Measure portrait layouts (for bubble positioning)
  // ─────────────────────────────────────────────────────────────────────────
  function measurePortraits() {
    playerPortraitRef.current?.measureInWindow((x, y, w, h) => {
      portraitLayouts.current.player = { x, y, w, h };
    });
    rupertPortraitRef.current?.measureInWindow((x, y, w, h) => {
      portraitLayouts.current.rupert = { x, y, w, h };
    });
  }

  type RootCenter = { cx: number; cy: number };

  // The flying overlay is positioned relative to this screen's root. Pointer
  // hit-testing still uses window coordinates, while flights use root-local
  // centers so safe-area and host-view offsets cannot shift their endpoints.
  function measureCenterInRoot(view: ViewInstance | null, fallback: RootCenter): Promise<RootCenter> {
    return new Promise((resolve) => {
      const root = rootRef.current;
      if (!view || !root) {
        resolve(fallback);
        return;
      }
      view.measureLayout(
        root,
        (x, y, w, h) => resolve({ cx: x + w / 2, cy: y + h / 2 }),
        () => view.measureInWindow((x, y, w, h) => {
          root.measureInWindow((rootX, rootY) => {
            resolve({ cx: x + w / 2 - rootX, cy: y + h / 2 - rootY });
          });
        }),
      );
    });
  }

  useEffect(() => {
    const t = setTimeout(measurePortraits, 500);
    return () => clearTimeout(t);
  }, [W, H, insets.top, insets.bottom, setTimeout, clearTimeout]);

  // ─────────────────────────────────────────────────────────────────────────
  // State helpers
  // ─────────────────────────────────────────────────────────────────────────
  function setGardenState(s: GTState) {
    gtsRef.current = s;
    setGts(s);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Flying item animation helper
  // Sets initial position, stores target in ref, then triggers re-render.
  // Actual animation starts in useEffect after React renders the image.
  // ─────────────────────────────────────────────────────────────────────────
  function startFlyAnim(
    image: ImageSourcePropType,
    sx: number, sy: number,
    ex: number, ey: number,
    onDone?: () => void,
  ) {
    // Set starting position BEFORE React re-renders (shared values update immediately on UI thread)
    flyX.value = sx;
    flyY.value = sy;
    flyScale.value = 1.2;
    flyOpacity.value = 0; // start invisible; useEffect will reveal after render

    // Store target; useEffect will pick this up after React re-renders with the new image
    pendingFlyRef.current = { ex, ey, onDone };

    // Trigger React re-render to mount the Image inside the Animated.View
    setFlyImg(image);
  }

  async function animateHarvestToPlayerBag(
    harvestBag: BagItem,
    source: "primary" | GardenPlotNumber,
  ) {
    const harvestImages: Record<string, ImageSourcePropType> = {
      bag_herb: IMG.bag_herb,
      bag_carrot: IMG.bag_carrot,
      bag_onion: IMG.bag_onion,
      bag_potato: IMG.bag_potato,
      bag_lettuce: IMG.bag_lettuce,
      bag_cucumber: IMG.bag_cucumber,
      bag_spinach: IMG.bag_spinach,
      bag_tomato: IMG.bag_tomato,
      bag_pumpkin: IMG.bag_pumpkin,
    };
    const image = harvestImages[harvestBag.id] ?? IMG.bag_herb;
    const sourceView = source === "primary" ? cropAreaViewRef.current : auxiliaryCropAreaRefs.current[source];

    const [startPos, endPos] = await Promise.all([
      measureCenterInRoot(sourceView, { cx: W / 2, cy: H * (source === "primary" ? 0.45 : 0.66) }),
      measureCenterInRoot(bagIconViewRef.current, { cx: W * 0.75, cy: H * 0.2 }),
    ]);

    audioManager.playSoundEffect("moveitem", { maxDurationMs: 3000 });
    await ensureAssetReady(harvestBag.id);
    startFlyAnim(image, startPos.cx, startPos.cy, endPos.cx, endPos.cy);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Action flash: centered image fades up over 1s (getwater / getwood / getstone)
  // Multiple flashes can coexist (rapid tapping supported)
  // ─────────────────────────────────────────────────────────────────────────
  function triggerActionFlash(image: number, plusText?: string) {
    const key = String(Date.now() + Math.random());
    const opacityAnim = new RNAnimated.Value(1);
    const translateYAnim = new RNAnimated.Value(0);
    setActionFlashes(prev => [...prev, { key, image, opacityAnim, translateYAnim, plusText }]);
    RNAnimated.parallel([
      RNAnimated.timing(opacityAnim,    { toValue: 0,   duration: 1000, useNativeDriver: true }),
      RNAnimated.timing(translateYAnim, { toValue: -90, duration: 1000, useNativeDriver: true }),
    ]).start(() => {
      setActionFlashes(prev => prev.filter(f => f.key !== key));
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Bubble engine (same pattern as kitchen)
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
    if (bubbleTimer.current) { clearTimeout(bubbleTimer.current); bubbleTimer.current = null; }
    bubbleDoneRef.current = onClose;
    setBubble({ text, speaker, policy, highlightedPhrases });
    // Log to logbook
    if (logId) {
      const dayNames = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
      const day = dayNames[dayIdx] ?? "MO";
      setLogbook(prev => {
        if (prev.some(e => e.id === logId)) return prev;
        const entry: LogEntry = { id: logId, speaker, text, day, location: "garden", seq: (prev.at(-1)?.seq ?? -1) + 1 };
        const updated = limitLogbook([...prev, entry]);
        AsyncStorage.setItem(LOGBOOK_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });
    }
    if (autoMs) {
      bubbleTimer.current = setTimeout(() => {
        bubbleTimer.current = null;
        dismissBubble();
      }, autoMs);
    }
  }

  function dismissBubble() {
    if (bubbleTimer.current) { clearTimeout(bubbleTimer.current); bubbleTimer.current = null; }
    setBubble(null);
    const cb = bubbleDoneRef.current;
    bubbleDoneRef.current = null;
    if (cb) cb();
  }

  function dismissBubbleNoCallback() {
    if (bubbleTimer.current) { clearTimeout(bubbleTimer.current); bubbleTimer.current = null; }
    bubbleDoneRef.current = null;
    setBubble(null);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Player thought bubble (auto-dismiss, non-stackable)
  // ─────────────────────────────────────────────────────────────────────────
  function showPlayerBubble(text: string) {
    if (playerBubble) return; // not stackable
    if (playerBubbleTimer.current) clearTimeout(playerBubbleTimer.current);
    const thought = text.trim().replace(/^["“”]+|["“”]+$/g, "");
    setPlayerBubble(thought);
    playerBubbleTimer.current = setTimeout(() => {
      setPlayerBubble(null);
      playerBubbleTimer.current = null;
    }, 2500);
  }

  useEffect(() => subscribeGardenPlayerThought((text) => {
    if (playerBubbleTimer.current) clearTimeout(playerBubbleTimer.current);
    const thought = text.trim().replace(/^["“”]+|["“”]+$/g, "");
    setPlayerBubble(thought);
    playerBubbleTimer.current = setTimeout(() => {
      setPlayerBubble(null);
      playerBubbleTimer.current = null;
    }, 2600);
  }), [setTimeout, clearTimeout]);

  // ─────────────────────────────────────────────────────────────────────────
  // Tutorial: intro bubble sequence
  // ─────────────────────────────────────────────────────────────────────────
  function showIntroBubble1() {
    measurePortraits();
    setGardenState("GARDEN_INTRO_DIALOG_1");
    setRupertPortrait("normal");
    showBubble(
      '"This garden has seen better days. I only use one small bed, but you\'re welcome to clear more space if you can get through the weeds."',
      "Rupert",
      "BLOCK_ALL",
      null,
      showIntroBubble2,
    );
  }

  function showIntroBubble2() {
    setGardenState("GARDEN_INTRO_DIALOG_2");
    showBubble(
      '"Looks like the herbs aren\'t ready to harvest yet. One more day. We\'ll cook together tomorrow."',
      "Rupert",
      "BLOCK_ALL",
      null,
      showIntroBubble3,
    );
  }

  function showIntroBubble3() {
    setGardenState("GARDEN_INTRO_DIALOG_3");
    setRupertPortrait("sad");
    showBubble(
      '"My back is still aching from yesterday. Please help me. The herbs only need water to grow, but pulling weeds and adding fertilizer will improve the yield."',
      "Rupert",
      "BLOCK_ALL",
      null,
      onIntroBubble3Done,
      "bubble.garden.herb_yield",
      ["The herbs only need water to grow", "improve the yield"],
    );
  }

  async function onIntroBubble3Done() {
    setRupertPortrait("normal");
    await AsyncStorage.setItem(GSK.HAS_SEEN_INTRO, "true");
    setGardenState("GARDEN_PLOT_INTERACTIVE");
    await AsyncStorage.setItem(GSK.TUT_STATE, "GARDEN_PLOT_INTERACTIVE");
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Stamina helpers — centralised spend function that also tracks daily total
  // ─────────────────────────────────────────────────────────────────────────
  function deductStamina(amount: number, floatLabel: string) {
    const oldSta = staminaCurrentRef.current;
    const actualAmount = Math.min(Math.max(0, amount), oldSta);
    const newSta = oldSta - actualAmount;
    staminaCurrentRef.current = newSta;
    setStaminaCurrent(newSta);
    staminaSV.value = withTiming(newSta, { duration: STA_MS });
    AsyncStorage.setItem(GSK.STAMINA, String(newSta)).catch(() => {});

    // Track actual daily spend (only increments, never decrements)
    const newSpent = staminaSpentTodayRef.current + actualAmount;
    staminaSpentTodayRef.current = newSpent;
    setStaminaSpentToday(newSpent);
    AsyncStorage.setItem(GSK.STAMINA_SPENT_TODAY, String(newSpent))
      .then(() => notifyLocationStatusChanged())
      .catch(() => {});

    // Float animation — slower/softer per centralized config
    setFloatText(floatLabel);
    staFloatY.value = 0;
    staFloatOp.value = 0;
    staFloatOp.value = withTiming(1, { duration: FLOAT_FADE_IN });
    staFloatY.value = withTiming(-FLOAT_RISE_PX, { duration: FLOAT_MS });
    setTimeout(() => {
      staFloatOp.value = withTiming(0, { duration: FLOAT_FADE_OUT });
    }, FLOAT_MS - FLOAT_FADE_OUT);

    // Counter animation
    const start = oldSta;
    const end = newSta;
    const steps = 16;
    const stepMs = STA_MS / steps;
    let count = 0;
    if (staminaCountTimer.current) clearInterval(staminaCountTimer.current);
    staminaCountTimer.current = setInterval(() => {
      count++;
      const v = Math.round(start + ((end - start) * count) / steps);
      setStaminaDisplay(Math.max(v, end));
      if (count >= steps) { clearInterval(staminaCountTimer.current!); setStaminaDisplay(end); }
    }, stepMs);
  }

  async function spendSecondPlotStamina(baseCost: number): Promise<boolean> {
    const actualCost = calcEffectiveStaminaCost(baseCost, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrentRef.current < actualCost) return false;
    deductStamina(actualCost, `-${actualCost}`);
    return true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Garden actions
  // ─────────────────────────────────────────────────────────────────────────

  async function handleWater() {
    if (actionLocked.current) return;
    if (plotData.wateredToday) {
      showPlayerBubble('"Already watered today."');
      return;
    }
    const waterCost = calcEffectiveStaminaCost(2, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrent < waterCost) {
      showPlayerBubble('"Not enough stamina."');
      return;
    }
    actionLocked.current = true;

    try {
    // The introductory watering action must remain possible before water storage is introduced.
    if (gtsRef.current !== "GARDEN_PLOT_INTERACTIVE" && !(await consumeWaterForWatering())) {
      showPlayerBubble("I need 1 L of water to water the plot.");
      return;
    }

    // Update plot state BEFORE animation
    const newPlot: GardenPlotData = { ...plotData, wateredToday: true };
    setPlotData(newPlot);
    await AsyncStorage.setItem(GSK.PLOT_DATA, JSON.stringify(newPlot));
    audioManager.playSoundEffect('action', { maxDurationMs: 3000 });

    // Update tutorial state
    if (gtsRef.current === "GARDEN_PLOT_INTERACTIVE") {
      setGardenState("GARDEN_MINIMUM_TASK_COMPLETE");
      await AsyncStorage.setItem(GSK.TUT_STATE, "GARDEN_MINIMUM_TASK_COMPLETE");
      await AsyncStorage.setItem(GSK.MIN_TASK_DONE, "true");
      await AsyncStorage.setItem(GSK.HAS_WATERED, "true");
    }

    deductStamina(waterCost, `-${waterCost}`);
    } finally { actionLocked.current = false; }
  }

  async function consumeWaterForWatering(): Promise<boolean> {
    if (!(await consumeStoredWater(1))) return false;
    if ((await loadWaterStorage()).amount === 0) setEmptyWaterPulse(value => value + 1);
    return true;
  }

  async function spendAuxiliaryWater(): Promise<string | null> {
    const cost = calcEffectiveStaminaCost(2, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrentRef.current < cost) return "Not enough stamina.";
    if (!(await consumeWaterForWatering())) return "I need 1 L of water to water the plot.";
    deductStamina(cost, `-${cost}`);
    return null;
  }

  async function handlePullWeeds() {
    if (actionLocked.current) return;

    if (plotData.withered) {
      // Special: remove withered crop
      const clearCost = calcEffectiveStaminaCost(5, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
      if (staminaCurrent < clearCost) { showPlayerBubble('"Not enough stamina."'); return; }
      actionLocked.current = true;
      const newPlot: GardenPlotData = {
        ...TUTORIAL_PLOT_INITIAL,
        id: plotData.id,
        plotType: plotData.plotType,
        upgradeLevel: plotData.upgradeLevel,
        yieldUpgradeLevel: plotData.yieldUpgradeLevel ?? 0,
        // Reset to empty
        status: "empty",
        cropType: null, cropAsset: null, seedItemId: null,
        progressPercent: 0, completedGrowthDays: 0, remainingGrowthDays: 0,
        totalGrowthDays: 0, wateredToday: false, weedsPulledToday: false,
        fertilizedToday: false, fertilizerTypeUsedToday: null,
        consecutiveUnwateredDays: 0, baseYield: 0,
        accumulatedWeedYieldBonus: 0, accumulatedFertilizerYieldBonus: 0,
        readyToHarvest: false, withered: false,
      };
      setPlotData(newPlot);
      await AsyncStorage.setItem(GSK.PLOT_DATA, JSON.stringify(newPlot));
      audioManager.playSoundEffect('action', { maxDurationMs: 3000 });
      deductStamina(clearCost, `-${clearCost}`);
      actionLocked.current = false;
      return;
    }

    if (plotData.weedsPulledToday) {
      showPlayerBubble('"I already did this today."');
      return;
    }
    const pullCost = calcEffectiveStaminaCost(5, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrent < pullCost) { showPlayerBubble('"Not enough stamina."'); return; }
    actionLocked.current = true;

    const newPlot: GardenPlotData = {
      ...plotData,
      weedsPulledToday: true,
      accumulatedWeedYieldBonus: plotData.accumulatedWeedYieldBonus + 1,
    };
    setPlotData(newPlot);
    await AsyncStorage.setItem(GSK.PLOT_DATA, JSON.stringify(newPlot));
    audioManager.playSoundEffect('action', { maxDurationMs: 3000 });
    if (gtsRef.current === "GARDEN_PLOT_INTERACTIVE" || gtsRef.current === "GARDEN_MINIMUM_TASK_COMPLETE") {
      await AsyncStorage.setItem(GSK.HAS_PULLED_WEEDS, "true");
    }
    deductStamina(pullCost, `-${pullCost}`);
    actionLocked.current = false;
  }

  async function handleFertilize() {
    if (actionLocked.current) return;
    if (plotData.fertilizedToday) {
      showPlayerBubble('"Already fertilized today."');
      return;
    }
    if (plotData.withered) { showPlayerBubble('"Can\'t fertilize a withered plant."'); return; }

    // Find selected fertilizer in inventory
    const fertItem = inventory.find(i => i.id === selectedFertilizer && i.itemType === "fertilizer");
    if (!fertItem || fertItem.quantity <= 0) {
      showPlayerBubble('"No fertilizer available."');
      return;
    }
    const fertConfig = getGardenFertilizerConfig(selectedFertilizer);
    if (!fertConfig) { showPlayerBubble('"No fertilizer available."'); return; }

    const fertilizerCost = calcEffectiveStaminaCost(fertConfig.staminaCost, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrentRef.current < fertilizerCost) {
      showPlayerBubble('"Not enough stamina."');
      return;
    }
    actionLocked.current = true;

    // Deduct fertilizer from inventory
    const newInv = inventory.map(i =>
      i.id === selectedFertilizer ? { ...i, quantity: Math.max(0, i.quantity - 1) } : i,
    );
    setInventory(newInv);
    await AsyncStorage.setItem(GSK.INVENTORY, JSON.stringify(newInv));

    const newPlot: GardenPlotData = {
      ...plotData,
      fertilizedToday: true,
      fertilizerTypeUsedToday: selectedFertilizer,
      premiumFertilizerUses: (plotData.premiumFertilizerUses ?? 0) + (fertConfig.id === "premium_fertilizer" ? 1 : 0),
      accumulatedFertilizerYieldBonus: plotData.accumulatedFertilizerYieldBonus + fertConfig.yieldBonus,
    };
    setPlotData(newPlot);
    await AsyncStorage.setItem(GSK.PLOT_DATA, JSON.stringify(newPlot));
    audioManager.playSoundEffect('action', { maxDurationMs: 3000 });
    if (gtsRef.current === "GARDEN_PLOT_INTERACTIVE" || gtsRef.current === "GARDEN_MINIMUM_TASK_COMPLETE") {
      await AsyncStorage.setItem(GSK.HAS_FERTILIZED, "true");
    }
    deductStamina(fertilizerCost, `-${fertilizerCost}`);
    actionLocked.current = false;
  }

  function createEmptyPrimaryPlot(): GardenPlotData {
    return {
      ...TUTORIAL_PLOT_INITIAL,
      id: plotData.id,
      plotType: plotData.plotType,
      upgradeLevel: plotData.upgradeLevel,
      yieldUpgradeLevel: plotData.yieldUpgradeLevel ?? 0,
      status: "empty",
      cropType: null,
      cropAsset: null,
      seedItemId: null,
      progressPercent: 0,
      completedGrowthDays: 0,
      remainingGrowthDays: 0,
      totalGrowthDays: 0,
      wateredToday: false,
      weedsPulledToday: false,
      fertilizedToday: false,
      fertilizerTypeUsedToday: null,
      consecutiveUnwateredDays: 0,
      baseYield: 0,
      accumulatedWeedYieldBonus: 0,
      accumulatedFertilizerYieldBonus: 0,
      readyToHarvest: false,
      withered: false,
    };
  }

  async function handleHarvest() {
    if (actionLocked.current) return;
    if (!plotData.readyToHarvest) {
      showPlayerBubble('"Not ready yet."');
      return;
    }

    // Tuesday tutorial state: harvest into PlayerBag
    if (gtsRef.current === "TUTORIAL_HARVEST_AVAILABLE") {
      if (!playerBag.unlocked) {
        showPlayerBubble('"I need my bag first."');
        return;
      }
      if (!bagInspected) {
        showPlayerBubble('"I should check my bag first."');
        return;
      }
      if (harvestLocked.current) return;
      harvestLocked.current = true;
      setGardenState("TUTORIAL_HARVEST_IN_PROGRESS");

      const finalYield = plotData.baseYield + plotData.accumulatedWeedYieldBonus + plotData.accumulatedFertilizerYieldBonus;

      const herbBagItem: BagItem = {
        grade: cropGrade(plotData),
        id: "bag_herb",
        itemType: "bag_herb",
        name: `Herb Bag`,
        quantity: 1,
        containedItem: "herbs",
        containedQuantity: finalYield,
      };

      const [startPos, endPos] = await Promise.all([
        measureCenterInRoot(cropAreaViewRef.current, { cx: W / 2, cy: H * 0.45 }),
        measureCenterInRoot(bagIconViewRef.current, { cx: W * 0.75, cy: H * 0.2 }),
      ]);

      // Defensive: ensure bag_herb asset is decoded before flying animation.
      await ensureAssetReady('bag_herb');

      const emptyPlot = createEmptyPrimaryPlot();
      let harvestCommit;
      try {
        harvestCommit = await commitHarvestBag(herbBagItem, [
          [GSK.PLOT_DATA, JSON.stringify(emptyPlot)],
        ]);
      } catch {
        showPlayerBubble('"I can\'t store this harvest right now."');
        setGardenState("TUTORIAL_HARVEST_AVAILABLE");
        harvestLocked.current = false;
        return;
      }
      if (!harvestCommit.ok) {
        showPlayerBubble(harvestCommit.reason === "bag_locked"
          ? '"I need my bag first."'
          : '"My bag is full."');
        setGardenState("TUTORIAL_HARVEST_AVAILABLE");
        harvestLocked.current = false;
        return;
      }

      playerBagRef.current = harvestCommit.bag;
      setPlayerBag(harvestCommit.bag);
      setPlotData(emptyPlot);
      await addKarmaPoints(1);
      await recordTitheHarvest();
      audioManager.playSoundEffect('action', { maxDurationMs: 3000 });
      audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });

      // Start fly animation, then complete harvest after
      startFlyAnim(
        IMG.bag_herb,
        startPos.cx, startPos.cy,
        endPos.cx, endPos.cy,
        async () => {
          await Promise.all([
            AsyncStorage.setItem(GSK.HAS_HARVESTED, "true"),
            AsyncStorage.setItem(GSK.HARVEST_YIELD, String(finalYield)),
          ]);

          setGardenState("TUTORIAL_HARVEST_COMPLETE");
          harvestLocked.current = false;

          // Show Rupert response then start bucket gift
          setTimeout(() => startBucketGiftFlow(), 800);
        },
      );
      return;
    }

    // Free-play harvest: every harvest bag gets its own next free Player Bag slot.
    actionLocked.current = true;

    const finalYield = plotData.baseYield + plotData.accumulatedWeedYieldBonus + plotData.accumulatedFertilizerYieldBonus;
    const harvestBag = createHarvestBagForCrop(plotData.seedItemId, finalYield, plotData);
    if (!harvestBag) {
      showPlayerBubble('"I can\'t harvest this crop yet."');
      actionLocked.current = false;
      return;
    }
    const emptyPlot = createEmptyPrimaryPlot();

    try {
      const harvestCommit = await commitHarvestBag(harvestBag, [
        [GSK.PLOT_DATA, JSON.stringify(emptyPlot)],
        [GSK.TUT_STATE, "IDLE"],
        [GSK.TUT_COMPLETE, "true"],
      ]);
      if (!harvestCommit.ok) {
        showPlayerBubble(harvestCommit.reason === "bag_locked"
          ? '"I need my bag first."'
          : '"My bag is full."');
        return;
      }

      playerBagRef.current = harvestCommit.bag;
      setPlayerBag(harvestCommit.bag);
      setPlotData(emptyPlot);
      setGardenState("IDLE");
      await addKarmaPoints(1);
      await recordTitheHarvest();
      audioManager.playSoundEffect('action', { maxDurationMs: 3000 });
      await animateHarvestToPlayerBag(harvestBag, "primary");
    } catch {
      showPlayerBubble('"I can\'t store this harvest right now."');
    } finally {
      actionLocked.current = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Crop tap / Seed planting / Tear-out
  // ─────────────────────────────────────────────────────────────────────────
  function handleCropTap() {
    if (!plotInteractive) return;

    if (plotData.status !== "empty" && rupertAwayFromGarden) {
      showPlayerBubble('"I shouldn\'t waste any seeds."');
      return;
    }

    if (plotData.status === "empty") {
      const availableSeeds = inventory.filter(i => i.itemType === "seed" && i.quantity > 0);
      if (availableSeeds.length === 0) {
        showPlayerBubble('"I have no seeds."');
        return;
      }
      setSelectedSeedId(null);
      setSeedModalVisible(true);
      return;
    }
    setShowTearOut(true);
  }

  function handleTearOutNo() {
    setShowTearOut(false);
  }

  async function handleTearOutYes() {
    setShowTearOut(false);
    // Protect tutorial plot through TH (MO=0, TU=1, WE=2, TH=3)
    const isTutorialProtected = dayIdx <= 3;
    if (isTutorialProtected) {
      setRupertPortrait("sad");
      showBubble(
        '"Wait, what are you doing? Please don\'t waste any seeds."',
        "Rupert",
        "BLOCK_ALL",
        3500,
        () => setRupertPortrait("normal"),
      );
      return;
    }
    // Post-TH: actually remove the crop
    const clearedPlot: GardenPlotData = {
      ...plotData,
      status: "empty",
      cropType: null, cropAsset: null, seedItemId: null,
      progressPercent: 0, completedGrowthDays: 0, remainingGrowthDays: 0,
      totalGrowthDays: 0, wateredToday: false, weedsPulledToday: false,
      fertilizedToday: false, fertilizerTypeUsedToday: null,
      consecutiveUnwateredDays: 0, baseYield: 0,
      accumulatedWeedYieldBonus: 0, accumulatedFertilizerYieldBonus: 0,
      readyToHarvest: false, withered: false,
    };
    setPlotData(clearedPlot);
    await AsyncStorage.setItem(GSK.PLOT_DATA, JSON.stringify(clearedPlot));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Day change (Sleep / Rest) — via menu
  // ─────────────────────────────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async function handleSleep() {
    if (actionLocked.current) return;
    setShowMenu(false);

    // Advance day
    const newDayIdx = (dayIdx + 1) % 7;
    setDayIdx(newDayIdx);
    await AsyncStorage.setItem(GSK.DAY_INDEX, String(newDayIdx));

    // Process plot growth
    const p = { ...plotData };

    if ((p.status === "growing" || p.status === "withered") && !p.readyToHarvest) {
      if (!p.withered) {
        if (p.wateredToday) {
          // Successful growth day
          p.completedGrowthDays = Math.min(p.completedGrowthDays + 1, p.totalGrowthDays);
          p.progressPercent = Math.round((p.completedGrowthDays / p.totalGrowthDays) * 100);
          p.remainingGrowthDays = Math.max(0, p.totalGrowthDays - p.completedGrowthDays);
          p.consecutiveUnwateredDays = 0;
          if (p.completedGrowthDays >= p.totalGrowthDays) {
            p.status = "ready";
            p.readyToHarvest = true;
          }
        } else {
          // Unwatered
          p.consecutiveUnwateredDays += 1;
          if (p.consecutiveUnwateredDays >= 3) {
            p.withered = true;
            p.status = "withered";
          }
        }
      }
    }

    // Reset daily flags (keep cumulative bonuses)
    p.wateredToday = false;
    p.weedsPulledToday = false;
    p.fertilizedToday = false;
    p.fertilizerTypeUsedToday = null;

    setPlotData(p);
    await AsyncStorage.setItem(GSK.PLOT_DATA, JSON.stringify(p));
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Tuesday: Bag gift flow
  // ─────────────────────────────────────────────────────────────────────────
  async function startBagGiftFlow() {
    if (bagGiftLocked.current) return;
    bagGiftLocked.current = true;
    setGardenState("INVENTORY_BAG_GIFT");
    setRupertPortrait("normal");
    showBubble(
      '"Wait, take this. You can store the herbs in it."',
      "Rupert",
      "BLOCK_ALL",
      null,
      async () => {
        // Use ref to avoid stale closure
        const currentBag = playerBagRef.current;
        const unlockedBag: PlayerBagData = { ...currentBag, unlocked: true };
        setPlayerBag(unlockedBag);
        await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(unlockedBag));
        await AsyncStorage.setItem(GSK.BAG_UNLOCKED, "true");
        setGardenState("WAITING_FOR_BAG_INSPECTION");
        bagGiftLocked.current = false;
      },
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Tuesday: Bag open (inspect) handler
  // ─────────────────────────────────────────────────────────────────────────
  async function applyBountifulHarvestScroll() {
    if (harvestScrollBusyRef.current) return;
    harvestScrollBusyRef.current = true;
    try {
    const slotIndex = playerBag.slots.findIndex((item) => item?.id === "bountiful_harvest_scroll" && item.equipped);
    if (slotIndex < 0) return;
    const changes: [string, string][] = [];
    let affected = 0;
    for (const number of [1, 2, 3, 4] as const) {
      const key = gardenPlotStorageKey(number);
      const raw = await AsyncStorage.getItem(key);
      const plot = number === 1 ? plotData : raw ? JSON.parse(raw) as GardenPlotData : null;
      if (!plot?.cropType || plot.status === "empty" || plot.status === "withered") continue;
      const enhanced = { ...plot, accumulatedFertilizerYieldBonus: (plot.accumulatedFertilizerYieldBonus ?? 0) + 2 };
      changes.push([key, JSON.stringify(enhanced)]);
      if (number === 1) setPlotData(enhanced);
      affected++;
    }
    if (affected === 0) { showPlayerBubble('"There are no planted Garden Plots to bless."'); return; }
    setScrollActivationKey((current) => current + 1);
    const nextBag = expendScrollUse(playerBag, slotIndex);
    changes.push([PLAYER_BAG_KEY, JSON.stringify(nextBag)]);
    await AsyncStorage.multiSet(changes);
    setPlayerBag(nextBag); playerBagRef.current = nextBag;
    setHarvestScrollRevision((current) => current + 1);
    showPlayerBubble(`"Bountiful Harvest blesses ${affected} planted ${affected === 1 ? "plot" : "plots"}."`);
    } finally { harvestScrollBusyRef.current = false; }
  }

  async function handleOpenBag() {
    if (!playerBag.unlocked) return;
    setBagOpen(true);
    if (!bagInspected) {
      setBagInspected(true);
      await AsyncStorage.setItem(BAG_INSPECTED_KEY, "true");
      if (gtsRef.current === "WAITING_FOR_BAG_INSPECTION") {
        setGardenState("TUTORIAL_HARVEST_AVAILABLE");
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Tuesday: Bucket gift flow
  // ─────────────────────────────────────────────────────────────────────────
  async function startBucketGiftFlow() {
    if (bucketGiftLocked.current) return;
    bucketGiftLocked.current = true;
    setGardenState("BUCKET_GIFT");
    setRupertPortrait("laugh");
    showBubble(
      '"We need to refill our water storage. You can check the current water level in Garden Storage."',
      "Rupert",
      "BLOCK_ALL",
      null,
      async () => {
        await AsyncStorage.setItem(GSK.HAS_BUCKET, "true");
        setActivityBarVisible(true);
        await AsyncStorage.setItem(GSK.ACTIVITY_BAR, "true");
        setRupertPortrait("normal");
        setGardenState("ACTIVITY_BAR_UNLOCKED");
        bucketGiftLocked.current = false;
        // Brief delay then move to waiting state
        setTimeout(() => {
          setGardenState("WAITING_FOR_WELL_ACTION");
        }, 600);
      },
      "bubble.garden.need_water",
      ["water storage", "Garden Storage"],
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Activity Bar: handle activity tap
  // ─────────────────────────────────────────────────────────────────────────
  function handleActivity(id: ActivityId) {
    if (rupertInDining && id !== "well") {
      showPlayerBubble('"I need to cook herb soup for the guest."');
      return;
    }
    if (id === "well")              handleWellAction();
    else if (id === "collectWood")  handleCollectWood();
    else if (id === "collectStone") handleCollectStone();
    else if (id === "workout")      handleWorkout();
  }

  function handleLockedActivity(_id: ActivityId) {
    showPlayerBubble('"Now is not the time for this."');
  }

  async function handleWellAction() {
    if (wellLocked.current || actionLocked.current) return;
    wellLocked.current = true;
    try {
    const water = await loadWaterStorage();
    if (water.amount >= water.capacity) {
      showPlayerBubble("I don't have enough space to store more water.");
      return;
    }
    const wellCost = calcEffectiveStaminaCost(5, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrent < wellCost) { showPlayerBubble('"Not enough stamina."'); return; }
      const result = await refillWaterStorage();
      if (!result.ok) return;
      deductStamina(wellCost, `-${wellCost}`);
    // Flash animation + sound
    triggerActionFlash(IMG.getwater);
    audioManager.playSoundEffect('getwater', { maxDurationMs: 3000 });
    audioManager.playSoundEffect('moveitem', { maxDurationMs: 3000 });

    await Promise.all([
      AsyncStorage.setItem(GSK.HAS_WATER, "true"),
    ]);

    if (gtsRef.current === "WAITING_FOR_WELL_ACTION" || gtsRef.current === "ACTIVITY_BAR_UNLOCKED") {
      setGardenState("TUTORIAL_WATER_FETCHED");
    }
    } finally { wellLocked.current = false; }
  }

  async function handleCollectWood() {
    if (woodLocked.current || actionLocked.current) return;
    const cost = calcEffectiveStaminaCost(5, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrent < cost) { showPlayerBubble('"Not enough stamina."'); return; }
    if (sharedResources.wood >= GARDEN_STORAGE_ITEM_LIMIT) { showPlayerBubble(GARDEN_STORAGE_FULL_MESSAGE); return; }

    woodLocked.current = true;
    deductStamina(cost, `-${cost}`);
    triggerActionFlash(IMG.wood, "+1");
    audioManager.playSoundEffect('getwood', { maxDurationMs: 3000 });

    const newRes = { ...sharedResources, wood: Math.min(sharedResources.wood + 1, GARDEN_STORAGE_ITEM_LIMIT) };
    setSharedResources(newRes);
    await AsyncStorage.setItem(SHARED_RESOURCES_KEY, JSON.stringify(newRes));
    woodLocked.current = false;
  }

  async function handleCollectStone() {
    if (stoneLocked.current || actionLocked.current) return;
    const cost = calcEffectiveStaminaCost(5, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrent < cost) { showPlayerBubble('"Not enough stamina."'); return; }
    if (sharedResources.stone >= GARDEN_STORAGE_ITEM_LIMIT) { showPlayerBubble(GARDEN_STORAGE_FULL_MESSAGE); return; }

    stoneLocked.current = true;
    deductStamina(cost, `-${cost}`);
    triggerActionFlash(IMG.stone, "+1");
    audioManager.playSoundEffect('getstone', { maxDurationMs: 3000 });

    const newRes = { ...sharedResources, stone: Math.min(sharedResources.stone + 1, GARDEN_STORAGE_ITEM_LIMIT) };
    setSharedResources(newRes);
    await AsyncStorage.setItem(SHARED_RESOURCES_KEY, JSON.stringify(newRes));
    stoneLocked.current = false;
  }

  function handleWorkout() {
    if (workoutLocked.current || actionLocked.current) return;
    const cost = calcEffectiveStaminaCost(15, getEffectiveEndurance(playerStats), getActiveStaminaBuffReduction(playerStats));
    if (staminaCurrent < cost) { showPlayerBubble('"Not enough stamina."'); return; }

    workoutLocked.current = true;
    deductStamina(cost, `-${cost}`);
    setWorkoutState("phase1");

    setTimeout(() => {
      setWorkoutState("phase2");
      audioManager.playSoundEffect('bling', { maxDurationMs: 2000 });
      // +5 Growth Points
      const newStats = { ...playerStats, growthPoints: playerStats.growthPoints + 5 };
      setPlayerStats(newStats);
      AsyncStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(newStats)).catch(() => {});
    }, 300);

    setTimeout(() => {
      setWorkoutState("none");
      workoutLocked.current = false;
    }, 800);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Seed planting confirm
  // ─────────────────────────────────────────────────────────────────────────
  async function handleConfirmPlant() {
    if (!selectedSeedId || plantBusy) return;
    setPlantBusy(true);
    try {
      const rawInventory = await AsyncStorage.getItem(GSK.INVENTORY);
      const latestInventory = normalizeGardenInventoryIds(rawInventory ? JSON.parse(rawInventory) : inventory);
      const seedIdx = latestInventory.findIndex(
        i => i.id === selectedSeedId && i.itemType === "seed" && i.quantity > 0,
      );
      if (seedIdx === -1) {
        showPlayerBubble('"That seed is no longer available."');
        return;
      }

      const newPlot = createGardenPlotFromSeed(plotData, selectedSeedId);
      if (!newPlot) {
        showPlayerBubble('"I can\'t plant this seed yet."');
        return;
      }

      const newInv = latestInventory.map(item => ({ ...item }));
      newInv[seedIdx] = { ...newInv[seedIdx], quantity: newInv[seedIdx].quantity - 1 };
      await AsyncStorage.multiSet([
        [GSK.INVENTORY, JSON.stringify(newInv)],
        [GSK.PLOT_DATA, JSON.stringify(newPlot)],
      ]);
      setInventory(newInv);
      setPlotData(newPlot);
      audioManager.playSoundEffect('action', { maxDurationMs: 3000 });
      setSeedModalVisible(false);
      setSelectedSeedId(null);
      if (gtsRef.current === "TUTORIAL_WATER_FETCHED" || gtsRef.current === "GARDEN_REPLANTING_AVAILABLE") {
        setGardenState("GARDEN_REPLANTING_AVAILABLE");
      }
    } catch {
      showPlayerBubble('"I can\'t plant this right now."');
    } finally {
      setPlantBusy(false);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Avatar tap → open Status modal
  // ─────────────────────────────────────────────────────────────────────────
  function handleAvatarTap() {
    setStatusOpen(true);
  }

  async function handleStatsUpdated(newStats: PlayerStats, newCurrentLife: number | null) {
    setPlayerStats(newStats);
    staminaMaxSV.value = newStats.maximumStamina;
    if (newCurrentLife !== null) setLifeCurrent(newCurrentLife);
    await AsyncStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(newStats));
    await notifyTavernQuestPrerequisitesChanged();
    if (newCurrentLife !== null) {
      await AsyncStorage.setItem(GSK.LIFE, String(newCurrentLife));
    }
  }


  // ─────────────────────────────────────────────────────────────────────────
  // Manual Save
  // ─────────────────────────────────────────────────────────────────────────
  async function handleManualSave() {
    setShowMenu(false);
    try {
      const rawSlot  = await AsyncStorage.getItem("@game:active_slot");
      const rawSlots = await AsyncStorage.getItem("game_slots");
      if (!rawSlot || !rawSlots) return;
      const slotNum = parseInt(rawSlot, 10);
      const slots   = JSON.parse(rawSlots);
      const updated = slots.map((s: { slot: number }) =>
        s.slot === slotNum
          ? { ...s, dayIdx, stamina: staminaCurrent, life: lifeCurrent, lastSaved: new Date().toISOString() }
          : s,
      );
      await AsyncStorage.setItem("game_slots", JSON.stringify(updated));
      await AsyncStorage.setItem(GSK.SAVE_LOCATION, "garden");
      await createSnapshot(slotNum, "manual");
      setFloatMsg("Game saved.");
      setTimeout(() => setFloatMsg(null), UI_NOTIFICATION_DURATION_MS);
    } catch {
      setFloatMsg("Save failed.");
      setTimeout(() => setFloatMsg(null), UI_NOTIFICATION_DURATION_MS);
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

  // ─────────────────────────────────────────────────────────────────────────
  // Navigation
  // ─────────────────────────────────────────────────────────────────────────
  function handleKitchenTap() {
    if (bubble) { dismissBubbleNoCallback(); }

    // Point 9 guest meal quest: the old Tuesday tutorial gates must no longer
    // trap the player in Garden. The empty bucket may still be back in Kitchen.
    if (rupertInDining) {
      audioManager.playSoundEffect('footstep', { maxDurationMs: 4000 });
      router.replace({ pathname: "/kitchen", params: { stamina: String(staminaCurrent) } });
      return;
    }

    // Leave-lock: only during GARDEN_PLOT_INTERACTIVE (before minimum task complete)
    if (gtsRef.current === "GARDEN_PLOT_INTERACTIVE") {
      showPlayerBubble('"I still have something to do here."');
      return;
    }
    // Tuesday return gate: must have harvested AND fetched water
    const cur = gtsRef.current;
    const inTuesdayFlow =
      cur === "TUTORIAL_HARVEST_AVAILABLE" ||
      cur === "TUTORIAL_HARVEST_IN_PROGRESS" ||
      cur === "TUTORIAL_HARVEST_COMPLETE" ||
      cur === "BUCKET_GIFT" ||
      cur === "ACTIVITY_BAR_UNLOCKED" ||
      cur === "WAITING_FOR_WELL_ACTION" ||
      cur === "TUTORIAL_WATER_FETCHED" ||
      cur === "GARDEN_REPLANTING_AVAILABLE" ||
      cur === "READY_TO_RETURN_TO_KITCHEN" ||
      cur === "INVENTORY_BAG_GIFT" ||
      cur === "WAITING_FOR_BAG_INSPECTION";

    if (inTuesdayFlow) {
      // Check harvest done
      const herbsInBag = playerBag.slots.some(s => s !== null && s.id === "bag_herb");
      const waterInBag = waterStorage.amount > 0;
      const needsHarvest = cur !== "TUTORIAL_HARVEST_COMPLETE" &&
        cur !== "BUCKET_GIFT" && cur !== "ACTIVITY_BAR_UNLOCKED" &&
        cur !== "WAITING_FOR_WELL_ACTION" && cur !== "TUTORIAL_WATER_FETCHED" &&
        cur !== "GARDEN_REPLANTING_AVAILABLE" && cur !== "READY_TO_RETURN_TO_KITCHEN";
      const needsWater = !waterInBag;

      if (needsHarvest && !herbsInBag) {
        showPlayerBubble('"I still need to harvest the herbs."');
        return;
      }
      if (needsHarvest && needsWater && !herbsInBag) {
        showPlayerBubble('"I still need to harvest the herbs and fetch water."');
        return;
      }
      if (needsWater && !waterInBag &&
          (cur === "WAITING_FOR_WELL_ACTION" || cur === "TUTORIAL_WATER_FETCHED" ||
           cur === "GARDEN_REPLANTING_AVAILABLE" || cur === "READY_TO_RETURN_TO_KITCHEN")) {
        showPlayerBubble('"I still need to fetch water."');
        return;
      }

      // Block specific early states
      if (cur === "INVENTORY_BAG_GIFT" || cur === "WAITING_FOR_BAG_INSPECTION") {
        showPlayerBubble('"I need to go to the garden."');
        return;
      }
      if (cur === "TUTORIAL_HARVEST_AVAILABLE" || cur === "TUTORIAL_HARVEST_IN_PROGRESS") {
        showPlayerBubble('"I still need to harvest the herbs."');
        return;
      }
      if (cur === "TUTORIAL_HARVEST_COMPLETE" || cur === "BUCKET_GIFT" || cur === "ACTIVITY_BAR_UNLOCKED") {
        showPlayerBubble('"I still need to fetch water."');
        return;
      }
      if (cur === "WAITING_FOR_WELL_ACTION" && !waterInBag) {
        showPlayerBubble('"I still need to fetch water."');
        return;
      }
    }

    // If leaving Tuesday garden with all required items, persist crafting ready
    if (inTuesdayFlow) {
      const herbsInBag = playerBag.slots.some(s => s !== null && s.id === "bag_herb");
      const waterInBag = waterStorage.amount > 0;
      if (herbsInBag && waterInBag) {
        AsyncStorage.setItem(GSK.CRAFTING_READY, "true").catch(() => {});
        setGardenState("RETURNING_TO_KITCHEN_FOR_CRAFTING");
      }
    }

    // Footstep sound for outdoor → kitchen transition
    audioManager.playSoundEffect('footstep', { maxDurationMs: 4000 });
    // Room navigation must not depend on the current stack history. Dining uses
    // replace() when returning to Garden, so back() here can otherwise reveal an
    // older Garden entry instead of Kitchen.
    router.replace({ pathname: "/kitchen", params: { stamina: String(staminaCurrent) } });
  }

  function handleStorageTap() {
    setWaterStorageInspected(true);
    setShowStorage(true);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Derived
  // ─────────────────────────────────────────────────────────────────────────
  const temporaryStaminaReduction = getActiveStaminaBuffReduction(playerStats);
  const waterCost      = calcEffectiveStaminaCost(2, getEffectiveEndurance(playerStats), temporaryStaminaReduction);
  const pullWeedsCost  = calcEffectiveStaminaCost(5, getEffectiveEndurance(playerStats), temporaryStaminaReduction);
  const selectedFertilizerConfig = getGardenFertilizerConfig(selectedFertilizer);
  const selectedFertilizerCount = inventory.reduce((count, item) =>
    item.itemType === "fertilizer" && item.id === selectedFertilizer
      ? count + Math.max(0, item.quantity) : count, 0);
  const selectedFertilizerAvailable = selectedFertilizerCount > 0;
  const fertilizeCost = calcEffectiveStaminaCost(
    selectedFertilizerConfig?.staminaCost ?? 3,
    getEffectiveEndurance(playerStats),
    temporaryStaminaReduction,
  );

  const plotInteractive =
    gts === "GARDEN_PLOT_INTERACTIVE" ||
    gts === "GARDEN_MINIMUM_TASK_COMPLETE" ||
    gts === "GARDEN_TUTORIAL_COMPLETE" ||
    gts === "TUTORIAL_HARVEST_AVAILABLE" ||
    gts === "WAITING_FOR_WELL_ACTION" ||
    gts === "TUTORIAL_WATER_FETCHED" ||
    gts === "GARDEN_REPLANTING_AVAILABLE" ||
    gts === "READY_TO_RETURN_TO_KITCHEN" ||
    gts === "IDLE";

  const navEnabled =
    gts === "GARDEN_MINIMUM_TASK_COMPLETE" ||
    gts === "GARDEN_TUTORIAL_COMPLETE" ||
    gts === "TUTORIAL_HARVEST_AVAILABLE" ||
    gts === "WAITING_FOR_WELL_ACTION" ||
    gts === "TUTORIAL_WATER_FETCHED" ||
    gts === "GARDEN_REPLANTING_AVAILABLE" ||
    gts === "READY_TO_RETURN_TO_KITCHEN" ||
    gts === "IDLE";

  // Kitchen button: enabled in plotInteractive states  
  const kitchenBtnEnabled = plotInteractive;

  // Activity bar is always visible when unlocked
  const showActivityBar = activityBarVisible;

  // ─────────────────────────────────────────────────────────────────────────
  // Bubble positioning (same logic as kitchen)
  // ─────────────────────────────────────────────────────────────────────────
  function renderBubble() {
    if (!bubble) return null;
    const rupertL = portraitLayouts.current.rupert;
    const bubbleTopPos = rupertL
      ? portraitBubbleTop(rupertL.y + rupertL.h, "speech")
      : (headerH > 0 ? headerH + 140 : insets.top + 202);
    const arrowCenterX = rupertL ? rupertL.x + rupertL.w / 2 : W / 2;

    return (
      <Pressable style={[StyleSheet.absoluteFill, { zIndex: 401 }]} onPress={dismissBubble} key="bubble-global">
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
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Player bubble positioning
  // ─────────────────────────────────────────────────────────────────────────
  function renderPlayerBubble() {
    if (!playerBubble) return null;
    const playerL = portraitLayouts.current.player;
    const topPos = playerL
      ? portraitBubbleTop(playerL.y + playerL.h)
      : (headerH > 0 ? headerH + 140 : insets.top + 202);
    const anchorX = playerL ? playerL.x + playerL.w / 2 : W * 0.18;
    return (
      <View style={[StyleSheet.absoluteFill, { zIndex: 410 }]} pointerEvents="none" key="player-bubble">
        <PortraitBubble anchorX={anchorX} screenWidth={W} text={playerBubble} top={topPos} />
      </View>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Garden inventory helpers
  // ─────────────────────────────────────────────────────────────────────────
  const seeds = inventory.filter(i => i.itemType === "seed" && i.quantity > 0);
  const fertilizers = inventory.filter(i => i.itemType === "fertilizer" && i.quantity > 0);
  const harvestBags = inventory.filter(i => i.itemType.startsWith("bag_") && i.quantity > 0);

  async function selectFertilizer(id: string) {
    const normalized = normalizeGardenFertilizerId(id);
    if (!getGardenFertilizerConfig(normalized)) return;
    setSelectedFertilizer(normalized!);
    await AsyncStorage.setItem(GSK.SEL_FERTILIZER, normalized!);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // JSX
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <View ref={rootRef} collapsable={false} style={styles.root}>
      {/* ── Hidden portrait preload (belt-and-suspenders on top of AssetManager) ── */}
      <View style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
        <Image source={IMG.rupert}      style={{ width: 1, height: 1 }} />
        <Image source={IMG.rupertsad}   style={{ width: 1, height: 1 }} />
        <Image source={IMG.rupertlaugh} style={{ width: 1, height: 1 }} />
        <Image source={IMG.avNormal}    style={{ width: 1, height: 1 }} />
        <Image source={IMG.avLaugh}     style={{ width: 1, height: 1 }} />
        <Image source={IMG.avSad}       style={{ width: 1, height: 1 }} />
        <Image source={IMG.avTired}     style={{ width: 1, height: 1 }} />
        <Image source={IMG.avSick}      style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_herb}    style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_carrot}  style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_onion}   style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_potato}  style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_lettuce} style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_cucumber} style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_spinach} style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_tomato} style={{ width: 1, height: 1 }} />
        <Image source={IMG.bag_pumpkin} style={{ width: 1, height: 1 }} />
        <Image source={IMG.bucket}      style={{ width: 1, height: 1 }} />
        <Image source={IMG.bucketwater} style={{ width: 1, height: 1 }} />
      </View>

      {/* ── Background (responsive, starts below header) ── */}
      <SceneBackground source={IMG.garden} topOffset={headerH} />
      <View style={[StyleSheet.absoluteFill, { top: headerH }, styles.bgOverlay]} pointerEvents="none" />

      {/* ── Header ── */}
      <View
        style={[styles.header, { paddingTop: insets.top + 6 }]}
        onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}
      >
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
                <Animated.View style={[styles.staFloat, staFloatStyle]} pointerEvents="none">
                  <Text style={styles.staFloatText}>{floatText}</Text>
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
          <QuestBookButton gardenTargetRef={questGardenTargetRef} bagTargetRef={bagIconViewRef} onBagUpdated={setPlayerBag} />
          <View style={styles.rightHeaderColumn}>
            <View style={styles.rightHeader}>
              <CalendarButton style={styles.dayBadge} textStyle={styles.dayText} label={DAYS[dayIdx]} />
              <TouchableOpacity
                style={styles.menuRoundBtn}
                onPress={() => setShowMenu(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="menu" size={22} color="#F5E6C8" />
              </TouchableOpacity>
            </View>
            <CurrencyHud inline compact />
          </View>
        </View>
          <WaterLocationHeading name="Garden" emptyPulse={emptyWaterPulse} />
      </View>

      {/* ── Scrollable content ── */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={{ paddingBottom: locationBarH + insets.bottom + 16 }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Portrait row */}
        <View style={styles.portraitRow}>
          <TouchableOpacity
            ref={playerPortraitRef as any}
            style={styles.circleWrap}
            onPress={handleAvatarTap}
            activeOpacity={0.85}
          >
            <Image source={avatarSrc(playerAvatarId, staminaCurrent, playerStats.level)} style={[styles.circleImg, styles.playerPortraitImage]} resizeMode="cover" resizeMethod="resize" />
          </TouchableOpacity>
          <View
            ref={rupertPortraitRef}
            style={[styles.circleWrap, rupertAwayFromGarden && styles.rupertAway]}
            pointerEvents="none"
          >
            {!rupertAwayFromGarden && (
              <Image source={rupertSrc(rupertPortrait)} style={[styles.circleImg, styles.npcPortraitImage]} resizeMode="cover" resizeMethod="resize" />
            )}
          </View>
          {/* Bag icon or locked slot */}
          {playerBag.unlocked ? (
            <View ref={bagIconViewRef}>
              <BagIconButton bag={playerBag}
                unlocked={true}
                bagId={playerBag.bagId}
                onPress={handleOpenBag}
                pulsing={!bagInspected}
              />
            </View>
          ) : (
            <View style={[styles.circleWrap, styles.circleWrapLocked]}>
              <Ionicons name="lock-closed" size={26} color="#555" />
            </View>
          )}
        </View>

        {/* Garden Plot */}
        {playerBag.slots.some((item) => item?.id === "bountiful_harvest_scroll" && item.equipped) ? (
          <TouchableOpacity onPress={() => { void applyBountifulHarvestScroll(); }} style={{ marginHorizontal: 16, padding: 12, borderRadius: 10, backgroundColor: "rgba(47,174,85,0.24)", borderColor: "#2FAE55", borderWidth: 1 }}>
            <Text style={{ color: "#E7F8E9", fontFamily: "Oldenburg", textAlign: "center" }}>Use Bountiful Harvest Scroll · +2 yield to planted plots</Text>
          </TouchableOpacity>
        ) : null}
        <Animated.View ref={cropAreaViewRef} style={[{ marginHorizontal: 16, marginTop: 12 }, plotOpacityStyle]}>
          <GardenPlot
            data={plotData}
            interactive={plotInteractive}
            attentionPulse={gts === "GARDEN_PLOT_INTERACTIVE" && !plotData.wateredToday}
            selectedFertilizerId={selectedFertilizer}
            fertilizerAvailable={selectedFertilizerAvailable}
            fertilizerCount={selectedFertilizerCount}
            actionCosts={{ water: waterCost, pullWeeds: pullWeedsCost, fertilize: fertilizeCost }}
            onWater={handleWater}
            onPullWeeds={handlePullWeeds}
            onFertilize={handleFertilize}
            onHarvest={handleHarvest}
            onCropTap={handleCropTap}
            onSpendStamina={spendSecondPlotStamina}
            onLockedAction={() => showPlayerBubble('"That won\'t achieve anything."')}
          />
        </Animated.View>

        {([2, 3, 4] as const).map((plotNumber) => {
          const unlocked = plotNumber === 2 ? secondPlotUnlocked : plotNumber === 3 ? thirdPlotUnlocked : fourthPlotUnlocked;
          if (!unlocked) return null;
          const data = {
            ...createEmptyGardenPlot(plotNumber),
            yieldUpgradeLevel: plotYieldUpgradeLevels[`garden_plot_0${plotNumber}`] ?? 0,
          };
          return (
            <Animated.View
              key={plotNumber}
              ref={(view: ViewInstance | null) => { auxiliaryCropAreaRefs.current[plotNumber] = view; }}
              style={[styles.secondPlotWrap, plotOpacityStyle]}
            >
              <GardenPlot
                key={`${plotNumber}-${harvestScrollRevision}`}
                data={data}
                interactive={false}
                selectedFertilizerId={selectedFertilizer}
                fertilizerAvailable={selectedFertilizerAvailable}
                fertilizerCount={selectedFertilizerCount}
                onWater={() => {}}
                onPullWeeds={() => {}}
                onFertilize={() => {}}
                onHarvest={() => {}}
                onCropTap={() => {}}
                onSpendStamina={spendSecondPlotStamina}
                onSpendWater={spendAuxiliaryWater}
                onHarvestStored={(item) => { void animateHarvestToPlayerBag(item, plotNumber); }}
                onActionSuccess={() => { audioManager.playSoundEffect('action', { maxDurationMs: 3000 }); }}
                actionCosts={{ water: waterCost, pullWeeds: pullWeedsCost, fertilize: fertilizeCost }}
              />
            </Animated.View>
          );
        })}

      </ScrollView>

      {/* ── Activity Bar ── */}
      <View onLayout={(e) => setActivityBarH(e.nativeEvent.layout.height)}>
        <ActivityBar
          visible={showActivityBar}
          enabledActivities={["well", "collectWood", "collectStone", "workout"]}
          endurance={getEffectiveEndurance(playerStats)}
          temporaryStaminaReduction={getActiveStaminaBuffReduction(playerStats)}
          onActivity={handleActivity}
          onLockedTap={handleLockedActivity}
        />
      </View>

      {/* ── Location bar ── */}
      <View
        style={[styles.locationBar, { paddingBottom: insets.bottom + 4 }]}
        onLayout={(e) => setLocationBarH(e.nativeEvent.layout.height)}
      >
        {/* Kitchen button */}
        <TouchableOpacity
          style={[styles.locBtn, kitchenBtnEnabled ? styles.locBtnActive : styles.locBtnLocked]}
          disabled={!kitchenBtnEnabled}
          onPress={handleKitchenTap}
          activeOpacity={0.8}
        >
          <Image
            source={IMG.loc_kitchen}
            style={[styles.locBtnImg, !kitchenBtnEnabled && styles.locBtnImgLocked]}
            resizeMode="contain" resizeMethod="resize"
           
          />
        </TouchableOpacity>

        {/* Garden Storage button */}
        <RNAnimated.View ref={questGardenTargetRef} collapsable={false} style={{ flex: 1, transform: [{ scale: storagePulse }] }}>
        <TouchableOpacity
          style={[styles.locBtn, navEnabled ? styles.locBtnActive : styles.locBtnLocked]}
          disabled={!navEnabled}
          onPress={navEnabled ? handleStorageTap : undefined}
          activeOpacity={0.8}
        >
          <Image
            source={IMG.loc_storage}
            style={[styles.locBtnImg, !navEnabled && styles.locBtnImgLocked]}
            resizeMode="contain" resizeMethod="resize"
           
          />
        </TouchableOpacity>

        </RNAnimated.View>
        {/* Guest progression unlocks Dining first, then all core travel. */}
        {([
{ id: "dining",    img: IMG.loc_dining    },
{ id: "dormitory", img: IMG.loc_dormitory },
{ id: "mail",      img: IMG.loc_mail      },
{ id: "explore",   img: IMG.loc_explore   },
        ] as const).map((loc) => {
const guestDormitoryBlocked = rupertInDining && loc.id === "dormitory";
const diningAvailable = diningUnlocked && loc.id === "dining";
const dormitoryAvailable = coreTravelUnlocked && loc.id === "dormitory";
const mailAvailable = coreTravelUnlocked && loc.id === "mail";
const exploreAvailable = exploreUnlocked && loc.id === "explore";
const active = guestDormitoryBlocked || diningAvailable || dormitoryAvailable || mailAvailable || exploreAvailable;
const onPress = guestDormitoryBlocked
  ? () => showPlayerBubble('"I need to cook herb soup for the guest."')
  : diningAvailable
    ? () => {
        audioManager.playSoundEffect("footstep", { maxDurationMs: 4000 });
        router.replace("/dining");
      }
    : dormitoryAvailable
      ? () => {
          audioManager.playSoundEffect("walking-on-wood", { maxDurationMs: 5000 });
          router.replace("/dormitory");
        }
      : mailAvailable
        ? () => {
            audioManager.playSoundEffect("footstep", { maxDurationMs: 4000 });
            router.replace("/mail");
          }
      : exploreAvailable
        ? () => {
            audioManager.playSoundEffect("footstep", { maxDurationMs: 4000 });
            router.replace({ pathname: "/outside-tavern", params: { returnTo: "garden" } });
          }
      : undefined;
return (
  <TouchableOpacity
    key={loc.id}
    style={[styles.locBtn, active ? styles.locBtnActive : styles.locBtnLocked]}
    disabled={!active}
    onPress={onPress}
    activeOpacity={0.8}
  >
    <Image
      source={loc.img}
      style={[styles.locBtnImg, !active && styles.locBtnImgLocked]}
      resizeMode="contain"
      resizeMethod="resize"
    />
    {loc.id === "dining" && <DiningGuestCountBadge count={guestCount} />}
    {loc.id === "dormitory" && sleepReady && <LocationStatusBadge kind="sleep" />}
    {loc.id === "mail" && mailboxUnread && <LocationStatusBadge kind="mail" />}
    {loc.id === "explore" && (receptionistPresent ? <LocationStatusBadge kind="receptionist" /> : merchantPresent ? <LocationStatusBadge kind="merchant" /> : null)}
  </TouchableOpacity>
);
        })}
      </View>

      {/* ── Loading overlay ── */}
      {gts === "LOADING" && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,5,0,0.7)", zIndex: 200 }]} pointerEvents="box-only" />
      )}

      {/* ── Bubble ── */}
      {renderBubble()}

      {/* ── Player thought bubble ── */}
      {renderPlayerBubble()}

      {/* ── Tear-out Modal ── */}
      <Modal visible={showTearOut} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.tearOutPanel}>
            <Text style={styles.tearOutTitle}>Tear it out?</Text>
            <Text style={styles.tearOutDesc}>
              Do you want to tear everything out and replant?
            </Text>
            <View style={styles.tearOutBtns}>
              <TouchableOpacity style={styles.tearOutBtnNo} onPress={handleTearOutNo} activeOpacity={0.8}>
                <Text style={styles.tearOutBtnText}>No</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.tearOutBtnYes} onPress={handleTearOutYes} activeOpacity={0.8}>
                <Text style={styles.tearOutBtnText}>Yes</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Garden Storage Modal ── */}
      <Modal visible={showStorage} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.storagePanel, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.storageTitleRow}>
              <Image source={IMG.loc_storage} style={{ width: 28, height: 28 }} resizeMode="contain" resizeMethod="resize" />
              <Text style={styles.panelTitle}>Garden Storage</Text>
            </View>
            <View style={styles.divider} />

            <ScrollView
              style={styles.storageScroll}
              contentContainerStyle={styles.storageScrollContent}
              showsVerticalScrollIndicator
              nestedScrollEnabled
            >
              <Text style={styles.storeCatLabel}>Water Storage</Text>
              <View style={styles.storeRow}>
                <Image source={require("../assets/images/water.png")} style={{ width: 32, height: 32 }} resizeMode="contain" />
                <Text selectable style={[styles.storeItemQty, waterStorage.amount === waterStorage.capacity && { color: "#69D77C" }]}>{waterStorage.amount}/{waterStorage.capacity} liter</Text>
              </View>
              {/* Seeds */}
              {seeds.length > 0 && (
                <>
                  <Text style={styles.storeCatLabel}>Seeds</Text>
                  {seeds.map(item => (
                    <View key={item.id} style={styles.storeRow}>
                      <Text style={styles.storeItemName}>{item.name}</Text>
                      <Text style={styles.storeItemQty}>×{item.quantity}</Text>
                    </View>
                  ))}
                </>
              )}

              {/* Fertilizers */}
              {fertilizers.length > 0 && (
                <>
                  <Text style={styles.storeCatLabel}>Fertilizers</Text>
                  {fertilizers.map(item => (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.storeRow, selectedFertilizer === item.id && styles.storeRowSelected]}
                      onPress={() => selectFertilizer(item.id)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.storeRowLeft}>
                        <Image
                          source={item.id === "premium_fertilizer" ? IMG.premium_fertilizer : IMG.standard_fertilizer}
                          style={styles.storeItemImage}
                          resizeMode="contain"
                          resizeMethod="resize"
                        />
                        {selectedFertilizer === item.id && (
                          <Ionicons name="checkmark-circle" size={16} color="#C4943A" style={{ marginRight: 6 }} />
                        )}
                        <Text style={styles.storeItemName}>{item.name}</Text>
                      </View>
                      <Text style={styles.storeItemQty}>×{item.quantity}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {/* Herb bags */}
              {harvestBags.length > 0 && (
                <>
                  <Text style={styles.storeCatLabel}>Harvest</Text>
                  {harvestBags.map((item, idx) => (
                    <View key={`${item.id}_${idx}`} style={styles.storeRow}>
                      <Text style={styles.storeItemName}>{item.name}</Text>
                      <Text style={styles.storeItemQty}>×{item.quantity}</Text>
                    </View>
                  ))}
                </>
              )}

              {seeds.length === 0 && fertilizers.length === 0 && harvestBags.length === 0 && (
                <Text style={styles.storeEmpty}>Storage is empty.</Text>
              )}

              {/* Materials (shared resources – informational, always visible) */}
              <Text style={styles.storeCatLabel}>Materials</Text>
              {CORE_MATERIAL_IDS.map(resId => (
                <View key={resId} style={styles.storeRow}>
                  <Text style={styles.storeItemName}>{RESOURCE_NAMES[resId]}</Text>
                  <Text style={[styles.storeItemQty, sharedResources[resId] === 0 && styles.storeItemQtyZero]}>
                    ×{sharedResources[resId]}
                  </Text>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.closeBtn} onPress={() => setShowStorage(false)} activeOpacity={0.8}>
              <Text style={styles.closeBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Player Bag Modal ── */}
      <PlayerBag
        bag={playerBag}
        visible={bagOpen}
        onClose={() => setBagOpen(false)}
        context="garden"
        dayIdx={dayIdx}
        onTransferItem={() => {
          // Garden context: no table, handled via discard dialog inside PlayerBag
        }}
        onBagUpdated={(nextBag) => {
          setPlayerBag(nextBag);
          playerBagRef.current = nextBag;
        }}
        onStatsUpdated={setPlayerStats}
        onStaminaUpdated={(nextStamina) => {
          staminaCurrentRef.current = nextStamina;
          setStaminaCurrent(nextStamina);
          setStaminaDisplay(nextStamina);
          staminaSV.value = nextStamina;
        }}
        onDiscardItem={async (slotIdx, item) => {
          // Remove item from bag (called after user confirms discard outside protection)
          const newBag: PlayerBagData = {
            ...playerBag,
            slots: playerBag.slots.map((s, i) => {
              if (i !== slotIdx || !s) return s;
              const remaining = s.quantity - item.quantity;
              return remaining > 0 ? { ...s, quantity: remaining } : null;
            }),
          };
          setPlayerBag(newBag);
          playerBagRef.current = newBag;
          await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(newBag)).catch(() => {});
          audioManager.playSoundEffect("moveitem", { maxDurationMs: 3000 });
        }}
        onShowThoughtBubble={(text) => {
          // Show player thought bubble for garden discard protection
          if (!playerBubble) {
            if (playerBubbleTimer.current) clearTimeout(playerBubbleTimer.current);
            setPlayerBubble(text);
            playerBubbleTimer.current = setTimeout(() => { setPlayerBubble(null); }, 2800);
          }
        }}
      />

      {/* ── Status Modal ── */}
      <StatusModal
        visible={statusOpen}
        onClose={() => setStatusOpen(false)}
        stats={playerStats}
        currentStamina={staminaCurrent}
        currentLife={lifeCurrent}
        onStatsUpdated={handleStatsUpdated}
      />

      <SeedSelectionModal
        visible={seedModalVisible}
        seeds={seeds.map(seed => ({
          id: seed.id,
          name: seed.name,
          quantity: seed.quantity,
        }))}
        selectedSeedId={selectedSeedId}
        busy={plantBusy}
        onSelect={setSelectedSeedId}
        onClose={() => {
          setSeedModalVisible(false);
          setSelectedSeedId(null);
        }}
        onConfirm={handleConfirmPlant}
      />

      {/* ── Float message ── */}
      {floatMsg && (
        <View
          style={{ position: "absolute", alignSelf: "center", top: "45%", zIndex: 800 }}
          pointerEvents="none"
        >
          <View style={{ backgroundColor: "rgba(20,10,0,0.75)", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
            <Text style={{ color: "#C4943A", fontFamily: "Oldenburg", fontSize: 14 }}>{floatMsg}</Text>
          </View>
        </View>
      )}

      {/* ── Flying item overlay — always rendered; opacity driven by animation */}
      <ScrollActivationOverlay activationKey={scrollActivationKey} />
      <Animated.View style={flyAnimStyle} pointerEvents="none">
        {flyImg && <Image source={flyImg} style={{ width: 56, height: 56 }} resizeMode="contain" resizeMethod="resize" />}
      </Animated.View>

      {/* ── Action flash overlays (getwater / getwood / getstone) ─────────── */}
      {actionFlashes.map(flash => (
        <RNAnimated.View
          key={flash.key}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: W / 2 - 90,
            top: Math.max(headerH + 20, (H - locationBarH - activityBarH - insets.bottom + headerH) / 2 - 90),
            width: 180,
            height: 180,
            opacity: flash.opacityAnim,
            transform: [{ translateY: flash.translateYAnim }],
            zIndex: 500,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Image source={flash.image} style={{ width: 120, height: 120 }} resizeMode="contain" resizeMethod="resize" />
          {flash.plusText && (
            <Text style={{
              color: "#44CC44",
              fontFamily: "Oldenburg",
              fontSize: 22,
              fontWeight: "700",
              marginTop: 4,
              textShadowColor: "rgba(0,0,0,0.8)",
              textShadowOffset: { width: 1, height: 1 },
              textShadowRadius: 3,
            }}>
              {flash.plusText}
            </Text>
          )}
        </RNAnimated.View>
      ))}

      {/* ── Workout overlay ───────────────────────────────────────────────── */}
      {workoutState !== "none" && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: W / 2 - 90,
            top: Math.max(headerH + 20, (H - locationBarH - activityBarH - insets.bottom + headerH) / 2 - 90),
            width: 180,
            alignItems: "center",
            zIndex: 500,
          }}
        >
          <Image
            source={workoutState === "phase2" ? IMG.workout2 : IMG.workout1}
            style={{ width: 180, height: 180 }}
            resizeMode="contain" resizeMethod="resize"
          />
          {workoutState === "phase2" && (
            <Text style={{ color: "#44CC44", fontFamily: "Oldenburg", fontSize: 16, fontWeight: "700", marginTop: 6, textShadowColor: "rgba(0,0,0,0.8)", textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 3 }}>
              +5 Growth Points
            </Text>
          )}
        </View>
      )}

      {/* ── Logbook Modal */}
      <Modal
        visible={showMenu || showLogbook}
        transparent
        animationType="fade"
        onRequestClose={() => { setShowMenu(false); setShowLogbook(false); }}
        onShow={() => {
          requestAnimationFrame(() => logbookScrollRef.current?.scrollToEnd({ animated: false }));
        }}
      >
        {showMenu && <View style={styles.modalOverlay}>
          <View style={styles.menuPanel}>
            <Text style={styles.panelTitle}>Menu</Text>
            <View style={styles.divider} />
            {[
              { icon: "play" as const, label: "Resume", action: () => setShowMenu(false) },
              { icon: "book-outline" as const, label: "Logbook", action: () => {
                setShowMenu(false);
                setShowLogbook(true);
              } },
              { icon: "save-outline" as const, label: "Save", action: handleManualSave },
              { icon: "home-outline" as const, label: "Main Menu", action: handleMainMenu },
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
        {showLogbook && (<View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "center", alignItems: "center" }}>
          <View style={{ backgroundColor: "#1A0F00", borderWidth: 1.5, borderColor: "#C4943A", borderRadius: 16, padding: 20, height: "80%", width: W * 0.88 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <Text style={{ color: "#C4943A", fontFamily: "Oldenburg", fontSize: 17 }}>Logbook</Text>
              <TouchableOpacity onPress={() => setShowLogbook(false)}>
                <Ionicons name="close" size={22} color="#C4943A" />
              </TouchableOpacity>
            </View>
            <View style={{ height: 1, backgroundColor: "rgba(196,148,58,0.22)", marginBottom: 12 }} />
            <ScrollView
              ref={logbookScrollRef}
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
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0A0500" },
  bgOverlay: { backgroundColor: "rgba(0,0,0,0.30)", zIndex: 0 },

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
  staFloat: {
    position: "absolute", right: -8, top: 12,
    backgroundColor: "rgba(200,50,20,0.90)", borderRadius: 10,
    paddingHorizontal: 7, paddingVertical: 2, zIndex: 1000, elevation: 30,
  },
  staFloatText: { color: "#FFF", fontSize: 12, fontFamily: "Oldenburg", fontWeight: "700" },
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
  rupertAway: { opacity: 0, borderColor: "transparent", backgroundColor: "transparent" },

  // Location bar
  locationBar: {
    flexDirection: "row", gap: 5, paddingVertical: 8, paddingHorizontal: 8,
    backgroundColor: "#000000",
    borderTopWidth: 1, borderTopColor: "rgba(196,148,58,0.20)", zIndex: 2,
  },
  locBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 6, borderRadius: 10, borderWidth: 1, minHeight: 54 },
  locBtnActive: { backgroundColor: "rgba(196,148,58,0.22)", borderColor: "rgba(196,148,58,0.55)" },
  locBtnLocked: { backgroundColor: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.07)" },
  locBtnImg: { width: 42, height: 42 },
  locBtnImgLocked: { opacity: 0.20 },

  secondPlotWrap: {
    marginHorizontal: 16,
    marginTop: 6,
  },

  // Tear-out modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.76)", alignItems: "center", justifyContent: "center" },
  tearOutPanel: {
    width: "82%", backgroundColor: "#160B03", borderRadius: 20, padding: 24,
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)", alignItems: "center", gap: 12,
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 24,
  },
  tearOutTitle: { color: "#F5E6C8", fontSize: 17, fontFamily: "Oldenburg", letterSpacing: 0.8, textAlign: "center" },
  tearOutDesc: { color: "rgba(240,232,213,0.72)", fontSize: 14, lineHeight: 21, textAlign: "center", fontStyle: "italic" },
  tearOutBtns: { flexDirection: "row", gap: 14, marginTop: 8 },
  tearOutBtnNo: {
    flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: 12,
    backgroundColor: "rgba(196,148,58,0.12)", borderWidth: 1, borderColor: "rgba(196,148,58,0.30)",
  },
  tearOutBtnYes: {
    flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: 12,
    backgroundColor: "rgba(200,50,20,0.18)", borderWidth: 1, borderColor: "rgba(200,50,20,0.40)",
  },
  tearOutBtnText: { color: "#F5E6C8", fontSize: 15, fontFamily: "Oldenburg" },

  // Garden Storage modal
  storagePanel: {
    width: "88%", maxHeight: "80%", backgroundColor: "#160B03", borderRadius: 20,
    padding: 20, borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)",
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 24,
  },
  storageTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  storageScroll: { flexShrink: 1 },
  storageScrollContent: { paddingBottom: 4 },
  panelTitle: { color: "#F5E6C8", fontSize: 18, fontFamily: "Oldenburg", letterSpacing: 1, textAlign: "center" },
  divider: { height: 1, backgroundColor: "rgba(196,148,58,0.22)", marginVertical: 10 },
  storeCatLabel: {
    color: "#C4943A", fontSize: 12, fontFamily: "Oldenburg",
    letterSpacing: 1, marginTop: 8, marginBottom: 4, textTransform: "uppercase",
  },
  storeRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.03)", marginBottom: 4,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.12)",
  },
  storeRowSelected: {
    borderColor: "rgba(196,148,58,0.50)",
    backgroundColor: "rgba(196,148,58,0.10)",
  },
  storeRowLeft: { flexDirection: "row", alignItems: "center" },
  storeItemImage: { width: 28, height: 28, marginRight: 8 },
  storeItemName: { color: "#F0E8D5", fontSize: 13, fontFamily: "Oldenburg" },
  storeItemQty: { color: "#C4943A", fontSize: 13, fontFamily: "Oldenburg" },
  storeItemQtyZero: { color: "rgba(196,148,58,0.35)" },
  storeEmpty: { color: "rgba(240,232,213,0.4)", fontSize: 13, fontStyle: "italic", textAlign: "center", marginVertical: 16 },
  closeBtn: {
    backgroundColor: "rgba(196,148,58,0.16)", borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 36,
    borderWidth: 1, borderColor: "rgba(196,148,58,0.35)", marginTop: 12, alignSelf: "center",
  },
  closeBtnText: { color: "#F5E6C8", fontSize: 14, fontFamily: "Oldenburg", letterSpacing: 0.5 },

  // Menu modal
  menuPanel: {
    width: 264, backgroundColor: "#160B03", borderRadius: 20, padding: 24,
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.38)", gap: 2,
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 16, elevation: 24,
  },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 13, paddingHorizontal: 6, borderRadius: 10 },
  menuRowText: { color: "#F0E8D5", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 0.4 },
});
import { cropGrade } from "@/src/game/item-grade";
