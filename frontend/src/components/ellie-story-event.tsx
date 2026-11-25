import React, { useEffect, useRef, useState } from "react";
import { Animated, Modal, StyleSheet, View, type ImageSourcePropType } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import StoryDialogOverlay, { type StoryDialogLine } from "./story-dialog-overlay";
import RunEndingOverlay from "./RunEndingOverlay";
import { Text } from "@/src/i18n/localized-text";
import { useAudioManager } from "@/src/audio/AudioProvider";
import { DIALOG_CHARACTER_ASSETS } from "@/src/assets/dialog-character-assets";
import { advanceEllieStory, beginEllieStory, chooseEllieStory, type EllieChoice, type EllieStory } from "@/src/game/ellie-story";
import { beginChosenNextRun } from "@/src/game/death-angel-system";
import { PLAYER_AVATAR_KEY, type PlayerAvatarId } from "@/src/game/player-avatar";
import type { NextRunBonuses } from "@/src/game/next-run";

const MARKET = require("../../assets/images/market.webp");
const ALLEY = require("../../assets/images/side_alley.webp");
const intro: StoryDialogLine[] = [
  { text: "You try to make your way past the crowd. It’s a bit busier than usual today." },
  { text: "Suddenly, you are bumped from behind, causing you to lose your balance for a moment - though you manage to steady yourself." },
  { text: "Taken aback, you turn around and see a child running away. You notice that your bag is open and feels lighter than it did before." },
  { text: "You set off in pursuit." },
  { text: "The child runs into a side alley. You’ve never been here before." },
  { text: "Because of its short legs, the child is slower than you, and you catch it." },
  { speaker: "Thieving Child", portrait: DIALOG_CHARACTER_ASSETS.ellie.sad, text: "I am sorry! My brother is ill. Please give me the herbs. We have no parents and cannot afford to buy medicine." },
];
const guard: StoryDialogLine[] = [
  { speaker: "City Guard", portrait: DIALOG_CHARACTER_ASSETS.cityGuard, text: "Thank you; we have received several complaints regarding the orphans. We will address this with the orphanage." },
  { speaker: "City Guard", portrait: DIALOG_CHARACTER_ASSETS.cityGuard, text: "Here are your things." },
  { text: "You see the child being led away. Was this the right decision?" },
];
const kill: StoryDialogLine[] = [
  { speaker: "City Guard", portrait: DIALOG_CHARACTER_ASSETS.cityGuard, text: "Drop your weapons, child-killer!" },
  { text: "You were arrested and executed." },
];
type Props = { enabled: boolean; visit: number; playerName: string; playerPortrait: ImageSourcePropType; onComplete: () => void };
export default function EllieStoryEvent({ enabled, visit, playerName, playerPortrait, onComplete }: Props) {
  const [state, setState] = useState<EllieStory | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const [transitioning, setTransitioning] = useState(false);
  const [inAlley, setInAlley] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const audio = useAudioManager();
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void beginEllieStory().then(s => {
      if (!active || !s || s.phase === "done") return;
      setInAlley(s.phase !== "intro" || s.index >= 4);
      setState(s);
    }).catch(e => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [enabled, visit]);
  useEffect(() => {
    if (state?.phase !== "intro" || state.index !== 1) return;
    audio.playSoundEffect("combat-impact", { maxDurationMs: 1800 });
    const animation = Animated.sequence([12, -12, 9, -9, 5, -5, 0].map(toValue => Animated.timing(shake, { toValue, duration: 65, useNativeDriver: true })));
    animation.start();
    return () => animation.stop();
  }, [state?.phase, state?.index, audio.playSoundEffect, shake]);
  useEffect(() => () => audio.stopSoundEffect("running"), [audio.stopSoundEffect]);
  const help: StoryDialogLine[] = [
    { speaker: playerName, portrait: playerPortrait, playerPortrait: true, text: "You can keep the herbs. I hope you are telling the truth." },
    { speaker: "Thieving Child", portrait: DIALOG_CHARACTER_ASSETS.ellie.laugh, text: "Really? Thank you so, so much! We will return the favor whenever we can." },
    { speaker: "Ellie", portrait: DIALOG_CHARACTER_ASSETS.ellie.normal, text: "By the way, my name is Ellie and my brother’s name is Edward. We live nearby." },
    { text: "Shortly after saying the name, she hurries on and disappears around the corner." },
    { text: "Even if she happened to have lied, you have a clear conscience." },
  ];
  function animate(toValue: number, duration: number): Promise<void> {
    return new Promise(resolve => Animated.timing(fade, { toValue, duration, useNativeDriver: true }).start(() => resolve()));
  }
  async function proceed(choice?: EllieChoice) {
    if (lock.current || !state) return;
    lock.current = true; setBusy(true); setError(null);
    try {
      const chase = state.phase === "intro" && state.index === 3;
      const execution = state.phase === "kill" && state.index === 1;
      if (chase || execution) {
        setTransitioning(true);
        await animate(1, 550);
        if (chase) {
          audio.playSoundEffect("running", { maxDurationMs: 2400 });
          await new Promise(resolve => setTimeout(resolve, 2000));
          audio.stopSoundEffect("running");
          setInAlley(true);
        } else audio.stopGameplayMusic();
      }
      const next = choice ? await chooseEllieStory(choice) : await advanceEllieStory();
      setState(next);
      if (chase) await animate(0, 550);
      setTransitioning(false);
      if (next.phase === "done") { setState(null); onComplete(); }
    } catch(e) { setError(String(e)); setTransitioning(false); fade.setValue(0); }
    finally { lock.current = false; setBusy(false); }
  }
  async function nextRun(bonuses: NextRunBonuses, avatarId: PlayerAvatarId) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const slot = Math.max(1, Number(await AsyncStorage.getItem("@game:active_slot")) || 1);
      await AsyncStorage.setItem(PLAYER_AVATAR_KEY, String(avatarId));
      const result = await beginChosenNextRun(slot, bonuses);
      if (result === "ok") { setState(null); router.replace({ pathname: "/intro", params: { slotId: String(slot) } }); }
      else setError("Not enough Karma Points.");
    } catch(e) { setError(String(e)); }
    finally { lock.current = false; setBusy(false); }
  }
  if (!state || state.phase === "done") return error ? <Text>{error}</Text> : null;
  const dead = state.phase === "dead";
  const lines = state.phase === "intro" ? intro : state.phase === "guard" ? guard : state.phase === "help" ? help : kill;
  const choosing = state.phase === "intro" && state.index === 6;
  return <Modal visible transparent={false} animationType="none" onRequestClose={() => {}}>
    <View style={styles.root}>
      {!dead && <Animated.Image source={inAlley ? ALLEY : MARKET} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: "100%", height: "100%", transform: [{ translateX: shake }] }]} />}
      <StoryDialogOverlay visible={!dead && !transitioning} line={lines[state.index] ?? null}
        onContinue={!busy && !choosing ? () => { void proceed(); } : undefined}
        choicesVertical
        choices={choosing ? [
          { label: "Leave the child with the city guard and take back your herbs.", onPress: () => { void proceed("guard"); } },
          { label: "Leave the bag of herbs with the child.", onPress: () => { void proceed("help"); } },
          { label: "Kill the child.", onPress: () => { void proceed("kill"); } },
        ] : []} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "black", opacity: fade }]} />
      {error && !dead && <Text style={styles.error}>{error}</Text>}
      <RunEndingOverlay visible={dead && !transitioning} busy={busy} error={error} onStartNextRun={(bonuses, avatarId) => { void nextRun(bonuses, avatarId); }} />
    </View>
  </Modal>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: "black" }, error: { position: "absolute", top: 55, left: 20, right: 20, color: "red", backgroundColor: "black", padding: 12 } });
