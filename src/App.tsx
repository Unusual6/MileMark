import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BadgeDetailSheet } from './components/BadgeDetailSheet';
import { Celebration } from './components/Celebration';
import { LogSheet } from './components/LogSheet';
import { Onboarding } from './components/Onboarding';
import { ConfirmDialog, Toast, type ConfirmOptions } from './components/Sheet';
import { TabBar, type TabId } from './components/TabBar';
import { WorkoutDetailSheet } from './components/WorkoutDetailSheet';
import { computeUnlockDates, evaluateBadges, type BadgeStatus } from './data/badges';
import { isBuiltinSport, sportConfig } from './data/sports';
import { computeStats } from './lib/stats';
import { subscribeOAuthNotice } from './lib/oauth';
import { HomePage } from './pages/HomePage';
import { MilestonesPage } from './pages/MilestonesPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecordsPage } from './pages/RecordsPage';
import { actions, useAppState } from './store/useAppState';
import type { SportId, Workout } from './types';

interface LogState {
  open: boolean;
  sport?: SportId;
  editing?: Workout | null;
  key: number;
}

interface SavedPayload {
  mode: 'add' | 'edit';
  workout: Workout;
  newBadges: BadgeStatus[];
}

export default function App() {
  const state = useAppState();
  const customSports = state.profile.customSports;
  const stats = useMemo(
    () => computeStats(state.workouts, undefined, customSports),
    [customSports, state.workouts],
  );
  const badges = useMemo(() => evaluateBadges(stats), [stats]);
  const unlockDates = useMemo(
    () => computeUnlockDates(state.workouts, customSports),
    [customSports, state.workouts],
  );

  const [tab, setTab] = useState<TabId>('home');
  const [log, setLog] = useState<LogState>({ open: false, key: 0 });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [badgeId, setBadgeId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<BadgeStatus[] | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2300);
  }, []);

  useEffect(
    () =>
      subscribeOAuthNotice((notice) => {
        showToast(notice.text);
      }),
    [showToast],
  );

  const openLog = useCallback((sport?: SportId) => {
    setDetailId(null);
    setLog({ open: true, sport, editing: null, key: Date.now() });
  }, []);

  function handleLogSaved({ mode, workout, newBadges }: SavedPayload) {
    setLog((prev) => ({ ...prev, open: false }));
    setDetailId(null);
    if (newBadges.length > 0) {
      setCelebration(newBadges);
      return;
    }
    if (mode === 'add') {
      const cfg = sportConfig(workout.sport, state.profile.customSports);
      const label = isBuiltinSport(workout.sport) ? `${cfg.name}训练` : cfg.name;
      showToast(`打卡成功，已记录${label}`);
    } else {
      showToast('修改已保存');
    }
  }

  function handleEdit(workout: Workout) {
    setDetailId(null);
    setLog({ open: true, sport: workout.sport, editing: workout, key: Date.now() });
  }

  function handleDelete(workout: Workout) {
    setConfirm({
      title: '删除这条训练记录？',
      message: '删除后将无法恢复，相关的里程碑进度也会随之更新。',
      confirmText: '删除',
      danger: true,
      onConfirm: () => {
        actions.deleteWorkout(workout.id);
        setDetailId(null);
        showToast('记录已删除');
      },
    });
  }

  const detailWorkout = detailId ? state.workouts.find((w) => w.id === detailId) ?? null : null;
  const activeBadge = badgeId ? badges.find((b) => b.id === badgeId) ?? null : null;

  if (!state.profile.onboarded) {
    return (
      <div className="app-shell">
        <Onboarding />
        <Toast message={toast?.text ?? null} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="app-main" key={tab}>
        {tab === 'home' ? (
          <HomePage
            state={state}
            stats={stats}
            badges={badges}
            onOpenLog={openLog}
            onNavigate={setTab}
            onOpenDetail={setDetailId}
          />
        ) : null}
        {tab === 'records' ? (
          <RecordsPage
            workouts={state.workouts}
            stats={stats}
            customSports={customSports}
            sportOrder={state.profile.sportOrder}
            onOpenLog={openLog}
            onOpenDetail={setDetailId}
          />
        ) : null}
        {tab === 'milestones' ? (
          <MilestonesPage
            badges={badges}
            workouts={state.workouts}
            customSports={customSports}
            onOpenBadge={setBadgeId}
          />
        ) : null}
        {tab === 'profile' ? (
          <ProfilePage
            state={state}
            stats={stats}
            badges={badges}
            askConfirm={setConfirm}
            showToast={showToast}
          />
        ) : null}
      </main>

      <TabBar active={tab} onChange={setTab} onAdd={() => openLog()} />

      {log.open ? (
        <LogSheet
          key={log.key}
          initialSport={log.sport}
          editing={log.editing ?? null}
          customSports={customSports}
          sportOrder={state.profile.sportOrder}
          workouts={state.workouts}
          onClose={() => setLog((prev) => ({ ...prev, open: false }))}
          onSaved={handleLogSaved}
        />
      ) : null}

      {detailWorkout ? (
        <WorkoutDetailSheet
          workout={detailWorkout}
          customSports={customSports}
          workouts={state.workouts}
          onClose={() => setDetailId(null)}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      ) : null}

      {activeBadge ? (
        <BadgeDetailSheet
          badge={activeBadge}
          unlockDate={unlockDates[activeBadge.id]}
          onClose={() => setBadgeId(null)}
        />
      ) : null}

      <Celebration badges={celebration} onClose={() => setCelebration(null)} />
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
      <Toast message={toast?.text ?? null} />
    </div>
  );
}
