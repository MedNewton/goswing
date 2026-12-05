// components/event/VenueCodeScannerSheet.tsx — unlock the song vote by
// scanning the venue's GoSwing QR code at the event (Phase 4 § J.4, route 161).
// The code looks like `GSVENUE:evt=<eventId>;c=<code>` and rotates daily.
import React, { useEffect, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, QrCode } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import GsSheet from '@/components/gs/GsSheet';
import GsButton from '@/components/gs/GsButton';
import { parseVenueCode, unlockErrorReason, unlockMusic } from '@/lib/api/music';

type State = { kind: 'scanning' } | { kind: 'checking' } | { kind: 'done' } | { kind: 'error'; message: string };

export default function VenueCodeScannerSheet({
  visible,
  eventId,
  onClose,
  onUnlocked,
}: Readonly<{ visible: boolean; eventId: string; onClose: () => void; onUnlocked: () => void }>): ReactElement {
  const { t } = useTranslation();
  const [perm, requestPerm] = useCameraPermissions();
  const [state, setState] = useState<State>({ kind: 'scanning' });
  const handled = useRef(false);

  useEffect(() => {
    if (!visible) return;
    handled.current = false;
    setState({ kind: 'scanning' });
  }, [visible]);

  const onScan = async ({ data }: BarcodeScanningResult): Promise<void> => {
    if (handled.current) return;
    const parsed = parseVenueCode(data);
    if (!parsed) {
      handled.current = true;
      setState({ kind: 'error', message: t('music.unlock.notGoswing') });
      return;
    }
    handled.current = true;
    if (parsed.eventId && parsed.eventId !== eventId) {
      setState({ kind: 'error', message: t('music.unlock.invalid') });
      return;
    }
    setState({ kind: 'checking' });
    try {
      await unlockMusic(eventId, parsed.code);
      setState({ kind: 'done' });
      onUnlocked();
    } catch (e) {
      const reason = unlockErrorReason(e);
      setState({
        kind: 'error',
        message:
          reason === 'invalid_code'
            ? t('music.unlock.invalid')
            : reason === 'not_started'
              ? t('music.unlock.notStarted')
              : reason === 'ended'
                ? t('music.unlock.ended')
                : t('music.unlock.failed'),
      });
    }
  };

  const again = (): void => {
    handled.current = false;
    setState({ kind: 'scanning' });
  };

  return (
    <GsSheet visible={visible} onClose={onClose} title={t('music.unlock.title')} scroll={false}>
      <View className="px-5 pb-2" style={{ gap: 14 }}>
        <Text className="text-[14px] text-subtle">{t('music.unlock.body')}</Text>

        {!perm ? (
          <View className="items-center py-10">
            <ActivityIndicator color={gs.violet} />
          </View>
        ) : !perm.granted ? (
          <View className="items-center rounded-[20px] p-6" style={{ backgroundColor: gs.surface2, gap: 12 }}>
            <QrCode size={32} color={gs.violet} />
            <Text className="text-center text-[14px] text-subtle">{t('music.unlock.permission')}</Text>
            <GsButton label={t('music.unlock.allow')} variant="soft" onPress={() => void requestPerm()} />
          </View>
        ) : state.kind === 'done' ? (
          <View className="items-center rounded-[20px] p-6" style={{ backgroundColor: gs.violetSoft, gap: 10 }}>
            <CheckCircle2 size={36} color={gs.violet} />
            <Text className="text-center text-[16px] font-extrabold text-ink">{t('music.unlock.done')}</Text>
            <GsButton label={t('music.vote.open')} onPress={onClose} />
          </View>
        ) : (
          <View>
            <View className="overflow-hidden rounded-[24px]" style={{ height: 300, backgroundColor: '#000' }}>
              {visible && state.kind === 'scanning' ? (
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={(r) => void onScan(r)}
                />
              ) : null}
              {state.kind === 'checking' ? (
                <View className="absolute inset-0 items-center justify-center" style={{ gap: 10 }}>
                  <ActivityIndicator color={gs.white} />
                  <Text className="text-[14px] font-bold text-white">{t('music.unlock.checking')}</Text>
                </View>
              ) : null}
              {state.kind === 'error' ? (
                <View className="absolute inset-0 items-center justify-center px-6" style={{ gap: 14 }}>
                  <Text className="text-center text-[15px] font-bold text-white">{state.message}</Text>
                  <Pressable onPress={again} accessibilityRole="button" className="rounded-full px-5 py-2.5" style={{ backgroundColor: gs.white }}>
                    <Text className="text-[14px] font-extrabold text-ink">{t('music.unlock.again')}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </View>
        )}
      </View>
    </GsSheet>
  );
}
