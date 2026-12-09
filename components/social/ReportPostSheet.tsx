// components/social/ReportPostSheet.tsx — report someone else's post (route 197).
//
// Pick a reason (spam, nudity, violence, harassment, other), add an optional
// note, send. The API answers 202; the sheet then thanks the user. Required
// for user-generated content (App Store guideline 1.2). Until route 197 is
// deployed, the report can be sent by email to support instead.
import React, { useEffect, useState, type ReactElement } from 'react';
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Check, Flag } from 'lucide-react-native';

import { GsButton, GsSheet } from '@/components/gs';
import TextInput from '@/components/ui/AppTextInput';
import { gs } from '@/theme/colors';
import { SUPPORT_EMAIL } from '@/pages/Helpsupportpage';
import * as remote from '@/lib/social/remote';
import { socialErrorKind, socialErrorMessage } from '@/lib/social/format';
import { REPORT_REASONS, type ReportReason } from '@/lib/social/types';

const MAX_NOTE = 500;

export type ReportTarget = Readonly<{ postId: string; authorName?: string | null }>;

/**
 * "…" menu of someone else's post: Report / Cancel. `onReport` runs once the
 * menu has closed, so a sheet can open right after.
 */
export function openReportMenu(t: TFunction, onReport: () => void): void {
  const later = (): void => {
    setTimeout(onReport, 300);
  };
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [t('social.report.action'), t('common.cancel')], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => (i === 0 ? later() : undefined),
    );
  } else {
    Alert.alert(t('social.post.options'), undefined, [
      { text: t('social.report.action'), style: 'destructive', onPress: later },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }
}

export default function ReportPostSheet({ target, onClose }: Readonly<{ target: ReportTarget | null; onClose: () => void }>): ReactElement {
  const { t } = useTranslation();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [done, setDone] = useState<boolean>(false);

  useEffect(() => {
    if (target) {
      setReason(null);
      setNote('');
      setDone(false);
    }
  }, [target]);

  const emailInstead = (r: ReportReason, n: string): void => {
    if (!target) return;
    const subject = t('social.report.emailSubject');
    const body = [
      t('social.report.emailBody', { id: target.postId, author: target.authorName ?? '' }),
      `${t('social.report.reasonLabel')}: ${t(`social.report.reason.${r}`)}`,
      n ? `\n${n}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`).then(
      () => setDone(true),
      () => Alert.alert(t('social.report.failed'), t('social.report.emailFailed', { email: SUPPORT_EMAIL })),
    );
  };

  const send = async (): Promise<void> => {
    if (!target || !reason || sending) return;
    const n = note.trim();
    setSending(true);
    try {
      await remote.reportPost(target.postId, reason, n || null);
      setDone(true);
    } catch (e: unknown) {
      if (socialErrorKind(e) === 'unavailable') {
        Alert.alert(t('social.report.unavailableTitle'), t('social.report.unavailableMessage'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('social.report.emailUs'), onPress: () => emailInstead(reason, n) },
        ]);
      } else {
        Alert.alert(t('social.report.failed'), socialErrorMessage(e, t));
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <GsSheet
      visible={target != null}
      onClose={onClose}
      title={done ? undefined : t('social.report.title')}
      footer={
        done ? (
          <GsButton label={t('social.report.done')} fullWidth size="lg" onPress={onClose} />
        ) : (
          <GsButton label={t('social.report.send')} fullWidth size="lg" disabled={!reason || sending} loading={sending} onPress={() => void send()} />
        )
      }
    >
      {done ? (
        <View className="items-center px-8 pb-2 pt-6" accessibilityLiveRegion="polite">
          <View className="mb-4 h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: gs.greenSoft }}>
            <Check size={30} color={gs.green} strokeWidth={3} />
          </View>
          <Text className="text-center text-[20px] font-extrabold text-ink" accessibilityRole="header">
            {t('social.report.thanksTitle')}
          </Text>
          <Text className="mt-2 text-center text-[15px] leading-[21px] text-muted">{t('social.report.thanksMessage')}</Text>
        </View>
      ) : (
        <View className="px-5">
          <Text className="mb-2 text-[15px] leading-[21px] text-subtle">{t('social.report.why')}</Text>
          <View accessibilityRole="radiogroup">
            {REPORT_REASONS.map((r) => {
              const on = reason === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setReason(r)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  className="min-h-[52px] flex-row items-center border-b border-line active:opacity-70"
                >
                  <Flag size={18} color={on ? gs.violet : gs.muted} />
                  <Text className="ml-3 flex-1 text-[16px] font-semibold text-ink">{t(`social.report.reason.${r}`)}</Text>
                  <View
                    style={{
                      height: 22,
                      width: 22,
                      borderRadius: 11,
                      borderWidth: 2,
                      borderColor: on ? gs.violet : gs.lineStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {on ? <View style={{ height: 10, width: 10, borderRadius: 5, backgroundColor: gs.violet }} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Text className="mb-2 mt-5 text-[14px] font-bold text-ink">{t('social.report.noteLabel')}</Text>
          <TextInput
            value={note}
            onChangeText={(v) => setNote(v.slice(0, MAX_NOTE))}
            placeholder={t('social.report.notePlaceholder')}
            placeholderTextColor={gs.faint}
            accessibilityLabel={t('social.report.noteLabel')}
            multiline
            textAlignVertical="top"
            className="min-h-[96px] rounded-[14px] px-4 py-3 text-[16px] text-ink"
            style={{ backgroundColor: gs.surface2, maxHeight: 160 }}
          />
          <Text className="mt-3 text-[13px] leading-[18px] text-muted">{t('social.report.footnote')}</Text>
        </View>
      )}
    </GsSheet>
  );
}
