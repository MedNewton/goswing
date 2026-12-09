// components/gs/MediaViewer.tsx — full-screen photo and video viewer.
//
// Swipe between items, pinch to zoom photos (iOS), videos play with native
// controls while they are on screen. Used by the event page photos, the
// organizer Posts tab and social posts. `onMore` adds a "…" button (e.g.
// Report on someone else's post); sheets it opens go in `children`, so they
// show above this modal.
import React, { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { FlatList, Image, Modal, Platform, Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions, type ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal, X } from 'lucide-react-native';

export type ViewerItem = Readonly<{
  id: string;
  type: 'image' | 'video';
  uri: string;
  /** Shown under the media (post caption, photo credit…). */
  caption?: string | null;
}>;

export type MediaViewerProps = Readonly<{
  visible: boolean;
  items: ReadonlyArray<ViewerItem>;
  startIndex?: number;
  onClose: () => void;
  /** "…" button for the item on screen; hidden when it returns false from `canMore`. */
  onMore?: (item: ViewerItem, index: number) => void;
  canMore?: (item: ViewerItem) => boolean;
  moreLabel?: string;
  /** Rendered inside the modal (sheets opened from `onMore`). */
  children?: ReactNode;
}>;

function VideoPage({ uri, active, width, height }: Readonly<{ uri: string; active: boolean; width: number; height: number }>): ReactElement {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  return <VideoView player={player} style={{ width, height }} contentFit="contain" nativeControls allowsFullscreen={false} />;
}

function ImagePage({ uri, width, height }: Readonly<{ uri: string; width: number; height: number }>): ReactElement {
  // A zoomable ScrollView per page (iOS); Android shows the photo fitted.
  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}
      maximumZoomScale={4}
      minimumZoomScale={1}
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      bouncesZoom
    >
      <Image source={{ uri }} resizeMode="contain" style={{ width, height }} accessibilityIgnoresInvertColors />
    </ScrollView>
  );
}

export default function MediaViewer({ visible, items, startIndex = 0, onClose, onMore, canMore, moreLabel, children }: MediaViewerProps): ReactElement {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const first = Math.min(Math.max(0, startIndex), Math.max(0, items.length - 1));
  const [index, setIndex] = useState<number>(first);

  useEffect(() => {
    if (visible) setIndex(first);
  }, [visible, first]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (typeof i === 'number') setIndex(i);
  }).current;

  const getItemLayout = useCallback((_: unknown, i: number) => ({ length: width, offset: width * i, index: i }), [width]);
  const current = items[index];

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent presentationStyle="overFullScreen" transparent>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: '#000' }} accessibilityViewIsModal>
        {visible && items.length > 0 ? (
          <FlatList
            data={items as ViewerItem[]}
            keyExtractor={(it) => it.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={first}
            getItemLayout={getItemLayout}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            windowSize={3}
            renderItem={({ item, index: i }) => (
              <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
                {item.type === 'video' ? (
                  <VideoPage uri={item.uri} active={i === index} width={width} height={height} />
                ) : (
                  <ImagePage uri={item.uri} width={width} height={height} />
                )}
              </View>
            )}
          />
        ) : null}

        {/* Top bar */}
        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('gs.close')}
            hitSlop={8}
            style={{ height: 40, width: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}
          >
            <X size={22} color="#fff" />
          </Pressable>
          {items.length > 1 ? (
            <View style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.18)' }}>
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }} accessibilityLabel={t('gs.viewer.position', { index: index + 1, count: items.length })}>
                {index + 1} / {items.length}
              </Text>
            </View>
          ) : (
            <View />
          )}
          {onMore && current && (canMore ? canMore(current) : true) ? (
            <Pressable
              onPress={() => onMore(current, index)}
              accessibilityRole="button"
              accessibilityLabel={moreLabel ?? t('gs.viewer.more')}
              hitSlop={8}
              style={{ height: 40, width: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}
            >
              <MoreHorizontal size={22} color="#fff" />
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {current?.caption ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: insets.bottom + (current.type === 'video' && Platform.OS === 'ios' ? 72 : 20),
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
          >
            <Text style={{ color: '#fff', fontSize: 15, lineHeight: 21 }} numberOfLines={4}>
              {current.caption}
            </Text>
          </View>
        ) : null}
      </View>
      {children}
    </Modal>
  );
}
