// components/gs/SheetModal.tsx — modal frame for bottom sheets.
//
// React Native's `animationType="slide"` moves the whole modal, so the dimmed
// backdrop slid up with the sheet. Here the backdrop fades while only the
// sheet slides, and both run backwards on close before the modal unmounts.
import React, { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions } from 'react-native';

const OPEN_MS = 300;
const CLOSE_MS = 220;

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState<boolean>(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

export type SheetModalProps = Readonly<{
  visible: boolean;
  onClose: () => void;
  /** Backdrop color, including its opacity. */
  backdropColor: string;
  /** Screen reader label of the backdrop (it closes the sheet). */
  backdropLabel: string;
  /** The sheet itself; it is placed at the bottom of the screen. */
  children: ReactNode;
}>;

export default function SheetModal({ visible, onClose, backdropColor, backdropLabel, children }: SheetModalProps): ReactElement {
  const { height: winH } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [mounted, setMounted] = useState<boolean>(visible);
  // Height of the sheet: a ref, since an expanding sheet reports a new height
  // every frame; `measured` only gates the first open.
  const sheetH = useRef<number>(0);
  const [measured, setMeasured] = useState<boolean>(false);
  const progress = useRef(new Animated.Value(0)).current;

  // Keep showing the last content while the sheet slides away: callers often
  // clear it at the same time as they hide the sheet.
  const lastChildren = useRef<ReactNode>(children);
  if (visible) lastChildren.current = children;

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      // Wait for the sheet's height so it starts right below the screen edge.
      if (!measured) return;
      const anim = Animated.timing(progress, {
        toValue: 1,
        duration: OPEN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start();
      return () => anim.stop();
    }
    const anim = Animated.timing(progress, {
      toValue: 0,
      duration: CLOSE_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return () => anim.stop();
  }, [visible, mounted, measured, progress]);

  const distance = reduceMotion ? 0 : sheetH.current || winH;
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* Sheets with a text field move up with the keyboard. */}
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: backdropColor }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={backdropLabel}
          />
        </Animated.View>
        <Animated.View
          style={{ transform: [{ translateY }] }}
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h <= 0) return;
            sheetH.current = h;
            if (!measured) setMeasured(true);
          }}
        >
          {visible ? children : lastChildren.current}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
});
