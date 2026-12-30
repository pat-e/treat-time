import { useCallback, useEffect, useState, useSyncExternalStore, type ReactElement } from 'react';
import { MAX_LEVEL, type ProfileSummary, type SaveData } from '../server/saveSchema';
import { sound } from './audio/sound';
import { CatMascot } from './components/CatMascot';
import { Toast } from './components/ui';
import { CampaignScreen } from './screens/CampaignScreen';
import { EndlessScreen } from './screens/EndlessScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MapScreen } from './screens/MapScreen';
import { PlayerScreen } from './screens/PlayerScreen';
import { api, type ClientSession } from './state/api';
import { isStandalone } from './state/platform';
import { SaveSync } from './state/saveSync';
import { ScreenHistory } from './state/screenHistory';
import { cacheProfile, readCachedProfile, readServerUrl } from './state/storage';

function Loading() {
  return (
    <main className="screen loading">
      <CatMascot coat="tuxedo" />
      <p>Opening the treat jar…</p>
    </main>
  );
}

type View =
  | { name: 'loading' }
  | { name: 'picking'; profiles: ProfileSummary[]; offline: boolean }
  /** `remote` is null when the app was opened without a connection to the server. */
  | { name: 'playing'; profile: ProfileSummary; remote: SaveData | null };

export function App() {
  const [view, setView] = useState<View>({ name: 'loading' });
  const [screens] = useState(() => new ScreenHistory());
  useEffect(() => screens.start(), [screens]);

  const showSession = useCallback((session: ClientSession): void => {
    setView(
      session.profile
        ? {
            name: 'playing',
            profile: session.profile,
            remote: session.offline ? null : session.save,
          }
        : { name: 'picking', profiles: session.profiles, offline: false },
    );
  }, []);

  const load = useCallback(async (): Promise<void> => {
    // Away from home, waiting for the home server would only delay the game. SaveSync asks it.
    const known = isStandalone() && readServerUrl() ? readCachedProfile() : null;
    if (known) {
      setView({ name: 'playing', profile: known, remote: null });
      return;
    }
    try {
      showSession(await api.session());
    } catch {
      const profile = readCachedProfile();
      setView((v) => {
        if (v.name === 'playing') return v;
        if (profile) return { name: 'playing', profile, remote: null };
        return { name: 'picking', profiles: v.name === 'picking' ? v.profiles : [], offline: true };
      });
    }
  }, [showSession]);
  useEffect(() => void load(), [load]);
  useEffect(() => sound.attachUnlock(), []);

  // The list of players may have changed on another device. While playing, SaveSync takes over.
  const picking = view.name === 'picking';
  useEffect(() => {
    if (!picking) return;
    const refresh = (): void => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [picking, load]);

  switch (view.name) {
    case 'loading':
      return <Loading />;
    case 'picking':
      return (
        <PlayerScreen
          profiles={view.profiles}
          offline={view.offline}
          onSession={showSession}
          onRetry={() => void load()}
        />
      );
    case 'playing':
      return (
        <Player
          key={view.profile.id}
          profile={view.profile}
          remote={view.remote}
          screens={screens}
          onSession={showSession}
          onProfile={(profile) => {
            cacheProfile(profile);
            setView((v) => (v.name === 'playing' ? { ...v, profile } : v));
          }}
        />
      );
  }
}

type Screen =
  | { name: 'home' }
  | { name: 'map'; focus?: number }
  | { name: 'level'; level: number }
  | { name: 'endless'; mode: 'zen' | 'score' };

interface PlayerProps {
  profile: ProfileSummary;
  remote: SaveData | null;
  screens: ScreenHistory;
  onSession: (session: ClientSession) => void;
  onProfile: (profile: ProfileSummary) => void;
}

const TOAST_MS = 2200;

function Player({ profile, remote, screens, onSession, onProfile }: PlayerProps) {
  const [sync] = useState(() => new SaveSync({ profileId: profile.id, remote, onSession }));
  useEffect(() => {
    sync.start();
    return () => sync.stop();
  }, [sync]);
  const { save, status, zenRevision } = useSyncExternalStore(sync.subscribe, sync.getSnapshot);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  // After a reset, possibly on another device, a running game must not bring old records back.
  const [epoch, setEpoch] = useState(save.resetEpoch);
  if (epoch !== save.resetEpoch) {
    setEpoch(save.resetEpoch);
    setScreen({ name: 'home' });
  }

  /** Counts ignored Back swipes, so that another one starts the toast again. 0 hides it. */
  const [ignored, setIgnored] = useState(0);
  useEffect(
    () =>
      screens.listen({
        onHome: () => setScreen({ name: 'home' }),
        onIgnored: () => setIgnored((n) => n + 1),
      }),
    [screens],
  );
  useEffect(() => {
    screens.show(screen.name);
    setIgnored(0);
  }, [screens, screen.name]);
  useEffect(() => {
    if (ignored === 0) return;
    const timer = setTimeout(() => setIgnored(0), TOAST_MS);
    return () => clearTimeout(timer);
  }, [ignored]);

  useEffect(() => sound.setMuted(save.settings.muted), [save.settings.muted]);

  const toggleMute = (): void =>
    sync.update((s) => ({
      ...s,
      settings: { ...s.settings, muted: !s.settings.muted },
      settingsUpdatedAt: Math.max(Date.now(), s.settingsUpdatedAt + 1),
    }));

  const recordWin = (level: number, stars: 1 | 2 | 3, score: number): void =>
    sync.update((s): SaveData => {
      const old = s.progress.levels[level];
      return {
        ...s,
        progress: {
          highestLevel: Math.min(MAX_LEVEL, Math.max(s.progress.highestLevel, level + 1)),
          levels: {
            ...s.progress.levels,
            [level]: {
              stars: Math.max(stars, old?.stars ?? 1) as 1 | 2 | 3,
              score: Math.max(score, old?.score ?? 0),
            },
          },
        },
      };
    });

  const home = (): void => setScreen({ name: 'home' });
  const renderScreen = (): ReactElement => {
    switch (screen.name) {
      case 'home':
        return (
          <HomeScreen
            profile={profile}
            save={save}
            status={status}
            onCampaign={() => setScreen({ name: 'map' })}
            onEndless={(mode) => setScreen({ name: 'endless', mode })}
            onToggleMute={toggleMute}
            onProfile={onProfile}
            onSwitch={async () => onSession(await api.unlink())}
            onReset={() => sync.reset()}
            onServerChange={() => sync.reload()}
          />
        );
      case 'map':
        return (
          <MapScreen
            save={save}
            focus={screen.focus}
            onPlay={(level) => setScreen({ name: 'level', level })}
            onBack={home}
          />
        );
      case 'level':
        return (
          <CampaignScreen
            key={screen.level}
            profile={profile}
            save={save}
            level={screen.level}
            onWin={recordWin}
            onNext={() => setScreen({ name: 'level', level: screen.level + 1 })}
            onMap={() => setScreen({ name: 'map', focus: screen.level })}
            onToggleMute={toggleMute}
          />
        );
      case 'endless':
        return (
          <EndlessScreen
            // A board that was continued on another device replaces the one that is open here.
            key={screen.mode === 'zen' ? `zen-${zenRevision}` : 'score'}
            profile={profile}
            save={save}
            mode={screen.mode}
            updateSave={sync.update}
            onBack={home}
            onToggleMute={toggleMute}
          />
        );
    }
  };
  return (
    <>
      {renderScreen()}
      {ignored > 0 && <Toast key={ignored}>Back swipe ignored — use ← to leave</Toast>}
    </>
  );
}
