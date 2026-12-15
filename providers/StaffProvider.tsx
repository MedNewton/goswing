// providers/StaffProvider.tsx — team access ("staff mode").
//
// Holds the user's partner memberships (route 232), pending team invitations
// (247) and the partner they are acting for. The choice is kept on the device,
// so the app reopens in the same profile. Switching is done from the profile
// switcher (long-press the Profile tab, or the account menu).
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';

import {
  accessError,
  answerInvitation,
  fetchInvitations,
  fetchMemberships,
  type Invitation,
  type Membership,
  type Permission,
} from '@/lib/api/staff';

const ACTING_KEY = '@gs:actingPartner';

type StaffState = Readonly<{
  memberships: readonly Membership[];
  invitations: readonly Invitation[];
  loaded: boolean;
  /** The partner the user acts for, or null for the personal profile. */
  acting: Membership | null;
  switchTo: (organizerId: string | null) => void;
  refresh: () => Promise<void>;
  answer: (token: string, accept: boolean) => Promise<void>;
  /** Reacts to `not_a_member` / `forbidden_permission`. Returns true when handled. */
  handleError: (e: unknown) => boolean;
  can: (p: Permission) => boolean;
  switcherOpen: boolean;
  openSwitcher: () => void;
  closeSwitcher: () => void;
  toast: string | null;
  showToast: (msg: string) => void;
}>;

const Ctx = createContext<StaffState | null>(null);

export function StaffProvider({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  const { t } = useTranslation();
  const [memberships, setMemberships] = useState<readonly Membership[]>([]);
  const [invitations, setInvitations] = useState<readonly Invitation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const refresh = useCallback(async () => {
    const [m, i] = await Promise.allSettled([fetchMemberships(), fetchInvitations()]);
    if (m.status === 'fulfilled') setMemberships(m.value);
    if (i.status === 'fulfilled') setInvitations(i.value);
    setLoaded(true);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(ACTING_KEY);
        if (alive && saved) setActingId(saved);
      } catch {
        // No storage: start on the personal profile.
      }
      await refresh();
    })();
    return () => {
      alive = false;
    };
  }, [refresh]);

  // A saved partner the user no longer belongs to (removed while away).
  useEffect(() => {
    if (!loaded || !actingId) return;
    if (!memberships.some((m) => m.organizerId === actingId)) {
      setActingId(null);
      void AsyncStorage.removeItem(ACTING_KEY).catch(() => undefined);
    }
  }, [loaded, actingId, memberships]);

  const acting = useMemo(() => memberships.find((m) => m.organizerId === actingId) ?? null, [memberships, actingId]);
  const actingRef = useRef<Membership | null>(acting);
  actingRef.current = acting;

  const switchTo = useCallback(
    (organizerId: string | null) => {
      setActingId(organizerId);
      setSwitcherOpen(false);
      void (organizerId ? AsyncStorage.setItem(ACTING_KEY, organizerId) : AsyncStorage.removeItem(ACTING_KEY)).catch(() => undefined);
      const m = memberships.find((x) => x.organizerId === organizerId);
      showToast(m ? t('staff.toast.acting', { name: m.name }) : t('staff.toast.personal'));
    },
    [memberships, showToast, t],
  );

  const answer = useCallback(
    async (token: string, accept: boolean) => {
      const inv = invitations.find((i) => i.token === token);
      const orgId = await answerInvitation(token, accept);
      setInvitations((list) => list.filter((i) => i.token !== token));
      await refresh();
      if (accept && inv) showToast(t('staff.toast.joined', { name: inv.partner.name }));
      if (accept && orgId) {
        setActingId(orgId);
        void AsyncStorage.setItem(ACTING_KEY, orgId).catch(() => undefined);
        setSwitcherOpen(false);
      }
    },
    [invitations, refresh, showToast, t],
  );

  const handleError = useCallback(
    (e: unknown): boolean => {
      const a = accessError(e);
      if (!a) return false;
      const name = actingRef.current?.name ?? '';
      if (a.kind === 'removed') {
        setActingId(null);
        void AsyncStorage.removeItem(ACTING_KEY).catch(() => undefined);
        showToast(t('staff.toast.removed', { name }));
        void refresh();
        return true;
      }
      if (a.kind === 'permission') {
        showToast(a.permission && a.permission !== 'eventAccess' ? t('staff.toast.permissionRemoved', { permission: t(`staff.perm.${a.permission}`) }) : t('staff.toast.eventRemoved'));
        void refresh();
        return true;
      }
      if (a.kind === 'notVerified') {
        showToast(t('staff.toast.notVerified'));
        return true;
      }
      return false;
    },
    [refresh, showToast, t],
  );

  const can = useCallback((p: Permission) => !!acting && acting.permissions.includes(p), [acting]);

  const value = useMemo<StaffState>(
    () => ({
      memberships,
      invitations,
      loaded,
      acting,
      switchTo,
      refresh,
      answer,
      handleError,
      can,
      switcherOpen,
      openSwitcher: () => {
        setSwitcherOpen(true);
        void refresh();
      },
      closeSwitcher: () => setSwitcherOpen(false),
      toast,
      showToast,
    }),
    [memberships, invitations, loaded, acting, switchTo, refresh, answer, handleError, can, switcherOpen, toast, showToast],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStaff(): StaffState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStaff must be used inside StaffProvider');
  return v;
}

/** Same as useStaff, but null outside the provider (shared components). */
export function useStaffOptional(): StaffState | null {
  return useContext(Ctx);
}
