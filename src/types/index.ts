/** A fleet belongs to one owner account. Its id is the owner's Firebase Auth uid. */
export interface Fleet {
  name: string;
  ownerUid: string;
  ownerEmail: string;
  serviceIntervalKm: number;
  createdAt: string;
}

export interface Vehicle {
  id: string;
  registration: string;
  description: string; // e.g. "Toyota Quantum 2019"
  route: string;
  odometerKm: number;
  lastServiceKm: number;
  licenceDiscExpiry: string; // yyyy-mm-dd, '' when unknown
  roadworthyExpiry: string;
  insuranceExpiry: string;
  operatingPermitExpiry: string;
  isActive: boolean;
  createdAt: string;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  vehicleId: string; // '' when not assigned
  dailyTarget: number; // amount the driver is expected to bring in per day
  isActive: boolean;
  createdAt: string;
  restrictions?: Restrictions; // what this driver's own login may do
  inviteCode?: string; // the latest invite link, so a new one can cancel it
}

export interface Restrictions {
  todayOnly: boolean;
  ownTaxiOnly: boolean;
  hideTarget: boolean;
}

/**
 * The only fleet settings a driver's login can read. The owner's app keeps it
 * in step with the driver, taxis and fleet name.
 */
export interface DriverAccess {
  id: string; // driver id
  driverName: string;
  fleetName: string;
  isActive: boolean;
  todayOnly: boolean;
  hideTarget: boolean;
  target: number; // 0 when hidden, so it never reaches the driver's phone
  assignedVehicleId: string;
  vehicles: Record<string, string>; // taxi id -> registration the driver may capture for
}

/** Links a driver's sign-in account to one driver in one fleet. */
export interface Member {
  uid: string;
  fleetId: string;
  driverId: string;
  email: string;
  inviteCode: string;
  joinedAt: string;
}

export type FuelType = 'petrol' | 'diesel';

export interface DailyEntry {
  id: string;
  driverId: string;
  driverName: string;
  vehicleId: string;
  vehicleReg: string;
  date: string; // yyyy-mm-dd
  target: number; // driver's target on the day the entry was captured
  cashBrought: number; // hard cash handed over, after the day's expenses were paid from the fares
  fuelCost: number; // paid from the fares during the day
  otherExpenses?: number; // also paid from the fares; missing on older entries
  otherExpensesNote?: string; // what the other expenses were for
  fuelType: FuelType;
  odometerKm: number; // 0 when not captured
  notes: string;
  createdAt: string;
  fromDriver?: boolean; // confirmed from a submission with the same id
}

/** An amount sent in by a driver. It only becomes a DailyEntry once the owner confirms it. */
export interface Submission {
  id: string;
  driverId: string;
  vehicleId: string;
  vehicleReg: string;
  date: string;
  cashBrought: number;
  fuelCost: number;
  fuelType: FuelType;
  otherExpenses: number;
  otherExpensesNote: string;
  odometerKm: number;
  notes: string;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: string;
}

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  vehicleReg: string;
  type: string;
  cost: number;
  date: string;
  notes: string;
  createdAt: string;
}

export type FeeType = 'rank' | 'association' | 'insurance' | 'tracking' | 'finance' | 'other';

export interface Fee {
  id: string;
  vehicleId: string; // '' means the whole fleet
  vehicleReg: string;
  type: FeeType;
  amount: number;
  date: string;
  notes: string;
  createdAt: string;
}

export type Screen = 'dashboard' | 'fleet' | 'daily-entries' | 'costs' | 'reports';

export type NotifyFn = (message: string, type?: 'success' | 'error') => void;
