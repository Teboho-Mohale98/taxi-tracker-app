import { useMemo } from 'react';
import { Bar } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip } from 'chart.js';
import type { Screen, Vehicle } from '../types';
import { useData } from '../store/DataContext';
import { buildReport, dailySeries, presetPeriod } from '../utils/report';
import { complianceAlerts, expiryText, formatCurrency, isServiceDue, kmSinceService, parseDate, today } from '../utils';
import { Stat } from './Reports';
import { TaxiGraphs } from './TaxiGraphs';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export function Dashboard({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const { fleet, vehicles, drivers, entries, maintenance, fees, pending, serviceIntervalKm, update, save } = useData();

  const period = presetPeriod('this-week');
  const report = useMemo(
    () => buildReport(period, { vehicles, drivers, entries, maintenance, fees }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period.from, vehicles, drivers, entries, maintenance, fees],
  );
  const t = report.totals;

  const activeVehicles = vehicles.filter(v => v.isActive);
  const activeDrivers = drivers.filter(d => d.isActive);
  const serviceDue = activeVehicles.filter(v => isServiceDue(v, serviceIntervalKm));
  const compliance = complianceAlerts(activeVehicles);
  const todayStr = today();
  const missingToday = activeDrivers.filter(d => d.vehicleId && ![...entries, ...pending].some(e => e.driverId === d.id && e.date === todayStr));

  const series = dailySeries(report.entries, period);
  const chartData = {
    labels: series.map(s => parseDate(s.date).toLocaleDateString('en-ZA', { weekday: 'short' })),
    datasets: [{ label: 'Hard cash', data: series.map(s => s.cashIn), backgroundColor: 'rgba(255, 193, 7, 0.75)', borderRadius: 6 }],
  };
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c: { parsed: { y: number | null } }) => formatCurrency(c.parsed.y ?? 0) } } },
    scales: { y: { beginAtZero: true, ticks: { callback: (v: string | number) => `R${Number(v).toLocaleString()}` } } },
  };

  const markServiced = (v: Vehicle) =>
    save(() => update('vehicles', v.id, { lastServiceKm: v.odometerKm }), `${v.registration} marked as serviced`);

  // First-run checklist so a new customer knows what to do.
  if (activeVehicles.length === 0 || activeDrivers.length === 0) {
    return (
      <>
        <div className="screen-header"><h2>Welcome{fleet?.name ? `, ${fleet.name}` : ''} 👋</h2></div>
        <div className="card onboarding">
          <h3>Get your fleet set up in 3 steps</h3>
          <ol className="steps">
            <li className={activeVehicles.length ? 'done' : ''}>
              <div><strong>Add your taxis</strong><p>Registration, odometer and licence-disc, roadworthy and insurance expiry dates.</p></div>
              <button className="btn btn-primary btn-small" onClick={() => onNavigate('fleet')}>{activeVehicles.length ? 'Done ✓' : 'Add taxi'}</button>
            </li>
            <li className={activeDrivers.length ? 'done' : ''}>
              <div><strong>Add your drivers</strong><p>Assign each driver to a taxi and set their daily target.</p></div>
              <button className="btn btn-primary btn-small" onClick={() => onNavigate('fleet')}>{activeDrivers.length ? 'Done ✓' : 'Add driver'}</button>
            </li>
            <li>
              <div><strong>Capture the daily cash-in</strong><p>Every evening, record the hard cash each driver brought in, and the petrol and other expenses used that day.</p></div>
              <button className="btn btn-secondary btn-small" onClick={() => onNavigate('daily-entries')}>Open</button>
            </li>
          </ol>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="screen-header">
        <h2>This week</h2>
        <button className="btn btn-primary" onClick={() => onNavigate('daily-entries')}>+ Capture cash-in</button>
      </div>

      <div className="summary-cards">
        <Stat label="Hard cash brought in" value={formatCurrency(t.cashIn)} tone="success" />
        <Stat label="Total made" value={formatCurrency(t.takings)} hint="Hard cash + day's expenses" />
        <Stat label="Shortfall vs target" value={formatCurrency(t.shortfall)} tone={t.shortfall > 0 ? 'error' : undefined} hint={t.target ? `${Math.round((t.cashIn / t.target) * 100)}% of target` : undefined} />
        <Stat label="Total costs" value={formatCurrency(t.costs)} hint={`Day's expenses ${formatCurrency(t.fuel + t.otherExpenses)} · Maintenance & fees ${formatCurrency(t.maintenance + t.fees)}`} />
        <Stat label="Net profit" value={formatCurrency(t.net)} tone={t.net >= 0 ? 'success' : 'error'} hint="Total made − total costs" />
      </div>

      <div className="two-col">
        <div className="card chart-card">
          <h3>Hard cash per day</h3>
          <div className="chart-box"><Bar data={chartData} options={chartOptions} /></div>
        </div>

        <div className="card">
          <h3>Needs attention</h3>
          {compliance.length === 0 && serviceDue.length === 0 && missingToday.length === 0 && pending.length === 0 ? (
            <p className="muted">All good — nothing needs your attention right now. ✅</p>
          ) : (
            <ul className="alert-list">
              {pending.length > 0 && (
                <li className="alert alert-info">
                  <span><strong>{pending.length}</strong> driver {pending.length === 1 ? 'amount is' : 'amounts are'} waiting for you to confirm</span>
                  <button className="btn btn-small btn-primary" onClick={() => onNavigate('daily-entries')}>Review</button>
                </li>
              )}
              {compliance.map(a => (
                <li key={`${a.vehicle.id}-${a.label}`} className={`alert alert-${a.status === 'expired' ? 'error' : 'warning'}`}>
                  <span><strong>{a.vehicle.registration}</strong> {a.label.toLowerCase()} {expiryText(a.days)}</span>
                </li>
              ))}
              {serviceDue.map(v => (
                <li key={v.id} className="alert alert-warning">
                  <span><strong>{v.registration}</strong> service due — {kmSinceService(v).toLocaleString()} km since last service</span>
                  <button className="btn btn-small btn-warning" onClick={() => markServiced(v)}>Mark serviced</button>
                </li>
              ))}
              {missingToday.length > 0 && (
                <li className="alert alert-info">
                  <span>No cash-in captured today for {missingToday.map(d => d.name).join(', ')}</span>
                  <button className="btn btn-small btn-secondary" onClick={() => onNavigate('daily-entries')}>Capture</button>
                </li>
              )}
            </ul>
          )}
        </div>
      </div>

      <TaxiGraphs />

      <div className="card">
        <h3>Taxis this week</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Taxi</th><th>Hard cash</th><th>Total made</th><th>Costs</th><th>Net profit</th></tr></thead>
            <tbody>
              {report.byVehicle.filter(r => r.vehicle.isActive).map(({ vehicle, totals: v }) => (
                <tr key={vehicle.id}>
                  <td><strong>{vehicle.registration}</strong></td>
                  <td>{formatCurrency(v.cashIn)}</td>
                  <td>{formatCurrency(v.takings)}</td>
                  <td>{formatCurrency(v.costs)}</td>
                  <td className={v.net >= 0 ? 'text-success' : 'text-error'}><strong>{formatCurrency(v.net)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
