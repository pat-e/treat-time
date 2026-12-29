import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { MAX_LEVEL, type ProfileSummary, type SaveData } from '../server/saveSchema';
import { sound } from './audio/sound';
import { CatMascot } from './components/CatMascot';
import { CampaignScreen } from './screens/CampaignScreen';
import { EndlessScreen } from './screens/EndlessScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MapScreen } from './screens/MapScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { api } from './state/api';
import { SaveSync } from './state/saveSync';
import {
  cacheProfiles,
  getActiveProfileId,
  readCachedProfiles,
  setActiveProfileId,
  writeLocalSave,
} from './state/storage';

function Loading() {
  return (
    <main className="screen loading">
      <CatMascot coat="tuxedo" />
      <p>Opening the treat jar…</p>
    </main>
  );
}

export function App() {
  const [profiles, setProfiles] = useState<ProfileSummary[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [activeId, setActiveId] = useState(getActiveProfileId);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const list = await api.listProfiles();
      cacheProfiles(list);
      setProfiles(list);
      setOffline(false);
    } catch {
      setProfiles(readCachedProfiles());
      setOffline(true);
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  useEffect(() => sound.attachUnlock(), []);

  const select = useCallback((id: string | null) => {
    setActiveProfileId(id);
    setActiveId(id);
  }, []);
  const leave = useCallback(() => {
    select(null);
    void refresh();
  }, [select, refresh]);

  if (!profiles) return <Loading />;
  const active = profiles.find((p) => p.id === activeId);
  if (active) return <Player key={active.id} profile={active} onLeave={leave} />;
  return (
    <ProfileScreen
      profiles={profiles}
      offline={offline}
      onSelect={select}
      onRetry={() => void refresh()}
      onChange={(list) => {
        for (const p of profiles) if (!list.some((q) => q.id === p.id)) writeLocalSave(p.id, null);
        cacheProfiles(list);
        setProfiles(list);
      }}
    />
  );
}

type Screen =
  | { name: 'home' }
  | { name: 'map'; focus?: number }
  | { name: 'level'; level: number }
  | { name: 'endless'; mode: 'zen' | 'score' };

function Player({ profile, onLeave }: { profile: ProfileSummary; onLeave: () => void }) {
  const sync = useMemo(() => new SaveSync(profile.id, onLeave), [profile.id, onLeave]);
  useEffect(() => {
    sync.start();
    return () => sync.stop();
  }, [sync]);
  const { save, status, ready } = useSyncExternalStore(sync.subscribe, sync.getSnapshot);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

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

  // Resuming Zen needs the newest board, so wait for the first sync (or for it to fail).
  if (!ready) return <Loading />;

  const home = (): void => setScreen({ name: 'home' });
  switch (screen.name) {
    case 'home':
      return (
        <HomeScreen
          profile={profile}
          save={save}
          status={status}
          onCampaign={() => setScreen({ name: 'map' })}
          onEndless={(mode) => setScreen({ name: 'endless', mode })}
          onSwitch={onLeave}
          onToggleMute={toggleMute}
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
          key={screen.mode}
          profile={profile}
          save={save}
          mode={screen.mode}
          updateSave={sync.update}
          onBack={home}
          onToggleMute={toggleMute}
        />
      );
  }
}
