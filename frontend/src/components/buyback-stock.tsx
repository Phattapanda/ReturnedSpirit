import React, { useCallback, useRef, useState } from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { useFocusEffect } from "expo-router";
import { Text } from "@/src/i18n/localized-text";
import CurrencyPrice from "./currency-price";
import { groupBuybackEntries } from "@/src/game/buyback-groups";
import { buyBackItem, loadBuybackEntries, type BuybackEntry, type BuybackSeller } from "@/src/game/city-system";

export default function BuybackStock({ seller, onPurchased }: { seller: BuybackSeller; onPurchased: () => Promise<void> }) {
  const [entries, setEntries] = useState<BuybackEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    loadBuybackEntries(seller).then(items => { if (active) setEntries(items); }).catch(() => { if (active) setMessage("Could not load buyback items."); });
    return () => { active = false; };
  }, [seller]));
  async function buy(id: string) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const result = await buyBackItem(id, seller);
      setMessage(result.message);
      setEntries(await loadBuybackEntries(seller));
      if (result.ok) await onPurchased();
    } catch { setMessage("Could not buy back this item. Please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  if (!entries.length && !message) return null;
  return <View style={styles.section}>
    <Text style={styles.title}>Buy Back</Text>
    <Text style={styles.note}>Available until the end of this game day. Full value +10%, rounded up.</Text>
    {groupBuybackEntries(entries).map(({ entry, quantity }) => <View key={entry.id} style={styles.row}>
      <View style={{ flex: 1 }}><Text style={styles.title}>{quantity}× <Text>{entry.item.name}</Text>{entry.item.grade ? ` [${entry.item.grade}]` : ""}</Text>
        {entry.item.maxDurability != null && <Text style={styles.note}>{entry.item.durability}/{entry.item.maxDurability}</Text>}
      </View>
      <TouchableOpacity disabled={busy} style={[styles.button, busy && { opacity: 0.4 }]} onPress={() => { void buy(entry.id); }}>
        <Text style={styles.title}>Buy 1 for</Text><CurrencyPrice totalCopper={entry.price} />
      </TouchableOpacity>
    </View>)}
    {!!message && <Text style={styles.note}>{message}</Text>}
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: 10, marginVertical: 12 }, title: { color: "#F5E6C8", fontSize: 14 },
  note: { color: "#D6C8A8", fontSize: 12 }, row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, backgroundColor: "rgba(37,23,10,0.8)", borderRadius: 10 },
  button: { alignItems: "center", gap: 5, padding: 10, backgroundColor: "#79521D", borderRadius: 8 },
});
