// components/social/FollowListSheet.tsx — followers / following of a profile
// (routes 191 / 192), with search (`q`) and paging.
//
// No follow / unfollow buttons yet: the app has no user-follow call (routes
// 189 / 190 are not wired).
import React, { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { UnderlineTabs } from '@/screens/discover/components/DetailParts';
import * as remote from '@/lib/social/remote';
import UserListSheet from './UserListSheet';

export type FollowTab = 'followers' | 'following';

export default function FollowListSheet({
  userId,
  tab,
  onClose,
}: Readonly<{ userId: string | null; tab: FollowTab | null; onClose: () => void }>): ReactElement {
  const { t } = useTranslation();
  const [active, setActive] = useState<FollowTab>(tab ?? 'followers');

  useEffect(() => {
    if (tab) setActive(tab);
  }, [tab]);

  const load = useCallback(
    (cursor: string | null, q: string) => remote.listFollows(userId ?? 'me', active, { cursor, q }),
    [userId, active],
  );

  const tabs: ReadonlyArray<{ key: FollowTab; label: string }> = [
    { key: 'followers', label: t('social.follows.followers') },
    { key: 'following', label: t('social.follows.following') },
  ];

  return (
    <UserListSheet
      visible={tab != null && userId != null}
      onClose={onClose}
      title={active === 'followers' ? t('social.follows.followers') : t('social.follows.following')}
      header={<UnderlineTabs tabs={tabs} active={active} onChange={setActive} />}
      load={load}
      reloadKey={active}
      searchable
      emptyText={active === 'followers' ? t('social.follows.noFollowers') : t('social.follows.noFollowing')}
      unavailableText={t('social.follows.unavailable')}
    />
  );
}
