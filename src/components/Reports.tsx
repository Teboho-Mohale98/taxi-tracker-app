import { useState, useEffect, useCallback } from 'react';
import type { Driver, DailyEntry, MaintenanceRecord } from '../types';
import { fetchDrivers, fetchEntries, fetchMaintenance } from '../store/FirebaseStore';
import { formatCurrency, formatDate, getStartOfWeek, getEndOfWeek } from '../utils';

interface ReportsProps {
  showNotification: (message: string, type?: 'success' | 'error') => void;
}

export function Reports({ showNotification }: ReportsProps) {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [entries, setEntries] = useState<DailyEntry[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [currentWeekStart, setCurrentWeekStart] = useState(() => getStartOfWeek(new Date()));

  const loadData = useCallback(async () => {
    const [d, e, m] = await Promise.all([fetchDrivers(), fetchEntries(), fetchMaintenance()]);
    setDrivers(d);
    setEntries(e);
    setMaintenance(m);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const weekEnd = getEndOfWeek(currentWeekStart);
  const activeDrivers = drivers.filter(d => d.isActive);

  const weekEntries = entries.filter(e => {
    const d = new Date(e.date);
    return d >= currentWeekStart && d <= weekEnd;
  });

  const weekMaintenance = maintenance.filter(m => {
    const d = new Date(m.date);
    return d >= currentWeekStart && d <= weekEnd;
  });

  const totalCashBrought = weekEntries.reduce((sum, e) => sum + (e.cashBrought || 0), 0);
  const totalEarnings = weekEntries.reduce((sum, e) => sum + e.amountMade, 0);
  const totalFuel = weekEntries.reduce((sum, e) => sum + e.fuelCost, 0);
  const totalMaint = weekMaintenance.reduce((sum, m) => sum + m.cost, 0);
  const netProfit = totalEarnings - totalFuel - totalMaint;

  const previousWeek = () => { const p = new Date(currentWeekStart); p.setDate(p.getDate() - 7); setCurrentWeekStart(p); };
  const nextWeek = () => { const n = new Date(currentWeekStart); n.setDate(n.getDate() + 7); setCurrentWeekStart(n); };
  const goToCurrentWeek = () => setCurrentWeekStart(getStartOfWeek(new Date()));

  const exportToCSV = () => {
    if (weekEntries.length === 0) { showNotification('No data to export for this week', 'error'); return; }
    const csv = [
      ['Driver Name', 'Taxi Number', 'Date', 'Cash Brought In', 'Amount Made', 'Fuel Cost', 'Fuel Type', 'Net Profit', 'Notes'],
      ...weekEntries.map(e => [e.driverName, e.taxiNumber, formatDate(e.date), String(e.cashBrought || 0), String(e.amountMade), String(e.fuelCost), e.fuelType, String(e.amountMade - e.fuelCost), e.notes || '']),
    ].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `taxi-tracker-report-${formatDate(currentWeekStart)}.csv`; a.click();
    window.URL.revokeObjectURL(url);
    showNotification('CSV exported successfully!');
  };

  return (
    <>
      <div className="screen-header"><h2>Weekly Reports</h2></div>

      <div className="card week-selector">
        <button onClick={previousWeek}>◀ Previous</button>
        <span>{formatDate(currentWeekStart)} - {formatDate(weekEnd)}</span>
        <button onClick={nextWeek}>Next ▶</button>
        <button onClick={goToCurrentWeek}>Current Week</button>
      </div>

      <div className="card">
        <h3>Weekly Summary</h3>
        <div className="summary-row"><span className="summary-label">Total Cash Brought In:</span><span className="summary-value" style={{ color: 'var(--primary-color)', fontWeight: 'bold' }}>{formatCurrency(totalCashBrought)}</span></div>
        <div className="summary-row"><span className="summary-label">Total Earnings:</span><span className="summary-value" style={{ color: 'var(--success-color)' }}>{formatCurrency(totalEarnings)}</span></div>
        <div className="summary-row"><span className="summary-label">Total Fuel:</span><span className="summary-value">{formatCurrency(totalFuel)}</span></div>
        <div className="summary-row"><span className="summary-label">Total Maintenance:</span><span className="summary-value">{formatCurrency(totalMaint)}</span></div>
        <div className="summary-row"><span className="summary-label">Net Profit:</span><span className="summary-value" style={{ color: netProfit >= 0 ? 'var(--success-color)' : 'var(--error-color)' }}>{formatCurrency(netProfit)}</span></div>
      </div>

      <div className="card">
        <h3>Driver Performance</h3>
        {activeDrivers.length === 0 ? (
          <div className="empty-state"><div className="empty-state-icon">👥</div><p>No drivers to display.</p></div>
        ) : (
          activeDrivers.map(driver => {
            const driverEntries = weekEntries.filter(e => e.driverId === driver.id);
            const daysWorked = new Set(driverEntries.map(e => e.date)).size;
            const dCash = driverEntries.reduce((s, e) => s + (e.cashBrought || 0), 0);
            const dEarn = driverEntries.reduce((s, e) => s + e.amountMade, 0);
            const dFuel = driverEntries.reduce((s, e) => s + e.fuelCost, 0);
            const dNet = dEarn - dFuel;
            const avg = daysWorked > 0 ? dEarn / daysWorked : 0;
            return (
              <details key={driver.id} className="driver-performance">
                <summary className="driver-header">
                  <div className="driver-header-info">
                    <h4>{driver.name} - {driver.taxiNumber}</h4>
                    <p>Cash Brought: {formatCurrency(dCash)} | Days: {daysWorked} | Net: {formatCurrency(dNet)}</p>
                  </div>
                </summary>
                <div className="driver-details-content">
                  <div className="detail-row"><span>Total Cash Brought In:</span><span style={{ color: 'var(--primary-color)', fontWeight: 'bold' }}>{formatCurrency(dCash)}</span></div>
                  <div className="detail-row"><span>Total Earnings:</span><span style={{ color: 'var(--success-color)' }}>{formatCurrency(dEarn)}</span></div>
                  <div className="detail-row"><span>Total Fuel:</span><span>{formatCurrency(dFuel)}</span></div>
                  <div className="detail-row"><span>Net Profit:</span><span style={{ color: dNet >= 0 ? 'var(--success-color)' : 'var(--error-color)' }}>{formatCurrency(dNet)}</span></div>
                  <div className="detail-row"><span>Days Worked:</span><span>{daysWorked}</span></div>
                  <div className="detail-row"><span>Average per Day:</span><span>{formatCurrency(avg)}</span></div>
                </div>
              </details>
            );
          })
        )}
      </div>

      <div className="export-buttons">
        <button className="btn btn-secondary" onClick={exportToCSV}>📊 Export to CSV</button>
      </div>
    </>
  );
}
