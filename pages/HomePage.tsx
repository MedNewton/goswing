// pages/HomePage.tsx — app shell of the redesign.
//
// Tabs: Map · Discover · Bookings · Social (disabled) · Profile.
// Each tab root lives in screens/<area>/. Screens pushed on top of the tabs are
// described in navigation/routes.ts and rendered below; every tab stays mounted
// so switching back keeps its state (scroll position, filters, search).
import '../style/globals.css';
import React, { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Alert, Keyboard, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import BottomTabBar from '@/components/navigation/BottomTabBar';
import { AppNavProvider, useAppNav } from '@/navigation/AppNav';
import type { EventTab, Route, TabKey } from '@/navigation/routes';
import { EventsProvider, useEvents } from '@/providers/EventsProvider';
import { SocialProvider } from '@/providers/SocialProvider';
import { StaffProvider, useStaff } from '@/providers/StaffProvider';
import { useAuth } from '@/providers/AuthProvider';
import { useProfile } from '@/hooks/profile/useProfile';
import { getEventDetailsById } from '@/lib/supabase/events';

import MapTab from '@/screens/map/MapTab';
import DiscoverTab from '@/screens/discover/DiscoverTab';
import BookingsTab from '@/screens/bookings/BookingsTab';
import ProfileTab from '@/screens/profile/ProfileTab';
import SocialProfileTab from '@/screens/profile/SocialProfileTab';
import { useBookingsBadge } from '@/screens/bookings/useBookingsBadge';
import PlacePage from '@/screens/discover/PlacePage';
import ArtistPage from '@/screens/discover/ArtistPage';
import SavedScreen from '@/screens/profile/SavedScreen';
import ProfileScreen from '@/screens/profile/ProfileScreen';

import EventDetailsPage from '@/pages/EventDetailsPage';
import OrganizerProfilePage from '@/pages/OrganizerProfilePage';
import CheckoutPage from '@/pages/CheckoutPage';
import ReservationDetailsRoutePage from '@/pages/ReservationDetailsRoutePage';
import NotificationsPage from '@/pages/NotificationsPage';
import StaffWorkspace from '@/screens/staff/StaffWorkspace';
import ProfileSwitcher from '@/screens/staff/ProfileSwitcher';
import { Toast } from '@/screens/staff/ui';

const TAB_ROOTS: ReadonlyArray<Readonly<{ key: TabKey; Root: () => ReactElement }>> = [
  { key: 'map', Root: MapTab },
  { key: 'discover', Root: DiscoverTab },
  { key: 'bookings', Root: BookingsTab },
  { key: 'profile', Root: SocialProfileTab },
];

export default function HomePage(): ReactElement {
  const { t } = useTranslation();
  const { user: clerkUser } = useAuth();
  const { profile } = useProfile();
  const userId = String(clerkUser?.id ?? '');

  if (!userId) {
    return <Text>{t('home.missingAuthSession')}</Text>;
  }

  return (
    <EventsProvider userId={userId} fallbackCity={profile?.city ?? null}>
      <SocialProvider userId={userId}>
        <StaffProvider>
          <NavRoot userId={userId} />
        </StaffProvider>
      </SocialProvider>
    </EventsProvider>
  );
}

function NavRoot({ userId }: Readonly<{ userId: string }>): ReactElement {
  const { t } = useTranslation();
  const { events } = useEvents();

  const resolveEvent = useCallback(
    async (eventId: string, initialTab?: EventTab): Promise<Route | null> => {
      const local = events.find((e) => String(e.id) === String(eventId));
      if (local) return { name: 'eventDetails', event: local, initialTab };
      try {
        const event = await getEventDetailsById(String(eventId));
        return { name: 'eventDetails', event, initialTab };
      } catch {
        Alert.alert(t('home.eventAlertTitle'), t('home.eventNotLoaded'));
        return null;
      }
    },
    [events, t],
  );

  return (
    <AppNavProvider resolveEvent={resolveEvent}>
      <Shell userId={userId} />
    </AppNavProvider>
  );
}

function Shell({ userId }: Readonly<{ userId: string }>): ReactElement {
  const nav = useAppNav();
  const { isSaved, toggleSaved } = useEvents();
  const bookingsBadge = useBookingsBadge();
  const staff = useStaff();
  const { t } = useTranslation();
  const [visited, setVisited] = useState<ReadonlySet<TabKey>>(() => new Set<TabKey>([nav.tab]));

  if (!visited.has(nav.tab)) setVisited(new Set([...visited, nav.tab]));

  const onToggleFavorite = async (eventId: string, next: boolean): Promise<void> => {
    try {
      await toggleSaved(eventId, next);
    } catch (e: unknown) {
      Alert.alert(t('home.savedAlertTitle'), e instanceof Error ? e.message : t('common.somethingWentWrong'));
    }
  };

  const top = nav.top;

  // Hidden screens stay mounted, so a focused field there would keep the
  // keyboard up over the next screen: close it on every navigation.
  useEffect(() => {
    Keyboard.dismiss();
  }, [top, nav.tab]);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-surface">
      {/*
        Tab roots stay mounted (once visited) so their state survives tab
        switches, and pushed screens are laid over them. Hidden screens are
        stacked out of sight rather than set to display: none, which detaches
        their native views: the Google map came back frozen and reset.
      */}
      {/* Not flattened: the zIndex of the screens inside must stay inside, under the tab bar. */}
      <View className="flex-1" collapsable={false}>
        {TAB_ROOTS.map(({ key, Root }) => {
          if (!visited.has(key)) return null;
          const shown = !top && nav.tab === key;
          return (
            <View
              key={key}
              style={[StyleSheet.absoluteFill, shown ? styles.shown : styles.hidden]}
              pointerEvents={shown ? 'auto' : 'none'}
              accessibilityElementsHidden={!shown}
              importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
            >
              <Root />
            </View>
          );
        })}

        {top ? (
          <View style={[StyleSheet.absoluteFill, styles.shown]} className="bg-surface">
            <PushedScreen route={top} depth={nav.stack.length} userId={userId} isSaved={isSaved} onToggleFavorite={onToggleFavorite} />
          </View>
        ) : null}
      </View>

      {top ? null : (
        <BottomTabBar
          activeKey={nav.tab}
          onChange={(k) => nav.switchTab(k)}
          badges={{ bookings: bookingsBadge, profile: staff.invitations.length || undefined }}
          onLongPressProfile={staff.openSwitcher}
        />
      )}

      {/* Team access: while acting for a partner, its workspace covers the personal app (kept mounted below). */}
      {staff.acting ? (
        <View style={[StyleSheet.absoluteFill, styles.staff]} className="bg-surface">
          <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-surface">
            <StaffWorkspace key={staff.acting.organizerId} membership={staff.acting} />
          </SafeAreaView>
        </View>
      ) : null}
      <ProfileSwitcher />
      <Toast message={staff.toast} />
    </SafeAreaView>
  );
}

function PushedScreen({
  route,
  depth,
  userId,
  isSaved,
  onToggleFavorite,
}: Readonly<{
  route: Route;
  depth: number;
  userId: string;
  isSaved: (id: string) => boolean;
  onToggleFavorite: (eventId: string, next: boolean) => Promise<void>;
}>): ReactElement | null {
  const nav = useAppNav();
  const key = `${route.name}-${depth}`;

  switch (route.name) {
    case 'eventDetails':
      return (
        <EventDetailsPage
          key={`${key}-${String(route.event.id)}`}
          event={route.event}
          initialTab={route.initialTab}
          onBack={nav.back}
          isFavorite={isSaved(String(route.event.id))}
          onToggleFavorite={onToggleFavorite}
          onOpenOrganizer={(p) => nav.push({ name: 'organizerProfile', organizerId: p.organizerId, organizerName: p.organizerName })}
          onPressEvent={(eventId) => nav.openEvent(eventId)}
          onBook={(payload) =>
            nav.push({
              name: 'checkout',
              event: route.event,
              eventId: payload.eventId,
              ticketTypes: payload.ticketTypes,
              quantities: payload.quantities,
              eventSnapshot: payload.eventSnapshot,
            })
          }
        />
      );
    case 'organizerProfile':
      return (
        <OrganizerProfilePage
          key={`${key}-${route.organizerId}`}
          organizerId={route.organizerId}
          organizerName={route.organizerName}
          onBack={nav.back}
          onOpenEvent={(eventId) => nav.openEvent(eventId)}
          onOpenOrganizer={(p) => nav.push({ name: 'organizerProfile', organizerId: p.organizerId, organizerName: p.organizerName })}
        />
      );
    case 'place':
      return <PlacePage key={`${key}-${route.place.id}`} place={route.place} onBack={nav.back} />;
    case 'artist':
      return <ArtistPage key={`${key}-${route.artistId}`} artistId={route.artistId} artistName={route.artistName} onBack={nav.back} />;
    case 'checkout':
      return (
        <CheckoutPage
          key={key}
          event={route.event}
          userId={userId}
          ticketTypes={route.ticketTypes}
          quantities={route.quantities}
          onBack={nav.back}
          onSeeReservations={() => nav.switchTab('bookings')}
        />
      );
    case 'reservationDetails':
      return <ReservationDetailsRoutePage key={`${key}-${route.reservationId}`} reservationId={route.reservationId} onBack={nav.back} />;
    case 'saved':
      return <SavedScreen key={key} onBack={nav.back} />;
    case 'accountMenu':
      return <ProfileTab key={key} onBack={nav.back} />;
    case 'notifications':
      return <NotificationsPage key={key} onBack={nav.back} />;
    case 'profileScreen':
      return <ProfileScreen key={`${key}-${route.screen}`} screen={route.screen} onBack={nav.back} />;
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  shown: { zIndex: 1, opacity: 1 },
  // Kept laid out at full size (see the note in the shell), just invisible.
  hidden: { zIndex: 0, opacity: 0 },
  staff: { zIndex: 20 },
});
