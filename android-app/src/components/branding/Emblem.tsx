import React from 'react';
import { Image, View, ViewStyle, StyleSheet } from 'react-native';
import { color, radius } from '../../ui/theme';

interface EmblemProps {
  size?: number;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function Emblem({ size = 64, style, accessibilityLabel = 'نشان رسمی افغانستان' }: EmblemProps) {
  return (
    <View
      style={[
        styles.container,
        { width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    >
      <Image
        source={require('../../../assets/emblem-original.png')}
        style={styles.image}
        resizeMode="contain"
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  image: {
    width: '100%',
    height: '100%',
  },
});