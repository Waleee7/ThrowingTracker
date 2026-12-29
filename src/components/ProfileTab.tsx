'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Profile } from '@/lib/types';
import { formatDistance, parseDistanceToMeters, type DistanceUnit } from '@/lib/units';
import { EVENTS, HEIGHT_UNITS, WEIGHT_UNITS, DISTANCE_UNITS } from '@/lib/constants';
import { exportToJSON, exportToCSV } from '@/lib/export';
import { restoreFromFile, FLASH_KEY } from '@/lib/restore';
import { deleteAllData } from '@/lib/data';
import { toLocalDateKey } from '@/lib/dates';
import { useApp } from '@/context/AppContext';
import { haptic, isHapticsEnabled, setHapticsEnabled, hapticsSupported } from '@/lib/haptics';

interface ProfileTabProps {
  profile: Profile;
  onSave: (profile: Profile) => void;
}

export default function ProfileTab({ profile, onSave }: ProfileTabProps) {
  const app = useApp();
  const [name, setName] = useState(profile.name);
  const [hapticsOn, setHapticsOn] = useState(() => isHapticsEnabled());
  const [meetName, setMeetName] = useState('');
  const [meetDate, setMeetDate] = useState('');
  const [goalInputs, setGoalInputs] = useState<Record<string, string>>({});
  const [heightValue, setHeightValue] = useState(profile.height.value);
  const [heightUnit, setHeightUnit] = useState(profile.height.unit);
  const [heightFeet, setHeightFeet] = useState(profile.height.feet || '');
  const [heightInches, setHeightInches] = useState(profile.height.inches || '');
  const [weightValue, setWeightValue] = useState(profile.weight.value);
  const [weightUnit, setWeightUnit] = useState(profile.weight.unit);
  const [sex, setSex] = useState(profile.sex);
  const [events, setEvents] = useState<string[]>(profile.events);
  const [notes, setNotes] = useState(profile.notes);
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(profile.distanceUnit ?? 'm');
  const [saveMsg, setSaveMsg] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Confirmation carried across the reload that follows an import.
  useEffect(() => {
    try {
      const msg = sessionStorage.getItem(FLASH_KEY);
      if (!msg) return;
      sessionStorage.removeItem(FLASH_KEY);
      setImportMsg(msg);
    } catch { /* storage blocked: nothing to show */ }
  }, []);

  const handleSave = () => {
    // Spread the existing profile first so tier/onboarding fields (grade, prs,
    // goals, athleteLevel, etc.) are preserved — this form only edits a subset.
    const newProfile: Profile = {
      ...profile,
      name,
      height: {
        value: heightUnit === 'cm' ? heightValue : '',
        unit: heightUnit,
        feet: heightUnit === 'ft/in' ? heightFeet : '',
        inches: heightUnit === 'ft/in' ? heightInches : '',
      },
      weight: { value: weightValue, unit: weightUnit },
      sex,
      events,
      notes,
      distanceUnit,
    };
    onSave(newProfile);
    setSaveMsg('✓ Saved');
    setTimeout(() => setSaveMsg(''), 2000);
  };

  const toggleEvent = (eventId: string) => {
    setEvents((prev) =>
      prev.includes(eventId) ? prev.filter((e) => e !== eventId) : [...prev, eventId]
    );
  };

  const handleHeightUnitChange = (newUnit: string) => {
    setHeightUnit(newUnit as 'cm' | 'ft/in');
    setHeightValue('');
    setHeightFeet('');
    setHeightInches('');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const error = await restoreFromFile(file);
    setImportMsg(error ? `Error: ${error}` : '');
  };

  const handleExportCSV = () => {
    if (app.sessions.length === 0) {
      setImportMsg('No sessions to export yet');
      return;
    }
    exportToCSV();
  };

  const handleDeleteAll = async () => {
    if (
      !window.confirm(
        'Delete ALL data on this device? Your profile, sessions, goals, photos and videos will be permanently removed. Export a backup first if you might want them back. This cannot be undone.',
      )
    ) {
      return;
    }
    if (!(await deleteAllData())) {
      window.alert('Your training log was deleted, but saved videos could not be cleared. To remove them, clear this site\'s data in your browser settings.');
    }
    window.location.assign('/');
  };

  const initials =
    name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '+';
  const eventCount = events.length;

  return (
    <div className="tab-content" id="tab-profile">
      {/* Header */}
      <div className="profile-header">
        <div className="profile-avatar">{initials}</div>
        <div className="profile-header-info">
          <div className="profile-name">{name.trim() || 'Your Profile'}</div>
          <div className="profile-sub">
            {eventCount > 0 ? `${eventCount} event${eventCount > 1 ? 's' : ''}` : 'No events yet'}
            {' · '}
            {distanceUnit === 'ft' ? 'ft / in' : 'meters'}
          </div>
        </div>
      </div>

      {/* Athlete */}
      <section className="profile-section">
        <h3 className="profile-section-title">Athlete</h3>

        <div className="form-group">
          <label className="label">Name</label>
          <input
            type="text"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="label">Height</label>
            <div className="input-group">
              {heightUnit === 'cm' ? (
                <input
                  type="number"
                  className="input-small"
                  value={heightValue}
                  onChange={(e) => setHeightValue(e.target.value)}
                  placeholder="180"
                />
              ) : (
                <div className="feet-inches">
                  <input
                    type="number"
                    className="input-tiny"
                    value={heightFeet}
                    onChange={(e) => setHeightFeet(e.target.value)}
                    placeholder="5"
                  />
                  <span className="unit-text">ft</span>
                  <input
                    type="number"
                    className="input-tiny"
                    value={heightInches}
                    onChange={(e) => setHeightInches(e.target.value)}
                    placeholder="11"
                  />
                  <span className="unit-text">in</span>
                </div>
              )}
              <select
                className="select"
                value={heightUnit}
                onChange={(e) => handleHeightUnitChange(e.target.value)}
              >
                {HEIGHT_UNITS.map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="label">Weight</label>
            <div className="input-group">
              <input
                type="number"
                className="input-small"
                value={weightValue}
                onChange={(e) => setWeightValue(e.target.value)}
                placeholder={weightUnit === 'kg' ? '75' : '165'}
              />
              <select
                className="select"
                value={weightUnit}
                onChange={(e) => setWeightUnit(e.target.value as 'kg' | 'lbs')}
              >
                {WEIGHT_UNITS.map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="form-group">
          <label className="label">Sex</label>
          <div className="radio-group">
            {(['M', 'F'] as const).map((s) => (
              <label key={s} className="radio-label">
                <input
                  type="radio"
                  name="sex"
                  value={s}
                  checked={sex === s}
                  onChange={() => setSex(s)}
                />
                <span>{s === 'M' ? 'Male' : 'Female'}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="profile-section">
        <h3 className="profile-section-title">Preferences</h3>
        <div className="form-group">
          <label className="label">Distance Unit</label>
          <div className="toggle-group">
            {DISTANCE_UNITS.map((unit) => (
              <button
                key={unit}
                type="button"
                className={`toggle-button${distanceUnit === unit ? ' active' : ''}`}
                onClick={() => setDistanceUnit(unit)}
              >
                {unit === 'm' ? 'Meters' : 'Feet / Inches'}
              </button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <label className="label">Weekly Recap</label>
          <div className="toggle-group">
            <button
              type="button"
              className={`toggle-button${app.recapEnabled ? ' active' : ''}`}
              onClick={() => app.setRecapEnabled(true)}
            >
              On
            </button>
            <button
              type="button"
              className={`toggle-button${!app.recapEnabled ? ' active' : ''}`}
              onClick={() => app.setRecapEnabled(false)}
            >
              Off
            </button>
          </div>
          <p className="field-hint">A &ldquo;Your Week&rdquo; summary the first time you open the app each week.</p>
        </div>
        <div className="form-group">
          <label className="label" id="haptics-label">Haptics</label>
          <div className="toggle-group" role="group" aria-labelledby="haptics-label">
            <button
              type="button"
              className={`toggle-button${hapticsOn ? ' active' : ''}`}
              aria-pressed={hapticsOn}
              onClick={() => { setHapticsEnabled(true); setHapticsOn(true); haptic('success'); }}
            >
              On
            </button>
            <button
              type="button"
              className={`toggle-button${!hapticsOn ? ' active' : ''}`}
              aria-pressed={!hapticsOn}
              onClick={() => { setHapticsEnabled(false); setHapticsOn(false); }}
            >
              Off
            </button>
          </div>
          <p className="field-hint">
            {hapticsSupported()
              ? 'Subtle vibration on logging, PRs and fouls.'
              : 'Not supported by this browser (iPhone Safari has no vibration). Works on Android and in the installed app where available.'}
          </p>
        </div>
      </section>

      {/* Events */}
      <section className="profile-section">
        <h3 className="profile-section-title">Events</h3>
        <div className="event-grid">
          {EVENTS.map((event) => (
            <button
              key={event.id}
              type="button"
              className={`event-button${events.includes(event.id) ? ' active' : ''}`}
              onClick={() => toggleEvent(event.id)}
            >
              <div
                className="event-icon"
                dangerouslySetInnerHTML={{ __html: event.svg }}
              />
              <span className="event-name">{event.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Goals & Meets — the stakes that drive the dashboard countdown */}
      <section className="profile-section">
        <h3 className="profile-section-title">Goals &amp; Meets</h3>

        <div className="form-group">
          <label className="label">Upcoming Meets</label>
          {app.meets.length > 0 && (
            <ul className="meet-list">
              {app.meets
                .slice()
                .sort((a, b) => (a.date < b.date ? -1 : 1))
                .map((m) => {
                  const past = m.date < toLocalDateKey();
                  return (
                    <li key={m.id} className={`meet-row${past ? ' past' : ''}`}>
                      <span className="meet-row-name">{m.name}</span>
                      <span className="meet-row-date tnum">
                        {new Date(m.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        className="meet-remove"
                        onClick={() => app.removeMeet(m.id)}
                        aria-label={`Remove ${m.name}`}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
          <div className="meet-add">
            <input
              type="text"
              className="input"
              value={meetName}
              onChange={(e) => setMeetName(e.target.value)}
              placeholder="Meet name (e.g. State Championship)"
            />
            <div className="meet-add-row">
              <input
                type="date"
                className="input meet-date-input"
                value={meetDate}
                onChange={(e) => setMeetDate(e.target.value)}
                aria-label="Meet date"
              />
              <button
                type="button"
                className="secondary-button"
                disabled={!meetName.trim() || !meetDate}
                onClick={() => {
                  app.addMeet(meetName, meetDate);
                  setMeetName('');
                  setMeetDate('');
                }}
              >
                Add
              </button>
            </div>
          </div>
          <p className="field-hint">Your next meet shows as a countdown on the dashboard.</p>
        </div>

        <div className="form-group">
          <label className="label">Goal Marks ({distanceUnit === 'ft' ? 'ft + in' : 'meters'})</label>
          {events.length === 0 ? (
            <p className="field-hint">Pick your events above to set goal marks.</p>
          ) : (
            <div className="goal-edit-list">
              {events.map((evId) => {
                const ev = EVENTS.find((e) => e.id === evId);
                const existing = app.goalMarks.find((g) => g.event === evId);
                const draft =
                  goalInputs[evId] ??
                  (existing ? formatDistance(existing.targetMark, distanceUnit, { withUnit: false }) : '');
                return (
                  <div key={evId} className="goal-edit-row">
                    <span className="goal-edit-event">{ev?.name || evId}</span>
                    <input
                      type="text"
                      inputMode={distanceUnit === 'm' ? 'decimal' : undefined}
                      className="input goal-edit-input"
                      value={draft}
                      onChange={(e) => setGoalInputs((p) => ({ ...p, [evId]: e.target.value }))}
                      placeholder={distanceUnit === 'ft' ? "e.g. 199' 6" : 'e.g. 60.96'}
                    />
                    <button
                      type="button"
                      className="secondary-button goal-edit-set"
                      onClick={() => {
                        const meters = parseDistanceToMeters(draft, distanceUnit);
                        const valid = isFinite(meters) && meters > 0;
                        app.setGoalMark(evId, valid ? meters : null);
                        if (!valid) setGoalInputs((p) => ({ ...p, [evId]: '' }));
                      }}
                    >
                      {existing ? 'Update' : 'Set'}
                    </button>
                    {existing && (
                      <button
                        type="button"
                        className="meet-remove"
                        aria-label={`Clear ${ev?.name || evId} goal`}
                        onClick={() => {
                          app.setGoalMark(evId, null);
                          setGoalInputs((p) => ({ ...p, [evId]: '' }));
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="field-hint">Goal progress bars appear on your dashboard.</p>
        </div>
      </section>

      {/* Notes */}
      <section className="profile-section">
        <h3 className="profile-section-title">Notes</h3>
        <textarea
          className="textarea"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Goals, injuries, training notes..."
          rows={3}
        />
      </section>

      {/* Save */}
      <button className="primary-button profile-save" onClick={handleSave}>
        {saveMsg || 'Save Profile'}
      </button>

      {/* Your data */}
      <section className="profile-section">
        <h3 className="profile-section-title">Your data</h3>
        <p className="field-hint data-hint">
          Everything is stored only on this device. Clearing your browser or losing your phone loses it,
          so export a backup now and then. Videos and large photos are not included in the file.
        </p>
        <div className="data-buttons">
          <button type="button" className="secondary-button" onClick={exportToJSON}>Export backup</button>
          <button type="button" className="secondary-button" onClick={() => fileInputRef.current?.click()}>Import backup</button>
          <button type="button" className="secondary-button" onClick={handleExportCSV}>Export CSV</button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>
        {importMsg && <p className="import-msg" role="status">{importMsg}</p>}

        <div className="danger-zone">
          <button type="button" className="logout-button" onClick={handleDeleteAll}>Delete all data</button>
          <p className="danger-hint">Removes everything from this device and returns to setup.</p>
        </div>
      </section>

      <nav className="legal-links" aria-label="About">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href="https://github.com/Waleee7/ThrowingTracker/issues" target="_blank" rel="noreferrer">Report a problem</a>
      </nav>
    </div>
  );
}
