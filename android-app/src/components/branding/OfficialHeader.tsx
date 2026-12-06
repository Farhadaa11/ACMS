import React from 'react';
import { View, Text, ViewStyle, TextStyle, StyleSheet } from 'react-native';
import { Emblem } from './Emblem';
import { color, type, dir } from '../../ui/theme';

interface OfficialHeaderProps {
  title: string;
  subtitle: string;
  showEmblem?: boolean;
  emblemSize?: number;
  style?: ViewStyle;
  titleStyle?: TextStyle;
  subtitleStyle?: TextStyle;
  rtl?: boolean;
}

export function OfficialHeader({
  title,
  subtitle,
  showEmblem = true,
  emblemSize = 64,
  style,
  titleStyle,
  subtitleStyle,
  rtl = false,
}: OfficialHeaderProps) {
  return (
    <View style={[styles.container, style]}>
      {showEmblem && <Emblem size={emblemSize} accessibilityLabel="نشان رسمی افغانستان" />}
      <Text style={[styles.title, type.display, { color: color.onBrand, fontSize: 17, fontWeight: '900' }, dir(rtl), titleStyle]}>
        {title}
      </Text>
      <Text style={[styles.subtitle, type.small, { color: '#edf4fb', fontWeight: '700', marginTop: 3 }, dir(rtl), subtitleStyle]}>
        {subtitle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 4,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
  },
});