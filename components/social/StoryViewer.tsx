// components/social/StoryViewer.tsx — full-screen story player.
//
// Progress bars on top, tap the right of the screen for the next story and
// the left for the previous one, hold to pause. Photos show for 5 s, videos
// for their own length (at most 15 s). The owner can delete a story and,
// with the social API, see who viewed it ("Seen by N", route 201).
import React, { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { ActionSheetIOS, Alert, Animated, Easing, Image, Modal, Platform, Pressable, StatusBar, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useTranslation } from 'react-i18next';
import { Eye, MoreHorizontal, X } from 'lucide-react-native';

import Cover from '@/components/gs/Cover';
import { initials, timeAgo } from '@/lib/social/format';
import { MAX_STORY_VIDEO_SEC, STORY_PHOTO_SEC, type SocialStory } from '@/lib/social/types';
import * as remote from '@/lib/social/remote';
import { StoryStickers } from './StoryStickers';
import UserListSheet from './UserListSheet';

export type StoryViewerProps = Readonly<{
  visible: boolean;
  stories: ReadonlyArray<SocialStory>;
  author: Readonly<{ name: string; avatarUrl: string | null }>;
  title?: string | null;
  onClose: () => void;
  /** Owner only. */
  onDelete?: (story: SocialStory) => Promise<void>;
  onSeen?: (story: SocialStory) => void;
  /** Owner only, API mode: "Seen by N" opens the viewers list. */
  showViewers?: boolean;
}>;

export default function StoryViewer({ visible, stories, author, title, onClose, onDelete, onSeen, showViewers = false }: StoryViewerProps): ReactElement {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState<number>(0);
  const progress = useRef(new Animated.Value(0)).current;
  const progressAt = useRef<number>(0);
  const paused = useRef<boolean>(false);
  useEffect(() => {
    const id = progress.addListener(({ value }) => {
      progressAt.current = value;
    });
    return () => progress.removeListener(id);
  }, [progress]);
  const player = useVideoPlayer(null, (p) => {
    p.loop = false;
  });

  const story = stories[index];
  const [viewersOf, setViewersOf] = useState<SocialStory | null>(null);
  const durationMs = story ? (story.media.type === 'video' ? Math.min(MAX_STORY_VIDEO_SEC, story.media.durationSec || MAX_STORY_VIDEO_SEC) : STORY_PHOTO_SEC) * 1000 : 0;

  useEffect(() => {
    if (visible) setIndex(0);
  }, [visible]);

  const next = useCallback(() => {
    if (index < stories.length - 1) setIndex(index + 1);
    else onClose();
  }, [index, stories.length, onClose]);

  const prev = useCallback(() => {
    if (index > 0) setIndex(index - 1);
    else {
      progress.setValue(0);
      run(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const run = useCallback(
    (from: number) => {
      progress.setValue(from);
      Animated.timing(progress, { toValue: 1, duration: Math.max(1, durationMs * (1 - from)), easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
        if (finished && !paused.current) next();
      });
    },
    [durationMs, progress, next],
  );

  // Start each story.
  useEffect(() => {
    if (!visible || !story) return;
    paused.current = false;
    if (story.media.type === 'video') {
      player.replace({ uri: story.media.url });
      player.currentTime = 0;
      player.play();
    } else {
      player.pause();
    }
    onSeen?.(story);
    run(0);
    return () => progress.stopAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, story?.id]);

  useEffect(() => {
    if (!visible) {
      progress.stopAnimation();
      player.pause();
      setViewersOf(null);
    }
  }, [visible, player, progress]);

  const pause = (): void => {
    paused.current = true;
    progress.stopAnimation();
    if (story?.media.type === 'video') player.pause();
  };
  const resume = (): void => {
    if (!paused.current) return;
    paused.current = false;
    const v = progressAt.current;
    if (story?.media.type === 'video') player.play();
    run(v);
  };

  const openViewers = (): void => {
    if (!story) return;
    pause();
    setViewersOf(story);
  };
  const closeViewers = (): void => {
    setViewersOf(null);
    resume();
  };

  const confirmDelete = (): void => {
    if (!story || !onDelete) return;
    pause();
    const doDelete = (): void => {
      void onDelete(story).then(
        () => {
          if (stories.length <= 1) onClose();
          else setIndex((i) => Math.max(0, Math.min(i, stories.length - 2)));
        },
        (e: unknown) => Alert.alert(t('common.error'), e instanceof Error ? e.message : String(e)),
      );
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [t('social.story.delete'), t('common.cancel')], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
        (i) => (i === 0 ? doDelete() : resume()),
      );
    } else {
      Alert.alert(t('social.story.deleteTitle'), undefined, [
        { text: t('common.cancel'), style: 'cancel', onPress: resume },
        { text: t('social.story.delete'), style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent presentationStyle="overFullScreen" transparent>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: '#000' }} accessibilityViewIsModal>
        {story ? (
          <>
            {story.media.type === 'video' ? (
              <VideoView player={player} style={{ width, height }} contentFit="cover" nativeControls={false} />
            ) : (
              <Image source={{ uri: story.media.url }} style={{ width, height }} resizeMode="cover" accessibilityIgnoresInvertColors />
            )}
            <StoryStickers overlays={story.overlays} width={width} height={height} />

            {/* Tap zones: left = previous, right = next; hold = pause. */}
            <View style={{ position: 'absolute', left: 0, top: 0, width, height, flexDirection: 'row' }}>
              <Pressable style={{ flex: 1 }} onPress={prev} onLongPress={pause} onPressOut={resume} delayLongPress={180} accessibilityRole="button" accessibilityLabel={t('social.story.previous')} />
              <Pressable style={{ flex: 2 }} onPress={next} onLongPress={pause} onPressOut={resume} delayLongPress={180} accessibilityRole="button" accessibilityLabel={t('social.story.next')} />
            </View>

            {/* Top: progress + author */}
            <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 10, right: 10 }}>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {stories.map((s, i) => (
                  <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
                    <Animated.View
                      style={{
                        height: 3,
                        backgroundColor: '#fff',
                        width: i < index ? '100%' : i > index ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                      }}
                    />
                  </View>
                ))}
              </View>
              <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ height: 36, width: 36, borderRadius: 18, overflow: 'hidden', backgroundColor: '#C9B8FF', alignItems: 'center', justifyContent: 'center' }}>
                  {author.avatarUrl ? (
                    <Image source={{ uri: author.avatarUrl }} style={{ height: 36, width: 36 }} />
                  ) : (
                    <Text style={{ fontWeight: '800', color: '#2A1C4A' }}>{initials(author.name)}</Text>
                  )}
                </View>
                <Text style={{ marginLeft: 10, color: '#fff', fontSize: 15, fontWeight: '800', flexShrink: 1 }} numberOfLines={1}>
                  {title || author.name}
                </Text>
                <Text style={{ marginLeft: 8, color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '600' }}>{timeAgo(story.createdAt, t, i18n.language)}</Text>
                <View style={{ flex: 1 }} />
                {onDelete ? (
                  <Pressable onPress={confirmDelete} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('social.story.options')} style={{ padding: 6 }}>
                    <MoreHorizontal size={24} color="#fff" />
                  </Pressable>
                ) : null}
                <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('gs.close')} style={{ padding: 6, marginLeft: 4 }}>
                  <X size={26} color="#fff" />
                </Pressable>
              </View>
            </View>

            {showViewers ? (
              <Pressable
                onPress={openViewers}
                accessibilityRole="button"
                accessibilityLabel={story.viewCount != null ? t('social.story.seenBy', { count: story.viewCount }) : t('social.story.viewers')}
                hitSlop={8}
                style={{
                  position: 'absolute',
                  left: 16,
                  bottom: insets.bottom + 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderRadius: 999,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  backgroundColor: 'rgba(0,0,0,0.45)',
                }}
              >
                <Eye size={18} color="#fff" />
                <Text style={{ marginLeft: 6, color: '#fff', fontSize: 14, fontWeight: '700' }}>
                  {story.viewCount != null ? t('social.story.seenBy', { count: story.viewCount }) : t('social.story.viewers')}
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <Cover toneKey="story-empty" style={{ flex: 1 }} />
        )}
      </View>

      {/* Inside this modal so it shows above the story. */}
      {showViewers ? (
        <UserListSheet
          visible={viewersOf != null}
          onClose={closeViewers}
          title={t('social.story.viewers')}
          load={(cursor) => (viewersOf ? remote.listStoryViewers(viewersOf.id, { cursor }) : Promise.resolve({ items: [], nextCursor: null }))}
          reloadKey={viewersOf?.id}
          emptyText={t('social.story.noViewers')}
          unavailableText={t('social.story.viewersUnavailable')}
          meta={(u) => (u.viewedAt ? timeAgo(u.viewedAt, t, i18n.language) : null)}
        />
      ) : null}
    </Modal>
  );
}
