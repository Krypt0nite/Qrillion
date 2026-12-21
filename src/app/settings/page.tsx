'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import {
  Button, Eyebrow, Field, Notice, Panel, SectionTitle, Skeleton,
} from '@/components/ui';

export default function SettingsPage() {
  const { user, loading, refresh, signOut } = useRequireUser('/settings');
  const router = useRouter();

  // null until the player edits it; the field shows their current name until
  // then, so no effect has to copy the session into state.
  const [draft, setDraft] = React.useState<string | null>(null);
  const [nameMsg, setNameMsg] = React.useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [nameBusy, setNameBusy] = React.useState(false);

  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [pwMsg, setPwMsg] = React.useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [pwBusy, setPwBusy] = React.useState(false);

  const [outBusy, setOutBusy] = React.useState(false);

  const name = draft ?? user?.displayName ?? '';

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    setNameBusy(true);
    setNameMsg(null);
    try {
      await api.post('/api/account', { action: 'rename', displayName: name.trim() });
      await refresh();
      setDraft(null);
      setNameMsg({ tone: 'good', text: 'Display name updated.' });
    } catch (err) {
      setNameMsg({
        tone: 'bad',
        text: err instanceof ApiError ? err.message : 'Could not update the name.',
      });
    } finally {
      setNameBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwBusy(true);
    setPwMsg(null);
    try {
      await api.post('/api/account', {
        action: 'password', currentPassword: current, newPassword: next,
      });
      setCurrent('');
      setNext('');
      setPwMsg({
        tone: 'good',
        text: 'Password changed. Every other signed-in device has been signed out.',
      });
    } catch (err) {
      setPwMsg({
        tone: 'bad',
        text: err instanceof ApiError ? err.message : 'Could not change the password.',
      });
    } finally {
      setPwBusy(false);
    }
  }

  async function signOutEverywhere() {
    setOutBusy(true);
    try {
      await api.post('/api/account', { action: 'signOutEverywhere' });
    } finally {
      router.push('/');
      router.refresh();
    }
  }

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-2xl space-y-5 px-5 py-14">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:py-12">
      <SectionTitle eyebrow="Account" title="Settings" />

      {/* ---------------------------------------------------------- name */}
      <Panel className="px-6 py-6">
        <Eyebrow>Display name</Eyebrow>
        <p className="mt-1.5 text-xs text-ink-3">
          This is the only thing other players ever see. Your email address
          never appears on a leaderboard.
        </p>
        <form onSubmit={rename} className="mt-5 space-y-4" noValidate>
          {nameMsg && <Notice tone={nameMsg.tone}>{nameMsg.text}</Notice>}
          <Field
            label="Name"
            value={name}
            maxLength={32}
            onChange={(e) => setDraft(e.target.value)}
            hint="2–32 characters. Letters, numbers, spaces and - _ . ' only."
          />
          <Button
            type="submit"
            busy={nameBusy}
            disabled={name.trim().length < 2 || name.trim() === user.displayName}
          >
            Save
          </Button>
        </form>
      </Panel>

      {/* ------------------------------------------------------ password */}
      <Panel className="mt-5 px-6 py-6">
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-cyan-soft" />
          <Eyebrow>Password</Eyebrow>
        </div>
        <p className="mt-1.5 text-xs text-ink-3">
          Changing it signs out every other device.
        </p>
        <form onSubmit={changePassword} className="mt-5 space-y-4" noValidate>
          {pwMsg && <Notice tone={pwMsg.tone}>{pwMsg.text}</Notice>}
          <Field
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            hint="At least 10 characters."
          />
          <Button type="submit" busy={pwBusy} disabled={!current || next.length < 10}>
            Change password
          </Button>
        </form>
      </Panel>

      {/* -------------------------------------------------------- email */}
      <Panel className="mt-5 px-6 py-6">
        <Eyebrow>Email</Eyebrow>
        {user.email ? (
          <>
            <p className="numeral mt-2 text-sm text-ink-2">{user.email}</p>
            <p className="mt-2 text-xs text-ink-3">
              Used only to sign in. It is not shown to other players and is not
              sent anywhere outside this application.
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-3">
            None. You are playing as a guest, so there is no address attached to
            this account and no way to recover it if this browser forgets the
            session. Creating an account claims what you have already played.
          </p>
        )}
      </Panel>

      {/* ------------------------------------------------------ sessions */}
      <Panel className="mt-5 px-6 py-6">
        <Eyebrow>Sessions</Eyebrow>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button tone="ghost" onClick={() => void signOut()}>
            <LogOut size={14} /> Sign out
          </Button>
          <Button tone="danger" busy={outBusy} onClick={() => void signOutEverywhere()}>
            Sign out everywhere
          </Button>
        </div>
      </Panel>
    </div>
  );
}
