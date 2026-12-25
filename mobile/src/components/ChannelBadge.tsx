import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import type { MessageSource } from '../types';

export function getSourceMeta(source: MessageSource): {
  label: string;
  color: string;
  bg: string;
  icon: keyof typeof Ionicons.glyphMap;
} {
  switch (source) {
    case 'fb_comment':
      return {
        label: 'كومنت فيسبوك',
        color: theme.colors.facebook,
        bg: theme.colors.facebookSoft,
        icon: 'chatbubble-ellipses',
      };
    case 'messenger':
      return {
        label: 'ماسنجر',
        color: theme.colors.messenger,
        bg: theme.colors.messengerSoft,
        icon: 'chatbubbles',
      };
    case 'whatsapp':
      return {
        label: 'واتساب',
        color: theme.colors.whatsapp,
        bg: theme.colors.whatsappSoft,
        icon: 'logo-whatsapp',
      };
  }
}

export function ChannelBadge({ source }: { source: MessageSource }) {
  const meta = getSourceMeta(source);
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <Ionicons name={meta.icon} size={13} color={meta.color} />
      <Text style={[styles.text, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.pill,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
