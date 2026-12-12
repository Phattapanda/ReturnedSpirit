import { useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import { Image } from "expo-image";
import { useWaterStorage } from "@/src/hooks/use-water-storage";

export default function WaterLocationHeading({ name, emptyPulse = 0 }: { name: string; emptyPulse?: number }) {
  const water = useWaterStorage();
  const pulse = useRef(new Animated.Value(0)).current;
  const count = useRef(new Animated.Value(water.amount)).current;
  const [displayAmount, setDisplayAmount] = useState(water.amount);
  const previousAmount = useRef(water.amount);
  const previousEmptyPulse = useRef(emptyPulse);
  useEffect(() => {
    const listener = count.addListener(({ value }) => setDisplayAmount(Math.max(0, Math.ceil(value))));
    return () => count.removeListener(listener);
  }, [count]);
  useEffect(() => {
    const consumed = water.amount < previousAmount.current;
    const emptyWarning = emptyPulse !== previousEmptyPulse.current && emptyPulse > 0;
    previousAmount.current = water.amount;
    previousEmptyPulse.current = emptyPulse;
    pulse.setValue(0);
    if (!consumed) {
      count.setValue(water.amount);
      setDisplayAmount(water.amount);
    }
    if (!consumed && !emptyWarning) return;
    // Keep the old number visible while it grows, then count down while red.
    const animation = consumed ? Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(count, { toValue: water.amount, duration: 400, useNativeDriver: false }),
      Animated.delay(150),
      Animated.timing(pulse, { toValue: 0, duration: 350, useNativeDriver: false }),
    ]) : Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0.25, duration: 240, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0, duration: 450, useNativeDriver: false }),
    ]);
    animation.start(({ finished }) => { if (finished) setDisplayAmount(water.amount); });
    return () => { animation.stop(); };
  }, [water.amount, emptyPulse, pulse, count]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4, gap: 6 }}>
      <View style={{ flex: 1 }} />
      <Text style={{ color: "#F0E8D5", fontSize: 15, fontFamily: "Oldenburg", letterSpacing: 1, textAlign: "center" }}>{name}</Text>
      <View style={{ flex: 1, minWidth: 96, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4, paddingRight: 10 }} accessibilityLabel={`Water in Garden Storage: ${water.amount} of ${water.capacity} liters`}>
        <Image source={require("../../assets/images/water.png")} style={{ width: 20, height: 22 }} contentFit="contain" />
        <Animated.Text numberOfLines={1} style={{ flexShrink: 0, color: pulse.interpolate({ inputRange: [0, 1], outputRange: ["#FFFFFF", "#FF3030"] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }], fontSize: 12, fontFamily: "Oldenburg", fontVariant: ["tabular-nums"] }}>{displayAmount}/{water.capacity}{"\u00A0L"}</Animated.Text>
      </View>
    </View>
  );
}
