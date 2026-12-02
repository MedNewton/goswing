// components/social/StoryComposer.tsx — create a story: camera → editor → share.
//
// Camera: close, flash, library (photo or video up to 15 s), shutter, flip.
// Editor: the photo or video full screen with text, location and mention
// stickers — drag to move, drop on the bin to remove, tap text to edit.
// "Your story" publishes it (SocialProvider: API or this phone).
import React, { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StatusBar, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useTranslation } from 'react-i18next';
import { AtSign, Camera as CameraIcon, ChevronLeft, Images, MapPin, RefreshCcw, Trash2, Type, X, Zap, ZapOff } from 'lucide-react-native';

import TextInput from '@/components/ui/AppTextInput';
import { gs } from '@/theme/colors';
import { useEvents } from '@/providers/EventsProvider';
import { useProfile } from '@/hooks/profile/useProfile';
import { useSocial } from '@/providers/SocialProvider';
import type { LocalPick } from '@/lib/social/device';
import { initials } from '@/lib/social/format';
import { MAX_STORY_VIDEO_SEC, type StoryOverlay } from '@/lib/social/types';
import { DraggableSticker } from './StoryStickers';

const TEXT_COLORS = ['#FFFFFF', '#14121F', '#5B36F2', '#E0296B', '#FFD86B', '#1F7A43'] as const;

type Entry = Readonly<{ kind: 'text'; editId: string | null } | { kind: 'location' } | { kind: 'mention' }>;

const glass = { backgroundColor: 'rgba(20,18,31,0.45)' } as const;

function ToolButton({ icon, label, onPress }: Readonly<{ icon: ReactElement; label: string; onPress: () => void }>): ReactElement {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={[{ height: 44, width: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, glass]}>
      {icon}
    </Pressable>
  );
}

function VideoPreview({ uri, width, height }: Readonly<{ uri: string; width: number; height: number }>): ReactElement {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={{ width, height }} contentFit="cover" nativeControls={false} />;
}

export default function StoryComposer({ visible, onClose }: Readonly<{ visible: boolean; onClose: () => void }>): ReactElement {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const social = useSocial();
  const { profile } = useProfile();
  const { events, location } = useEvents();
  const [perm, requestPerm] = useCameraPermissions();

  const camRef = useRef<CameraView | null>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [ready, setReady] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);

  const [pick, setPick] = useState<LocalPick | null>(null);
  const [stickers, setStickers] = useState<ReadonlyArray<StoryOverlay>>([]);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [draft, setDraft] = useState<string>('');
  const [color, setColor] = useState<string>(TEXT_COLORS[0]);
  const [withBg, setWithBg] = useState<boolean>(false);
  const [dragging, setDragging] = useState<boolean>(false);
  const [overTrash, setOverTrash] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);

  useEffect(() => {
    if (!visible) {
      setPick(null);
      setStickers([]);
      setEntry(null);
      setSharing(false);
      setReady(false);
    }
  }, [visible]);

  // Ask once when the camera first opens; afterwards the button handles it.
  useEffect(() => {
    if (visible && perm && !perm.granted && perm.status === 'undetermined') void requestPerm();
  }, [visible, perm, requestPerm]);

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
    if (pick && !sharing) {
      Alert.alert(t('social.story.discardTitle'), t('social.story.discardMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('social.story.discard'), style: 'destructive', onPress: onClose },
      ]);
    } else onClose();
  };

  const takePhoto = async (): Promise<void> => {
    if (!camRef.current || busy) return;
    setBusy(true);
    try {
      const shot = await camRef.current.takePictureAsync({ quality: 0.85, skipProcessing: false });
      if (shot?.uri) setPick({ uri: shot.uri, type: 'image', width: shot.width, height: shot.height, mimeType: 'image/jpeg' });
    } catch (e: unknown) {
      Alert.alert(t('social.camera.failed'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const fromLibrary = async (): Promise<void> => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: false,
      quality: 0.85,
      videoMaxDuration: MAX_STORY_VIDEO_SEC,
      allowsEditing: false,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const isVideo = a.type === 'video';
    const dur = a.duration != null ? a.duration / 1000 : null;
    if (isVideo && dur != null && dur > MAX_STORY_VIDEO_SEC + 0.5) {
      Alert.alert(t('social.story.tooLongTitle'), t('social.story.tooLongMessage', { seconds: MAX_STORY_VIDEO_SEC }));
      return;
    }
    setPick({ uri: a.uri, type: isVideo ? 'video' : 'image', width: a.width, height: a.height, durationSec: dur, mimeType: a.mimeType ?? null, fileName: a.fileName ?? null });
  };

  const openEntry = (e: Entry, initial = ''): void => {
    setDraft(initial);
    setEntry(e);
  };

  const commitEntry = (): void => {
    const text = draft.trim();
    if (entry && text) {
      const id = entry.kind === 'text' && entry.editId ? entry.editId : `o${Date.now().toString(36)}`;
      const existing = stickers.find((s) => s.id === id);
      const pos = existing ? { x: existing.x, y: existing.y } : { x: 0.5, y: entry.kind === 'text' ? 0.4 : entry.kind === 'location' ? 0.62 : 0.72 };
      const o: StoryOverlay =
        entry.kind === 'text'
          ? { type: 'text', id, text, color, background: withBg ? (color === '#FFFFFF' ? gs.violet : '#FFFFFF') : null, ...pos }
          : entry.kind === 'location'
            ? { type: 'location', id, name: text, ...pos }
            : { type: 'mention', id, username: text.replace(/^@+/, ''), ...pos };
      setStickers((list) => (existing ? list.map((s) => (s.id === id ? o : s)) : [...list, o]));
    }
    setEntry(null);
    setDraft('');
  };

  const share = async (): Promise<void> => {
    if (!pick || sharing) return;
    setSharing(true);
    try {
      await social.createStory(pick, stickers);
      onClose();
    } catch (e: unknown) {
      setSharing(false);
      Alert.alert(t('social.story.shareFailed'), e instanceof Error ? e.message : String(e));
    }
  };

  // ── Camera ──────────────────────────────────────────────────────────────
  const cameraStep = (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {perm?.granted ? (
        <CameraView ref={camRef} style={{ position: 'absolute', left: 0, top: 0, width, height }} facing={facing} flash={flash} onCameraReady={() => setReady(true)} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
          <CameraIcon size={40} color="#fff" />
          <Text style={{ marginTop: 16, color: '#fff', fontSize: 20, fontWeight: '800', textAlign: 'center' }}>{t('social.camera.permissionTitle')}</Text>
          <Text style={{ marginTop: 8, color: 'rgba(255,255,255,0.75)', fontSize: 15, lineHeight: 21, textAlign: 'center' }}>{t('social.camera.permissionMessage')}</Text>
          <Pressable
            onPress={() => (perm && !perm.canAskAgain ? void Linking.openSettings() : void requestPerm())}
            accessibilityRole="button"
            style={{ marginTop: 20, height: 48, paddingHorizontal: 22, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: gs.ink }}>{perm && !perm.canAskAgain ? t('social.camera.openSettings') : t('social.camera.allow')}</Text>
          </Pressable>
        </View>
      )}

      {/* Top bar */}
      <View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
        <ToolButton icon={<X size={22} color="#fff" />} label={t('gs.close')} onPress={close} />
        {perm?.granted ? (
          <ToolButton
            icon={flash === 'on' ? <Zap size={20} color="#fff" /> : <ZapOff size={20} color="#fff" />}
            label={flash === 'on' ? t('social.camera.flashOn') : t('social.camera.flashOff')}
            onPress={() => setFlash((f) => (f === 'on' ? 'off' : 'on'))}
          />
        ) : null}
      </View>

      {/* Bottom controls */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 18, alignItems: 'center' }}>
        <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 36 }}>
          <Pressable
            onPress={() => void fromLibrary()}
            accessibilityRole="button"
            accessibilityLabel={t('social.camera.library')}
            style={{ height: 48, width: 48, borderRadius: 12, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', ...glass }}
          >
            <Images size={22} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => void takePhoto()}
            disabled={!perm?.granted || !ready || busy}
            accessibilityRole="button"
            accessibilityLabel={t('social.camera.shutter')}
            style={{ height: 80, width: 80, borderRadius: 40, borderWidth: 5, borderColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center', opacity: perm?.granted ? 1 : 0.4 }}
          >
            <View style={{ height: 64, width: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>{busy ? <ActivityIndicator color={gs.ink} /> : null}</View>
          </Pressable>
          <ToolButton icon={<RefreshCcw size={22} color="#fff" />} label={t('social.camera.flip')} onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} />
        </View>
        <Text style={{ marginTop: 14, color: '#fff', fontSize: 15, fontWeight: '800' }}>{t('social.create.story')}</Text>
      </View>
    </View>
  );

  // ── Editor ──────────────────────────────────────────────────────────────
  const editStep = pick ? (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {pick.type === 'video' ? (
        <VideoPreview uri={pick.uri} width={width} height={height} />
      ) : (
        <Image source={{ uri: pick.uri }} style={{ width, height }} resizeMode="cover" accessibilityIgnoresInvertColors />
      )}

      {stickers.map((o) => (
        <DraggableSticker
          key={o.id}
          o={o}
          width={width}
          height={height}
          onMove={(id, x, y) => setStickers((l) => l.map((s) => (s.id === id ? { ...s, x, y } : s)))}
          onPress={(s) => {
            if (s.type === 'text') {
              setColor(s.color);
              setWithBg(!!s.background);
              openEntry({ kind: 'text', editId: s.id }, s.text);
            }
          }}
          onDragState={(id, d, near) => {
            setDragging(d);
            setOverTrash(d && near);
            if (!d && near) setStickers((l) => l.filter((s) => s.id !== id));
          }}
        />
      ))}

      {/* Top: back + tools */}
      {!dragging ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <ToolButton icon={<ChevronLeft size={24} color="#fff" />} label={t('social.story.retake')} onPress={() => { setPick(null); setStickers([]); }} />
          <View style={{ gap: 12 }}>
            <ToolButton icon={<Type size={20} color="#fff" />} label={t('social.story.addText')} onPress={() => { setColor(TEXT_COLORS[0]); setWithBg(false); openEntry({ kind: 'text', editId: null }); }} />
            <ToolButton icon={<MapPin size={20} color="#fff" />} label={t('social.story.addLocation')} onPress={() => openEntry({ kind: 'location' })} />
            <ToolButton icon={<AtSign size={20} color="#fff" />} label={t('social.story.addMention')} onPress={() => openEntry({ kind: 'mention' })} />
          </View>
        </View>
      ) : null}

      {/* Bin while dragging, else share */}
      {dragging ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: insets.bottom + 26, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ height: overTrash ? 64 : 54, width: overTrash ? 64 : 54, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: overTrash ? gs.danger : 'rgba(20,18,31,0.55)' }}>
            <Trash2 size={24} color="#fff" />
          </View>
        </View>
      ) : (
        <View style={{ position: 'absolute', bottom: insets.bottom + 18, right: 16, left: 16, flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Pressable
            onPress={() => void share()}
            disabled={sharing}
            accessibilityRole="button"
            accessibilityLabel={t('social.story.shareA11y')}
            style={{ flexDirection: 'row', alignItems: 'center', height: 50, paddingLeft: 6, paddingRight: 20, borderRadius: 25, backgroundColor: '#fff' }}
          >
            <View style={{ height: 38, width: 38, borderRadius: 19, overflow: 'hidden', backgroundColor: '#C9B8FF', alignItems: 'center', justifyContent: 'center' }}>
              {profile?.avatarUri ? <Image source={{ uri: profile.avatarUri }} style={{ height: 38, width: 38 }} /> : <Text style={{ fontWeight: '800', color: '#2A1C4A' }}>{initials(profile?.name)}</Text>}
            </View>
            {sharing ? <ActivityIndicator color={gs.ink} style={{ marginLeft: 12 }} /> : <Text style={{ marginLeft: 10, fontSize: 16, fontWeight: '800', color: gs.ink }}>{t('social.story.yourStory')}</Text>}
          </Pressable>
        </View>
      )}

      {/* Text / location / mention entry */}
      {entry ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ position: 'absolute', left: 0, top: 0, width, height, backgroundColor: 'rgba(10,9,18,0.82)' }}>
          <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'flex-end' }}>
            <Pressable onPress={commitEntry} accessibilityRole="button" style={{ height: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: gs.ink }}>{t('social.story.done')}</Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24 }}>
            {entry.kind === 'text' ? (
              <TextInput
                value={draft}
                onChangeText={setDraft}
                autoFocus
                multiline
                placeholder={t('social.story.textPlaceholder')}
                placeholderTextColor="rgba(255,255,255,0.6)"
                accessibilityLabel={t('social.story.addText')}
                style={{ color: withBg ? (color === '#FFFFFF' ? '#FFFFFF' : color) : color, fontSize: 30, fontWeight: '800', textAlign: 'center', backgroundColor: withBg ? (color === '#FFFFFF' ? gs.violet : '#FFFFFF') : 'transparent', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 }}
              />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, height: 54 }}>
                {entry.kind === 'location' ? <MapPin size={20} color={gs.violet} /> : <AtSign size={20} color={gs.pink} />}
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  autoFocus
                  autoCapitalize={entry.kind === 'mention' ? 'none' : 'words'}
                  autoCorrect={false}
                  placeholder={entry.kind === 'location' ? t('social.story.locationPlaceholder') : t('social.story.mentionPlaceholder')}
                  placeholderTextColor={gs.faint}
                  accessibilityLabel={entry.kind === 'location' ? t('social.story.addLocation') : t('social.story.addMention')}
                  onSubmitEditing={commitEntry}
                  returnKeyType="done"
                  style={{ flex: 1, marginLeft: 10, fontSize: 18, fontWeight: '700', color: gs.ink }}
                />
              </View>
            )}
            {entry.kind === 'location' && placeSuggestions.length > 0 ? (
              <View style={{ marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {placeSuggestions.map((p) => (
                  <Pressable key={p} onPress={() => setDraft(p)} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2B2840' }}>
                    <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{p}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
          {entry.kind === 'text' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 16 }}>
              <Pressable
                onPress={() => setWithBg((b) => !b)}
                accessibilityRole="switch"
                accessibilityState={{ checked: withBg }}
                accessibilityLabel={t('social.story.textBackground')}
                style={{ height: 34, width: 34, borderRadius: 8, borderWidth: 2, borderColor: '#fff', backgroundColor: withBg ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontWeight: '900', color: withBg ? gs.ink : '#fff' }}>A</Text>
              </Pressable>
              {TEXT_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setColor(c)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: color === c }}
                  accessibilityLabel={t('social.story.color')}
                  style={{ height: 30, width: 30, borderRadius: 15, backgroundColor: c, borderWidth: color === c ? 3 : 2, borderColor: '#fff' }}
                />
              ))}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      ) : null}
    </View>
  ) : null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} presentationStyle="fullScreen" statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      {pick ? editStep : cameraStep}
    </Modal>
  );
}
