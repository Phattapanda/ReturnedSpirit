import { MineViewport } from "@/src/components/mine-viewport";
import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Image, Modal, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/i18n/localized-text";
import { useLanguage } from "@/src/i18n/use-language";
import TravelHeader from "@/src/components/travel-header";
import { getItemImageSource } from "@/src/assets/item-images";
import { MINE_MAX_FLOOR, mineGridSize, enterMine, leaveMine, loadActiveMine, tapMineTile, type MineState, type MineTile } from "@/src/game/mine-system";

/** Code-drawn soil and excavations remain crisp at all phone sizes. */
function Soil({ tile, index }: { tile: MineTile; index: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: index % 3 === 0 ? "#725033" : "#63442e" }]}>
    {[0, 1, 2, 3, 4, 5, 6, 7].map(n => <View key={n} style={{ position: "absolute", left: `${8 + (n * 17 + index * 9) % 80}%`, top: `${8 + (n * 29 + index * 13) % 80}%`, width: n % 2 ? 8 : 3, height: 2, borderRadius: 2, backgroundColor: n % 2 ? "#472e20" : "#b58a54", transform: [{ rotate: `${n * 23}deg` }] }} />)}
    {tile.dug && <View style={{ position: "absolute", width: "86%", height: "68%", left: "7%", top: "17%", borderRadius: 80, borderBottomWidth: 4, borderTopWidth: 3, borderColor: "#a17446", borderTopColor: "#382418", backgroundColor: tile.content === "shaft" ? "#050403" : "#24180f", alignItems: "center", justifyContent: "center" }}>
      {tile.content === "shaft" && <Text style={{ color: "#dbc79f", fontSize: 24 }}>⌄</Text>}
    </View>}
  </View>;
}

export default function MineScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [state, setState] = useState<MineState | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const activeRun = useRef(false);
  activeRun.current = !!state;
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [refresh, setRefresh] = useState(0);
  const [confirmLeave, setConfirmLeave] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    void loadActiveMine().then(next => { if (active) setState(next); }).catch(() => { if (active) setMessage("Could not load the mine. Please reopen it."); }).finally(() => { if (active) setLoading(false); });
    const back = BackHandler.addEventListener("hardwareBackPress", () => { if (!activeRun.current) return false; if (!lock.current) setConfirmLeave(true); return true; });
    return () => { active = false; back.remove(); };
  }, []));
  async function start() {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { setState(await enterMine()); setRefresh(value => value + 1); setMessage("Tap the soil to dig. Each dig costs 1 Stamina."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not load the mine. Please reopen it."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function tap(index: number) {
    if (lock.current || !state) return;
    lock.current = true; setBusy(true);
    try { const result = await tapMineTile(index, state.floor); setState(result.state); setMessage(result.message); setRefresh(value => value + 1); }
    catch { setMessage("The action could not be completed. Please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function exit() {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await leaveMine(); setConfirmLeave(false); setState(null); setMessage(""); }
    catch { setMessage("The action could not be completed. Please try again."); setConfirmLeave(false); }
    finally { lock.current = false; setBusy(false); }
  }
  const viewportSize = Math.min(520, Math.max(200, width - 32));
  const cellSize = (viewportSize - 24) / 5;
  const gridSize = mineGridSize(state?.floor ?? 1);
  const gridWidth = gridSize * cellSize + (gridSize - 1) * 6;
  const remaining = state?.tiles.filter(tile => tile.dug && !tile.collected && (tile.content !== "empty" && tile.content !== "shaft")).length ?? 0;
  return <View style={styles.root}>
    <View pointerEvents={busy ? "none" : "auto"}><TravelHeader locationName="Mine" showPortraitRow discardUnlocked refreshKey={refresh} /></View>
    <ScrollView scrollEnabled={!dragging} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <Text style={styles.title}>Mine</Text>
      {state && <Text style={styles.depth}>{t("Floor")} {state.floor} / {MINE_MAX_FLOOR}</Text>}
      {!!message && <View style={styles.message}><Text accessibilityLiveRegion="polite" style={styles.messageText}>{message}</Text></View>}
      {loading ? <ActivityIndicator color="#e5c080" /> : !state ? <>
        <Text style={styles.title}>Mine Entrance</Text>
        <Text style={styles.messageText}>Entry costs 1 Mining Permit. Resuming this visit and descending are free.</Text>
        <TouchableOpacity testID="mine-enter" style={styles.button} disabled={busy} onPress={() => { void start(); }}><Text style={styles.buttonText}>Enter the Mine</Text></TouchableOpacity>
        <TouchableOpacity style={styles.button} disabled={busy} onPress={() => router.canGoBack() ? router.back() : router.replace("/outside-tavern")}><Text style={styles.buttonText}>Go Back</Text></TouchableOpacity>
      </> : <MineViewport key={`${state.floor}-${viewportSize}`} viewportSize={viewportSize} gridWidth={gridWidth} margin={cellSize} onDragging={setDragging}><View style={[styles.grid, { width: gridWidth }]}>
        {state.tiles.map((tile, index) => {
          const item = tile.dug && !tile.collected && (tile.content !== "empty" && tile.content !== "shaft") ? tile.content : null;
          const inert = tile.dug && !item && tile.content !== "shaft";
          const label = !tile.dug ? "Dig" : item ? "Collect" : tile.content === "shaft" ? "Descend" : "Empty";
          return <TouchableOpacity key={`${state.floor}-${index}`} testID={`mine-tile-${index}`} accessibilityRole="button" accessibilityLabel={`${t(label)} ${index + 1}`} disabled={busy} onPress={() => { if (!inert) void tap(index); }} activeOpacity={inert ? 1 : 0.75} style={[styles.tile, { width: cellSize, height: cellSize }]}>
            <Soil tile={tile} index={index} />
            {item && <Image pointerEvents="none" source={getItemImageSource(item)} style={styles.loot} resizeMode="contain" />}
          </TouchableOpacity>;
        })}
      </View></MineViewport>}
      {state && <>
      <Text style={styles.note}>Swipe with one or two fingers to move the grid.</Text>
      <Text style={styles.note}>Dig: 1 Stamina · Descend / collect: free</Text>
      <Text style={styles.note}>{t("Items on the ground")}: {remaining}</Text>
      <Text style={styles.help}>{state?.floor === MINE_MAX_FLOOR ? "This is the final floor for now. Collect your finds, then leave the mine." : "Uncover the black passage, then tap it again to descend. All remaining finds and undug soil on this floor will be lost."}</Text>
      <TouchableOpacity style={styles.button} disabled={busy} onPress={() => setConfirmLeave(true)}><Text style={styles.buttonText}>Return to surface</Text></TouchableOpacity>
      </>}
    </ScrollView>
    <Modal visible={confirmLeave} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirmLeave(false); }}>
      <View style={styles.backdrop}><View style={styles.dialog}><Text style={styles.title}>Return to surface?</Text><Text style={styles.help}>Collected items stay in your bag. Everything left in the mine will be lost. Your next visit starts on floor 1. Returning is free.</Text><TouchableOpacity disabled={busy} style={styles.button} onPress={() => { void exit(); }}><Text style={styles.buttonText}>Return to surface</Text></TouchableOpacity><TouchableOpacity disabled={busy} style={styles.button} onPress={() => setConfirmLeave(false)}><Text style={styles.buttonText}>Stay</Text></TouchableOpacity></View></View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#1c1713" }, content: { alignItems: "center", padding: 16, gap: 12 },
  title: { color: "#edce96", fontSize: 26, fontWeight: "bold", textAlign: "center" }, depth: { color: "#eee1c8", fontSize: 18 },
  note: { color: "#c9b797", textAlign: "center", fontSize: 13 },
  message: { width: "100%", maxWidth: 520, minHeight: 65, justifyContent: "center", padding: 12, borderWidth: 1, borderColor: "#59442c", borderRadius: 9, backgroundColor: "#2c2219" }, messageText: { color: "#f1dfbf", textAlign: "center", fontSize: 15 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, tile: { borderWidth: 1, borderColor: "#9b7444", borderRadius: 8, overflow: "hidden" }, loot: { position: "absolute", width: "60%", height: "60%", left: "20%", top: "20%" },
  help: { color: "#dac9ad", fontSize: 14, lineHeight: 21, textAlign: "center", maxWidth: 520 }, button: { backgroundColor: "#594129", borderWidth: 1, borderColor: "#b28b51", padding: 14, borderRadius: 9, minWidth: 170 }, buttonText: { color: "#ffe2ac", fontWeight: "bold", textAlign: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", alignItems: "center", justifyContent: "center", padding: 24 }, dialog: { width: "100%", maxWidth: 420, backgroundColor: "#2c2219", padding: 22, borderRadius: 14, gap: 18 },
});
