import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

interface MarqueeTextProps {
  text: string;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  speedPxPerSec?: number;
  initialDelayMs?: number;
  endDelayMs?: number;
}

export const MarqueeText: React.FC<MarqueeTextProps> = React.memo(
  ({
    text,
    style,
    containerStyle,
    speedPxPerSec = 28,
    initialDelayMs = 3000,
    endDelayMs = 1500,
  }) => {
    const [containerWidth, setContainerWidth] = useState(0);
    const [measured, setMeasured] = useState<{ text: string; width: number }>({
      text: '',
      width: 0,
    });
    const translateX = useRef(new Animated.Value(0)).current;

    const handleContainerLayout = useCallback((e: LayoutChangeEvent) => {
      const nextWidth = e.nativeEvent.layout.width;
      setContainerWidth((prev) => (Math.abs(prev - nextWidth) < 0.5 ? prev : nextWidth));
    }, []);

    const handleMeasureLayout = useCallback(
      (e: LayoutChangeEvent) => {
        const nextWidth = e.nativeEvent.layout.width;
        setMeasured((prev) =>
          prev.text === text && Math.abs(prev.width - nextWidth) < 0.5
            ? prev
            : { text, width: nextWidth }
        );
      },
      [text]
    );

    const overflowDistance =
      measured.text === text && containerWidth > 0 && measured.width > containerWidth + 1
        ? Math.ceil(measured.width - containerWidth)
        : 0;
    const shouldScroll = overflowDistance > 0;

    useEffect(() => {
      translateX.setValue(0);
      if (!shouldScroll) {
        return;
      }

      const safeSpeed = Math.max(10, speedPxPerSec);
      const scrollDuration = Math.max(1200, Math.round((overflowDistance / safeSpeed) * 1000));

      const loopAnim = Animated.loop(
        Animated.sequence([
          Animated.delay(initialDelayMs),
          Animated.timing(translateX, {
            toValue: -overflowDistance,
            duration: scrollDuration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.delay(endDelayMs),
          Animated.timing(translateX, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );

      loopAnim.start();
      return () => {
        loopAnim.stop();
        translateX.setValue(0);
      };
    }, [shouldScroll, overflowDistance, speedPxPerSec, initialDelayMs, endDelayMs, translateX]);

    return (
      <View
        pointerEvents="none"
        style={[styles.container, containerStyle]}
        onLayout={handleContainerLayout}
      >
        <View pointerEvents="none" style={styles.measureWrapper}>
          <Text
            style={[style, styles.unconstrainedText]}
            numberOfLines={1}
            onLayout={handleMeasureLayout}
          >
            {text}
          </Text>
        </View>

        {shouldScroll ? (
          <Animated.View
            style={[
              styles.scrollingRow,
              {
                width: Math.ceil(measured.width) + 4,
                transform: [{ translateX }],
              },
            ]}
          >
            <Text style={[style, styles.unconstrainedText]} numberOfLines={1}>
              {text}
            </Text>
          </Animated.View>
        ) : (
          <Text style={style} numberOfLines={1} ellipsizeMode="tail">
            {text}
          </Text>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    justifyContent: 'center',
  },
  measureWrapper: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 10000,
    flexDirection: 'row',
    opacity: 0,
  },
  scrollingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unconstrainedText: {
    maxWidth: undefined,
  },
});

MarqueeText.displayName = 'MarqueeText';
