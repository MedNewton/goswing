// components/social/PostComposer.tsx — create a post: pick → caption → share.
//
// Pick: the selected item large on top, then the photo library as a grid with
// a Camera tile first; tap to select (numbered, up to 10, videos up to 60 s).
// Without library access, the system picker is used instead.
// Compose: thumbnails, caption, location; "Share" publishes the post.
import React, { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { useTranslation } from 'react-i18next';
import { Camera, ChevronLeft, Images, MapPin, Play, X } from 'lucide-react-native';

import TextInput from '@/components/ui/AppTextInput';
import { gs } from '@/theme/colors';
import { useEvents } from '@/providers/EventsProvider';
import { useSocial } from '@/providers/SocialProvider';
import type { LocalPick } from '@/lib/social/device';
import { MAX_POST_MEDIA, MAX_POST_VIDEO_SEC } from '@/lib/social/types';
import { durationLabel } from './PostGrid';

type Picked = Readonly<{
  key: string;
  /** Shown in the grid and preview (ph:// works with expo-image). */
  uri: string;
  type: 'image' | 'video';
  width: number | null;
  height: number | null;
  durationSec: number | null;
  /** Library asset (resolved to a file when sharing) or a ready file. */
  asset: MediaLibrary.Asset | null;
  pick: LocalPick | null;
}>;

const COLS = 3;
const GAP = 2;

const fromAsset = (a: MediaLibrary.Asset): Picked => ({
  key: a.id,
  uri: a.uri,
  type: a.mediaType === MediaLibrary.MediaType.video ? 'video' : 'image',
  width: a.width,
  height: a.height,
  durationSec: a.duration || null,
  asset: a,
  pick: null,
});

const fromPickerAsset = (a: ImagePicker.ImagePickerAsset): Picked => {
  const isVideo = a.type === 'video';
  const dur = a.duration != null ? a.duration / 1000 : null;
  return {
    key: a.assetId ?? a.uri,
    uri: a.uri,
    type: isVideo ? 'video' : 'image',
    width: a.width,
    height: a.height,
    durationSec: dur,
    asset: null,
    pick: { uri: a.uri, type: isVideo ? 'video' : 'image', width: a.width, height: a.height, durationSec: dur, mimeType: a.mimeType ?? null, fileName: a.fileName ?? null },
  };
};

async function toLocalPick(p: Picked): Promise<LocalPick> {
  if (p.pick) return p.pick;
  const info = await MediaLibrary.getAssetInfoAsync(p.asset as MediaLibrary.Asset, { shouldDownloadFromNetwork: true });
  const uri = info.localUri ?? info.uri;
  return { uri, type: p.type, width: p.width, height: p.height, durationSec: p.durationSec, fileName: info.filename ?? null };
}

export default function PostComposer({ visible, onClose }: Readonly<{ visible: boolean; onClose: () => void }>): ReactElement {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const social = useSocial();
  const { events, location } = useEvents();
  const [perm, requestPerm] = MediaLibrary.usePermissions({ granularPermissions: ['photo', 'video'] });

  const [step, setStep] = useState<'pick' | 'compose'>('pick');
  const [assets, setAssets] = useState<ReadonlyArray<MediaLibrary.Asset>>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [loadingAssets, setLoadingAssets] = useState<boolean>(false);
  const [selected, setSelected] = useState<ReadonlyArray<Picked>>([]);
  const [focus, setFocus] = useState<Picked | null>(null);
  const [caption, setCaption] = useState<string>('');
  const [place, setPlace] = useState<string>('');
  const [sharing, setSharing] = useState<boolean>(false);

  const tile = Math.floor((width - GAP * (COLS - 1)) / COLS);
  const granted = perm?.granted === true;

  useEffect(() => {
    if (!visible) {
      setStep('pick');
      setSelected([]);
      setFocus(null);
      setCaption('');
      setPlace('');
      setSharing(false);
      setAssets([]);
      setCursor(undefined);
      setHasMore(true);
    } else if (perm && !perm.granted && perm.canAskAgain && perm.status === 'undetermined') {
      void requestPerm();
    }
  }, [visible, perm, requestPerm]);

  const loadMore = useCallback(async () => {
    if (!granted || loadingAssets || !hasMore) return;
    setLoadingAssets(true);
    try {
      const page = await MediaLibrary.getAssetsAsync({
        first: 60,
        after: cursor,
        mediaType: [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video],
        sortBy: [[MediaLibrary.SortBy.creationTime, false]],
      });
      setAssets((a) => [...a, ...page.assets]);
      setCursor(page.endCursor);
      setHasMore(page.hasNextPage);
      setFocus((f) => f ?? (page.assets[0] ? fromAsset(page.assets[0]) : null));
    } catch {
      setHasMore(false);
    } finally {
      setLoadingAssets(false);
    }
  }, [granted, loadingAssets, hasMore, cursor]);

  useEffect(() => {
    if (visible && granted && assets.length === 0) void loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, granted]);

  const toggle = (p: Picked): void => {
    if (p.type === 'video' && p.durationSec != null && p.durationSec > MAX_POST_VIDEO_SEC + 0.5) {
      Alert.alert(t('social.post.tooLongTitle'), t('social.post.tooLongMessage', { seconds: MAX_POST_VIDEO_SEC }));
      return;
    }
    const isOn = selected.some((s) => s.key === p.key);
    if (isOn) {
      // Tapping the focused selected item unselects it; another one just focuses it.
      if (focus?.key === p.key) setSelected((l) => l.filter((s) => s.key !== p.key));
      setFocus(p);
      return;
    }
    if (selected.length >= MAX_POST_MEDIA) {
      Alert.alert(t('social.post.limitTitle'), t('social.post.limitMessage', { count: MAX_POST_MEDIA }));
      return;
    }
    setSelected((l) => [...l, p]);
    setFocus(p);
  };

  const fromCamera = async (): Promise<void> => {
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (!cam.granted) {
      Alert.alert(t('social.camera.permissionTitle'), t('social.camera.permissionMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('social.camera.openSettings'), onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.85, videoMaxDuration: MAX_POST_VIDEO_SEC });
    if (res.canceled || !res.assets?.[0]) return;
    const p = fromPickerAsset(res.assets[0]);
    if (selected.length >= MAX_POST_MEDIA) return;
    setSelected((l) => [...l, p]);
    setFocus(p);
  };

  const fromSystemPicker = async (): Promise<void> => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_POST_MEDIA - selected.length,
      orderedSelection: true,
      quality: 0.85,
      videoMaxDuration: MAX_POST_VIDEO_SEC,
    });
    if (res.canceled || !res.assets?.length) return;
    const picks = res.assets.map(fromPickerAsset).filter((p) => !(p.type === 'video' && (p.durationSec ?? 0) > MAX_POST_VIDEO_SEC + 0.5));
    setSelected((l) => [...l, ...picks].slice(0, MAX_POST_MEDIA));
    setFocus(picks[0] ?? null);
  };

  const placeSuggestions = useMemo(() => {
    const names = new Set<string>();
    if (location.label && location.label !== '…') names.add(location.label);
    for (const e of events) {
      if (e.venue) names.add(e.venue);
      if (names.size >= 7) break;
    }
    return [...names];
  }, [events, location.label]);

  const close = (): void => {
    if (selected.length > 0 && !sharing) {
      Alert.alert(t('social.post.discardTitle'), t('social.post.discardMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('social.story.discard'), style: 'destructive', onPress: onClose },
      ]);
    } else onClose();
  };

  const share = async (): Promise<void> => {
    if (sharing || selected.length === 0) return;
    setSharing(true);
    try {
      const picks: LocalPick[] = [];
      for (const p of selected) picks.push(await toLocalPick(p));
      await social.createPost(picks, caption.trim() || null, place.trim() || null);
      onClose();
    } catch (e: unknown) {
      setSharing(false);
      Alert.alert(t('social.post.shareFailed'), e instanceof Error ? e.message : String(e));
    }
  };

  const header = (left: ReactElement, title: string, right: ReactElement): ReactElement => (
    <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
      <View style={{ width: 96, alignItems: 'flex-start' }}>{left}</View>
      <Text style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: gs.ink }} accessibilityRole="header">
        {title}
      </Text>
      <View style={{ width: 96, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );

  const textButton = (label: string, onPress: () => void, disabled = false, busy = false): ReactElement => (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityState={{ disabled }} hitSlop={8} style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
      {busy ? <ActivityIndicator color={gs.violet} /> : <Text style={{ fontSize: 16, fontWeight: '800', color: disabled ? gs.faint : gs.violet }}>{label}</Text>}
    </Pressable>
  );

  // ── Pick ────────────────────────────────────────────────────────────────
  const gridData: ReadonlyArray<'camera' | MediaLibrary.Asset> = ['camera', ...assets];
  const previewH = Math.round(width * 0.82);

  const pickStep = (
    <View style={{ flex: 1 }}>
      {header(
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('gs.close')} hitSlop={8} style={{ padding: 8 }}>
          <X size={26} color={gs.ink} />
        </Pressable>,
        t('social.post.newTitle'),
        textButton(t('social.post.next'), () => setStep('compose'), selected.length === 0),
      )}

      {/* Preview */}
      <View style={{ width, height: previewH, backgroundColor: gs.ink }}>
        {focus ? (
          <>
            <Image source={{ uri: focus.uri }} style={{ width, height: previewH }} contentFit="cover" accessibilityIgnoresInvertColors />
            {focus.type === 'video' ? (
              <View style={{ position: 'absolute', bottom: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(0,0,0,0.55)' }}>
                <Play size={13} color="#fff" fill="#fff" />
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>{durationLabel(focus.durationSec) ?? t('social.post.video')}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Images size={36} color="rgba(255,255,255,0.7)" />
          </View>
        )}
        <View style={{ position: 'absolute', top: 12, right: 12, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>{t('social.post.selected', { count: selected.length, max: MAX_POST_MEDIA })}</Text>
        </View>
      </View>

      {granted ? (
        <>
          {perm?.accessPrivileges === 'limited' ? (
            <Pressable onPress={() => void MediaLibrary.presentPermissionsPickerAsync().then(() => { setAssets([]); setCursor(undefined); setHasMore(true); setTimeout(() => void loadMore(), 50); })} accessibilityRole="button" style={{ paddingHorizontal: 16, paddingVertical: 10, backgroundColor: gs.surface2 }}>
              <Text style={{ fontSize: 13, color: gs.subtle }}>
                {t('social.post.limitedAccess')} <Text style={{ fontWeight: '800', color: gs.violet }}>{t('social.post.manage')}</Text>
              </Text>
            </Pressable>
          ) : null}
          <FlatList
            data={gridData as Array<'camera' | MediaLibrary.Asset>}
            keyExtractor={(it) => (it === 'camera' ? 'camera' : it.id)}
            numColumns={COLS}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{ gap: GAP, paddingBottom: insets.bottom + 12 }}
            onEndReached={() => void loadMore()}
            onEndReachedThreshold={0.6}
            renderItem={({ item }) => {
              if (item === 'camera') {
                return (
                  <Pressable onPress={() => void fromCamera()} accessibilityRole="button" accessibilityLabel={t('social.post.camera')} style={{ width: tile, height: tile, backgroundColor: gs.ink, alignItems: 'center', justifyContent: 'center' }}>
                    <Camera size={26} color="#fff" />
                    <Text style={{ marginTop: 6, color: '#fff', fontSize: 13, fontWeight: '800' }}>{t('social.post.camera')}</Text>
                  </Pressable>
                );
              }
              const p = fromAsset(item);
              const n = selected.findIndex((s) => s.key === p.key);
              const dur = p.type === 'video' ? durationLabel(p.durationSec) : null;
              return (
                <Pressable
                  onPress={() => toggle(p)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: n >= 0 }}
                  accessibilityLabel={p.type === 'video' ? t('social.post.videoItem', { duration: dur ?? '' }) : t('social.post.photoItem')}
                  style={{ width: tile, height: tile }}
                >
                  <Image source={{ uri: p.uri }} style={{ width: tile, height: tile, opacity: focus?.key === p.key ? 0.7 : 1 }} contentFit="cover" recyclingKey={p.key} />
                  <View
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      height: 24,
                      width: 24,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: '#fff',
                      backgroundColor: n >= 0 ? gs.violet : 'rgba(0,0,0,0.2)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {n >= 0 ? <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900' }}>{n + 1}</Text> : null}
                  </View>
                  {dur ? <Text style={{ position: 'absolute', bottom: 6, left: 8, color: '#fff', fontSize: 12, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 }}>{dur}</Text> : null}
                </Pressable>
              );
            }}
            ListFooterComponent={loadingAssets ? <ActivityIndicator color={gs.violet} style={{ marginVertical: 16 }} /> : null}
          />
        </>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: gs.ink, textAlign: 'center' }}>{t('social.post.libraryTitle')}</Text>
          <Text style={{ marginTop: 6, fontSize: 15, lineHeight: 21, color: gs.subtle, textAlign: 'center' }}>{t('social.post.libraryMessage')}</Text>
          <View style={{ marginTop: 18, flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => void fromSystemPicker()} accessibilityRole="button" style={{ height: 46, paddingHorizontal: 18, borderRadius: 23, backgroundColor: gs.violet, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>{t('social.post.chooseFromLibrary')}</Text>
            </Pressable>
            <Pressable onPress={() => void fromCamera()} accessibilityRole="button" style={{ height: 46, paddingHorizontal: 18, borderRadius: 23, borderWidth: 1.5, borderColor: gs.lineStrong, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: gs.ink, fontSize: 15, fontWeight: '800' }}>{t('social.post.camera')}</Text>
            </Pressable>
          </View>
          {perm && !perm.canAskAgain ? (
            <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="button" style={{ marginTop: 14 }}>
              <Text style={{ color: gs.violet, fontSize: 14, fontWeight: '700' }}>{t('social.post.allowInSettings')}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );

  // ── Compose ─────────────────────────────────────────────────────────────
  const composeStep = (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header(
        <Pressable onPress={() => setStep('pick')} disabled={sharing} accessibilityRole="button" accessibilityLabel={t('gs.back')} hitSlop={8} style={{ padding: 8 }}>
          <ChevronLeft size={28} color={gs.ink} />
        </Pressable>,
        t('social.post.newTitle'),
        textButton(t('social.post.share'), () => void share(), selected.length === 0, sharing),
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
          {selected.map((p, i) => (
            <View key={p.key} style={{ width: 96, height: 120, borderRadius: 12, overflow: 'hidden', backgroundColor: gs.surface2 }}>
              <Image source={{ uri: p.uri }} style={{ width: 96, height: 120 }} contentFit="cover" />
              <View style={{ position: 'absolute', top: 6, left: 6, height: 22, minWidth: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{i + 1}</Text>
              </View>
              {p.type === 'video' ? (
                <View style={{ position: 'absolute', bottom: 6, left: 6 }}>
                  <Play size={14} color="#fff" fill="#fff" />
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>

        <View style={{ paddingHorizontal: 16 }}>
          <TextInput
            value={caption}
            onChangeText={(v) => setCaption(v.slice(0, 2200))}
            placeholder={t('social.post.captionPlaceholder')}
            placeholderTextColor={gs.faint}
            multiline
            accessibilityLabel={t('social.post.caption')}
            style={{ minHeight: 110, fontSize: 16, lineHeight: 22, color: gs.ink, textAlignVertical: 'top', paddingTop: 4 }}
          />
          <View style={{ height: 1, backgroundColor: gs.line, marginVertical: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', height: 52 }}>
            <MapPin size={20} color={gs.violet} />
            <TextInput
              value={place}
              onChangeText={setPlace}
              placeholder={t('social.post.addLocation')}
              placeholderTextColor={gs.faint}
              accessibilityLabel={t('social.post.addLocation')}
              style={{ flex: 1, marginLeft: 10, fontSize: 16, color: gs.ink }}
              returnKeyType="done"
            />
            {place ? (
              <Pressable onPress={() => setPlace('')} accessibilityRole="button" accessibilityLabel={t('social.post.clearLocation')} hitSlop={8}>
                <X size={18} color={gs.muted} />
              </Pressable>
            ) : null}
          </View>
          {!place && placeSuggestions.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {placeSuggestions.map((p) => (
                <Pressable key={p} onPress={() => setPlace(p)} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: gs.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: gs.ink }}>{p}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: gs.white, paddingTop: insets.top }}>{step === 'pick' ? pickStep : composeStep}</View>
    </Modal>
  );
}
