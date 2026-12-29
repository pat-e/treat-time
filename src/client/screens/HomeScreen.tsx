import { useState } from 'react';
import { totalStars, type ProfileSummary, type SaveData } from '../../server/saveSchema';
import { sound } from '../audio/sound';
import { Star } from '../components/art';
import { CatMascot, type CatMood } from '../components/CatMascot';
import { HowToPlay } from '../components/HowToPlay';
import { Button, IconButton, SpeechBubble } from '../components/ui';
import type { SyncStatus } from '../state/saveSync';
import { SettingsModal } from './SettingsModal';

interface Props {
  profile: ProfileSummary;
  save: SaveData;
  status: SyncStatus;
  onCampaign: () => void;
  onEndless: (mode: 'zen' | 'score') => void;
  onToggleMute: () => void;
  onProfile: (profile: ProfileSummary) => void;
  onSwitch: () => Promise<void>;
  onReset: () => Promise<void>;
  onServerChange: () => void;
}

const LINES = ['Purrrr…', 'Treats, please!', 'Scritches accepted.', 'Mrrrow!', 'Is it treat time?'];

export function HomeScreen({
  profile,
  save,
  status,
  onCampaign,
  onEndless,
  onToggleMute,
  onProfile,
  onSwitch,
  onReset,
  onServerChange,
}: Props) {
  const [guide, setGuide] = useState(false);
  const [settings, setSettings] = useState(false);
  const [pets, setPets] = useState(0);
  const { highestLevel } = save.progress;
  const { endless } = save;
  const isNew = Object.keys(save.progress.levels).length === 0;
  const mood: CatMood = pets === 0 ? 'idle' : pets % 2 ? 'happy' : 'excited';

  const pet = (): void => {
    if (pets % 2) sound.meow();
    else sound.purr();
    setPets(pets + 1);
  };

  return (
    <main className="screen home">
      <header className="topbar">
        <button type="button" className="profile-chip" onClick={() => setSettings(true)}>
          <span className="avatar">
            <CatMascot coat={profile.coat} portrait />
          </span>
          <span>
            <b>{profile.name}</b>
            <small>with {profile.catName}</small>
          </span>
        </button>
        <span className="spacer" />
        <IconButton
          icon={save.settings.muted ? 'muted' : 'sound'}
          label={save.settings.muted ? 'Turn sound on' : 'Mute'}
          onClick={onToggleMute}
        />
        <IconButton icon="help" label="How to play" onClick={() => setGuide(true)} />
        <IconButton icon="gear" label="Settings" onClick={() => setSettings(true)} />
      </header>

      <h1 className="logo" aria-label="Treat Time">
        {['Treat', 'Time'].map((word) => (
          <span key={word}>
            {[...word].map((ch, i) => (
              <i key={i}>{ch}</i>
            ))}
          </span>
        ))}
      </h1>

      <div className="home-cat">
        <SpeechBubble>
          {pets === 0
            ? `Hi ${profile.name}! I’m ${profile.catName}.`
            : LINES[(pets - 1) % LINES.length]}
        </SpeechBubble>
        <button type="button" className="cat-button" aria-label={`Pet ${profile.catName}`} onClick={pet}>
          <CatMascot coat={profile.coat} mood={mood} />
        </button>
      </div>

      <nav className="home-menu">
        <Button tone="primary" size="big" onClick={onCampaign}>
          <span>
            Campaign
            <small>
              {isNew ? 'Start the adventure' : `Level ${highestLevel}`}
              {!isNew && (
                <>
                  {' '}
                  · <Star filled /> {totalStars(save)}
                </>
              )}
            </small>
          </span>
        </Button>
        <div className="btn-row">
          <Button tone="mint" size="big" onClick={() => onEndless('zen')}>
            <span>
              Zen
              <small>{save.zen ? 'Continue' : 'No limits, just treats'}</small>
              {endless.zenBestScore > 0 && (
                <small>Best {endless.zenBestScore.toLocaleString()}</small>
              )}
            </span>
          </Button>
          <Button tone="sky" size="big" onClick={() => onEndless('score')}>
            <span>
              Score Attack
              <small>30 moves + Treat Fever</small>
              {endless.scoreAttackBest > 0 && (
                <small>Best {endless.scoreAttackBest.toLocaleString()}</small>
              )}
            </span>
          </Button>
        </div>
      </nav>

      <footer className="home-foot">
        {endless.longestChain > 0 && (
          <span>
            Endless records: longest chain {endless.longestChain} · loops {endless.totalLoops}
          </span>
        )}
        <span className={`sync sync-${status}`}>
          {status === 'offline'
            ? 'Offline: progress is kept on this device'
            : status === 'saving'
              ? 'Saving…'
              : 'All saved'}
        </span>
      </footer>
      {guide && <HowToPlay onClose={() => setGuide(false)} />}
      {settings && (
        <SettingsModal
          profile={profile}
          muted={save.settings.muted}
          status={status}
          onToggleMute={onToggleMute}
          onProfile={onProfile}
          onSwitch={onSwitch}
          onReset={onReset}
          onServerChange={onServerChange}
          onClose={() => setSettings(false)}
        />
      )}
    </main>
  );
}
