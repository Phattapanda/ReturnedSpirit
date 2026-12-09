import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, Modal, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/i18n/localized-text";
import { useLanguage } from "@/src/i18n/use-language";
import { getItemImageSource } from "@/src/assets/item-images";
import { ITEM_CATALOG } from "@/src/game/item-system";
import { STATUS_EFFECT_DEFINITIONS } from "@/src/game/status-effect-system";
import { GLOSSARY_CATEGORIES, glossaryCategory, loadItemGlossary, type GlossaryCategory, type GlossaryEntry } from "@/src/game/item-glossary";

export function ItemGlossary({ initialItemId, onClose }: { initialItemId?: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const [entries, setEntries] = useState<GlossaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState<GlossaryCategory>("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(initialItemId);
  useEffect(() => {
    let active = true;
    loadItemGlossary().then(result => { if (active) setEntries(result); })
      .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const filtered = useMemo(() => entries.filter(entry =>
    (category === "All" || glossaryCategory(entry.variants[0]) === category) &&
    `${t(ITEM_CATALOG[entry.id].name)} ${ITEM_CATALOG[entry.id].name}`.toLowerCase().includes(search.trim().toLowerCase())), [entries, category, search, t]);
  const selected = entries.find(entry => entry.id === selectedId);
  const catalog = selected ? ITEM_CATALOG[selected.id] : undefined;
  const image = selected ? getItemImageSource(selected.id) : undefined;
  const effect = catalog?.grantedStatusEffectId ? STATUS_EFFECT_DEFINITIONS[catalog.grantedStatusEffectId] : undefined;
  return <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
    <View style={styles.header}>
      <View pointerEvents="none" style={styles.headerTitle}><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.title, styles.centeredTitle]}>Glossary</Text></View>
      <TouchableOpacity accessibilityLabel={t("Close glossary")} onPress={onClose} style={styles.button}><Text style={styles.text}>Close</Text></TouchableOpacity>
    </View>
    {loading ? <ActivityIndicator color="#D6B268" /> : error ? <Text style={styles.text}>Could not load the glossary. Please reopen it.</Text> : selected && catalog ?
      <ScrollView contentContainerStyle={styles.details}>
        <TouchableOpacity onPress={() => setSelectedId(undefined)} style={[styles.button, styles.backButton]}><Text style={styles.text}>Back to list</Text></TouchableOpacity>
        {image ? <Image source={image} resizeMode="contain" style={styles.hero} /> : null}
        <Text style={styles.title}>{catalog.name}</Text>
        <Text style={styles.text}>{catalog.description}</Text>
        <Text style={styles.heading}>Properties</Text>
        <View style={styles.tags}>{catalog.attributes.map(tag => <Text key={tag} style={styles.tag}>{tag}</Text>)}</View>
        {!!catalog.mealTags?.length && <View style={styles.tags}>{catalog.mealTags.map(tag => <Text key={tag} style={styles.tag}>{tag}</Text>)}</View>}
        {catalog.consumableCategory ? <Text style={styles.text}>{catalog.consumableCategory}</Text> : null}
        {catalog.allowsStaminaOverflow ? <Text style={styles.text}>Can restore Stamina beyond its normal maximum.</Text> : null}
        <Text style={styles.heading}>Base properties</Text>
        {([
          ["Stamina recovery", catalog.staminaRecovery], ["Life recovery", catalog.lifeRecovery],
          ["Damage", catalog.damageMin === undefined ? undefined : `${catalog.damageMin}–${catalog.damageMax ?? catalog.damageMin}`],
          ["Accuracy", catalog.basicAccuracyPercent === undefined ? undefined : `${catalog.basicAccuracyPercent}%`],
          ["Physical defense", catalog.physicalDefense], ["Maximum durability", catalog.maxDurability],
          ["Base sale price (Copper)", catalog.baseSellPriceCopper],
        ] as const).filter(([, value]) => value !== undefined).map(([label, value]) =>
          <View key={label} style={styles.row}><Text style={styles.text}>{label}</Text><Text style={styles.value}>{value}</Text></View>)}
        {effect ? <><Text style={styles.heading}>{effect.name}</Text><Text style={styles.text}>{effect.description}</Text></> : null}
        <Text style={styles.heading}>Discovered variants</Text>
        <Text style={styles.hint}>Only properties of variants you have obtained are shown. Base values can change with quality and player bonuses.</Text>
        {selected.variants.map((variant, index) => <View key={index} style={styles.card}>
          <Text style={styles.heading}>{variant.monsterId || variant.seasonedStage || variant.weaponEnhanced || variant.armorEnhanced ? variant.name : catalog.name}</Text>
          {variant.grade ? <Text style={styles.text}>{`${t("Grade")}: ${variant.grade}`}</Text> : null}
          {variant.quality ? <Text style={styles.text}>{`${t("Quality")}: ${variant.quality}`}</Text> : null}
          {variant.seasonedStage ? <Text style={styles.text}>{`${t("Seasoning stage")}: ${variant.seasonedStage}`}</Text> : null}
          {variant.weaponEnhanced || variant.armorEnhanced ? <Text style={styles.text}>Enhanced</Text> : null}
          {variant.maxDurability !== undefined ? <Text style={styles.text}>{`${t("Maximum durability")}: ${variant.maxDurability}`}</Text> : null}
          {variant.maxUses !== undefined ? <Text style={styles.text}>{`${t("Maximum uses")}: ${variant.maxUses}`}</Text> : null}
        </View>)}
      </ScrollView> : <>
        <Text style={styles.hint}>{`${entries.length} ${t("discovered items")}`}</Text>
        <TextInput value={search} onChangeText={setSearch} placeholder={t("Search discovered items")} placeholderTextColor="#B6A88D" accessibilityLabel={t("Search discovered items")} style={styles.search} />
        <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{GLOSSARY_CATEGORIES.map(value =>
          <TouchableOpacity key={value} onPress={() => setCategory(value)} style={[styles.button, category === value && styles.active]}><Text style={styles.text}>{value}</Text></TouchableOpacity>)}</ScrollView></View>
        <FlatList data={filtered} keyExtractor={entry => entry.id} contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.hint}>{entries.length ? "No matching items." : "Obtain your first item to begin your glossary. Discoveries remain after rebirth."}</Text>}
          renderItem={({ item }) => <TouchableOpacity style={styles.item} onPress={() => setSelectedId(item.id)}>
            <Image source={getItemImageSource(item.id) ?? require("../../assets/images/questbook.png")} style={styles.icon} resizeMode="contain" />
            <View style={{ flex: 1 }}><Text style={styles.heading}>{ITEM_CATALOG[item.id].name}</Text><Text style={styles.hint}>{glossaryCategory(item.variants[0])}</Text></View>
            <Text style={styles.value}>›</Text>
          </TouchableOpacity>} />
      </>}
  </View>;
}

/** Local modal also works from item details that already live in a native modal. */
export default function GlossaryItemButton({ itemId }: { itemId: string }) {
  const [open, setOpen] = useState(false);
  return <><TouchableOpacity onPress={() => setOpen(true)} style={[styles.button, styles.itemGlossaryButton]}><Text style={styles.text}>View in glossary</Text></TouchableOpacity>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>{open && <ItemGlossary initialItemId={itemId} onClose={() => setOpen(false)} />}</Modal></>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#170F0A", paddingHorizontal: 18 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", marginBottom: 14 },
  headerTitle: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", paddingHorizontal: 95 },
  centeredTitle: { textAlign: "center" },
  backButton: { alignSelf: "flex-end" },
  title: { color: "#E4C580", fontSize: 24, fontFamily: "Oldenburg", flexShrink: 1 },
  text: { color: "#E8DEC9", fontSize: 15, lineHeight: 22, flexShrink: 1 },
  heading: { color: "#E4C580", fontSize: 17, fontFamily: "Oldenburg", marginVertical: 5 },
  hint: { color: "#B6A88D", fontSize: 13, lineHeight: 20 },
  value: { color: "#E4C580", fontSize: 17 },
  button: { borderWidth: 1, borderColor: "#70552F", borderRadius: 9, paddingHorizontal: 14, paddingVertical: 10, alignSelf: "flex-start" },
  active: { backgroundColor: "#5A4124", borderColor: "#D6B268" },
  itemGlossaryButton: { alignSelf: "center", alignItems: "center" },
  search: { borderWidth: 1, borderColor: "#70552F", borderRadius: 9, padding: 12, color: "#E8DEC9", marginVertical: 12 },
  tabs: { gap: 8, paddingBottom: 14 }, list: { gap: 8, paddingBottom: 20 },
  item: { flexDirection: "row", gap: 14, alignItems: "center", padding: 12, backgroundColor: "#291D13", borderRadius: 10 },
  icon: { width: 54, height: 54 }, hero: { width: 130, height: 130, alignSelf: "center" },
  details: { gap: 12, paddingBottom: 24, maxWidth: 700, width: "100%", alignSelf: "center" },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 15 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, tag: { color: "#DCC9A5", backgroundColor: "#35271B", padding: 7, borderRadius: 7 },
  card: { backgroundColor: "#291D13", padding: 14, borderRadius: 10 },
});
