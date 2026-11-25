import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import { Image } from "expo-image";
import { useWaterStorage } from "@/src/hooks/use-water-storage";

export default function WaterLocationHeading({ name, emptyPulse = 0 }: { name: string; emptyPulse?: number }) {
  const water = useWaterStorage();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!emptyPulse) return;
    pulse.setValue(0);
    const animation = Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0.25, duration: 240, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0, duration: 450, useNativeDriver: false }),
    ]);
    animation.start();
    return () => { animation.stop(); pulse.setValue(0); };
  }, [emptyPulse, pulse]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4, gap: 6 }}>
      <View style={{ flex: 1 }} />
      <Text style={{ color: "#F0E8D5", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 1, textAlign: "center" }}>{name}</Text>
      <View style={{ flex: 1, minWidth: 76, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, paddingRight: 10 }} accessibilityLabel={`Water in Garden Storage: ${water.amount} liters`}>
        <Image source={require("../../assets/images/water.png")} style={{ width: 20, height: 22 }} contentFit="contain" />
        <Animated.Text selectable numberOfLines={1} style={{ flexShrink: 0, color: pulse.interpolate({ inputRange: [0, 1], outputRange: ["#F0E8D5", "#FF3030"] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }], fontSize: 12, fontFamily: "Oldenburg", fontVariant: ["tabular-nums"] }}>{water.amount}{"\u00A0L"}</Animated.Text>
      </View>
    </View>
  );
}
