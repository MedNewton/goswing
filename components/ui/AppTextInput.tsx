// components/ui/AppTextInput.tsx — React Native TextInput with two iOS fixes.
// Use it instead of importing TextInput from 'react-native'.
//
// 1. Letter spacing leak. The new architecture reuses native text-field views,
//    and iOS keeps the letter spacing of the last placeholder it drew. After a
//    spaced field (e.g. the sign-up code field), other fields showed
//    "P h o n e  n u m b e r". Every field now sets letterSpacing 0 unless it
//    asks for spacing itself (a `tracking-*` class or an inline letterSpacing).
//    https://github.com/react/react-native/issues/42589
// 2. Clipped text. A single-line iOS input with an explicit lineHeight (our
//    Tailwind text sizes set one) cuts off the bottom of the text and the
//    placeholder. Single-line inputs drop lineHeight on iOS; multiline keeps it.
import React, { type Ref } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputProps } from 'react-native';

type Props = TextInputProps & { className?: string; ref?: Ref<TextInput> };

export default function AppTextInput({ style, className, multiline, ref, ...rest }: Props) {
  const own = StyleSheet.flatten(style) ?? {};
  const asksForSpacing = own.letterSpacing != null || (typeof className === 'string' && /(^|\s)tracking-/.test(className));
  const fixes: { letterSpacing?: number; lineHeight?: undefined } = {};
  if (!asksForSpacing) fixes.letterSpacing = 0;
  if (Platform.OS === 'ios' && !multiline) fixes.lineHeight = undefined;

  return (
    <TextInput
      ref={ref}
      className={className}
      multiline={multiline}
      {...rest}
      // Inline style wins over className in NativeWind, so these overrides
      // apply after the classes; the caller's own inline style still wins.
      style={[fixes, style]}
    />
  );
}
