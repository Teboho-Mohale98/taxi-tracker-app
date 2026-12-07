import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { DailyEntry, Driver, Fee, Fleet, MaintenanceRecord, Vehicle } from '../types';

/**
 * All of a customer's data lives under fleets/{fleetId}/..., so Firestore
 * security rules can make sure nobody reads another fleet's records.
 */
export type CollectionName = 'vehicles' | 'drivers' | 'daily_entries' | 'maintenance' | 'fees';

export interface CollectionTypes {
  vehicles: Vehicle;
  drivers: Driver;
  daily_entries: DailyEntry;
  maintenance: MaintenanceRecord;
  fees: Fee;
}

const ORDER: Record<CollectionName, string> = {
  vehicles: 'createdAt',
  drivers: 'createdAt',
  daily_entries: 'date',
  maintenance: 'date',
  fees: 'date',
};

function col(fleetId: string, name: CollectionName) {
  return collection(db, 'fleets', fleetId, name);
}

export type SaveResult = 'synced' | 'queued';

/**
 * With the offline cache a write is applied locally at once, but its promise
 * only settles once the server confirms. Offline, that can take hours, so we
 * report "queued" after a short wait instead of leaving the form spinning.
 */
export async function commit(write: Promise<void>): Promise<SaveResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const queued = new Promise<SaveResult>(resolve => { timer = setTimeout(() => resolve('queued'), 4000); });
  write.catch(err => console.error('Firestore write failed', err));
  try {
    return await Promise.race([write.then((): SaveResult => 'synced'), queued]);
  } finally {
    clearTimeout(timer);
  }
}

export function subscribe<K extends CollectionName>(
  fleetId: string,
  name: K,
  onData: (items: CollectionTypes[K][]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(fleetId, name), orderBy(ORDER[name], 'desc')),
    snap => onData(snap.docs.map(d => ({ ...d.data(), id: d.id }) as CollectionTypes[K])),
    onError,
  );
}

export function subscribeFleet(fleetId: string, onData: (fleet: Fleet | null) => void, onError: (err: Error) => void): Unsubscribe {
  return onSnapshot(doc(db, 'fleets', fleetId), snap => onData(snap.exists() ? (snap.data() as Fleet) : null), onError);
}

export function addItem<K extends CollectionName>(fleetId: string, name: K, data: Omit<CollectionTypes[K], 'id'>): Promise<SaveResult> {
  const ref = doc(col(fleetId, name));
  return commit(setDoc(ref, data));
}

export function updateItem<K extends CollectionName>(fleetId: string, name: K, id: string, data: Partial<Omit<CollectionTypes[K], 'id'>>): Promise<SaveResult> {
  return commit(updateDoc(doc(col(fleetId, name), id), data));
}

export function deleteItem(fleetId: string, name: CollectionName, id: string): Promise<SaveResult> {
  return commit(deleteDoc(doc(col(fleetId, name), id)));
}

export function updateFleet(fleetId: string, data: Partial<Pick<Fleet, 'name' | 'serviceIntervalKm'>>): Promise<SaveResult> {
  return commit(updateDoc(doc(db, 'fleets', fleetId), data));
}
