import { db } from '../firebase';
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
} from 'firebase/firestore';
import type { Driver, DailyEntry, MaintenanceRecord } from '../types';

const driversCol = collection(db, 'drivers');
const entriesCol = collection(db, 'daily_entries');
const maintenanceCol = collection(db, 'maintenance');

// Drivers
export async function fetchDrivers(): Promise<Driver[]> {
  const snap = await getDocs(query(driversCol, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Driver));
}

export async function addDriver(driver: Omit<Driver, 'id'>): Promise<string> {
  const ref = await addDoc(driversCol, driver);
  return ref.id;
}

export async function updateDriver(id: string, data: Partial<Driver>): Promise<void> {
  await updateDoc(doc(db, 'drivers', id), data);
}

export async function deleteDriver(id: string): Promise<void> {
  await deleteDoc(doc(db, 'drivers', id));
}

// Daily Entries
export async function fetchEntries(): Promise<DailyEntry[]> {
  const snap = await getDocs(query(entriesCol, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as DailyEntry));
}

export async function addEntry(entry: Omit<DailyEntry, 'id'>): Promise<string> {
  const ref = await addDoc(entriesCol, entry);
  return ref.id;
}

export async function deleteEntry(id: string): Promise<void> {
  await deleteDoc(doc(db, 'daily_entries', id));
}

// Maintenance
export async function fetchMaintenance(): Promise<MaintenanceRecord[]> {
  const snap = await getDocs(query(maintenanceCol, orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as MaintenanceRecord));
}

export async function addMaintenance(record: Omit<MaintenanceRecord, 'id'>): Promise<string> {
  const ref = await addDoc(maintenanceCol, record);
  return ref.id;
}

export async function deleteMaintenance(id: string): Promise<void> {
  await deleteDoc(doc(db, 'maintenance', id));
}
