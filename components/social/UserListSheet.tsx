// components/social/UserListSheet.tsx — a paged list of people in a sheet.
//
// Used for followers / following (routes 191 / 192, with search) and story
// viewers (route 201). Loads the first page when shown, then the next one
// (`nextCursor`) near the end of the list. A route that is not deployed yet
// shows "not available yet" instead of an error.
import React, { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react-native';

import { EmptyState, GsButton, GsSheet } from '@/components/gs';
import TextInput from '@/components/ui/AppTextInput';
import { gs } from '@/theme/colors';
import { initials, socialErrorKind, socialErrorMessage, userLabel } from '@/lib/social/format';
import type { SocialUser, SocialUserPage } from '@/lib/social/types';

export type UserPageLoader = (cursor: string | null, q: string) => Promise<SocialUserPage>;

type ListState = Readonly<{
  items: ReadonlyArray<SocialUser>;
  cursor: string | null;
  loading: boolean;
  /** First page loaded (or failed). */
  loaded: boolean;
  error: string | null;
  unavailable: boolean;
}>;

const INITIAL: ListState = { items: [], cursor: null, loading: false, loaded: false, error: null, unavailable: false };

function UserRow({ user, meta, story }: Readonly<{ user: SocialUser; meta: string | null; story: boolean }>): ReactElement {
  const name = userLabel(user);
  return (
    <View className="flex-row items-center px-5 py-2.5" accessible accessibilityLabel={[name, user.username && user.displayName ? `@${user.username}` : null, meta].filter(Boolean).join(', ')}>
      <View style={{ height: 52, width: 52, borderRadius: 26, borderWidth: 2, borderColor: story ? gs.pink : 'transparent', padding: 2 }}>
        <View style={{ flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: gs.violetSoft, alignItems: 'center', justifyContent: 'center' }}>
          {user.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={{ height: '100%', width: '100%' }} accessibilityIgnoresInvertColors />
          ) : (
            <Text style={{ fontWeight: '800', color: gs.violetDark }}>{initials(user.displayName || user.username)}</Text>
          )}
        </View>
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-[15px] font-extrabold text-ink" numberOfLines={1}>
          {name}
        </Text>
        {user.username && user.displayName ? (
          <Text className="text-[13px] text-subtle" numberOfLines={1}>
            @{user.username}
          </Text>
        ) : null}
      </View>
      {meta ? <Text className="ml-3 text-[13px] font-semibold text-muted">{meta}</Text> : null}
    </View>
  );
}

export default function UserListSheet({
  visible,
  onClose,
  title,
  header,
  load,
  reloadKey,
  searchable = false,
  emptyText,
  unavailableText,
  meta,
}: Readonly<{
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Above the search field (e.g. Followers / Following tabs). */
  header?: ReactNode;
  load: UserPageLoader;
  /** Changing it reloads the list (e.g. the active tab). */
  reloadKey?: string;
  searchable?: boolean;
  emptyText: string;
  unavailableText: string;
  /** Right-hand label of a row (e.g. "2h" for a story view). */
  meta?: (u: SocialUser) => string | null;
}>): ReactElement {
  const { t } = useTranslation();
  const { height: winH } = useWindowDimensions();
  const [query, setQuery] = useState<string>('');
  const [q, setQ] = useState<string>('');
  const [state, setState] = useState<ListState>(INITIAL);
  // Ignores answers of an older request (tab, search or sheet changed since).
  const token = useRef<number>(0);
  const loadRef = useRef<UserPageLoader>(load);
  loadRef.current = load;

  // Debounce the search field.
  useEffect(() => {
    const id = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setQ('');
    }
  }, [visible]);

  const fetchPage = useCallback(
    async (cursor: string | null) => {
      const my = ++token.current;
      setState((s) => (cursor ? { ...s, loading: true, error: null } : { ...INITIAL, loading: true }));
      try {
        const page = await loadRef.current(cursor, q);
        if (my !== token.current) return;
        setState((s) => ({
          ...s,
          items: cursor ? [...s.items, ...page.items.filter((u) => !s.items.some((x) => x.id === u.id))] : page.items,
          cursor: page.nextCursor,
          loading: false,
          loaded: true,
        }));
      } catch (e: unknown) {
        if (my !== token.current) return;
        const unavailable = socialErrorKind(e) === 'unavailable';
        setState((s) => ({ ...s, loading: false, loaded: true, unavailable, error: unavailable ? null : socialErrorMessage(e, t) }));
      }
    },
    [q, t],
  );

  useEffect(() => {
    if (!visible) {
      token.current++;
      setState(INITIAL);
      return;
    }
    void fetchPage(null);
  }, [visible, reloadKey, fetchPage]);

  const onEnd = (): void => {
    if (state.cursor && !state.loading && !state.error) void fetchPage(state.cursor);
  };

  let body: ReactElement;
  if (state.unavailable) {
    body = <EmptyState title={t('social.list.unavailableTitle')} message={unavailableText} />;
  } else if (state.error && state.items.length === 0) {
    body = (
      <View className="items-center px-8 pt-8">
        <Text className="text-center text-[15px] leading-[21px] text-subtle">{state.error}</Text>
        <View className="mt-4">
          <GsButton label={t('gs.retry')} variant="secondary" onPress={() => void fetchPage(null)} />
        </View>
      </View>
    );
  } else if (!state.loaded) {
    body = <ActivityIndicator color={gs.violet} style={{ marginTop: 32 }} />;
  } else {
    body = (
      <FlatList
        data={state.items as SocialUser[]}
        keyExtractor={(u) => u.id}
        renderItem={({ item }) => <UserRow user={item} meta={meta ? meta(item) : null} story={item.hasActiveStory} />}
        onEndReached={onEnd}
        onEndReachedThreshold={0.4}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text className="px-8 pt-8 text-center text-[15px] leading-[21px] text-subtle">{q ? t('social.list.noResults', { q }) : emptyText}</Text>
        }
        ListFooterComponent={
          state.loading ? (
            <ActivityIndicator color={gs.violet} style={{ marginVertical: 16 }} />
          ) : state.error ? (
            <Pressable onPress={() => void fetchPage(state.cursor)} accessibilityRole="button" className="items-center py-4">
              <Text className="text-[14px] font-bold" style={{ color: gs.violet }}>
                {t('gs.retry')}
              </Text>
            </Pressable>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    );
  }

  return (
    <GsSheet visible={visible} onClose={onClose} title={title} scroll={false}>
      <View style={{ height: Math.round(winH * 0.72) }}>
        {header}
        {searchable && !state.unavailable ? (
          <View className="mx-5 mb-2 mt-3 h-11 flex-row items-center rounded-[14px] px-3" style={{ backgroundColor: gs.surface2 }}>
            <Search size={18} color={gs.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('social.list.search')}
              placeholderTextColor={gs.faint}
              accessibilityLabel={t('social.list.search')}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              className="ml-2 flex-1 text-[16px] text-ink"
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('social.list.clearSearch')} hitSlop={10}>
                <X size={18} color={gs.muted} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={{ flex: 1 }}>{body}</View>
      </View>
    </GsSheet>
  );
}
