// components/social/PostView.tsx — one post: author, photos / videos, caption.
//
// Opened from a profile grid. Swipe between items (dots show the position);
// videos play inline. The owner can delete the post.
import React, { useEffect, useState, type ReactElement } from 'react';
import { ActionSheetIOS, Alert, FlatList, Image, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions, type ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, MapPin, MoreHorizontal } from 'lucide-react-native';

import Cover from '@/components/gs/Cover';
import { gs } from '@/theme/colors';
import { initials } from '@/lib/social/format';
import type { SocialMedia, SocialPost } from '@/lib/social/types';

function VideoItem({ uri, active, size }: Readonly<{ uri: string; active: boolean; size: { w: number; h: number } }>): ReactElement {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = false;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  return <VideoView player={player} style={{ width: size.w, height: size.h }} contentFit="cover" nativeControls />;
}

function MediaPage({ m, active, size }: Readonly<{ m: SocialMedia; active: boolean; size: { w: number; h: number } }>): ReactElement {
  if (m.type === 'video') return <VideoItem uri={m.url} active={active} size={size} />;
  return <Image source={{ uri: m.url }} style={{ width: size.w, height: size.h }} resizeMode="cover" accessibilityIgnoresInvertColors />;
}

export default function PostView({
  post,
  onClose,
  onDelete,
}: Readonly<{ post: SocialPost | null; onClose: () => void; onDelete?: (post: SocialPost) => Promise<void> }>): ReactElement {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState<number>(0);
  const size = { w: width, h: Math.round(width * 1.25) };

  useEffect(() => setPage(0), [post?.id]);

  const onViewable = React.useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (typeof i === 'number') setPage(i);
  }).current;

  const confirmDelete = (): void => {
    if (!post || !onDelete) return;
    const run = (): void => {
      void onDelete(post).then(onClose, (e: unknown) => Alert.alert(t('common.error'), e instanceof Error ? e.message : String(e)));
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [t('social.post.delete'), t('common.cancel')], destructiveButtonIndex: 0, cancelButtonIndex: 1, title: t('social.post.deleteTitle') },
        (i) => (i === 0 ? run() : undefined),
      );
    } else {
      Alert.alert(t('social.post.deleteTitle'), undefined, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('social.post.delete'), style: 'destructive', onPress: run },
      ]);
    }
  };

  const date = post ? new Date(post.createdAt) : null;

  return (
    <Modal visible={post != null} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: gs.white, paddingTop: insets.top }}>
        <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('gs.back')} style={{ padding: 8 }}>
            <ChevronLeft size={28} color={gs.ink} />
          </Pressable>
          <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: gs.ink }} accessibilityRole="header">
            {t('social.post.title')}
          </Text>
          <View style={{ width: 44 }} />
        </View>

        {post ? (
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 }}>
              <View style={{ height: 40, width: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: gs.violetSoft, alignItems: 'center', justifyContent: 'center' }}>
                {post.authorAvatarUrl ? (
                  <Image source={{ uri: post.authorAvatarUrl }} style={{ height: 40, width: 40 }} />
                ) : (
                  <Text style={{ fontWeight: '800', color: gs.violetDark }}>{initials(post.authorName)}</Text>
                )}
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: gs.ink }} numberOfLines={1}>
                  {post.authorName}
                </Text>
                {post.locationName ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 1 }}>
                    <MapPin size={12} color={gs.muted} />
                    <Text style={{ marginLeft: 3, fontSize: 13, color: gs.subtle }} numberOfLines={1}>
                      {post.locationName}
                    </Text>
                  </View>
                ) : null}
              </View>
              {onDelete ? (
                <Pressable onPress={confirmDelete} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('social.post.options')} style={{ padding: 6 }}>
                  <MoreHorizontal size={24} color={gs.ink} />
                </Pressable>
              ) : null}
            </View>

            {post.media.length > 0 ? (
              <FlatList
                data={post.media as SocialMedia[]}
                keyExtractor={(m) => m.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onViewableItemsChanged={onViewable}
                viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
                renderItem={({ item, index }) => <MediaPage m={item} active={index === page} size={size} />}
                style={{ width, height: size.h }}
              />
            ) : (
              <Cover toneKey={post.id} style={{ width, height: size.h }} />
            )}

            {post.media.length > 1 ? (
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 }} accessibilityLabel={t('gs.viewer.position', { index: page + 1, count: post.media.length })}>
                {post.media.map((m, i) => (
                  <View key={m.id} style={{ height: 6, width: 6, borderRadius: 3, backgroundColor: i === page ? gs.violet : gs.lineStrong }} />
                ))}
              </View>
            ) : null}

            {post.caption ? (
              <Text style={{ paddingHorizontal: 16, marginTop: 12, fontSize: 15, lineHeight: 21, color: gs.ink }}>
                {post.authorName ? <Text style={{ fontWeight: '800' }}>{post.authorName} </Text> : null}
                {post.caption}
              </Text>
            ) : null}
            {date && !Number.isNaN(date.getTime()) ? (
              <Text style={{ paddingHorizontal: 16, marginTop: 8, fontSize: 13, color: gs.muted }}>
                {date.toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' })}
              </Text>
            ) : null}
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}
