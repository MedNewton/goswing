// screens/profile/SocialProfileTab.tsx — Profile tab root: the social profile.
//
// Cover band with @username, + (Create: post or story) and ≡ (account menu,
// the former Profile screen). Avatar with a ring when a story is live, name,
// posts · followers · following (tappable with the social API: lists, routes
// 191 / 192), bio, city, Edit / Share profile, story highlights (touch and
// hold: edit, route 206, or delete), and the All / Photos / Videos grid.
// Data: SocialProvider (Odoo § Q when live, otherwise kept on this phone).
import React, { useMemo, useState, type ReactElement } from 'react';
import { ActionSheetIOS, Alert, Image, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Camera, Info, MapPin, Menu, Plus } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import { Cover, EmptyState, GsButton, RoundButton } from '@/components/gs';
import { useTabBarSpace } from '@/components/navigation/BottomTabBar';
import { useAppNav } from '@/navigation/AppNav';
import { useProfile } from '@/hooks/profile/useProfile';
import { useSocial } from '@/providers/SocialProvider';
import { compactCount } from '@/lib/format';
import { initials, socialErrorMessage } from '@/lib/social/format';
import { matchesFilter, type PostFilter, type SocialHighlight, type SocialPost, type SocialStory } from '@/lib/social/types';
import { UnderlineTabs } from '@/screens/discover/components/DetailParts';
import { shareText } from '@/screens/discover/lib/places';
import PostGrid from '@/components/social/PostGrid';
import PostView from '@/components/social/PostView';
import CreateSheet from '@/components/social/CreateSheet';
import StoryViewer from '@/components/social/StoryViewer';
import NewHighlightSheet from '@/components/social/NewHighlightSheet';
import StoryComposer from '@/components/social/StoryComposer';
import PostComposer from '@/components/social/PostComposer';
import FollowListSheet, { type FollowTab } from '@/components/social/FollowListSheet';

const AVATAR = 100;
/** Let an action sheet / alert finish closing before a sheet modal opens. */
const AFTER_MENU_MS = 300;

/** "12 followers" in the stats line; a button when `onPress` is set. */
function Stat({ value, label, onPress, a11y }: Readonly<{ value: string; label: string; onPress?: () => void; a11y?: string }>): ReactElement {
  const text = (
    <Text className="text-[14px] text-subtle">
      <Text className="font-extrabold text-ink">{value}</Text> {label}
    </Text>
  );
  if (!onPress) return text;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }} className="active:opacity-60">
      {text}
    </Pressable>
  );
}

type HighlightEdit = Readonly<{
  highlight: SocialHighlight;
  initial: Readonly<{ title: string; storyIds: ReadonlyArray<string> }>;
  /** The archive plus the highlight's own stories. */
  pool: ReadonlyArray<SocialStory>;
}>;

export default function SocialProfileTab(): ReactElement {
  const { t } = useTranslation();
  const nav = useAppNav();
  const tabSpace = useTabBarSpace();
  const { profile, extras, refetch } = useProfile();
  const social = useSocial();

  const [filter, setFilter] = useState<PostFilter>('all');
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [composer, setComposer] = useState<'post' | 'story' | null>(null);
  const [viewer, setViewer] = useState<Readonly<{ stories: ReadonlyArray<SocialStory>; title: string | null; own: boolean }> | null>(null);
  const [openPost, setOpenPost] = useState<SocialPost | null>(null);
  const [newHighlight, setNewHighlight] = useState<boolean>(false);
  const [highlightEdit, setHighlightEdit] = useState<HighlightEdit | null>(null);
  const [follows, setFollows] = useState<FollowTab | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const name = profile?.name?.trim() ?? '';
  const username = extras.username?.trim() || null;
  const author = useMemo(() => ({ name: name || username || '', avatarUrl: profile?.avatarUri ?? null }), [name, username, profile?.avatarUri]);
  const hasStory = social.activeStories.length > 0;
  const posts = useMemo(() => social.posts.filter((p) => matchesFilter(p, filter)), [social.posts, filter]);
  // The open post follows edits (caption) made while it is shown.
  const shownPost = openPost ? (social.posts.find((p) => p.id === openPost.id) ?? openPost) : null;
  // Follower lists and story viewers need the social API.
  const api = social.mode === 'api' && social.meId != null;

  const onRefresh = async (): Promise<void> => {
    setRefreshing(true);
    await Promise.all([social.reload(), refetch()]);
    setRefreshing(false);
  };

  const openCreate = (kind: 'post' | 'story'): void => {
    setCreateOpen(false);
    // Let the sheet slide away before the full-screen flow opens.
    setTimeout(() => setComposer(kind), 260);
  };

  const openHighlight = async (h: SocialHighlight): Promise<void> => {
    try {
      const stories = await social.highlightStories(h);
      if (stories.length > 0) setViewer({ stories, title: h.title, own: false });
    } catch (e: unknown) {
      Alert.alert(t('common.error'), e instanceof Error ? e.message : String(e));
    }
  };

  const editHighlight = async (h: SocialHighlight): Promise<void> => {
    try {
      const current = await social.highlightStories(h);
      const byId = new Map(social.archive.map((s) => [s.id, s] as const));
      for (const s of current) if (!byId.has(s.id)) byId.set(s.id, s);
      const pool = [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setHighlightEdit({ highlight: h, initial: { title: h.title, storyIds: current.map((s) => s.id) }, pool });
    } catch (e: unknown) {
      Alert.alert(t('common.error'), socialErrorMessage(e, t));
    }
  };

  const saveHighlight = async (edit: HighlightEdit, title: string, storyIds: ReadonlyArray<string>): Promise<void> => {
    const before = edit.initial.storyIds;
    await social.updateHighlight(edit.highlight.id, {
      title: title !== edit.initial.title ? title : undefined,
      addStoryIds: storyIds.filter((id) => !before.includes(id)),
      removeStoryIds: before.filter((id) => !storyIds.includes(id)),
    });
  };

  const highlightOptions = (h: SocialHighlight): void => {
    const del = (): void => {
      social.deleteHighlight(h.id).catch((e: unknown) => Alert.alert(t('common.error'), socialErrorMessage(e, t)));
    };
    const edit = (): void => {
      setTimeout(() => void editHighlight(h), AFTER_MENU_MS);
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: h.title, options: [t('social.highlight.edit'), t('social.highlight.delete'), t('common.cancel')], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
        (i) => (i === 0 ? edit() : i === 1 ? del() : undefined),
      );
    } else {
      Alert.alert(h.title, undefined, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('social.highlight.edit'), onPress: edit },
        { text: t('social.highlight.delete'), style: 'destructive', onPress: del },
      ]);
    }
  };

  const tabs: ReadonlyArray<{ key: PostFilter; label: string }> = [
    { key: 'all', label: t('social.profile.tabAll') },
    { key: 'photo', label: t('social.profile.tabPhotos') },
    { key: 'video', label: t('social.profile.tabVideos') },
  ];

  const emptyTitle = filter === 'photo' ? t('social.profile.noPhotos') : filter === 'video' ? t('social.profile.noVideos') : t('social.profile.noPostsTitle');

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabSpace + 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={gs.violet} />}
      >
        {/* Cover band */}
        <Cover toneKey={`profile-${username ?? name}`} style={{ height: 128 }}>
          <View className="flex-row items-center justify-between px-4 pt-3">
            <Text className="flex-1 pr-3 text-[17px] font-extrabold text-white" numberOfLines={1} accessibilityRole="header" style={{ textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 }}>
              {username ? `@${username}` : name || t('profile.home.title')}
            </Text>
            <View className="flex-row" style={{ gap: 10 }}>
              <RoundButton icon={<Plus size={22} color={gs.ink} />} size={44} onPress={() => setCreateOpen(true)} accessibilityLabel={t('social.create.title')} />
              <RoundButton icon={<Menu size={22} color={gs.ink} />} size={44} onPress={() => nav.push({ name: 'accountMenu' })} accessibilityLabel={t('social.profile.menu')} />
            </View>
          </View>
        </Cover>

        <View className="px-5">
          {/* Avatar (ring = live story) */}
          <Pressable
            onPress={() => (hasStory ? setViewer({ stories: social.activeStories, title: null, own: true }) : openCreate('story'))}
            accessibilityRole="button"
            accessibilityLabel={hasStory ? t('social.profile.viewStory') : t('social.profile.addStory')}
            style={{ marginTop: -(AVATAR / 2), alignSelf: 'flex-start' }}
          >
            <View
              style={{
                height: AVATAR + 10,
                width: AVATAR + 10,
                borderRadius: (AVATAR + 10) / 2,
                borderWidth: 3,
                borderColor: hasStory ? gs.pink : gs.white,
                backgroundColor: gs.white,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ height: AVATAR, width: AVATAR, borderRadius: AVATAR / 2, overflow: 'hidden', backgroundColor: '#C9B8FF', alignItems: 'center', justifyContent: 'center' }}>
                {profile?.avatarUri ? (
                  <Image source={{ uri: profile.avatarUri }} style={{ height: AVATAR, width: AVATAR }} accessibilityIgnoresInvertColors />
                ) : (
                  <Text style={{ fontSize: 34, fontWeight: '800', color: '#2A1C4A' }}>{initials(name || username)}</Text>
                )}
              </View>
            </View>
            {!hasStory ? (
              <View
                style={{
                  position: 'absolute',
                  right: 2,
                  bottom: 4,
                  height: 30,
                  width: 30,
                  borderRadius: 15,
                  backgroundColor: gs.violet,
                  borderWidth: 3,
                  borderColor: gs.white,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={16} color="#fff" strokeWidth={3} />
              </View>
            ) : null}
          </Pressable>

          {name ? (
            <Text className="mt-3 text-[28px] font-extrabold leading-[33px] text-ink">{name}</Text>
          ) : (
            <Pressable onPress={() => nav.push({ name: 'profileScreen', screen: 'editProfile' })} accessibilityRole="button" className="mt-3 self-start">
              <Text className="text-[26px] font-extrabold" style={{ color: gs.violet }}>
                {t('profile.home.addYourName')}
              </Text>
            </Pressable>
          )}

          <View className="mt-2 flex-row flex-wrap items-center">
            <Stat value={compactCount(social.counts.posts)} label={t('social.profile.posts', { count: social.counts.posts })} />
            <Text className="text-[14px] text-subtle"> · </Text>
            <Stat
              value={compactCount(social.counts.followers)}
              label={t('social.profile.followers', { count: social.counts.followers })}
              onPress={api ? () => setFollows('followers') : undefined}
              a11y={t('social.follows.seeFollowers', { count: social.counts.followers })}
            />
            <Text className="text-[14px] text-subtle"> · </Text>
            <Stat
              value={compactCount(social.counts.following)}
              label={t('social.profile.following')}
              onPress={api ? () => setFollows('following') : undefined}
              a11y={t('social.follows.seeFollowing', { count: social.counts.following })}
            />
          </View>

          {extras.bio ? <Text className="mt-3 text-[15px] leading-[22px] text-ink">{extras.bio}</Text> : null}
          {profile?.city ? (
            <View className="mt-2 flex-row items-center">
              <MapPin size={14} color={gs.muted} />
              <Text className="ml-1 text-[14px] text-subtle">{profile.city}</Text>
            </View>
          ) : null}

          <View className="mt-4 flex-row" style={{ gap: 10 }}>
            <View className="flex-1">
              <GsButton label={t('social.profile.edit')} fullWidth onPress={() => nav.push({ name: 'profileScreen', screen: 'editProfile' })} />
            </View>
            <View className="flex-1">
              <GsButton
                label={t('social.profile.share')}
                variant="secondary"
                fullWidth
                onPress={() =>
                  void shareText(
                    t('social.profile.shareTitle', { name: name || username || '' }),
                    [username ? `@${username}` : null, extras.bio ?? null, t('social.profile.shareFooter')],
                  )
                }
              />
            </View>
          </View>
        </View>

        {/* Highlights */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, gap: 16 }}>
          {social.highlights.map((h) => (
            <Pressable
              key={h.id}
              onPress={() => void openHighlight(h)}
              onLongPress={() => highlightOptions(h)}
              accessibilityRole="button"
              accessibilityLabel={t('social.highlight.open', { title: h.title })}
              accessibilityHint={t('social.highlight.hint')}
              className="items-center"
              style={{ width: 76 }}
            >
              <View style={{ height: 72, width: 72, borderRadius: 36, borderWidth: 2, borderColor: gs.lineStrong, padding: 3 }}>
                <Cover uri={h.coverUrl} toneKey={h.id} radius={33} style={{ height: 62, width: 62 }} />
              </View>
              <Text className="mt-1.5 text-[13px] font-semibold text-ink" numberOfLines={1}>
                {h.title}
              </Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setNewHighlight(true)} accessibilityRole="button" accessibilityLabel={t('social.highlight.newTitle')} className="items-center" style={{ width: 76 }}>
            <View style={{ height: 72, width: 72, borderRadius: 36, borderWidth: 2, borderStyle: 'dashed', borderColor: gs.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: gs.surface2 }}>
              <Plus size={26} color={gs.subtle} />
            </View>
            <Text className="mt-1.5 text-[13px] font-semibold text-ink">{t('social.highlight.new')}</Text>
          </Pressable>
        </ScrollView>

        <UnderlineTabs tabs={tabs} active={filter} onChange={setFilter} />

        {posts.length > 0 ? (
          <View className="mt-0.5">
            <PostGrid posts={posts} onOpen={(p) => setOpenPost(p)} />
          </View>
        ) : social.mode === 'loading' ? null : (
          <EmptyState
            icon={<Camera size={26} color={gs.violet} />}
            title={emptyTitle}
            message={filter === 'all' ? t('social.profile.noPostsMessage') : undefined}
            actionLabel={filter === 'all' ? t('social.profile.createPost') : undefined}
            onAction={filter === 'all' ? () => setComposer('post') : undefined}
          />
        )}

        {social.mode === 'device' ? (
          <View className="mx-5 mt-5 flex-row items-start rounded-[16px] p-3" style={{ backgroundColor: gs.surface2 }}>
            <Info size={16} color={gs.muted} style={{ marginTop: 1 }} />
            <Text className="ml-2 flex-1 text-[13px] leading-[18px] text-subtle">{t('social.profile.deviceNotice')}</Text>
          </View>
        ) : null}
      </ScrollView>

      <CreateSheet visible={createOpen} onClose={() => setCreateOpen(false)} onPost={() => openCreate('post')} onStory={() => openCreate('story')} />

      <StoryComposer visible={composer === 'story'} onClose={() => setComposer(null)} />
      <PostComposer visible={composer === 'post'} onClose={() => setComposer(null)} />

      <StoryViewer
        visible={viewer != null}
        stories={viewer?.stories ?? []}
        title={viewer?.title ?? null}
        author={author}
        onClose={() => setViewer(null)}
        onDelete={viewer?.own ? (s) => social.deleteStory(s.id) : undefined}
        // Own stories and highlights: who saw each story (API only).
        showViewers={api}
      />

      <PostView
        post={shownPost}
        onClose={() => setOpenPost(null)}
        onDelete={(p) => social.deletePost(p.id)}
        onEditCaption={(p, caption) => social.editPostCaption(p.id, caption)}
      />

      <NewHighlightSheet visible={newHighlight} stories={social.archive} onClose={() => setNewHighlight(false)} onCreate={(title, ids) => social.createHighlight(title, ids)} />
      <NewHighlightSheet
        visible={highlightEdit != null}
        stories={highlightEdit?.pool ?? []}
        initial={highlightEdit?.initial ?? null}
        onClose={() => setHighlightEdit(null)}
        onCreate={(title, ids) => (highlightEdit ? saveHighlight(highlightEdit, title, ids) : Promise.resolve())}
      />

      <FollowListSheet userId={social.meId} tab={follows} onClose={() => setFollows(null)} />
    </View>
  );
}
