import React from 'react';
import { View, Text, Image, ImageSourcePropType, ViewStyle, TextStyle, StyleSheet } from 'react-native';
import { color, radius, type, dir } from '../../ui/theme';

interface BrandedBannerProps {
  title: string;
  body: string;
  image?: ImageSourcePropType;
  style?: ViewStyle;
  titleStyle?: TextStyle;
  bodyStyle?: TextStyle;
  rtl?: boolean;
  height?: number;
}

export function BrandedBanner({
  title,
  body,
  image = require('../../../assets/embassy.jpg'),
  style,
  titleStyle,
  bodyStyle,
  rtl = false,
  height = 142,
}: BrandedBannerProps) {
  return (
    <View style={[styles.container, { height, borderRadius: radius.lg }, style]}>
      <Image source={image} style={styles.image} resizeMode="cover" />
      <View style={styles.shade} />
      <View style={styles.textContainer}>
        <Text style={[styles.title, type.heading, { color: '#ffffff', fontSize: 18, fontWeight: '900' }, dir(rtl), titleStyle]}>
          {title}
        </Text>
        <Text style={[styles.body, type.small, { color: '#edf4fb', fontSize: 12, marginTop: 4 }, dir(rtl), bodyStyle]}>
          {body}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: color.brandTint,
    marginBottom: 2,
  },
  image: {
    width: '100%',
    height: '100%',
    opacity: 0.72,
  },
  shade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7,29,78,0.48)',
  },
  textContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    alignItems: 'flex-start',
  },
  title: {},
  body: {},
});