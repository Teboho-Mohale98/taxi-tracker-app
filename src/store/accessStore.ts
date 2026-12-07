import {
  collection, deleteField, doc, getDoc, getDocs, limit, onSnapshot, query, setDoc, Timestamp, updateDoc, where, writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import type { DailyEntry, Driver, DriverAccess, Member, Restrictions, Submission, Vehicle } from '../types';
import { commit, type SaveResult } from './fleetStore';

/** Driver logins: invites, what each driver may do, and the amounts they send in. */

export const DEFAULT_RESTRICTIONS: Restrictions = { todayOnly: true, ownTaxiOnly: true, hideTarget: false };
export const INVITE_DAYS = 7;

const accessRef = (fleetId: string, driverId: string) => doc(db, 'fleets', fleetId, 'driver_access', driverId);
const submissionRef = (fleetId: string, id: string) => doc(db, 'fleets', fleetId, 'submissions', id);
const entryRef = (fleetId: string, id: string) => doc(db, 'fleets', fleetId, 'daily_entries', id);
const driverRef = (fleetId: string, id: string) => doc(db, 'fleets', fleetId, 'drivers', id);

type AccessData = Omit<DriverAccess, 'id'>;

export function buildAccess(driver: Driver, vehicles: Vehicle[], fleetName: string): AccessData {
  const r = driver.restrictions ?? DEFAULT_RESTRICTIONS;
  const allowed = vehicles.filter(v => v.isActive && (!r.ownTaxiOnly || v.id === driver.vehicleId));
  return {
    driverName: driver.name,
    fleetName,
    isActive: driver.isActive,
    todayOnly: r.todayOnly,
    hideTarget: r.hideTarget,
    target: r.hideTarget ? 0 : driver.dailyTarget || 0,
    assignedVehicleId: driver.vehicleId,
    vehicles: Object.fromEntries(allowed.map(v => [v.id, v.registration])),
  };
}

export function sameAccess(a: AccessData, b: AccessData): boolean {
  const flat = (x: AccessData) => JSON.stringify([
    x.driverName, x.fleetName, x.isActive, x.todayOnly, x.hideTarget, x.target, x.assignedVehicleId,
    Object.entries(x.vehicles).sort(([p], [q]) => (p < q ? -1 : 1)),
  ]);
  return flat(a) === flat(b);
}

export function writeAccess(fleetId: string, driverId: string, access: AccessData): Promise<void> {
  return setDoc(accessRef(fleetId, driverId), access);
}

/* ---------------------------------- Owner --------------------------------- */

export function subscribeOwnerAccess(
  fleetId: string,
  on: { access: (a: DriverAccess[]) => void; members: (m: Member[]) => void; pending: (s: Submission[]) => void },
  onError: (err: Error) => void,
): Unsubscribe {
  const unsubs = [
    onSnapshot(collection(db, 'fleets', fleetId, 'driver_access'), s => on.access(s.docs.map(d => ({ ...d.data(), id: d.id }) as DriverAccess)), onError),
    onSnapshot(query(collection(db, 'members'), where('fleetId', '==', fleetId)), s => on.members(s.docs.map(d => ({ ...d.data(), uid: d.id }) as Member)), onError),
    onSnapshot(
      query(collection(db, 'fleets', fleetId, 'submissions'), where('status', '==', 'pending')),
      s => on.pending(s.docs.map(d => ({ ...d.data(), id: d.id }) as Submission).sort((a, b) => a.date.localeCompare(b.date))),
      onError,
    ),
  ];
  return () => unsubs.forEach(u => u());
}

/** Makes a one-time invite and cancels the driver's previous unused one. Returns the code. */
export async function createInvite(fleetId: string, driver: Driver, access: AccessData): Promise<string> {
  const code = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => b.toString(16).padStart(2, '0')).join('');
  const batch = writeBatch(db);
  if (driver.inviteCode) batch.delete(doc(db, 'invites', driver.inviteCode));
  batch.set(doc(db, 'invites', code), {
    fleetId,
    driverId: driver.id,
    driverName: access.driverName,
    fleetName: access.fleetName,
    expiresAt: Timestamp.fromMillis(Date.now() + INVITE_DAYS * 86_400_000),
  });
  batch.update(driverRef(fleetId, driver.id), { inviteCode: code });
  batch.set(accessRef(fleetId, driver.id), access);
  if (await commit(batch.commit()) === 'queued') throw new Error('No signal. Create a new link once you are back online.');
  return code;
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/#invite=${code}`;
}

/** Cuts the driver's accounts off from the fleet and cancels any unused invite. */
export function removeLogins(fleetId: string, driver: Driver, members: Member[]): Promise<SaveResult> {
  const batch = writeBatch(db);
  members.forEach(m => batch.delete(doc(db, 'members', m.uid)));
  if (driver.inviteCode) batch.delete(doc(db, 'invites', driver.inviteCode));
  batch.update(driverRef(fleetId, driver.id), { inviteCode: deleteField() });
  return commit(batch.commit());
}

/** What the driver's copy of an entry holds. It never includes the target. */
function submissionFields(e: Omit<DailyEntry, 'id'>) {
  return {
    driverId: e.driverId, vehicleId: e.vehicleId, vehicleReg: e.vehicleReg, date: e.date,
    cashBrought: e.cashBrought, fuelCost: e.fuelCost, fuelType: e.fuelType,
    otherExpenses: e.otherExpenses ?? 0, otherExpensesNote: e.otherExpensesNote ?? '',
    odometerKm: e.odometerKm, notes: e.notes,
  };
}

/**
 * Saves an entry together with the driver's copy (same id) and the taxi's
 * odometer. Used to confirm a submission and to edit an existing entry.
 */
export function saveEntry(fleetId: string, entry: DailyEntry, odometer?: { vehicleId: string; km: number }): Promise<SaveResult> {
  const { id, ...data } = entry;
  const batch = writeBatch(db);
  batch.set(entryRef(fleetId, id), data);
  if (data.fromDriver) batch.set(submissionRef(fleetId, id), { ...submissionFields(data), status: 'confirmed' }, { merge: true });
  if (odometer) batch.update(doc(db, 'fleets', fleetId, 'vehicles', odometer.vehicleId), { odometerKm: odometer.km });
  return commit(batch.commit());
}

export function deleteEntry(fleetId: string, entry: DailyEntry): Promise<SaveResult> {
  const batch = writeBatch(db);
  batch.delete(entryRef(fleetId, entry.id));
  if (entry.fromDriver) batch.delete(submissionRef(fleetId, entry.id));
  return commit(batch.commit());
}

export function rejectSubmission(fleetId: string, id: string): Promise<SaveResult> {
  return commit(updateDoc(submissionRef(fleetId, id), { status: 'rejected' }));
}

/* --------------------------------- Driver --------------------------------- */

export interface Invite { fleetId: string; driverId: string; driverName: string; fleetName: string; expiresAt: Timestamp }

export async function getInvite(code: string): Promise<Invite | null> {
  const snap = await getDoc(doc(db, 'invites', code));
  if (!snap.exists()) return null;
  const invite = snap.data() as Invite;
  return invite.expiresAt.toMillis() > Date.now() ? invite : null;
}

/** True when this account already runs its own fleet, so it should not become a driver's login. */
export async function runsOwnFleet(uid: string): Promise<boolean> {
  const found = await Promise.all(['vehicles', 'drivers'].map(c => getDocs(query(collection(db, 'fleets', uid, c), limit(1)))));
  return found.some(s => !s.empty);
}

export async function joinFleet(user: User, code: string, invite: Invite): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'members', user.uid), {
    fleetId: invite.fleetId, driverId: invite.driverId, email: user.email ?? '', inviteCode: code, joinedAt: new Date().toISOString(),
  });
  batch.delete(doc(db, 'invites', code));
  await batch.commit();
}

export function subscribeMember(uid: string, onData: (m: Member | null) => void, onError: (err: Error) => void): Unsubscribe {
  return onSnapshot(doc(db, 'members', uid), { includeMetadataChanges: true }, snap => {
    // Wait for the server to accept a join before acting on it.
    if (snap.metadata.hasPendingWrites) return;
    onData(snap.exists() ? ({ ...snap.data(), uid } as Member) : null);
  }, onError);
}

export function subscribeDriver(
  fleetId: string,
  driverId: string,
  on: { access: (a: DriverAccess | null) => void; submissions: (s: Submission[]) => void },
  onError: (err: Error) => void,
): Unsubscribe {
  const unsubs = [
    onSnapshot(accessRef(fleetId, driverId), s => on.access(s.exists() ? ({ ...s.data(), id: s.id } as DriverAccess) : null), onError),
    onSnapshot(
      query(collection(db, 'fleets', fleetId, 'submissions'), where('driverId', '==', driverId)),
      s => on.submissions(s.docs.map(d => ({ ...d.data(), id: d.id }) as Submission).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))),
      onError,
    ),
  ];
  return () => unsubs.forEach(u => u());
}

/** Sends in a new amount, or corrects one that is still waiting. */
export function submitAmount(fleetId: string, id: string | null, data: Omit<Submission, 'id'>): Promise<SaveResult> {
  const ref = id ? submissionRef(fleetId, id) : doc(collection(db, 'fleets', fleetId, 'submissions'));
  return commit(setDoc(ref, data));
}
