import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DailyEntry, Driver, DriverAccess, Fee, Fleet, MaintenanceRecord, Member, NotifyFn, Submission, Vehicle } from '../types';
import {
  subscribe,
  subscribeFleet,
  addItem,
  updateItem,
  deleteItem,
  updateFleet,
  type CollectionName,
  type CollectionTypes,
  type SaveResult,
} from './fleetStore';
import { buildAccess, sameAccess, subscribeOwnerAccess, writeAccess } from './accessStore';
import { errorMessage } from '../utils';

interface DataState {
  fleetId: string;
  fleet: Fleet | null;
  vehicles: Vehicle[];
  drivers: Driver[];
  entries: DailyEntry[];
  maintenance: MaintenanceRecord[];
  fees: Fee[];
  members: Member[]; // drivers' logins
  pending: Submission[]; // amounts drivers sent in that the owner has not confirmed
  accessError: string; // kept apart, so a problem with driver logins never blocks the owner's app
  loading: boolean;
  error: string;
  serviceIntervalKm: number;
  notify: NotifyFn;
  /** Runs a write, shows a success or error message, and returns whether it worked. */
  save: (action: () => Promise<SaveResult>, successMessage: string) => Promise<boolean>;
  add: <K extends CollectionName>(name: K, data: Omit<CollectionTypes[K], 'id'>) => Promise<SaveResult>;
  update: <K extends CollectionName>(name: K, id: string, data: Partial<Omit<CollectionTypes[K], 'id'>>) => Promise<SaveResult>;
  remove: (name: CollectionName, id: string) => Promise<SaveResult>;
  updateFleetSettings: (data: Partial<Pick<Fleet, 'name' | 'serviceIntervalKm'>>) => Promise<SaveResult>;
}

const DataContext = createContext<DataState | null>(null);

const COLLECTIONS: CollectionName[] = ['vehicles', 'drivers', 'daily_entries', 'maintenance', 'fees'];

export function DataProvider({ fleetId, notify, children }: { fleetId: string; notify: NotifyFn; children: ReactNode }) {
  const [fleet, setFleet] = useState<Fleet | null>(null);
  const [data, setData] = useState<{ [K in CollectionName]: CollectionTypes[K][] }>({
    vehicles: [], drivers: [], daily_entries: [], maintenance: [], fees: [],
  });
  const [loaded, setLoaded] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');

  useEffect(() => {
    const markLoaded = (key: string) => setLoaded(prev => (prev.has(key) ? prev : new Set(prev).add(key)));
    const onError = (err: Error) => { console.error(err); setError(errorMessage(err)); };

    const unsubs = COLLECTIONS.map(name =>
      subscribe(fleetId, name, items => {
        setData(prev => ({ ...prev, [name]: items }));
        markLoaded(name);
      }, onError),
    );
    unsubs.push(subscribeFleet(fleetId, f => { setFleet(f); markLoaded('fleet'); }, onError));
    return () => unsubs.forEach(u => u());
  }, [fleetId]);

  const [access, setAccess] = useState<DriverAccess[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [pending, setPending] = useState<Submission[]>([]);
  const [accessError, setAccessError] = useState('');
  useEffect(
    () => subscribeOwnerAccess(fleetId, { access: setAccess, members: setMembers, pending: setPending }, err => { console.error(err); setAccessError(errorMessage(err)); }),
    [fleetId],
  );

  const loading = loaded.size < COLLECTIONS.length + 1 && !error;

  // Keep what each driver's login may see and do in step with the fleet.
  useEffect(() => {
    if (loading || error || !fleet) return;
    for (const current of access) {
      const driver = data.drivers.find(d => d.id === current.id);
      if (!driver) continue;
      const wanted = buildAccess(driver, data.vehicles, fleet.name);
      if (!sameAccess(current, wanted)) writeAccess(fleetId, driver.id, wanted).catch(err => { console.error(err); setAccessError(errorMessage(err)); });
    }
  }, [fleetId, loading, error, fleet, access, data.drivers, data.vehicles]);

  const save = useCallback(async (action: () => Promise<SaveResult>, successMessage: string) => {
    try {
      const result = await action();
      notify(result === 'queued' ? `${successMessage} (offline — will sync when you reconnect)` : successMessage);
      return true;
    } catch (err) {
      notify(errorMessage(err), 'error');
      return false;
    }
  }, [notify]);

  const value = useMemo<DataState>(() => ({
    fleetId,
    fleet,
    vehicles: data.vehicles,
    drivers: data.drivers,
    entries: data.daily_entries,
    maintenance: data.maintenance,
    fees: data.fees,
    members,
    pending,
    accessError,
    loading,
    error,
    serviceIntervalKm: fleet?.serviceIntervalKm || 10000,
    notify,
    save,
    add: (name, item) => addItem(fleetId, name, item),
    update: (name, id, item) => updateItem(fleetId, name, id, item),
    remove: (name, id) => deleteItem(fleetId, name, id),
    updateFleetSettings: item => updateFleet(fleetId, item),
  }), [fleetId, fleet, data, members, pending, accessError, loading, error, notify, save]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
