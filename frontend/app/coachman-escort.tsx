import { MonsterInfoModal } from "@/src/components/bestiary";
import type { ForestMonsterId as BestiaryMonsterId } from "@/src/game/monster-definitions";
import { useMonsterKnowledge } from "@/src/game/use-monster-knowledge";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useManagedTimers } from "@/src/hooks/use-managed-timers";
import { Animated, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import Reanimated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useLocalSearchParams, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import TravelHeader from "@/src/components/travel-header";
import StoryDialogOverlay, { type StoryDialogLine } from "@/src/components/story-dialog-overlay";
import PortraitBubble, { portraitBubbleTop } from "@/src/components/portrait-bubble";
import { useAudioManager } from "@/src/audio/AudioProvider";
import { calculateIncomingPhysicalDamage, consumeArmorDurability, consumeWeaponDurability, getEquippedItem, rollPlayerPhysicalDamage } from "@/src/game/equipment-system";
import { DEFAULT_BAG, ITEM_ATTRIBUTE, PLAYER_BAG_KEY, normalizePlayerBagData, planAddToBag, type BagItem, type PlayerBagData } from "@/src/game/item-system";
import { DEFAULT_PLAYER_STATS, PLAYER_STATS_KEY, getEffectiveEndurance, getEffectiveStrength, normalizePlayerStats, type PlayerStats } from "@/src/game/player-stats";
import { FOREST_MONSTERS, getForestAttackPreview } from "@/src/game/forest-dungeon-system";
import { setCoachmanEscortPhase } from "@/src/game/coachman-escort-system";
import { unlockNextCityAfterEscort } from "@/src/game/travel-system";
import { PLAYER_AVATAR_KEY, normalizePlayerAvatarId, type PlayerAvatarId } from "@/src/game/player-avatar";
import { COACHMAN_DIALOG_SCALE, DIALOG_CHARACTER_ASSETS, PLAYER_DIALOG_SCALE, getDialogExpressionForStamina, getPlayerDialogAspectRatio, getPlayerDialogCharacter, getPlayerDialogScale } from "@/src/assets/dialog-character-assets";
import SceneBackground from "@/src/components/SceneBackground";
import { addKarmaPoints } from "@/src/game/progression";
import { grantMonsterGrowthPoints, MONSTER_GROWTH_POINTS } from "@/src/game/monster-growth";
import RunEndingOverlay from "@/src/components/RunEndingOverlay";
import type { NextRunBonuses } from "@/src/game/next-run";
import { beginChosenNextRun } from "@/src/game/death-angel-system";

const COACHMAN = DIALOG_CHARACTER_ASSETS.coachman;
const WOLF = require("../assets/images/wild_wolf.png");
const SLASH = require("../assets/images/slash.png");
const CRITICAL = require("../assets/images/critical.png");
const PUNCH = require("../assets/images/punch.png");
const CARCASS = require("../assets/images/monster_carcass.png");
const BACKGROUND = require("../assets/images/battle_tutorial.webp");
const WOLF_MAX_LIFE = 18;

type Phase = "journey" | "combat" | "victory" | "post" | "leaving";

function rollPercentage(): number {
  return Math.random() * 100;
}

function TutorialCombatMessage({ message }: { message: string }) {
  const sentences = message.match(/[^.!?]+[.!?]?/g) ?? [message];
  return <Text selectable style={styles.combatMessage}>{sentences.map((sentence, index) => {
    const cleanSentence = sentence.trim();
    const received = /Wild Wolf hits me for \d+ damage/i.test(cleanSentence);
    const dealt = /I hit the Wild Wolf.*for \d+ damage|I strike the Wild Wolf critically for \d+ damage/i.test(cleanSentence);
    return <Text key={`${index}-${cleanSentence}`} style={received ? styles.damageReceived : dealt ? styles.damageDealt : undefined}>{index > 0 ? " " : ""}{cleanSentence}</Text>;
  })}</Text>;
}

function preBattleLines(playerName: string, playerPortrait: ImageSourcePropType, playerScale: number, playerAspectRatio?: number): StoryDialogLine[] {
  return [
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "If we keep this pace, we should reach the next town soon." },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "As long as the road stays quiet. You hired me for the possibility that it doesn’t." },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "After all those stories about monsters on this road, I’d rather pay for protection than lose my cargo." },
    { text: "Suddenly, the horses rear up and the wagon comes to a sharp stop." },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "What the—?! Why did they stop?" },
    { text: "A low growl comes from the bushes. A moment later, a monster steps onto the road." },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "Looks like we found the reason." },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "By the gods… The rumors are true!" },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "Stay behind me. Keep the horses calm. I’ll handle this." },
  ];
}

function postBattleLines(playerName: string, playerPortrait: ImageSourcePropType, playerScale: number, playerAspectRatio?: number): StoryDialogLine[] {
  return [
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "That was a close one… A Wild Wolf this close to the road?" },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "What about the carcass?" },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "Keep it. You earned it." },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "The whole thing?" },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "Of course. The Adventurers’ Guild has butchers who can process monster carcasses for you. They’ll extract whatever useful materials they can and send them to you afterward." },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "Sounds convenient." },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "Though if you have a Butchering Knife you can butcher it yourself at home." },
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text: "Good to know. I’ll take it with me for now." },
    { speaker: "Coachman", portrait: COACHMAN, characterScale: COACHMAN_DIALOG_SCALE, text: "Just don’t put it too close to my cargo." },
  ];
}

function walkingPreBattleLines(playerName: string, playerPortrait: ImageSourcePropType, playerScale: number, playerAspectRatio?: number): StoryDialogLine[] {
  const player = (text: string): StoryDialogLine => ({ speaker: playerName, portrait: playerPortrait, playerPortrait: true, characterScale: playerScale, characterAspectRatio: playerAspectRatio, text });
  return [
    player("That’s a long march..."),
    player("What was that noise?!"),
    player("What the heck?!"),
  ];
}

export default function CoachmanEscortScreen() {
  const {
    setManagedTimeout: setTimeout,
  } = useManagedTimers();
  const router = useRouter();
  const [infoMonster, setInfoMonster] = useState<BestiaryMonsterId>();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isWalking = params.mode === "walk";
  const wolfKarmaGrantedRef = useRef(false);
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { crossfadeTo, stopGameplayMusic, playSoundEffect } = useAudioManager();
  const [phase, setPhase] = useState<Phase>("journey");
  const [dialogIndex, setDialogIndex] = useState(0);
  const [playerName, setPlayerName] = useState("Adventurer");
  const [playerPortrait, setPlayerPortrait] = useState(DIALOG_CHARACTER_ASSETS.avatar1.normal);
  const [playerScale, setPlayerScale] = useState(PLAYER_DIALOG_SCALE);
  const [playerAspectRatio, setPlayerAspectRatio] = useState(getPlayerDialogAspectRatio(1));
  const [stats, setStats] = useState<PlayerStats>(DEFAULT_PLAYER_STATS);
  const [combatBag, setCombatBag] = useState<PlayerBagData>(DEFAULT_BAG);
  const [life, setLife] = useState(DEFAULT_PLAYER_STATS.maximumLife);
  const wolfKnown = useMonsterKnowledge(phase === "combat" || phase === "victory" ? "wild_wolf" : undefined);
  const [wolfLife, setWolfLife] = useState(WOLF_MAX_LIFE);
  const [turn, setTurn] = useState(0);
  const [awaitingArmor, setAwaitingArmor] = useState(false);
  const [thought, setThought] = useState<string | null>(null);
  const [bagAttention, setBagAttention] = useState(false);
  const [busy, setBusy] = useState(false);
  const [headerRefreshKey, setHeaderRefreshKey] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [portraitBottom, setPortraitBottom] = useState(0);
  const [carcassPending, setCarcassPending] = useState(false);
  const [actionPanelHeight, setActionPanelHeight] = useState<number | null>(null);
  const [combatMessageHeight, setCombatMessageHeight] = useState(58);
  const [combatMessage, setCombatMessage] = useState("A Wild Wolf blocks the road.");
  const [runTransitionBusy, setRunTransitionBusy] = useState(false);
  const wolfOpacity = useRef(new Animated.Value(1)).current;
  const slashOpacity = useRef(new Animated.Value(0)).current;
  const criticalOpacity = useRef(new Animated.Value(0)).current;
  const punchOpacity = useRef(new Animated.Value(0)).current;
  const redFlash = useRef(new Animated.Value(0)).current;
  const blackFade = useRef(new Animated.Value(1)).current;
  const carcassAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const carcassOpacity = useRef(new Animated.Value(0)).current;
  const wolfAttackScale = useSharedValue(1);
  const wolfAttackOffset = useSharedValue(0);
  const wolfAttackStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: wolfAttackOffset.value },
      { scale: wolfAttackScale.value },
    ],
  }));

  const preLines = useMemo(() => isWalking ? walkingPreBattleLines(playerName, playerPortrait, playerScale, playerAspectRatio) : preBattleLines(playerName, playerPortrait, playerScale, playerAspectRatio), [isWalking, playerAspectRatio, playerName, playerPortrait, playerScale]);
  const postLines = useMemo(() => postBattleLines(playerName, playerPortrait, playerScale, playerAspectRatio), [playerAspectRatio, playerName, playerPortrait, playerScale]);
  const activeLines = phase === "journey" ? preLines : postLines;
  const attackPreview = useMemo(() => {
    return {
      body: getForestAttackPreview("wild_wolf", "body", stats, combatBag),
      head: getForestAttackPreview("wild_wolf", "head", stats, combatBag),
    };
  }, [combatBag, stats]);
  const attackSubtitle = (target: "head" | "body") => {
    const preview = attackPreview[target];
    return `${preview.minimumDamage}–${preview.maximumDamage} dmg · ${preview.hitChance}% hit chance`;
  };

  useEffect(() => {
    setActionPanelHeight(null);
  }, [screenWidth]);

  useEffect(() => {
    void (async () => {
      const [rawName, rawLife, rawStats, rawAvatar, rawBag, rawStamina] = await AsyncStorage.multiGet(["@game:player_name", "@game:life", PLAYER_STATS_KEY, PLAYER_AVATAR_KEY, PLAYER_BAG_KEY, "@game:stamina"]);
      setPlayerName(rawName[1]?.trim() || "Adventurer");
      const loadedStats = rawStats[1] ? normalizePlayerStats(JSON.parse(rawStats[1])) : DEFAULT_PLAYER_STATS;
      setStats(loadedStats);
      setLife(Math.max(1, Number.parseInt(rawLife[1] ?? String(loadedStats.maximumLife), 10) || loadedStats.maximumLife));
      const avatarId = normalizePlayerAvatarId(rawAvatar[1]);
      const savedStamina = rawStamina[1] === null ? loadedStats.maximumStamina : Number(rawStamina[1]);
      const expression = getDialogExpressionForStamina(Number.isFinite(savedStamina) ? Math.max(0, savedStamina) : loadedStats.maximumStamina);
      setPlayerPortrait(getPlayerDialogCharacter(avatarId, expression, require("../assets/images/avatar1_normal.png"), loadedStats.level));
      setPlayerScale(getPlayerDialogScale(avatarId, expression));
      setPlayerAspectRatio(getPlayerDialogAspectRatio(avatarId));
      setCombatBag(rawBag[1] ? normalizePlayerBagData(JSON.parse(rawBag[1])) : DEFAULT_BAG);
      if (!isWalking) Animated.timing(blackFade, { toValue: 0, duration: 550, useNativeDriver: true }).start();
    })();
    return () => stopGameplayMusic(600);
  }, [blackFade, isWalking, stopGameplayMusic]);

  useEffect(() => {
    if (phase !== "combat" && phase !== "victory") return;
    if (phase === "victory") { stopGameplayMusic(700); return; }
    crossfadeTo(life * 2 >= stats.maximumLife ? "battle-over50" : "battle-under50", 600);
  }, [crossfadeTo, life, phase, stats.maximumLife, stopGameplayMusic]);

  useEffect(() => {
    if (phase === "journey" && ((!isWalking && dialogIndex === 5) || (isWalking && dialogIndex === 1))) playSoundEffect("deep-monster-growl", { maxDurationMs: 6000 });
  }, [dialogIndex, isWalking, phase, playSoundEffect]);

  function showThought(text: string, pulseBag = false) {
    setThought(text);
    setBagAttention(pulseBag);
    setTimeout(() => setThought(null), 3600);
  }

  async function advanceDialog() {
    if (dialogIndex < activeLines.length - 1) { setDialogIndex((index) => index + 1); return; }
    if (phase === "journey") {
      if (!isWalking) await setCoachmanEscortPhase("combat");
      setCombatMessage("A Wild Wolf blocks the road.");
      setPhase("combat"); setDialogIndex(0);
      blackFade.setValue(1);
      Animated.timing(blackFade, { toValue: 0, duration: 600, useNativeDriver: true }).start();
      return;
    }
    setPhase("leaving");
    blackFade.setValue(0);
    Animated.timing(blackFade, { toValue: 1, duration: 650, useNativeDriver: true }).start(async () => {
      await Promise.all([setCoachmanEscortPhase("city_arrival"), unlockNextCityAfterEscort()]);
      router.replace("/next-city");
    });
  }

  function skipDialogToLastLine() {
    if (dialogIndex < activeLines.length - 1) setDialogIndex(activeLines.length - 1);
  }

  async function loadBag(): Promise<PlayerBagData> {
    const raw = await AsyncStorage.getItem(PLAYER_BAG_KEY);
    const bag = normalizePlayerBagData(raw ? JSON.parse(raw) : {});
    setCombatBag(bag);
    return bag;
  }

  function flashWolf() {
    wolfOpacity.setValue(1);
    Animated.sequence([
      Animated.timing(wolfOpacity, { toValue: 0.18, duration: 90, useNativeDriver: true }),
      Animated.timing(wolfOpacity, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  }

  function playWolfAttackAnimation() {
    wolfAttackScale.value = 1;
    wolfAttackOffset.value = 0;
    wolfAttackScale.value = withSequence(
      withTiming(1.16, { duration: 105 }),
      withTiming(1, { duration: 165 }),
    );
    wolfAttackOffset.value = withSequence(
      withTiming(14, { duration: 105 }),
      withTiming(0, { duration: 165 }),
    );
  }

  async function wolfAttacks(bag: PlayerBagData, defending = false, previousMessage = "") {
    const armor = getEquippedItem(bag, "armor");
    if (!armor && !isWalking) {
      setAwaitingArmor(true); setBusy(false);
      showThought("The monster is going to attack me. Without equipment, I don't stand a chance.", true);
      return;
    }
    playWolfAttackAnimation();
    await new Promise((resolve) => setTimeout(resolve, 105));
    if (turn === 0 || isWalking) {
      const normalDamage = Math.max(1, calculateIncomingPhysicalDamage(9, getEffectiveEndurance(stats), armor));
      const damage = defending ? Math.max(1, Math.ceil(normalDamage / 2)) : normalDamage;
      const nextLife = Math.max(isWalking ? 0 : 1, life - damage);
      const nextBag = damage > 0 && armor ? consumeArmorDurability(bag) : bag;
      await AsyncStorage.multiSet([["@game:life", String(nextLife)], [PLAYER_BAG_KEY, JSON.stringify(nextBag)]]);
      setCombatBag(nextBag);
      setLife(nextLife); setHeaderRefreshKey((value) => value + 1);
      const attackMessage = `Wild Wolf hits me for ${damage} damage.`;
      setCombatMessage(previousMessage ? `${previousMessage} ${attackMessage}` : attackMessage);
      playSoundEffect("combat-impact", { maxDurationMs: 3500 });
      redFlash.setValue(0.42);
      Animated.timing(redFlash, { toValue: 0, duration: 210, useNativeDriver: true }).start();
      if (nextLife <= 0) {
        setAwaitingArmor(false); setBagAttention(false); setBusy(false);
        return;
      }
    } else {
      const attackMessage = "I evade the Wild Wolf's attack.";
      setCombatMessage(previousMessage ? `${previousMessage} ${attackMessage}` : attackMessage);
      playSoundEffect("attack-miss", { maxDurationMs: 3000 });
    }
    setTurn((value) => value + 1);
    setAwaitingArmor(false); setBagAttention(false); setBusy(false);
  }

  async function playerAction(target: "head" | "body") {
    if (busy || phase !== "combat") return;
    setBusy(true);
    let bag = await loadBag();
    if (awaitingArmor) {
      if (!getEquippedItem(bag, "armor")) { setBusy(false); showThought("The monster is going to attack me. Without equipment, I don't stand a chance.", true); return; }
      await wolfAttacks(bag); return;
    }
    const weapon = getEquippedItem(bag, "weapon");
    if (!weapon && !isWalking) {
      setBusy(false);
      showThought("I have no chance with my fist alone. I need to equip my weapon.", true);
      return;
    }
    const criticalHit = turn === 1;
    if (!criticalHit && rollPercentage() >= attackPreview[target].hitChance) {
      const missMessage = `My attack against the Wild Wolf's ${target} misses.`;
      setCombatMessage(missMessage);
      playSoundEffect("attack-miss", { maxDurationMs: 3000 });
      setTimeout(() => { void wolfAttacks(bag, false, missMessage); }, 520);
      return;
    }
    const rolledDamage = Math.max(1, rollPlayerPhysicalDamage(getEffectiveStrength(stats), FOREST_MONSTERS.wild_wolf.physicalDefense, weapon));
    const targetedDamage = target === "head" ? Math.ceil(rolledDamage * 1.5) : rolledDamage;
    const damage = criticalHit ? targetedDamage * 2 : targetedDamage;
    const nextWolfLife = Math.max(0, wolfLife - damage);
    const attackMessage = criticalHit
      ? `I strike the Wild Wolf critically for ${damage} damage.`
      : `I hit the Wild Wolf's ${target} for ${damage} damage.`;
    if (weapon) bag = consumeWeaponDurability(bag);
    await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(bag));
    setCombatBag(bag);
    setWolfLife(nextWolfLife); setHeaderRefreshKey((value) => value + 1);
    setCombatMessage(attackMessage);
    playSoundEffect(weapon ? "sword-hit" : "combat-impact", { maxDurationMs: 3000 });
    slashOpacity.setValue(0);
    criticalOpacity.setValue(0);
    punchOpacity.setValue(0);
    const activeEffectOpacity = criticalHit ? criticalOpacity : weapon ? slashOpacity : punchOpacity;
    activeEffectOpacity.setValue(1);
    Animated.timing(activeEffectOpacity, { toValue: 0, duration: 480, useNativeDriver: true }).start();
    flashWolf();
    if (nextWolfLife <= 0) { setBusy(false); setTimeout(() => { void finishWolf(bag, attackMessage); }, 480); return; }
    setTimeout(() => { void wolfAttacks(bag, false, attackMessage); }, 520);
  }

  async function defendAction() {
    if (busy || phase !== "combat") return;
    setBusy(true);
    const bag = await loadBag();
    if (!getEquippedItem(bag, "armor") && !isWalking) {
      setAwaitingArmor(true);
      setBusy(false);
      showThought("The monster is going to attack me. Without equipment, I don't stand a chance.", true);
      return;
    }
    setAwaitingArmor(false);
    await wolfAttacks(bag, true, "I brace myself for the Wild Wolf's attack.");
  }

  function runBlocked() {
    const message = isWalking ? "I can't outrun the Wild Wolf." : "I can't leave the Coachman behind.";
    setCombatMessage(message);
    showThought(isWalking ? "I can't outrun it." : "I can't leave him behind.");
  }

  async function addWolfCarcass(sourceBag?: PlayerBagData): Promise<boolean> {
    const bag = sourceBag ?? await loadBag();
    const carcass: BagItem = { id: "monster_carcass", itemType: "monster_carcass", name: "Wild Wolf Carcass", quantity: 1, monsterId: "wild_wolf", attributes: [ITEM_ATTRIBUTE.MATERIAL] };
    const plan = planAddToBag(carcass, bag);
    if (!plan.canTransfer || plan.remainderQty > 0) return false;
    await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots: plan.updatedSlots }));
    setHeaderRefreshKey((value) => value + 1);
    return true;
  }

  async function finishWolf(bag: PlayerBagData, finalAttackMessage: string) {
    if (!wolfKarmaGrantedRef.current) {
      wolfKarmaGrantedRef.current = true;
      await addKarmaPoints(3);
      const growth = await grantMonsterGrowthPoints("wild_wolf");
      setStats(growth.stats);
      setHeaderRefreshKey((value) => value + 1);
    }
    setCombatMessage(`${finalAttackMessage} I defeat the Wild Wolf. +${MONSTER_GROWTH_POINTS.wild_wolf} Growth Points.`);
    playSoundEffect("victory", { maxDurationMs: 8000 });
    setPhase("victory");
    Animated.timing(wolfOpacity, { toValue: 0, duration: 1000, useNativeDriver: true }).start(async () => {
      carcassOpacity.setValue(1);
      const added = await addWolfCarcass(bag);
      if (!added) { setCarcassPending(true); setBagAttention(true); showThought("My bag is full. I need to make room for the Monster Carcass.", true); return; }
      Animated.parallel([
        Animated.timing(carcassAnim, { toValue: { x: 125, y: -210 }, duration: 850, useNativeDriver: true }),
        Animated.timing(carcassOpacity, { toValue: 0, duration: 850, useNativeDriver: true }),
      ]).start(() => beginPostBattle());
    });
  }

  async function collectPendingCarcass() {
    if (!await addWolfCarcass()) { showThought("I still need a free slot in my bag.", true); return; }
    setCarcassPending(false); setBagAttention(false);
    Animated.timing(carcassOpacity, { toValue: 0, duration: 500, useNativeDriver: true }).start(() => beginPostBattle());
  }

  function beginPostBattle() {
    blackFade.setValue(0);
    Animated.timing(blackFade, { toValue: 1, duration: 600, useNativeDriver: true }).start(async () => {
      if (isWalking) {
        await Promise.all([setCoachmanEscortPhase("city_exploration"), unlockNextCityAfterEscort()]);
        router.replace({ pathname: "/next-city", params: { arrival: "walk", returnTo: "outside" } });
        return;
      }
      await setCoachmanEscortPhase("post_combat");
      setDialogIndex(0); setPhase("post");
    });
  }

  async function startFollowingRun(bonuses: NextRunBonuses, avatarId: PlayerAvatarId) {
    if (runTransitionBusy) return;
    setRunTransitionBusy(true);
    try {
      const rawSlot = await AsyncStorage.getItem("@game:active_slot");
      const slotNumber = Math.max(1, Number.parseInt(rawSlot ?? "1", 10) || 1);
      await AsyncStorage.setItem(PLAYER_AVATAR_KEY, String(avatarId));
      const result = await beginChosenNextRun(slotNumber, bonuses);
      if (result !== "ok") {
        setRunTransitionBusy(false);
        return;
      }
      router.replace({ pathname: "/intro", params: { slotId: String(slotNumber) } });
    } finally {
      setRunTransitionBusy(false);
    }
  }

  const dialogLine = phase === "journey" || phase === "post" ? activeLines[dialogIndex] ?? null : null;
  const battleTop = portraitBottom || headerHeight + 120;
  const availableBattleHeight = Math.max(300, screenHeight - battleTop);
  const estimatedActionHeight = actionPanelHeight ?? 146;
  const battleBottomPadding = insets.bottom + 18;
  const monsterAreaHeight = Math.max(
    180,
    Math.min(310, availableBattleHeight - combatMessageHeight - estimatedActionHeight - battleBottomPadding - 24),
  );
  const wolfHeight = Math.max(142, Math.min(224, monsterAreaHeight - 72));

  return <View style={styles.root}>
    {phase === "combat" || phase === "victory" ? <>
      <SceneBackground source={BACKGROUND} topOffset={headerHeight} />
      <View style={styles.shade} />
      <TravelHeader locationName="Road to the Next City" showPortraitRow onHeaderHeightChange={setHeaderHeight} onPortraitBottomChange={setPortraitBottom} refreshKey={headerRefreshKey} bagAttention={bagAttention} onBagUpdated={setCombatBag} onStatsUpdated={setStats} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: battleBottomPadding }]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.monsterArea, { height: monsterAreaHeight, justifyContent: "flex-start" }]}>
          <Reanimated.View style={[styles.wolfAttackWrapper, { height: wolfHeight }, wolfAttackStyle]}>
            <Animated.Image source={WOLF} style={[styles.wolf, { opacity: wolfOpacity }]} resizeMode="contain" /><TouchableOpacity accessibilityRole="button" accessibilityLabel="View monster information" disabled={!wolfKnown} onPress={() => setInfoMonster("wild_wolf")} style={StyleSheet.absoluteFill} />
          </Reanimated.View>
          <Animated.Image source={SLASH} style={[styles.slashEffect, { height: wolfHeight, opacity: slashOpacity }]} resizeMode="contain" />
          <Animated.Image source={CRITICAL} style={[styles.slashEffect, { height: wolfHeight, opacity: criticalOpacity }]} resizeMode="contain" />
          <Animated.Image source={PUNCH} style={[styles.slashEffect, { height: wolfHeight, opacity: punchOpacity }]} resizeMode="contain" />
          {phase === "victory" ? <Animated.Image source={CARCASS} style={[styles.carcass, { opacity: carcassOpacity, transform: carcassAnim.getTranslateTransform() }]} resizeMode="contain" /> : null}
          <MonsterInfoModal id={infoMonster} onClose={() => setInfoMonster(undefined)} /><View style={styles.lifeRow}><Text style={styles.monsterName}>Wild Wolf:</Text><View style={styles.lifeTrack}><View style={[styles.lifeFill, { width: `${(wolfKnown ? wolfLife / WOLF_MAX_LIFE * 100 : 0)}%` }]} /></View><Text style={styles.lifeText}>{wolfKnown ? `${wolfLife}/${WOLF_MAX_LIFE}` : "??/??"}</Text></View>
        </View>
        <View style={styles.combatMessageCard} onLayout={(event) => {
          const measuredHeight = event.nativeEvent.layout.height;
          if (measuredHeight > 0 && measuredHeight !== combatMessageHeight) setCombatMessageHeight(measuredHeight);
        }}>
          <TutorialCombatMessage message={combatMessage} />
        </View>
        <View style={[styles.actionArea, actionPanelHeight !== null && { height: actionPanelHeight }]}>
          {phase === "combat" ? <View style={styles.actionPanel} onLayout={(event) => {
            const measuredHeight = event.nativeEvent.layout.height;
            if (measuredHeight > 0 && measuredHeight !== actionPanelHeight) setActionPanelHeight(measuredHeight);
          }}>
              <>
                <View style={styles.actionRow}><Action label="Attack Head" subtitle={attackSubtitle("head")} onPress={() => { void playerAction("head"); }} disabled={busy} /><Action label="Attack Body" subtitle={attackSubtitle("body")} onPress={() => { void playerAction("body"); }} disabled={busy} /></View>
                <View style={styles.actionRow}><Action label="Defend" subtitle="Prepare for the attack" onPress={() => { void defendAction(); }} disabled={busy} /><Action label="Run" subtitle="Unavailable" onPress={runBlocked} disabled={busy} danger /></View>
              </>
          </View> : carcassPending ? <TouchableOpacity style={styles.collectButton} onPress={() => { void collectPendingCarcass(); }}><Text style={styles.collectText}>Collect Monster Carcass</Text></TouchableOpacity> : null}
        </View>
      </ScrollView>
      {thought ? <PortraitBubble anchorX={70} screenWidth={screenWidth} text={thought} top={portraitBubbleTop(portraitBottom || 220)} variant="thought" highlightedPhrases={thought.includes("equip my weapon") ? ["equip my weapon"] : undefined} /> : null}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.redFlash, { opacity: redFlash }]} />
    </> : null}
    <Animated.View pointerEvents={phase === "journey" || phase === "post" || phase === "leaving" ? "auto" : "none"} style={[StyleSheet.absoluteFill, styles.black, { opacity: blackFade }]} />
    <StoryDialogOverlay visible={!!dialogLine} line={dialogLine} onContinue={() => { void advanceDialog(); }} onSkip={dialogIndex < activeLines.length - 1 ? skipDialogToLastLine : () => { void advanceDialog(); }} />
    <RunEndingOverlay visible={isWalking && life <= 0} busy={runTransitionBusy} onStartNextRun={(bonuses, avatarId) => { void startFollowingRun(bonuses, avatarId); }} />
  </View>;
}

function Action({ label, subtitle, onPress, disabled, danger = false }: { label: string; subtitle: string; onPress: () => void; disabled: boolean; danger?: boolean }) {
  return <TouchableOpacity style={[styles.action, danger && styles.danger, disabled && styles.disabled]} onPress={onPress} disabled={disabled} activeOpacity={0.8}><Text style={styles.actionLabel}>{label}</Text><Text style={styles.actionSubtitle}>{subtitle}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" }, black: { zIndex: 600, backgroundColor: "#000" }, shade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.24)" }, scroll: { flex: 1 }, content: { flexGrow: 1, justifyContent: "flex-start", gap: 12, paddingHorizontal: 14 },
  monsterArea: { height: 310, alignItems: "center", justifyContent: "flex-end", gap: 10 }, wolfAttackWrapper: { width: "72%", height: 224 }, wolf: { width: "100%", height: "100%", transform: [{ translateY: -8 }] }, carcass: { position: "absolute", bottom: 48, width: 120, height: 120 },
  slashEffect: { position: "absolute", top: 8, width: "68%", height: 220, zIndex: 20 },
  lifeRow: { width: "100%", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 5 }, monsterName: { width: 82, color: "#FFF2D2", fontFamily: "Oldenburg", fontSize: 12 }, lifeTrack: { flex: 1, height: 13, borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: "#E7C77A", backgroundColor: "rgba(32,5,2,0.88)" }, lifeFill: { height: "100%", backgroundColor: "#B52619" }, lifeText: { minWidth: 38, color: "#FFF2D2", fontFamily: "Oldenburg", fontSize: 11, fontVariant: ["tabular-nums"] },
  combatMessageCard: { minHeight: 58, justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: "rgba(196,148,58,0.48)", backgroundColor: "rgba(14,8,2,0.86)", padding: 10 },
  combatMessage: { color: "#F0E8D5", fontSize: 12, lineHeight: 18, textAlign: "center" },
  damageReceived: { color: "#FF554D", fontWeight: "800" },
  damageDealt: { color: "#65D77A", fontWeight: "800" },
  actionArea: { minHeight: 146, justifyContent: "center" }, actionPanel: { gap: 8, borderRadius: 16, borderWidth: 1.5, borderColor: "rgba(196,148,58,0.58)", backgroundColor: "rgba(18,9,2,0.94)", padding: 10 }, actionRow: { flexDirection: "row", gap: 8 }, action: { flex: 1, minHeight: 58, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 11, borderWidth: 1, borderColor: "rgba(196,148,58,0.48)", backgroundColor: "rgba(65,39,10,0.9)", padding: 8 }, danger: { borderColor: "rgba(181,73,51,0.72)", backgroundColor: "rgba(98,28,18,0.82)" }, disabled: { opacity: 0.45 }, actionLabel: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 13 }, actionSubtitle: { color: "rgba(240,232,213,0.58)", fontSize: 9, textAlign: "center" },
  collectButton: { minHeight: 58, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "rgba(80,48,12,0.95)", borderWidth: 1, borderColor: "#C4943A" }, collectText: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 14 }, redFlash: { zIndex: 550, backgroundColor: "#D0180B" },
});
