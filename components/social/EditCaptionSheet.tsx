// components/social/EditCaptionSheet.tsx — edit the caption of one's own post (route 195).
import React, { useEffect, useState, type ReactElement } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GsButton, GsSheet } from '@/components/gs';
import TextInput from '@/components/ui/AppTextInput';
import { gs } from '@/theme/colors';
import { socialErrorMessage } from '@/lib/social/format';
import { MAX_CAPTION } from '@/lib/social/types';

export default function EditCaptionSheet({
  visible,
  caption,
  onClose,
  onSave,
}: Readonly<{ visible: boolean; caption: string | null; onClose: () => void; onSave: (caption: string | null) => Promise<void> }>): ReactElement {
  const { t } = useTranslation();
  const [text, setText] = useState<string>(caption ?? '');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (visible) setText(caption ?? '');
  }, [visible, caption]);

  const changed = text.trim() !== (caption ?? '').trim();

  const save = async (): Promise<void> => {
    if (!changed || saving) return;
    setSaving(true);
    try {
      await onSave(text.trim() || null);
      onClose();
    } catch (e: unknown) {
      Alert.alert(t('social.post.saveFailed'), socialErrorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GsSheet
      visible={visible}
      onClose={onClose}
      title={t('social.post.editCaption')}
      footer={<GsButton label={t('gs.save')} fullWidth size="lg" disabled={!changed || saving} loading={saving} onPress={() => void save()} />}
    >
      <View className="px-5">
        <TextInput
          value={text}
          onChangeText={(v) => setText(v.slice(0, MAX_CAPTION))}
          placeholder={t('social.post.captionPlaceholder')}
          placeholderTextColor={gs.faint}
          accessibilityLabel={t('social.post.caption')}
          multiline
          autoFocus
          textAlignVertical="top"
          className="min-h-[120px] rounded-[14px] px-4 py-3 text-[16px] text-ink"
          style={{ backgroundColor: gs.surface2, maxHeight: 220 }}
        />
        <Text className="mt-2 self-end text-[12px] text-muted">
          {text.length}/{MAX_CAPTION}
        </Text>
      </View>
    </GsSheet>
  );
}
