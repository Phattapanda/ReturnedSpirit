import React, { useState } from "react";
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle, type TextStyle, type ImageSourcePropType } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import { CALENDAR_MAX_DAY_OFFSET, calendarDay, loadCalendarData, type CalendarData } from "@/src/game/calendar";

const PORTRAITS: Record<string, ImageSourcePropType> = {
  old_farmer: require("../../assets/images/old_farmer.png"),
  coachman: require("../../assets/images/coachman.png"),
  merchant: require("../../assets/images/merchant.png"),
  traveler: require("../../assets/images/traveler.png"),
  city_guard: require("../../assets/images/city_guard.png"),
  local_boozer: require("../../assets/images/local_boozer.png"),
};
export default function CalendarButton({ label, style, textStyle }: { label: string; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<CalendarData | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState(false);
  async function show() {
    setOpen(true); setData(null); setOffset(0); setError(false);
    try { setData(await loadCalendarData()); } catch { setError(true); }
  }
  const day = data ? calendarDay(data, offset) : null;
  return <>
    <TouchableOpacity style={style} onPress={() => void show()} accessibilityRole="button" accessibilityLabel="Open calendar"><Text style={textStyle}>{label}</Text></TouchableOpacity>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.panel}>
        <ScrollView contentContainerStyle={styles.content}>
          {!day ? error ? <Text style={styles.small}>Could not load the calendar.</Text> : <ActivityIndicator color="#F6D68A" /> : <>
            <View style={styles.dayRow}>
              <TouchableOpacity accessibilityLabel="Previous day" disabled={offset === 0} style={[styles.arrow, offset === 0 && styles.disabled]} onPress={() => setOffset(value => Math.max(0, value - 1))}><Text style={styles.arrowText}>‹</Text></TouchableOpacity>
              <Text style={styles.weekday}>{day.weekday}</Text>
              <TouchableOpacity accessibilityLabel="Next day" disabled={offset >= CALENDAR_MAX_DAY_OFFSET} style={[styles.arrow, offset >= CALENDAR_MAX_DAY_OFFSET && styles.disabled]} onPress={() => setOffset(value => Math.min(CALENDAR_MAX_DAY_OFFSET, value + 1))}><Text style={styles.arrowText}>›</Text></TouchableOpacity>
            </View>
            <Text style={styles.small}><Text>Day</Text> {day.day}</Text>
            <View style={styles.guests}>{day.guests.map(guest => <View key={guest.id} style={styles.guest}>
              <Image source={PORTRAITS[guest.portraitKey]} style={styles.portrait} resizeMode="cover" accessibilityLabel={guest.name} />
              <Text style={styles.guestName}>{guest.name}</Text>
            </View>)}</View>
            {day.questDeadline ? <Text style={styles.deadline}>Quest-Deadline</Text> : null}
            {day.titheDeadline ? <Text style={styles.deadline}>Tithe-Deadline</Text> : null}
            {offset !== 0 ? <TouchableOpacity onPress={() => setOffset(0)}><Text style={styles.today}>Today</Text></TouchableOpacity> : null}
          </>}
          <TouchableOpacity style={styles.close} onPress={() => setOpen(false)}><Text style={styles.small}>Close</Text></TouchableOpacity>
        </ScrollView>
      </View></View>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", alignItems: "center", padding: 18, backgroundColor: "rgba(0,0,0,0.7)" },
  panel: { width: "100%", maxWidth: 420, maxHeight: "85%", borderWidth: 2, borderColor: "#957139", borderRadius: 22, backgroundColor: "#1C1005" },
  content: { alignItems: "center", gap: 12, padding: 18 },
  dayRow: { flexDirection: "row", alignItems: "center", width: "100%" },
  weekday: { flex: 1, color: "#F6D68A", fontFamily: "Oldenburg", fontSize: 24, textAlign: "center" },
  arrow: { width: 36, minHeight: 44, alignItems: "center", justifyContent: "center" },
  arrowText: { color: "#F6D68A", fontSize: 30 }, disabled: { opacity: 0.25 },
  small: { color: "#F0E8D5", fontSize: 14, textAlign: "center" },
  guests: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12, paddingVertical: 8 },
  guest: { width: 68, alignItems: "center", gap: 5 },
  portrait: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#B99A57" },
  guestName: { color: "#E3D3B7", fontSize: 11, textAlign: "center" },
  deadline: { color: "#F5BB77", fontSize: 13, textAlign: "center" },
  today: { color: "#D6B66F", fontSize: 13, textDecorationLine: "underline" },
  close: { marginTop: 6, minHeight: 44, paddingHorizontal: 30, justifyContent: "center", borderWidth: 1, borderRadius: 12, borderColor: "#957139", backgroundColor: "#453012" },
});
