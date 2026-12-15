// screens/staff/EntryScreen.tsx — Entry permission: scan tickets, guest list, door stats.
//
// Routes (Phase 5 § K, same as the website's check-in screen): 182 check-in,
// 183 undo, 184 collect at the door, 185 / 321 guest list, 317 scan log,
// 318 door stats, 319 door payments.
import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useTranslation } from 'react-i18next';
import { Ban, CheckCircle2, Clock3, CreditCard, QrCode, ScanLine, Search, XCircle } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import GsButton from '@/components/gs/GsButton';
import { ApiError } from '@/lib/api/client';
import { useStaff } from '@/providers/StaffProvider';
import {
  checkIn,
  collectPayment,
  fetchDoorPayments,
  fetchDoorStats,
  fetchGuests,
  undoCheckIn,
  type CheckinResult,
  type DoorCounts,
  type DoorFilter,
  type DoorGuest,
  type DoorPayments,
  type DoorStats,
  type Membership,
  type StaffEvent,
  isNotDeployed,
} from '@/lib/api/staff';
import { Bar, Card, EventChips, Notice, Segmented, Stat, formatMoney, formatTime, guestInitials, DARK_BAR_SPACE } from './ui';
import type { StaffEventsState } from './useStaffEvents';

type Sub = 'scan' | 'guests' | 'stats';

export default function EntryScreen({
  membership,
  tonight,
  eventKey,
  onEventKey,
}: Readonly<{ membership: Membership; tonight: StaffEventsState; eventKey: string; onEventKey: (k: string) => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const [sub, setSub] = useState<Sub>('scan');
  const [guestQuery, setGuestQuery] = useState('');
  const events = useMemo(() => tonight.events.filter((e) => e.myPermissions.includes('entry')), [tonight.events]);
  const selected = events.find((e) => e.id === eventKey) ?? null;
  const key = selected ? selected.id : 'all';

  const totals = useMemo(() => {
    const list = selected ? [selected] : events;
    return list.reduce((a, e) => ({ sold: a.sold + (e.door?.ticketsSold ?? 0), in: a.in + (e.door?.checkedIn ?? 0) }), { sold: 0, in: 0 });
  }, [events, selected]);

  const chips = [
    { key: 'all', title: t('staff.entry.allTonight'), sub: t('staff.entry.guests', { count: events.reduce((a, e) => a + (e.door?.ticketsSold ?? 0), 0) }) },
    ...events.map((e) => ({ key: e.id, title: e.title, sub: `${formatTime(e.startsAt, i18n.language)} · ${t('staff.entry.guests', { count: e.door?.ticketsSold ?? 0 })}` })),
  ];

  if (tonight.loading) {
    return (
      <View className="items-center py-10">
        <ActivityIndicator color={gs.green} />
      </View>
    );
  }

  if (!events.length) {
    return (
      <View className="px-4" style={{ gap: 12 }}>
        <Card>
          <Text className="text-[16px] font-extrabold text-ink">{t('staff.home.noEvent')}</Text>
          <Text className="mt-1 text-[14px] text-muted">{tonight.failed ? t('staff.common.loadFailed') : t('staff.entry.noEventBody')}</Text>
        </Card>
      </View>
    );
  }

  return (
    <View className="flex-1" style={{ gap: 12 }}>
      <View className="px-4">
        <Segmented<Sub>
          value={sub}
          onChange={setSub}
          options={[
            { key: 'scan', label: t('staff.entry.scan') },
            { key: 'guests', label: t('staff.entry.guestsTab') },
            { key: 'stats', label: t('staff.entry.stats') },
          ]}
        />
      </View>
      <View>
        <EventChips items={chips} value={key} onChange={onEventKey} />
      </View>
      <View className="flex-1">
        {sub === 'scan' ? (
          <ScanTab
            membership={membership}
            events={events}
            selected={selected}
            totals={totals}
            onSwitchEvent={onEventKey}
            onSearchByName={() => setSub('guests')}
            onChanged={() => void tonight.reload()}
          />
        ) : null}
        {sub === 'guests' ? (
          <GuestsTab membership={membership} events={events} selected={selected} query={guestQuery} onQuery={setGuestQuery} onChanged={() => void tonight.reload()} />
        ) : null}
        {sub === 'stats' ? <StatsTab membership={membership} events={events} selected={selected} totals={totals} onPick={onEventKey} /> : null}
      </View>
    </View>
  );
}

function SummaryCard({ title, sub, totals }: Readonly<{ title: string; sub: string | null; totals: { sold: number; in: number } }>): ReactElement {
  const { t } = useTranslation();
  return (
    <Card>
      <View className="flex-row items-start" style={{ gap: 8 }}>
        <View className="flex-1">
          <Text className="text-[17px] font-extrabold text-ink" numberOfLines={2}>
            {title}
          </Text>
          {sub ? <Text className="text-[13px] text-muted">{sub}</Text> : null}
        </View>
        <Text className="text-[16px] font-extrabold" style={{ color: gs.green }}>
          {t('staff.entry.inOf', { in: totals.in, total: totals.sold })}
        </Text>
      </View>
      <View className="mt-3">
        <Bar value={totals.in} total={totals.sold} />
      </View>
    </Card>
  );
}

/* ───────── Scan ───────── */

type Recent = Readonly<{ id: string; at: string; title: string; sub: string; ok: boolean }>;
type Shown = Readonly<{ result: CheckinResult; input: { qrValue: string } | { ticketCode: string } }>;

function ScanTab({
  membership,
  events,
  selected,
  totals,
  onSwitchEvent,
  onSearchByName,
  onChanged,
}: Readonly<{
  membership: Membership;
  events: readonly StaffEvent[];
  selected: StaffEvent | null;
  totals: { sold: number; in: number };
  onSwitchEvent: (id: string) => void;
  onSearchByName: () => void;
  onChanged: () => void;
}>): ReactElement {
  const { t, i18n } = useTranslation();
  const { handleError } = useStaff();
  const [perm, requestPerm] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [recent, setRecent] = useState<Recent[]>([]);
  const lock = useRef(false);
  const org = membership.organizerId;

  /** One event selected: scan against it. "All tonight": let the server find the event, else try each one. */
  const run = useCallback(
    async (input: { qrValue: string } | { ticketCode: string }, eventId?: string): Promise<void> => {
      setBusy(true);
      setError(null);
      try {
        let res: CheckinResult;
        const target = eventId ?? selected?.id ?? (events.length === 1 ? events[0]?.id : null) ?? null;
        if (target) {
          res = await checkIn(org, target, input);
        } else {
          try {
            res = await checkIn(org, null, input);
          } catch (e) {
            if (!(e instanceof ApiError) || (e.status !== 400 && e.status !== 422)) throw e;
            // The server needs an event: try tonight's events one by one.
            res = { kind: 'notFound' };
            for (const ev of events) {
              const r = await checkIn(org, ev.id, input);
              if (r.kind !== 'wrongEvent' && r.kind !== 'notFound') {
                res = r;
                break;
              }
            }
          }
        }
        // Wrong event in "All tonight" mode: the ticket's event is one of tonight's, scan it there.
        if (!target && res.kind === 'wrongEvent') {
          const other = res.otherEventId;
          if (other && events.some((e) => e.id === other)) res = await checkIn(org, other, input);
        }
        setShown({ result: res, input });
        const ok = res.kind === 'checkedIn';
        const name = 'ticket' in res ? res.ticket.holderName : res.kind === 'already' ? res.name : null;
        const label = name ?? ('qrValue' in input ? t('staff.scan.qrTicket') : input.ticketCode);
        setRecent((r) => [{ id: `${Date.now()}`, at: new Date().toISOString(), title: label, sub: resultLine(res, t, i18n.language), ok }, ...r].slice(0, 12));
        if (ok) onChanged();
      } catch (e) {
        if (!handleError(e)) setError(e instanceof ApiError && e.code === 'network_error' ? t('staff.common.offline') : t('staff.scan.failed'));
      } finally {
        setBusy(false);
        setScanning(false);
      }
    },
    [org, selected, events, handleError, onChanged, t, i18n.language],
  );

  const onScan = ({ data }: BarcodeScanningResult): void => {
    if (lock.current || busy || !data) return;
    lock.current = true;
    void run({ qrValue: data });
  };

  const next = (): void => {
    lock.current = false;
    setShown(null);
    setError(null);
    setScanning(true);
  };

  const onCheckCode = (): void => {
    const c = code.trim();
    if (!c) return;
    Keyboard.dismiss();
    lock.current = true;
    setCode('');
    void run({ ticketCode: c });
  };

  const onCollect = async (ticketId: string, cents: number, method: 'cash' | 'card_terminal'): Promise<void> => {
    setBusy(true);
    try {
      await collectPayment(org, ticketId, cents, method);
      setShown((s) => (s && s.result.kind === 'paymentDue' ? { ...s, result: { kind: 'checkedIn', ticket: s.result.ticket, checkinId: null } } : s));
      setRecent((r) => r.map((x, i) => (i === 0 ? { ...x, ok: true, sub: t('staff.scan.paidIn') } : x)));
      onChanged();
    } catch (e) {
      if (!handleError(e)) setError(t('staff.guests.collectFailed'));
    } finally {
      setBusy(false);
    }
  };

  const title = selected ? selected.title : t('staff.entry.allTonightOf', { name: membership.name });
  const sub = selected ? [selected.doorsOpenAt ? t('staff.home.doors', { time: formatTime(selected.doorsOpenAt, i18n.language) }) : formatTime(selected.startsAt, i18n.language), selected.venueName].filter(Boolean).join(' · ') : t('staff.entry.eventsCount', { count: events.length });

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: DARK_BAR_SPACE + 24, gap: 12 }} keyboardShouldPersistTaps="handled">
      <SummaryCard title={title} sub={sub} totals={totals} />

      <View className="overflow-hidden rounded-[24px]" style={{ height: 300, backgroundColor: '#1D1B2B' }}>
        {!perm ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color={gs.white} />
          </View>
        ) : !perm.granted ? (
          <View className="flex-1 items-center justify-center px-6" style={{ gap: 12 }}>
            <QrCode size={32} color={gs.white} />
            <Text className="text-center text-[14px] text-white">{t('staff.scan.permission')}</Text>
            <GsButton label={t('staff.scan.allow')} variant="soft" onPress={() => void requestPerm()} />
          </View>
        ) : scanning && !shown ? (
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
        ) : null}
        {perm?.granted && !shown && !error ? (
          <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
            <View className="h-[170px] w-[170px] rounded-[24px] border-2" style={{ borderColor: 'rgba(255,255,255,0.85)' }} />
            <Text className="absolute bottom-4 text-[13px] font-semibold text-white">{busy ? t('staff.scan.checking') : t('staff.scan.point')}</Text>
          </View>
        ) : null}
        {shown || error ? (
          <View className="absolute inset-0 p-3">
            <ResultCard shown={shown} error={error} busy={busy} events={events} onCollect={onCollect} onSwitch={(id) => {
              onSwitchEvent(id);
              if (shown) void run(shown.input, id);
            }} />
          </View>
        ) : null}
      </View>

      <GsButton label={t('staff.scan.next')} icon={<ScanLine size={18} color={gs.white} />} fullWidth onPress={next} disabled={busy}/>

      <Card>
        <Text className="text-[15px] font-extrabold text-ink">{t('staff.scan.codeTitle')}</Text>
        <View className="mt-2 flex-row" style={{ gap: 8 }}>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="GS-XXXX"
            placeholderTextColor={gs.faint}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={onCheckCode}
            accessibilityLabel={t('staff.scan.codeTitle')}
            className="rounded-[14px] px-4 text-[16px] text-ink"
            style={{ flex: 1, minWidth: 0, height: 48, backgroundColor: gs.surface2 }}
          />
          <GsButton label={t('staff.scan.check')} variant="soft" onPress={onCheckCode} disabled={!code.trim() || busy} />
        </View>
        <Pressable onPress={onSearchByName} accessibilityRole="button" className="mt-3">
          <Text className="text-[14px] font-bold" style={{ color: gs.violet }}>
            {t('staff.scan.byName')}
          </Text>
        </Pressable>
      </Card>

      {recent.length ? (
        <View style={{ gap: 8 }}>
          <Text className="text-[17px] font-extrabold text-ink">{t('staff.scan.recent')}</Text>
          <Card padded={false}>
            {recent.map((r, i) => (
              <View key={r.id} className="flex-row items-center px-4 py-3" style={{ gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: gs.line }}>
                <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.ok ? gs.green : gs.danger }} />
                <View className="flex-1">
                  <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text className="text-[13px] text-muted" numberOfLines={1}>
                    {r.sub}
                  </Text>
                </View>
                <Text className="text-[13px] text-muted">{formatTime(r.at, i18n.language)}</Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </ScrollView>
  );
}

function resultLine(r: CheckinResult, t: (k: string, o?: Record<string, unknown>) => string, lang: string): string {
  switch (r.kind) {
    case 'checkedIn':
      return [r.ticket.ticketTypeName, t('staff.scan.in')].filter(Boolean).join(' · ');
    case 'paymentDue':
      return t('staff.scan.toPay', { amount: formatMoney(r.ticket.dueCents, r.ticket.currency, lang) });
    case 'banned':
      return t('staff.scan.banned');
    case 'already':
      return t('staff.scan.already', { time: formatTime(r.at, lang) || '—' });
    case 'wrongEvent':
      return t('staff.scan.wrongEvent');
    case 'voided':
      return t('staff.scan.voided');
    default:
      return t('staff.scan.notFound');
  }
}

function ResultCard({
  shown,
  error,
  busy,
  events,
  onCollect,
  onSwitch,
}: Readonly<{
  shown: Shown | null;
  error: string | null;
  busy: boolean;
  events: readonly StaffEvent[];
  onCollect: (ticketId: string, cents: number, method: 'cash' | 'card_terminal') => Promise<void>;
  onSwitch: (eventId: string) => void;
}>): ReactElement {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  if (error || !shown) {
    return <Panel tone="danger" Icon={XCircle} title={error ?? t('staff.scan.failed')} />;
  }
  const r = shown.result;
  if (r.kind === 'checkedIn') {
    return (
      <Panel
        tone="ok"
        Icon={CheckCircle2}
        title={r.ticket.holderName ?? t('staff.scan.valid')}
        lines={[r.ticket.ticketTypeName, events.length > 1 ? r.ticket.eventTitle : null, t('staff.scan.letIn')]}
      />
    );
  }
  if (r.kind === 'paymentDue') {
    const amount = formatMoney(r.ticket.dueCents, r.ticket.currency, lang);
    return (
      <Panel tone="warn" Icon={CreditCard} title={t('staff.scan.toPay', { amount })} lines={[r.ticket.holderName, r.ticket.ticketTypeName]}>
        <View className="mt-3 flex-row" style={{ gap: 8 }}>
          <View className="flex-1">
            <GsButton label={t('staff.guests.cash')} variant="secondary" fullWidth loading={busy} onPress={() => void onCollect(r.ticket.id, r.ticket.dueCents, 'cash')} />
          </View>
          <View className="flex-1">
            <GsButton label={t('staff.guests.card')} variant="secondary" fullWidth disabled={busy} onPress={() => void onCollect(r.ticket.id, r.ticket.dueCents, 'card_terminal')} />
          </View>
        </View>
      </Panel>
    );
  }
  if (r.kind === 'banned') {
    return <Panel tone="danger" Icon={Ban} title={t('staff.scan.banned')} lines={[r.ticket.holderName, r.reason, r.until ? t('staff.scan.bannedUntil', { date: new Date(r.until).toLocaleDateString(lang) }) : null]} />;
  }
  if (r.kind === 'already') {
    return <Panel tone="danger" Icon={Clock3} title={t('staff.scan.alreadyTitle')} lines={[r.name, [formatTime(r.at, lang), r.by].filter(Boolean).join(' · ') || null]} />;
  }
  if (r.kind === 'wrongEvent') {
    const other = r.otherEventId ? events.find((e) => e.id === r.otherEventId) : null;
    return (
      <Panel tone="danger" Icon={XCircle} title={t('staff.scan.wrongEvent')} lines={[r.otherEventTitle]}>
        {other ? (
          <View className="mt-3">
            <GsButton label={t('staff.scan.switchTo', { title: other.title })} variant="secondary" fullWidth onPress={() => onSwitch(other.id)} />
          </View>
        ) : null}
      </Panel>
    );
  }
  return <Panel tone="danger" Icon={XCircle} title={r.kind === 'voided' ? t('staff.scan.voided') : t('staff.scan.notFound')} />;
}

function Panel({
  tone,
  Icon,
  title,
  lines,
  children,
}: Readonly<{ tone: 'ok' | 'warn' | 'danger'; Icon: typeof CheckCircle2; title: string; lines?: ReadonlyArray<string | null | undefined>; children?: React.ReactNode }>): ReactElement {
  const bg = tone === 'ok' ? gs.green : tone === 'warn' ? gs.orange : gs.danger;
  return (
    <View className="flex-1 justify-center rounded-[20px] p-5" style={{ backgroundColor: bg }}>
      <Icon size={34} color={gs.white} />
      <Text className="mt-2 text-[22px] font-extrabold text-white">{title}</Text>
      {(lines ?? []).filter(Boolean).map((l, i) => (
        <Text key={i} className="text-[15px] font-semibold" style={{ color: 'rgba(255,255,255,0.9)' }}>
          {l}
        </Text>
      ))}
      {children}
    </View>
  );
}

/* ───────── Guests ───────── */

const FILTERS: DoorFilter[] = ['all', 'toCheck', 'checkedIn', 'payAtDoor', 'paidOnline'];

function GuestsTab({
  membership,
  events,
  selected,
  query,
  onQuery,
  onChanged,
}: Readonly<{ membership: Membership; events: readonly StaffEvent[]; selected: StaffEvent | null; query: string; onQuery: (q: string) => void; onChanged: () => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const { handleError } = useStaff();
  const [filter, setFilter] = useState<DoorFilter>('all');
  const [rows, setRows] = useState<DoorGuest[]>([]);
  const [counts, setCounts] = useState<DoorCounts | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const org = membership.organizerId;
  const eventId = selected?.id ?? null;
  const reqId = useRef(0);

  const load = useCallback(
    async (more: boolean) => {
      const id = ++reqId.current;
      if (!more) setLoading(true);
      try {
        const res = await fetchGuests(org, eventId, { q: query, filter, cursor: more ? cursor : null });
        if (id !== reqId.current) return;
        setRows((r) => (more ? [...r, ...res.items] : res.items));
        setCursor(res.nextCursor);
        if (res.counts) setCounts(res.counts);
        setFailed(false);
      } catch (e) {
        if (id === reqId.current && !handleError(e)) setFailed(true);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [org, eventId, query, filter, cursor, handleError],
  );

  useEffect(() => {
    const h = setTimeout(() => void load(false), query ? 300 : 0);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org, eventId, query, filter]);

  const patch = (ticketId: string, p: Partial<DoorGuest>): void => setRows((r) => r.map((g) => (g.ticketId === ticketId ? { ...g, ...p } : g)));

  const doCheckIn = async (g: DoorGuest): Promise<void> => {
    setBusyId(g.ticketId);
    try {
      const res = await checkIn(org, g.eventId ?? eventId, { ticketId: g.ticketId });
      if (res.kind === 'checkedIn') patch(g.ticketId, { checkedInAt: new Date().toISOString(), checkinId: res.checkinId });
      else if (res.kind === 'paymentDue') askCollect(g);
      else Alert.alert(g.holderName ?? '', resultLine(res, t, i18n.language));
      onChanged();
    } catch (e) {
      if (!handleError(e)) Alert.alert(t('staff.scan.failed'));
    } finally {
      setBusyId(null);
    }
  };

  const collect = async (g: DoorGuest, method: 'cash' | 'card_terminal'): Promise<void> => {
    setBusyId(g.ticketId);
    try {
      await collectPayment(org, g.ticketId, g.dueCents ?? 0, method);
      patch(g.ticketId, { checkedInAt: new Date().toISOString(), dueCents: 0, paidVia: 'door' });
      onChanged();
    } catch (e) {
      if (!handleError(e)) Alert.alert(t('staff.guests.collectFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const askCollect = (g: DoorGuest): void => {
    const amount = formatMoney(g.dueCents ?? 0, g.currency, i18n.language);
    Alert.alert(t('staff.guests.collectTitle', { amount }), g.holderName ?? '', [
      { text: t('staff.guests.cash'), onPress: () => void collect(g, 'cash') },
      { text: t('staff.guests.card'), onPress: () => void collect(g, 'card_terminal') },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const askUndo = (g: DoorGuest): void => {
    if (!g.checkinId) return;
    Alert.alert(t('staff.guests.undoTitle'), g.holderName ?? '', [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('staff.guests.undo'),
        style: 'destructive',
        onPress: async () => {
          try {
            await undoCheckIn(org, g.checkinId ?? '');
            patch(g.ticketId, { checkedInAt: null, checkinId: null });
            onChanged();
          } catch (e) {
            if (!handleError(e)) Alert.alert(t('staff.scan.failed'));
          }
        },
      },
    ]);
  };

  const countOf = (f: DoorFilter): number | null =>
    !counts ? null : f === 'all' ? counts.all : f === 'toCheck' ? counts.notCheckedIn : f === 'checkedIn' ? counts.checkedIn : f === 'payAtDoor' ? counts.unpaid : null;

  return (
    <FlatList
      data={rows}
      keyExtractor={(g) => g.ticketId}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: DARK_BAR_SPACE + 24 }}
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (cursor && !loading) void load(true);
      }}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 10 }}>
          <View className="flex-row items-center rounded-[16px] bg-white px-3" style={{ height: 48, gap: 8, borderWidth: 1, borderColor: gs.line }}>
            <Search size={18} color={gs.muted} />
            <TextInput
              value={query}
              onChangeText={onQuery}
              placeholder={t('staff.guests.search')}
              placeholderTextColor={gs.faint}
              autoCorrect={false}
              accessibilityLabel={t('staff.guests.search')}
              className="flex-1 text-[15px] text-ink"
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {FILTERS.map((f) => {
              const on = f === filter;
              const n = countOf(f);
              return (
                <Pressable
                  key={f}
                  onPress={() => setFilter(f)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  className="rounded-full px-4 py-2"
                  style={{ backgroundColor: on ? gs.ink : gs.white, borderWidth: on ? 0 : 1, borderColor: gs.line }}
                >
                  <Text className="text-[14px] font-bold" style={{ color: on ? gs.white : gs.ink }}>
                    {t(`staff.guests.filter.${f}`)}
                    {n !== null ? ` · ${n}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {loading && !rows.length ? <ActivityIndicator color={gs.green} /> : null}
          {failed ? <Notice tone="danger" text={t('staff.common.loadFailed')} /> : null}
          {!loading && !failed && !rows.length ? <Notice text={query ? t('staff.guests.noMatch') : t('staff.guests.empty')} /> : null}
        </View>
      }
      renderItem={({ item: g, index }) => (
        <GuestRow
          g={g}
          first={index === 0}
          showEvent={!selected && events.length > 1}
          busy={busyId === g.ticketId}
          onCheckIn={() => void doCheckIn(g)}
          onCollect={() => askCollect(g)}
          onUndo={() => askUndo(g)}
        />
      )}
    />
  );
}

function GuestRow({
  g,
  first,
  showEvent,
  busy,
  onCheckIn,
  onCollect,
  onUndo,
}: Readonly<{ g: DoorGuest; first: boolean; showEvent: boolean; busy: boolean; onCheckIn: () => void; onCollect: () => void; onUndo: () => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const due = (g.dueCents ?? 0) > 0 && !g.checkedInAt;
  return (
    <View
      className="flex-row items-center bg-white px-3 py-3"
      style={{ gap: 10, borderTopWidth: first ? 0 : 1, borderTopColor: gs.line, borderTopLeftRadius: first ? 20 : 0, borderTopRightRadius: first ? 20 : 0 }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: g.checkedInAt ? gs.greenSoft : gs.violetSoft }}>
        <Text className="text-[14px] font-extrabold" style={{ color: g.checkedInAt ? gs.green : gs.violet }}>
          {guestInitials(g.holderName)}
        </Text>
      </View>
      <View className="flex-1" style={{ gap: 2 }}>
        <Text className="text-[16px] font-extrabold text-ink" numberOfLines={1}>
          {g.holderName ?? '—'}
        </Text>
        <Text className="text-[13px] text-muted" numberOfLines={1}>
          {[g.ticketTypeName, g.ticketCode].filter(Boolean).join(' · ')}
        </Text>
        {showEvent && g.eventTitle ? (
          <Text className="text-[13px] font-bold" style={{ color: gs.green }} numberOfLines={1}>
            {g.eventTitle}
          </Text>
        ) : null}
        <View className="flex-row flex-wrap" style={{ gap: 4 }}>
          {g.isBanned ? <Tag label={t('staff.guests.banned')} fg={gs.danger} bg={gs.dangerSoft} /> : null}
          {g.paidVia === 'online' ? <Tag label={t('staff.guests.paidOnline')} fg={gs.green} bg={gs.greenSoft} /> : null}
          {due ? <Tag label={t('staff.guests.toPay', { amount: formatMoney(g.dueCents ?? 0, g.currency, i18n.language) })} fg={gs.orange} bg={gs.orangeSoft} /> : null}
          {g.isGuestList ? <Tag label={t('staff.guests.guestList')} fg={gs.violetDark} bg={gs.violetSoft} /> : null}
          {(g.reservationTickets ?? 0) > 1 ? <Tag label={t('staff.guests.booking', { count: g.reservationTickets ?? 0 })} fg={gs.violetDark} bg={gs.violetSoft} /> : null}
        </View>
      </View>
      {g.cancelled ? (
        <Text className="text-[13px] font-bold text-muted">{t('staff.guests.cancelled')}</Text>
      ) : g.checkedInAt ? (
        <Pressable onPress={onUndo} accessibilityRole="button" accessibilityLabel={t('staff.guests.undoTitle')} className="items-end">
          <Text className="text-[13px] font-extrabold" style={{ color: gs.green }}>
            {t('staff.guests.in')}
          </Text>
          <Text className="text-[12px] text-muted">{formatTime(g.checkedInAt, i18n.language)}</Text>
        </Pressable>
      ) : due ? (
        <Pressable onPress={onCollect} disabled={busy} accessibilityRole="button" className="rounded-full px-3.5 py-2" style={{ borderWidth: 1.5, borderColor: gs.orange }}>
          {busy ? <ActivityIndicator color={gs.orange} /> : <Text className="text-[14px] font-extrabold" style={{ color: gs.orange }}>{t('staff.guests.collect', { amount: formatMoney(g.dueCents ?? 0, g.currency, i18n.language) })}</Text>}
        </Pressable>
      ) : (
        <Pressable onPress={onCheckIn} disabled={busy || g.isBanned} accessibilityRole="button" className="rounded-full px-4 py-2.5" style={{ backgroundColor: g.isBanned ? gs.lineStrong : gs.green }}>
          {busy ? <ActivityIndicator color={gs.white} /> : <Text className="text-[14px] font-extrabold text-white">{t('staff.guests.checkIn')}</Text>}
        </Pressable>
      )}
    </View>
  );
}

function Tag({ label, fg, bg }: Readonly<{ label: string; fg: string; bg: string }>): ReactElement {
  return (
    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: bg }}>
      <Text className="text-[11px] font-bold" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

/* ───────── Stats ───────── */

function StatsTab({
  membership,
  events,
  selected,
  totals,
  onPick,
}: Readonly<{ membership: Membership; events: readonly StaffEvent[]; selected: StaffEvent | null; totals: { sold: number; in: number }; onPick: (id: string) => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const { handleError } = useStaff();
  const target = selected ?? (events.length === 1 ? events[0] : null) ?? null;
  const [stats, setStats] = useState<DoorStats | null>(null);
  const [pay, setPay] = useState<DoorPayments | null>(null);
  const [loading, setLoading] = useState(false);
  const org = membership.organizerId;

  useEffect(() => {
    if (!target) return;
    let alive = true;
    setLoading(true);
    setStats(null);
    setPay(null);
    Promise.allSettled([fetchDoorStats(org, target.id), fetchDoorPayments(org, target.id)]).then(([s, p]) => {
      if (!alive) return;
      if (s.status === 'fulfilled') setStats(s.value);
      else if (!isNotDeployed(s.reason)) handleError(s.reason);
      if (p.status === 'fulfilled') setPay(p.value);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [org, target, handleError]);

  const rate = stats?.showUpRate ?? (totals.sold ? totals.in / totals.sold : null);
  const lang = i18n.language;
  const maxArr = Math.max(1, ...(stats?.arrivals ?? []).map((a) => a.count));

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: DARK_BAR_SPACE + 24, gap: 12 }}>
      <View className="flex-row" style={{ gap: 10 }}>
        <Stat value={String(totals.in)} label={t('staff.stats.checkedIn')} color={gs.green} />
        <Stat value={String(Math.max(0, totals.sold - totals.in))} label={t('staff.stats.expected')} />
      </View>
      <View className="flex-row" style={{ gap: 10 }}>
        <Stat value={rate !== null ? `${Math.round(rate * (rate <= 1 ? 100 : 1))}%` : '—'} label={t('staff.stats.showUp')} color={gs.violet} />
        <Stat value={pay ? formatMoney(pay.collectedCents, pay.currency, lang) : '—'} label={t('staff.stats.collected')} color={gs.orange} />
      </View>

      {!target ? (
        <Card>
          <Text className="text-[15px] font-extrabold text-ink">{t('staff.stats.pickEvent')}</Text>
          <View className="mt-2" style={{ gap: 6 }}>
            {events.map((e) => (
              <Pressable key={e.id} onPress={() => onPick(e.id)} accessibilityRole="button" className="flex-row items-center justify-between py-2">
                <Text className="flex-1 text-[15px] font-bold text-ink" numberOfLines={1}>
                  {e.title}
                </Text>
                <Text className="text-[14px] font-bold" style={{ color: gs.green }}>
                  {t('staff.entry.inOf', { in: e.door?.checkedIn ?? 0, total: e.door?.ticketsSold ?? 0 })}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : loading ? (
        <ActivityIndicator color={gs.green} />
      ) : (
        <>
          {stats?.arrivals.length ? (
            <Card>
              <Text className="text-[16px] font-extrabold text-ink">{t('staff.stats.arrivals')}</Text>
              <View className="mt-4 flex-row items-end" style={{ height: 120, gap: 6 }}>
                {stats.arrivals.slice(-8).map((a) => (
                  <View key={a.from} className="flex-1 items-center justify-end" style={{ height: 120 }}>
                    <Text className="text-[11px] font-bold text-ink">{a.count}</Text>
                    <View className="w-full rounded-t-[6px]" style={{ height: Math.max(4, (a.count / maxArr) * 90), backgroundColor: '#B7E4CB' }} />
                    <Text className="mt-1 text-[10px] text-muted">{formatTime(a.from, lang)}</Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}
          {stats?.byTicketType.length ? (
            <Card>
              <Text className="text-[16px] font-extrabold text-ink">{t('staff.stats.byType')}</Text>
              <View className="mt-3" style={{ gap: 10 }}>
                {stats.byTicketType.map((x) => (
                  <View key={x.name} style={{ gap: 4 }}>
                    <View className="flex-row justify-between">
                      <Text className="text-[14px] font-bold text-ink">{x.name}</Text>
                      <Text className="text-[13px] text-muted">
                        {x.checkedIn} / {x.sold}
                      </Text>
                    </View>
                    <Bar value={x.checkedIn} total={x.sold} />
                  </View>
                ))}
              </View>
            </Card>
          ) : null}
          {pay ? (
            <Card>
              <Text className="text-[16px] font-extrabold text-ink">{t('staff.stats.payments')}</Text>
              <View className="mt-2" style={{ gap: 8 }}>
                <Line dot={gs.green} label={t('staff.stats.collectedLine')} value={formatMoney(pay.collectedCents, pay.currency, lang)} />
                {pay.dueCents !== null ? (
                  <Line dot={gs.orange} label={t('staff.stats.toCollect', { count: pay.unpaidTickets ?? 0 })} value={formatMoney(pay.dueCents, pay.currency, lang)} />
                ) : null}
              </View>
            </Card>
          ) : null}
          {stats?.byStaff.length ? (
            <Card>
              <Text className="text-[16px] font-extrabold text-ink">{t('staff.stats.byTeam')}</Text>
              <View className="mt-2" style={{ gap: 8 }}>
                {stats.byStaff.map((s) => (
                  <Line key={s.name} dot={gs.violet} label={s.name} value={t('staff.stats.checkIns', { count: s.count })} />
                ))}
              </View>
            </Card>
          ) : null}
          {!stats && !pay ? <Notice text={t('staff.stats.none')} /> : null}
        </>
      )}
    </ScrollView>
  );
}

function Line({ dot, label, value }: Readonly<{ dot: string; label: string; value: string }>): ReactElement {
  return (
    <View className="flex-row items-center" style={{ gap: 10 }}>
      <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dot }} />
      <Text className="flex-1 text-[14px] text-ink">{label}</Text>
      <Text className="text-[14px] font-extrabold text-ink">{value}</Text>
    </View>
  );
}
