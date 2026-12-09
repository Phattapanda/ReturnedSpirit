import React, { useEffect, useMemo, useRef } from "react";
import { Animated, PanResponder, View } from "react-native";

export function MineViewport({ children, viewportSize, gridWidth, margin, onDragging }: {
  children: React.ReactNode; viewportSize: number; gridWidth: number; margin: number; onDragging: (dragging: boolean) => void;
}) {
  const pan = useRef(new Animated.ValueXY()).current;
  const current = useRef({ x: 0, y: 0 });
  const start = useRef({ x: 0, y: 0 });
  const limit = Math.max(0, (gridWidth - viewportSize) / 2) + margin;
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: (event) => {
      // Reserve touches inside the grid before the enclosing ScrollView can
      // claim them, including touches on empty excavations and grid gaps.
      onDragging(true);
      // A second finger cancels the tile press immediately, even before moving.
      return event.nativeEvent.touches.length >= 2;
    },
    onMoveShouldSetPanResponderCapture: (_, gesture) => gesture.numberActiveTouches >= 2 || Math.abs(gesture.dx) > 8 || Math.abs(gesture.dy) > 8,
    onPanResponderGrant: () => { start.current = { ...current.current }; onDragging(true); },
    onPanResponderMove: (_, gesture) => {
      current.current = {
        x: Math.max(-limit, Math.min(limit, start.current.x + gesture.dx)),
        y: Math.max(-limit, Math.min(limit, start.current.y + gesture.dy)),
      };
      pan.setValue(current.current);
    },
    onPanResponderRelease: () => onDragging(false),
    onPanResponderTerminate: () => onDragging(false),
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [limit, onDragging, pan]);
  useEffect(() => () => { onDragging(false); }, [onDragging]);
  return <View testID="mine-viewport" {...responder.panHandlers}
    onTouchEnd={(event) => { if (event.nativeEvent.touches.length === 0) onDragging(false); }}
    onTouchCancel={() => onDragging(false)}
    style={{ width: viewportSize, height: viewportSize, overflow: "hidden", backgroundColor: "#17110c", borderRadius: 8 }}>
    <Animated.View testID="mine-moving-grid" style={{ position: "absolute", left: (viewportSize - gridWidth) / 2, top: (viewportSize - gridWidth) / 2, width: gridWidth, height: gridWidth, transform: pan.getTranslateTransform() }}>
      {children}
    </Animated.View>
  </View>;
}
