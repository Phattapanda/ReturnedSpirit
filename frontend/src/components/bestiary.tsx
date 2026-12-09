import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/i18n/localized-text";
import { FOREST_MONSTERS, type ForestMonsterId } from "@/src/game/monster-definitions";
import { MONSTER_IMAGES } from "@/src/assets/monster-images";
import { BESTIARY_PRICE, buyBestiaryEntry, loadBestiary, type BestiaryKnowledge } from "@/src/game/bestiary-system";
import { loadCurrencyCopper } from "@/src/game/currency-system";
import { BUTCHERING_DEFINITIONS, FOREST_DIRECT_LOOT } from "@/src/game/butchering-system";
import { ITEM_CATALOG } from "@/src/game/item-system";
import { MONSTER_GROWTH_POINTS } from "@/src/game/monster-growth";
import { getItemImageSource } from "@/src/assets/item-images";

export function Bestiary({ canPurchase = false, initialId, onClose }: { canPurchase?: boolean; initialId?: ForestMonsterId; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [knowledge, setKnowledge] = useState<BestiaryKnowledge | null>(null);
  const [selected, setSelected] = useState(initialId);
  const [balance, setBalance] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const buying = useRef(false);
  async function refresh() { const [data, coins] = await Promise.all([loadBestiary(), loadCurrencyCopper()]); setKnowledge(data); setBalance(coins); }
  useEffect(() => { void refresh().catch(() => setMessage("Could not load the bestiary. Please reopen it.")); }, []);
  async function buy(id: ForestMonsterId) {
    if (buying.current) return;
    buying.current = true; setBusy(true);
    try { setMessage(await buyBestiaryEntry(id)); await refresh(); }
    catch { setMessage("Purchase failed. Please try again."); }
    finally { buying.current = false; setBusy(false); }
  }
  const unlocked = !!selected && !!knowledge?.purchased.includes(selected);
  const monster = unlocked && selected ? FOREST_MONSTERS[selected] : null;
  const carcass = selected ? BUTCHERING_DEFINITIONS[selected] : null;
  const loot = selected ? [...new Set([...(FOREST_DIRECT_LOOT[selected] ?? []), ...(selected === "ember_chick" ? ["ember_feather"] : []), "recipe", "alchemy_recipe"])] : [];
  const row = (label: string, value: number | string) => <View key={label} style={styles.row}><Text style={styles.text}>{label}</Text><Text style={styles.value}>{value}</Text></View>;
  const lootRow = (id: string, note?: string) => <View key={id} style={styles.row}><Image source={getItemImageSource(id)} style={styles.item} resizeMode="contain" /><View style={styles.flex}><Text style={styles.text}>{ITEM_CATALOG[id]?.name ?? id}</Text>{note && <Text style={styles.note}>{note}</Text>}</View></View>;
  return <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
    <View style={styles.header}><Text style={[styles.title, styles.centered]} pointerEvents="none">Bestiary</Text><TouchableOpacity accessibilityRole="button" disabled={busy} onPress={onClose} style={[styles.button, styles.closeButton]}><Text style={styles.value}>Close</Text></TouchableOpacity></View>
    {canPurchase && <><Text style={styles.note}>Buy information about monsters you have encountered. Each entry costs 10 Copper.</Text>{row("Copper", balance)}</>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.note}>{message}</Text>}
    {!knowledge ? <ActivityIndicator color="#e7c787" /> : <ScrollView contentContainerStyle={styles.content}>
      {monster ? <>
        <TouchableOpacity style={styles.button} onPress={() => setSelected(undefined)}><Text style={styles.value}>All entries</Text></TouchableOpacity>
        <Text style={[styles.title, styles.centered]}>{monster.name}</Text>
        <Image source={MONSTER_IMAGES[monster.id]} style={styles.image} resizeMode="contain" />
        {row("Life Points", monster.maximumLife)}{row("Strength", monster.strength)}{row("Agility", monster.agility ?? 0)}{row("Physical Defense", monster.physicalDefense)}{row("Magical Defense", monster.magicalDefense)}{row("Growth Points", MONSTER_GROWTH_POINTS[monster.id])}
        <Text style={styles.heading}>Effects and resistances</Text>
        {monster.fireDamage ? <>{row("Additional Fire Damage", monster.fireDamage)}<Text style={styles.note}>Fire damage can cause Burning (33% chance). Burning deals 1 Fire Damage per turn; 33% recovery chance per turn. Player resistance can reduce the damage.</Text></> : <Text style={styles.note}>No special attack effects.</Text>}
        {row("Fire Defense", monster.fireMagicalDefense ?? 0)}
        {(["fire", "ice", "lightning"] as const).map(element => {
          const resistance = monster[`${element}ResistancePercent`] ?? 0;
          const immune = monster[`${element}Immune`];
          const weakness = !immune && resistance < 0;
          const label = weakness
            ? element === "fire" ? "Fire Weakness (extra damage)" : element === "ice" ? "Ice Weakness (extra damage)" : "Lightning Weakness (extra damage)"
            : element === "fire" ? "Fire Resistance" : element === "ice" ? "Ice Resistance" : "Lightning Resistance";
          return row(label, immune ? "Immune" : weakness ? `+${-resistance}%` : `${resistance}%`);
        })}
        {monster.boss && <Text style={styles.note}>Boss</Text>}
        <Text style={styles.heading}>Possible loot</Text>
        {loot.map(id => lootRow(id, (id === "recipe" || id === "alchemy_recipe") ? "Chance drop" : undefined))}
        {selected === "goblin_forager" && <Text style={styles.text}>3–8 Copper (before income bonuses)</Text>}
        {carcass && <><Text style={styles.heading}>{carcass.carcassName}</Text><Text style={styles.note}>Materials from carcass processing. Quantities and rare drops depend on processing and Luck.</Text>{[carcass.primary, ...carcass.secondary].map(material => lootRow(material.id))}{carcass.rare.map(material => lootRow(material.id, "Rare material"))}</>}
      </> : <>
        <Text style={styles.note}>Purchased entries reveal monster stats and Life Points in combat.</Text>
        {knowledge.encountered.length === 0 && <Text style={styles.text}>Encounter a monster to begin your bestiary.</Text>}
        {knowledge.encountered.map(id => <View key={id} style={styles.card}><TouchableOpacity accessibilityRole="button" disabled={!knowledge.purchased.includes(id)} onPress={() => setSelected(id)}><Image source={MONSTER_IMAGES[id]} style={styles.thumbnail} resizeMode="contain" /><Text style={styles.heading}>{FOREST_MONSTERS[id].name}</Text></TouchableOpacity>
          {knowledge.purchased.includes(id) ? <TouchableOpacity style={styles.button} onPress={() => setSelected(id)}><Text style={styles.value}>View entry</Text></TouchableOpacity> : canPurchase ? <TouchableOpacity style={[styles.button, (busy || balance < BESTIARY_PRICE) && styles.disabled]} disabled={busy || balance < BESTIARY_PRICE} onPress={() => { void buy(id); }}><Text style={styles.value}>Buy entry · 10 Copper</Text></TouchableOpacity> : <Text style={styles.note}>Buy this entry at the Adventurers’ Guild.</Text>}
        </View>)}
      </>}
    </ScrollView>}
  </View>;
}

export function MonsterInfoModal({ id, onClose }: { id?: ForestMonsterId; onClose: () => void }) {
  return <Modal visible={!!id} animationType="slide" onRequestClose={onClose}>{id && <Bestiary initialId={id} onClose={onClose} />}</Modal>;
}
const styles = StyleSheet.create({
  header: { minHeight: 52, justifyContent: "center", marginBottom: 8 }, centered: { textAlign: "center" }, closeButton: { position: "absolute", right: 0 },
  root: { flex: 1, backgroundColor: "#211910", paddingHorizontal: 18 }, content: { paddingBottom: 24, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 6 },
  title: { color: "#edcf92", fontSize: 24, fontWeight: "bold" }, heading: { color: "#edcf92", fontSize: 18, fontWeight: "bold", marginTop: 10 },
  text: { color: "#f3e7d2", fontSize: 16 }, value: { color: "#f8dda6", fontSize: 16, fontWeight: "bold" }, note: { color: "#cbbda3", fontSize: 14, lineHeight: 21, marginVertical: 5 },
  button: { backgroundColor: "#514027", borderColor: "#ad874e", borderWidth: 1, padding: 12, borderRadius: 8, alignItems: "center" },
  card: { backgroundColor: "#30251b", borderRadius: 12, padding: 14, gap: 10 }, image: { width: "100%", height: 230 }, thumbnail: { width: "100%", height: 110 }, item: { width: 42, height: 42 }, flex: { flex: 1 }, disabled: { opacity: 0.45 },
});
