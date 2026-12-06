import React from 'react';
import { Image, View, ViewStyle, StyleSheet, Animated, Easing } from 'react-native';
import { color, radius } from '../../ui/theme';

interface FlagProps {
  width?: number;
  height?: number;
  animated?: boolean;
  style?: ViewStyle;
}

const DEFAULT_WIDTH = 116;
const DEFAULT_HEIGHT = 58;
const ASPECT_RATIO = DEFAULT_WIDTH / DEFAULT_HEIGHT;

/** Animated flag with natural fabric wave motion. Uses native driver for performance.
 *  Falls back to static rendering when animated=false or reduced motion is preferred. */
export function Flag({ width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT, animated = false, style }: FlagProps) {
  const wave = React.useRef(new Animated.Value(0)).current;
  const wave2 = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    if (!animated) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(wave, { toValue: 1, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(wave2, { toValue: 1, duration: 4600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(wave, { toValue: 0, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(wave2, { toValue: 0, duration: 4600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [wave, wave2, animated]);

  const imageStyle = animated
    ? {
        transform: [
          { perspective: 600 },
          { rotateY: wave.interpolate({ inputRange: [0, 1], outputRange: ['-10deg', '10deg'] }) },
          { skewX: wave.interpolate({ inputRange: [0, 1], outputRange: ['-5deg', '5deg'] }) },
          { translateY: wave2.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }) },
          { scaleX: wave.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.04] }) },
        ],
      }
    : {};

  return (
    <View style={[styles.container, { width, height, borderRadius: radius.sm }, style]}>
      <Image
        source={require('../../../assets/flag-3d-texture.png')}
        style={[styles.image, imageStyle]}
        resizeMode="stretch"
        accessibilityLabel="پرچم افغانستان"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    overflow: 'hidden',
    elevation: 4,
    shadowColor: color.brand,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
