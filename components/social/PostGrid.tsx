// components/social/PostGrid.tsx — 3-column grid of posts (profile, organizer Posts tab).
//
// Square tiles with 2 pt gaps, full width of the screen. A post with several
// items shows a "multiple" badge; a video shows a play badge and its length.
import React, { memo, type ReactElement } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Copy, Play } from 'lucide-react-native';

import Cover from '@/components/gs/Cover';
import type { SocialPost } from '@/lib/social/types';

const GAP = 2;
const COLS = 3;

export function durationLabel(sec: number | null | undefined): string | null {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return null;
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const Tile = memo(function Tile({ post, size, onPress, label }: Readonly<{ post: SocialPost; size: number; onPress: () => void; label: string }>): ReactElement {
  const first = post.media[0];
  const video = first?.type === 'video';
  const multi = post.media.length > 1;
  const dur = video ? durationLabel(first?.durationSec) : null;
  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={label} style={{ width: size, height: size }}>
      <Cover uri={first?.thumbnailUrl ?? null} toneKey={post.id} radius={0} style={{ width: size, height: size }}>
        {multi ? (
          <View style={{ position: 'absolute', top: 8, right: 8 }}>
            <Copy size={18} color="#fff" strokeWidth={2.4} />
          </View>
        ) : video ? (
          <View style={{ position: 'absolute', top: 8, right: 8 }}>
            <Play size={17} color="#fff" fill="#fff" />
          </View>
        ) : null}
        {dur ? (
          <Text style={{ position: 'absolute', bottom: 6, left: 8, color: '#fff', fontSize: 12, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 }}>{dur}</Text>
        ) : null}
      </Cover>
    </Pressable>
  );
});

export default function PostGrid({
  posts,
  onOpen,
}: Readonly<{ posts: ReadonlyArray<SocialPost>; onOpen: (post: SocialPost, index: number) => void }>): ReactElement {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const size = Math.floor((width - GAP * (COLS - 1)) / COLS);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {posts.map((p, i) => {
        const video = p.media[0]?.type === 'video';
        return (
          <Tile
            key={p.id}
            post={p}
            size={size}
            onPress={() => onOpen(p, i)}
            label={t(video ? 'social.grid.openVideo' : 'social.grid.openPhoto', { index: i + 1, count: posts.length, items: p.media.length })}
          />
        );
      })}
    </View>
  );
}
