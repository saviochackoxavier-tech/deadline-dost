import { useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { Icon } from '../components/Icons.jsx';
import { Panel, ProgressBar, SectionHeading, StatTile } from '../components/ui.jsx';
import { computeBestStreak, computeStreak, computeXp, getLevel } from '../lib/gamification.js';
import { initials, profileMeta } from '../lib/profile.js';
import { summarizeMissions } from '../lib/missions.js';
import { todayKey } from '../lib/date.js';
import { clearAiKey, readAiKey, writeAiKey } from '../lib/storage.js';
import { GoogleAccountSummary, GoogleSignInButton } from '../components/GoogleAuth.jsx';

export default function Profile() {
  const { user, missions, logout, resetAll, confirm, authUser, authConfigured, cloudStatus, cloudError } =
    useApp();
  const base = todayKey();
  const [aiKey, setAiKey] = useState('');
  const [aiSaved, setAiSaved] = useState(() => Boolean(readAiKey()));
  const [aiNote, setAiNote] = useState('');

  const summary = summarizeMissions(missions, base);
  const xp = computeXp(missions);
  const level = getLevel(xp.xp);
  const streak = computeStreak(missions, base);
  const best = computeBestStreak(missions);
  const meta = profileMeta(user);

  const handleSaveKey = (event) => {
    event.preventDefault();
    const value = aiKey.trim();
    if (value.length < 20) {
      setAiNote('That key looks too short. Paste the full Gemini API key.');
      return;
    }
    const saved = writeAiKey(value);
    setAiSaved(Boolean(saved));
    setAiKey('');
    setAiNote(saved ? 'Key saved to this browser only. Cloud Enhance is now available.' : 'Could not save the key — browser storage may be blocked.');
  };

  const handleClearKey = () => {
    clearAiKey();
    setAiSaved(false);
    setAiKey('');
    setAiNote('Key removed from this browser.');
  };

  const handleReset = async () => {
    const confirmed = await confirm({
      title: 'Reset application data?',
      description:
        'This deletes the saved profile, every mission, XP and streak from this browser. It cannot be undone. Logging out instead keeps everything.',
      confirmLabel: 'Reset everything',
    });
    if (confirmed) resetAll();
  };

  return (
    <div className="space-y-5">
      <header>
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">Profile</p>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Your student record
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {authUser
            ? 'Saved to your browser and synced to your Google account. Logging out keeps everything; resetting deletes it.'
            : 'Stored only in this browser. Sign in with Google to sync your missions across devices.'}
        </p>
      </header>

      <Panel className="p-5">
        <SectionHeading
          eyebrow="Account"
          title={authUser ? 'Google cloud sync' : 'Guest mode'}
          description={
            authUser
              ? 'Your missions live in your own Firestore account, so the same list opens on your phone and your laptop.'
              : 'No account needed. Missions stay on this device until you sign in with Google.'
          }
        />

        <div className="mt-4">
          {authUser ? (
            <div className="space-y-3">
              <GoogleAccountSummary />
              <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
                <Icon name="logout" className="h-3.5 w-3.5" />
                Sign out of Google
              </button>
            </div>
          ) : (
            <div className="space-y-2 sm:max-w-xs">
              <GoogleSignInButton label="Continue with Google" />
              <p className="text-[11px] leading-relaxed text-muted">
                {authConfigured
                  ? 'Any missions already on this device are moved into your account the first time you sign in.'
                  : 'Cloud sync is not configured in this build. Add the Firebase environment variables to enable it.'}
              </p>
            </div>
          )}
          {cloudStatus === 'error' && authUser ? (
            <p role="status" className="mt-2 text-[11px] leading-relaxed text-urgent">
              {cloudError}
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10 font-display text-lg font-semibold text-gold">
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold text-ink">{user.name}</p>
              <p className="mt-0.5 text-sm text-muted">{meta.join(' · ')}</p>
              <p className="mt-1 text-[11px] text-muted">
                {level.rank} · Level {level.level}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-display text-2xl font-semibold tabular-nums text-gold">{xp.xp} XP</p>
            <p className="text-[11px] text-muted">
              {level.intoLevel}/{level.needed} to level {level.level + 1}
            </p>
          </div>
        </div>
        <ProgressBar percent={level.progress} className="mt-4" label="Progress to next level" />
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Completed" value={summary.completed} hint="All time" tone="mint" icon="check" />
        <StatTile label="Active" value={summary.active} hint="Still open" tone="gold" icon="layers" />
        <StatTile
          label="Current streak"
          value={`${streak.current}d`}
          hint={streak.todayCounted ? 'Today counted' : 'Complete today to extend'}
          tone="gold"
          icon="flame"
        />
        <StatTile label="Best streak" value={`${best}d`} hint="Longest consecutive run" tone="cyan" icon="bolt" />
      </div>

      <Panel className="p-5">
        <SectionHeading
          eyebrow="Session"
          title="Log out or reset"
          description={
            authUser
              ? 'Logging out ends this session without touching your data. Reset removes the profile, missions, XP and streak from this browser and your synced account.'
              : 'Logging out ends this session without touching your saved data. Reset removes the profile, missions, XP and streak from this browser.'
          }
        />
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button type="button" className="btn btn-ghost" onClick={logout}>
            <Icon name="logout" className="h-4 w-4" />
            Log out
          </button>
          <button type="button" className="btn btn-danger" onClick={handleReset}>
            <Icon name="reset" className="h-4 w-4" />
            Reset app data
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Reset asks for confirmation first.{' '}
          {authUser
            ? 'Your cloud missions and synced profile are deleted too, so the reset cannot be undone from another device.'
            : 'There is no cloud backup while you stay in guest mode — everything is saved to LocalStorage on this device.'}
        </p>
      </Panel>

      <Panel className="p-5">
        <SectionHeading
          eyebrow="AI enhancement (optional)"
          title="Bring your own Gemini key"
          description="Off by default. The parser and planner run locally with no network calls — a saved key only enables the Cloud Enhance button in AI Magic Paste."
        />

        <form onSubmit={handleSaveKey} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="label" htmlFor="ai-key">
              Gemini API key
            </label>
            <input
              id="ai-key"
              type="password"
              className="field"
              value={aiKey}
              onChange={(event) => {
                setAiKey(event.target.value);
                setAiNote('');
              }}
              placeholder={aiSaved ? '•••• key saved — paste a new key to replace' : 'Paste your key'}
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-ghost btn-sm">
              <Icon name="shield" className="h-3.5 w-3.5" />
              {aiSaved ? 'Replace key' : 'Save key'}
            </button>
            {aiSaved ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleClearKey}>
                <Icon name="trash" className="h-3.5 w-3.5" />
                Clear
              </button>
            ) : null}
          </div>
        </form>

        {aiNote ? (
          <p role="status" className="mt-2 text-xs font-medium text-gold">
            {aiNote}
          </p>
        ) : null}

        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          The key never leaves this device except as the authorization header of the Cloud Enhance request you
          trigger yourself. It is never logged, and Reset app data removes it.
        </p>
      </Panel>

      <Panel className="p-5">
        <SectionHeading eyebrow="Data" title="What is stored" />
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
          <li>
            <span className="font-mono text-[11px] text-ink">deadlineDost_user</span> — your name, course,
            institution and semester.
          </li>
          <li>
            <span className="font-mono text-[11px] text-ink">deadlineDost_missions</span> — every mission,
            including completion history used for XP and streaks.
          </li>
          <li>
            <span className="font-mono text-[11px] text-ink">deadlineDost_session</span> — whether you are
            currently logged in on this browser.
          </li>
          <li>
            Your Google account holds a synced copy in Cloud Firestore under{' '}
            <span className="font-mono text-[11px] text-ink">users/{'{uid}'}/missions</span>, readable only by
            you. LocalStorage stays the offline copy, so the app still opens without a network.
          </li>
          {aiSaved ? (
            <li>
              <span className="font-mono text-[11px] text-ink">deadlineDost_aiKey</span> — your optional Gemini
              key, read only when you press Cloud Enhance.
            </li>
          ) : null}
        </ul>
      </Panel>
    </div>
  );
}
