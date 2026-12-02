// components/social/NewHighlightSheet.tsx — pick stories and a title for a highlight.
import React, { useEffect, useState, type ReactElement } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react-native';

import { Cover, GsButton, GsSheet } from '@/components/gs';
import TextInput from '@/components/ui/AppTextInput';
import { gs } from '@/theme/colors';
import type { SocialStory } from '@/lib/social/types';

export default function NewHighlightSheet({
  visible,
  stories,
  onClose,
  onCreate,
}: Readonly<{ visible: boolean; stories: ReadonlyArray<SocialStory>; onClose: () => void; onCreate: (title: string, storyIds: ReadonlyArray<string>) => Promise<void> }>): ReactElement {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const [title, setTitle] = useState<string>('');
  const [picked, setPicked] = useState<ReadonlyArray<string>>([]);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (visible) {
      setTitle('');
      setPicked([]);
    }
  }, [visible]);

  const tileW = Math.floor((width - 40 - 16) / 3);
  const toggle = (id: string): void => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const canSave = title.trim().length > 0 && picked.length > 0 && !saving;

  return (
    <GsSheet
      visible={visible}
      onClose={onClose}
      title={t('social.highlight.newTitle')}
      footer={
        stories.length > 0 ? (
          <GsButton
            label={picked.length > 0 ? t('social.highlight.addCount', { count: picked.length }) : t('social.highlight.add')}
            fullWidth
            size="lg"
            disabled={!canSave}
            loading={saving}
            onPress={async () => {
              setSaving(true);
              try {
                await onCreate(title.trim(), picked);
                onClose();
              } finally {
                setSaving(false);
              }
            }}
          />
        ) : undefined
      }
    >
      {stories.length === 0 ? (
        <View className="px-5 pb-6">
          <Text className="text-[15px] leading-[21px] text-subtle">{t('social.highlight.noStories')}</Text>
        </View>
      ) : (
        <View className="px-5">
          <Text className="mb-2 text-[14px] font-bold text-ink">{t('social.highlight.nameLabel')}</Text>
          <TextInput
            value={title}
            onChangeText={(v) => setTitle(v.slice(0, 30))}
            placeholder={t('social.highlight.namePlaceholder')}
            placeholderTextColor={gs.faint}
            accessibilityLabel={t('social.highlight.nameLabel')}
            className="h-12 rounded-[14px] px-4 text-[16px] text-ink"
            style={{ backgroundColor: gs.surface2 }}
            returnKeyType="done"
          />
          <Text className="mb-2 mt-5 text-[14px] font-bold text-ink">{t('social.highlight.pick')}</Text>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {stories.map((s) => {
              const n = picked.indexOf(s.id);
              const on = n >= 0;
              const d = new Date(s.createdAt);
              return (
                <Pressable
                  key={s.id}
                  onPress={() => toggle(s.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={t('social.highlight.storyFrom', { date: d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' }) })}
                >
                  <Cover uri={s.media.thumbnailUrl} toneKey={s.id} radius={12} style={{ width: tileW, height: Math.round(tileW * 1.6), opacity: on ? 1 : 0.9 }}>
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
                        backgroundColor: on ? gs.violet : 'rgba(0,0,0,0.25)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                    </View>
                    <Text style={{ position: 'absolute', bottom: 6, left: 8, color: '#fff', fontSize: 12, fontWeight: '800' }}>
                      {d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })}
                    </Text>
                  </Cover>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </GsSheet>
  );
}
