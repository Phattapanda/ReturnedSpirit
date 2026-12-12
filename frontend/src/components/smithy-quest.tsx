import React, { useEffect, useRef, useState } from "react";
import { Modal, StyleSheet, TouchableOpacity, View, type ImageSourcePropType } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import StoryDialogOverlay, { type StoryDialogLine } from "./story-dialog-overlay";
import { offerSmithyQuest, chooseSmithyQuest, submitSmithyMaterials, type SmithyQuest } from "@/src/game/smithy-quest";
export default function SmithyQuestPanel({ onUpdated, playerName, portrait, characterScale, characterAspectRatio }: { onUpdated: () => void; playerName: string; portrait: ImageSourcePropType; characterScale: number; characterAspectRatio?: number }) {
  const [quest, setQuest] = useState<SmithyQuest | null>(null);
  const [branch, setBranch] = useState<"intro" | "yes" | "no" | "thanks" | null>(null);
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  useEffect(() => { let active = true; void offerSmithyQuest().then(state => { if (!active) return; setQuest(state); if (state.status === "offered") setBranch("intro"); }).catch(() => { if (active) setMessage("Could not load the quest. Please try again."); }); return () => { active = false; }; }, []);
  const smith = (text: string): StoryDialogLine => ({ speaker: "Smith", text });
  const player = (text: string): StoryDialogLine => ({ speaker: playerName, portrait, characterScale, characterAspectRatio, playerPortrait: true, text });
  const lines = branch === "intro" ? [
    smith("Hey adventurer, do you have a moment? I could use some help."),
    player("What do you need help with?"),
    smith("I urgently need to finish an order, but I don’t have enough time to go and get the materials."),
    player("How can I get the materials?"),
    smith("I have a mine permit. I’ll give you two of them. Please bring me 6 copper ores and 4 iron ores. You won’t find any iron ore until you reach floor 4."),
  ] : branch === "yes" ? [player("Sure, I can do that."), smith("Thanks a lot. Here, take these permits.")]
    : branch === "no" ? [player("I'm sorry, I have a lot to do."), smith("Alright, that’s a pity. I’ll just request the materials through the Adventurers' Guild in the usual way.")]
    : [smith("Thank you very much! Here, take this magical paint. You can use it for your kitchen table. Also, take a mining permit. Perhaps you’ll become a bona fide miner!")];
  async function act(choice?: boolean) {
    if (lock.current) return; lock.current = true; setBusy(true); setMessage("");
    try {
      const result = choice === undefined ? await submitSmithyMaterials() : await chooseSmithyQuest(choice);
      setQuest(result.state);
      if (!result.ok) { setMessage(result.message ?? "Please try again."); if (choice !== undefined) setBranch(null); return; }
      setBranch(choice === undefined ? "thanks" : choice ? "yes" : "no"); setIndex(0); onUpdated();
    } catch { setMessage("The action could not be completed. Please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  function advance() { if (index + 1 < lines.length) setIndex(index + 1); else setBranch(null); }
  return <>
    {quest?.status === "active" ? <TouchableOpacity style={styles.button} disabled={busy} onPress={() => void act()}><Text style={styles.label}>Submit materials</Text></TouchableOpacity> : null}
    {quest?.status === "offered" && !branch ? <TouchableOpacity style={styles.button} onPress={() => { setIndex(0); setBranch("intro"); }}><Text style={styles.label}>Talk to Smith</Text></TouchableOpacity> : null}
    {quest?.status === "expired" ? <Text style={styles.note}>The quest deadline has passed.</Text> : null}
    {!!message && <Text style={styles.note}>{message}</Text>}
    <Modal visible={branch !== null} transparent animationType="fade" onRequestClose={() => { if (!busy) setBranch(null); }}>
      <View style={{ flex: 1 }}><StoryDialogOverlay visible line={lines[index]} choices={branch === "intro" && index === lines.length - 1 ? [{ label: "YES", onPress: () => void act(true) }, { label: "NO", onPress: () => void act(false) }] : undefined} onContinue={advance} /></View>
    </Modal>
  </>;
}
const styles = StyleSheet.create({ button: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: "#C4943A", backgroundColor: "#78521C", alignItems: "center", justifyContent: "center", padding: 12 }, label: { color: "#F5E6C8", fontSize: 15, fontFamily: "Oldenburg", textAlign: "center" }, note: { color: "#F5BB77", textAlign: "center", padding: 8 } });
