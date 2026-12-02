// components/social/CreateSheet.tsx — "Create" sheet from the profile's + button.
//
// Post and Story only for now; Reel, group post and new group come with the
// Social tab.
import React, { type ReactElement, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CirclePlus, Image as ImageIcon } from 'lucide-react-native';

import { GsSheet } from '@/components/gs';
import { gs } from '@/theme/colors';

function Option({ icon, tint, title, sub, onPress }: Readonly<{ icon: ReactNode; tint: string; title: string; sub: string; onPress: () => void }>): ReactElement {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      className="flex-1 rounded-[22px] bg-white p-4 active:opacity-80"
      style={{ borderWidth: 1.5, borderColor: gs.line, minHeight: 150 }}
    >
      <View className="h-12 w-12 items-center justify-center rounded-[14px]" style={{ backgroundColor: tint }}>
        {icon}
      </View>
      <Text className="mt-4 text-[17px] font-extrabold text-ink">{title}</Text>
      <Text className="mt-1 text-[14px] leading-[19px] text-muted">{sub}</Text>
    </Pressable>
  );
}

export default function CreateSheet({
  visible,
  onClose,
  onPost,
  onStory,
}: Readonly<{ visible: boolean; onClose: () => void; onPost: () => void; onStory: () => void }>): ReactElement {
  const { t } = useTranslation();
  return (
    <GsSheet visible={visible} onClose={onClose} title={t('social.create.title')} scroll={false}>
      <View className="flex-row gap-3 px-5 pb-2">
        <Option icon={<ImageIcon size={24} color={gs.violet} />} tint={gs.violetSoft} title={t('social.create.post')} sub={t('social.create.postSub')} onPress={onPost} />
        <Option icon={<CirclePlus size={24} color={gs.pinkDark} />} tint={gs.pinkSoft} title={t('social.create.story')} sub={t('social.create.storySub')} onPress={onStory} />
      </View>
    </GsSheet>
  );
}
