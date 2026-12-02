// components/social/StoryStickers.tsx — text, location and mention stickers on a story.
//
// Positions are the sticker centre, 0..1 of the story frame (spec § Q.1
// Overlay). The viewer draws them read-only; the editor makes them draggable.
import React, { useRef, type ReactElement } from 'react';
import { PanResponder, Text, View } from 'react-native';
import { AtSign, MapPin } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import type { StoryOverlay } from '@/lib/social/types';

const STICKER_H = 44;

export function StickerBody({ o }: Readonly<{ o: StoryOverlay }>): ReactElement {
  if (o.type === 'text') {
    return (
      <View style={{ borderRadius: 12, paddingHorizontal: o.background ? 12 : 0, paddingVertical: o.background ? 6 : 0, backgroundColor: o.background ?? 'transparent', maxWidth: 300 }}>
        <Text
          style={{
            color: o.color,
            fontSize: 26,
            fontWeight: '800',
            textAlign: 'center',
            textShadowColor: o.background ? 'transparent' : 'rgba(0,0,0,0.45)',
            textShadowRadius: o.background ? 0 : 6,
          }}
        >
          {o.text}
        </Text>
      </View>
    );
  }
  const icon = o.type === 'location' ? <MapPin size={16} color={gs.violet} strokeWidth={2.6} /> : <AtSign size={16} color={gs.pink} strokeWidth={2.6} />;
  const label = o.type === 'location' ? o.name.toUpperCase() : o.username.replace(/^@/, '').toUpperCase();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, backgroundColor: '#fff', paddingHorizontal: 12, height: 38, maxWidth: 280 }}>
      {icon}
      <Text numberOfLines={1} style={{ color: o.type === 'location' ? gs.violet : gs.pink, fontSize: 16, fontWeight: '900', letterSpacing: 0.4 }}>
        {label}
      </Text>
    </View>
  );
}

function a11yLabel(o: StoryOverlay): string {
  if (o.type === 'text') return o.text;
  if (o.type === 'location') return o.name;
  return `@${o.username.replace(/^@/, '')}`;
}

/** Read-only stickers over a frame of `width` × `height`. */
export function StoryStickers({ overlays, width, height }: Readonly<{ overlays: ReadonlyArray<StoryOverlay>; width: number; height: number }>): ReactElement {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {overlays.map((o) => (
        <View
          key={o.id}
          accessible
          accessibilityLabel={a11yLabel(o)}
          style={{ position: 'absolute', left: 0, width, top: o.y * height - STICKER_H / 2, alignItems: 'center', transform: [{ translateX: (o.x - 0.5) * width }] }}
        >
          <StickerBody o={o} />
        </View>
      ))}
    </View>
  );
}

/** One draggable sticker for the editor; reports its new centre when released. */
export function DraggableSticker({
  o,
  width,
  height,
  onMove,
  onPress,
  onDragState,
}: Readonly<{
  o: StoryOverlay;
  width: number;
  height: number;
  onMove: (id: string, x: number, y: number) => void;
  onPress?: (o: StoryOverlay) => void;
  onDragState?: (id: string, dragging: boolean, nearTrash: boolean) => void;
}>): ReactElement {
  const start = useRef({ x: o.x, y: o.y });
  const latest = useRef(o);
  latest.current = o;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 3,
      onPanResponderGrant: () => {
        start.current = { x: latest.current.x, y: latest.current.y };
      },
      onPanResponderMove: (_, g) => {
        const x = Math.min(0.95, Math.max(0.05, start.current.x + g.dx / width));
        const y = Math.min(0.97, Math.max(0.05, start.current.y + g.dy / height));
        onMove(latest.current.id, x, y);
        onDragState?.(latest.current.id, true, y > 0.88);
      },
      onPanResponderRelease: (_, g) => {
        const moved = Math.abs(g.dx) + Math.abs(g.dy) > 6;
        const y = start.current.y + g.dy / height;
        onDragState?.(latest.current.id, false, moved && y > 0.88);
        if (!moved) onPress?.(latest.current);
      },
      onPanResponderTerminate: () => onDragState?.(latest.current.id, false, false),
    }),
  ).current;

  return (
    <View
      {...pan.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel={a11yLabel(o)}
      style={{ position: 'absolute', left: o.x * width - 150, width: 300, top: o.y * height - STICKER_H / 2, alignItems: 'center' }}
    >
      <StickerBody o={o} />
    </View>
  );
}
