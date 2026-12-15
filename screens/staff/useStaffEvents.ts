// screens/staff/useStaffEvents.ts — the acting partner's events, polled every 30 s.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { fetchStaffEvents, type Membership, type StaffEvent, type StaffWindow } from '@/lib/api/staff';
import { useStaff } from '@/providers/StaffProvider';

export type StaffEventsState = Readonly<{
  events: readonly StaffEvent[];
  loading: boolean;
  failed: boolean;
  /** "fallback" = route 380 is not deployed yet; some counts are missing. */
  source: 'staff' | 'fallback' | null;
  reload: () => Promise<void>;
}>;

export function useStaffEvents(membership: Membership, window: StaffWindow = 'tonight', pollMs = 30_000): StaffEventsState {
  const { handleError } = useStaff();
  const [events, setEvents] = useState<readonly StaffEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [source, setSource] = useState<'staff' | 'fallback' | null>(null);
  const org = membership.organizerId;
  const mRef = useRef(membership);
  mRef.current = membership;

  const reload = useCallback(async () => {
    try {
      const res = await fetchStaffEvents(org, window, mRef.current);
      setEvents(res.events);
      setSource(res.source);
      setFailed(false);
    } catch (e) {
      if (!handleError(e)) setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [org, window, handleError]);

  useEffect(() => {
    setLoading(true);
    setEvents([]);
    void reload();
    const id = setInterval(() => {
      if (AppState.currentState === 'active') void reload();
    }, pollMs);
    return () => clearInterval(id);
  }, [reload, pollMs]);

  return { events, loading, failed, source, reload };
}
