import { useMemo, useState } from 'react';
import { useData } from '../store/DataContext';
import { buildReport, dayExpenses, presetPeriod, PRESETS, type Period, type PresetKey } from '../utils/report';
import { downloadFile, feeLabel, formatCurrency, formatDate, toCsv } from '../utils';

export function Reports() {
  const { fleet, vehicles, drivers, entries, maintenance, fees, notify } = useData();
  const [preset, setPreset] = useState<PresetKey>('this-month');
  const [custom, setCustom] = useState<Period>(() => ({ ...presetPeriod('this-month'), label: 'Custom' }));

  const period = preset === 'custom' ? custom : presetPeriod(preset);
  const customInvalid = preset === 'custom' && (!custom.from || !custom.to || custom.from > custom.to);

  const report = useMemo(
    () => buildReport(period, { vehicles, drivers, entries, maintenance, fees }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period.from, period.to, vehicles, drivers, entries, maintenance, fees],
  );
  const t = report.totals;
  const rangeText = `${formatDate(period.from)} – ${formatDate(period.to)}`;
  const fileStem = `taxi-tracker_${period.from}_to_${period.to}`;

  const exportCsv = () => {
    if (report.entries.length + report.maintenance.length + report.fees.length === 0) {
      notify('Nothing to export for this period', 'error');
      return;
    }
    const rows: (string | number)[][] = [
      [fleet?.name ?? 'Fleet', `Report ${rangeText}`],
      [],
      ['SUMMARY'],
      ['Total made (hard cash + day expenses)', t.takings.toFixed(2)],
      ['Hard cash brought in', t.cashIn.toFixed(2)],
      ['Target', t.target.toFixed(2)],
      ['Shortfall', t.shortfall.toFixed(2)],
      ['Fuel', t.fuel.toFixed(2)],
      ['Other day expenses', t.otherExpenses.toFixed(2)],
      ['Maintenance', t.maintenance.toFixed(2)],
      ['Fees & fixed costs', t.fees.toFixed(2)],
      ['Net profit', t.net.toFixed(2)],
      [],
      ['BY TAXI'],
      ['Registration', 'Total made', 'Fuel', 'Other day expenses', 'Hard cash', 'Maintenance', 'Fees', 'Net profit'],
      ...report.byVehicle.map(({ vehicle, totals: v }) => [vehicle.registration, v.takings.toFixed(2), v.fuel.toFixed(2), v.otherExpenses.toFixed(2), v.cashIn.toFixed(2), v.maintenance.toFixed(2), v.fees.toFixed(2), v.net.toFixed(2)]),
      ['Whole-fleet fees', '', '', '', '', '', report.sharedFees.toFixed(2), (-report.sharedFees).toFixed(2)],
      [],
      ['BY DRIVER'],
      ['Driver', 'Days worked', 'Hard cash', 'Target', 'Shortfall', 'Day expenses', 'Total made', 'Average hard cash per day'],
      ...report.byDriver.map(({ driver, totals: d }) => [driver.name, d.daysWorked, d.cashIn.toFixed(2), d.target.toFixed(2), d.shortfall.toFixed(2), (d.fuel + d.otherExpenses).toFixed(2), d.takings.toFixed(2), (d.daysWorked ? d.cashIn / d.daysWorked : 0).toFixed(2)]),
      [],
      ['DAILY ENTRIES'],
      ['Date', 'Driver', 'Taxi', 'Hard cash', 'Target', 'Shortfall', 'Fuel', 'Fuel type', 'Other expenses', 'Other expenses for', 'Total made', 'Odometer', 'Notes'],
      ...[...report.entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => [
        e.date, e.driverName, e.vehicleReg, e.cashBrought.toFixed(2), (e.target || 0).toFixed(2),
        Math.max(0, (e.target || 0) - e.cashBrought).toFixed(2), e.fuelCost.toFixed(2), e.fuelType,
        (e.otherExpenses ?? 0).toFixed(2), e.otherExpensesNote ?? '', (e.cashBrought + dayExpenses(e)).toFixed(2), e.odometerKm || '', e.notes,
      ]),
      [],
      ['MAINTENANCE'],
      ['Date', 'Taxi', 'Type', 'Cost', 'Notes'],
      ...report.maintenance.map(m => [m.date, m.vehicleReg, m.type, m.cost.toFixed(2), m.notes]),
      [],
      ['FEES & FIXED COSTS'],
      ['Date', 'Applies to', 'Type', 'Amount', 'Notes'],
      ...report.fees.map(f => [f.date, f.vehicleReg || 'Whole fleet', feeLabel(f.type), f.amount.toFixed(2), f.notes]),
    ];
    downloadFile(`${fileStem}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
    notify('Report downloaded — open it in Excel or Google Sheets');
  };

  const exportPdf = () => {
    const previous = document.title;
    document.title = fileStem; // becomes the suggested PDF file name
    window.print();
    document.title = previous;
  };

  return (
    <div className="report">
      <div className="screen-header">
        <h2>Reports</h2>
        <div className="report-actions no-print">
          <button className="btn btn-secondary" onClick={exportCsv} disabled={customInvalid}>⬇ Excel (CSV)</button>
          <button className="btn btn-secondary" onClick={exportPdf} disabled={customInvalid}>🖨 Print / PDF</button>
        </div>
      </div>

      <div className="print-only print-title">
        <h1>{fleet?.name ?? 'Fleet'} — Fleet report</h1>
        <p>{rangeText}</p>
      </div>

      <div className="card period-picker no-print">
        <div className="preset-row">
          {PRESETS.map(p => (
            <button key={p.key} className={`pill ${preset === p.key ? 'active' : ''}`} onClick={() => setPreset(p.key)}>{p.label}</button>
          ))}
        </div>
        {preset === 'custom' ? (
          <div className="form-row">
            <div className="form-group"><label>From</label><input type="date" value={custom.from} onChange={e => setCustom({ ...custom, from: e.target.value })} /></div>
            <div className="form-group"><label>To</label><input type="date" value={custom.to} onChange={e => setCustom({ ...custom, to: e.target.value })} /></div>
          </div>
        ) : (
          <div className="muted">{rangeText}</div>
        )}
        {customInvalid && <div className="field-error">The start date must be on or before the end date.</div>}
      </div>

      {!customInvalid && (
        <>
          <div className="summary-cards">
            <Stat label="Hard cash brought in" value={formatCurrency(t.cashIn)} tone="success" />
            <Stat label="Total made" value={formatCurrency(t.takings)} hint="Hard cash + day's expenses" />
            <Stat label="Shortfall vs target" value={formatCurrency(t.shortfall)} tone={t.shortfall > 0 ? 'error' : undefined} hint={t.target ? `${Math.round((t.cashIn / t.target) * 100)}% of target` : 'No targets set'} />
            <Stat label="Fuel" value={formatCurrency(t.fuel)} />
            <Stat label="Other day expenses" value={formatCurrency(t.otherExpenses)} />
            <Stat label="Maintenance" value={formatCurrency(t.maintenance)} />
            <Stat label="Fees & fixed costs" value={formatCurrency(t.fees)} />
            <Stat label="Net profit" value={formatCurrency(t.net)} tone={t.net >= 0 ? 'success' : 'error'} hint="Total made − all costs" />
          </div>

          <div className="card">
            <h3>Profit by taxi</h3>
            {report.byVehicle.length === 0 ? <p className="muted">No taxis yet.</p> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Taxi</th><th>Total made</th><th>Fuel</th><th>Other day expenses</th><th>Hard cash</th><th>Maintenance</th><th>Fees</th><th>Net profit</th></tr></thead>
                  <tbody>
                    {report.byVehicle.map(({ vehicle, totals: v }) => (
                      <tr key={vehicle.id}>
                        <td><strong>{vehicle.registration}</strong>{vehicle.route && <div className="muted small">{vehicle.route}</div>}</td>
                        <td>{formatCurrency(v.takings)}</td><td>{formatCurrency(v.fuel)}</td><td>{formatCurrency(v.otherExpenses)}</td><td>{formatCurrency(v.cashIn)}</td><td>{formatCurrency(v.maintenance)}</td><td>{formatCurrency(v.fees)}</td>
                        <td className={v.net >= 0 ? 'text-success' : 'text-error'}><strong>{formatCurrency(v.net)}</strong></td>
                      </tr>
                    ))}
                    {report.sharedFees > 0 && (
                      <tr className="muted"><td>Whole-fleet fees</td><td /><td /><td /><td /><td /><td>{formatCurrency(report.sharedFees)}</td><td className="text-error">{formatCurrency(-report.sharedFees)}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h3>Driver performance</h3>
            {report.byDriver.length === 0 ? <p className="muted">No drivers yet.</p> : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Driver</th><th>Days</th><th>Hard cash</th><th>Target</th><th>Shortfall</th><th>Day's expenses</th><th>Total made</th><th>Avg cash / day</th></tr></thead>
                  <tbody>
                    {report.byDriver.map(({ driver, totals: d }) => (
                      <tr key={driver.id}>
                        <td><strong>{driver.name}</strong></td>
                        <td>{d.daysWorked}</td>
                        <td>{formatCurrency(d.cashIn)}</td>
                        <td>{d.target ? formatCurrency(d.target) : '—'}</td>
                        <td className={d.shortfall > 0 ? 'text-error' : ''}>{formatCurrency(d.shortfall)}</td>
                        <td>{formatCurrency(d.fuel + d.otherExpenses)}</td>
                        <td>{formatCurrency(d.takings)}</td>
                        <td>{formatCurrency(d.daysWorked ? d.cashIn / d.daysWorked : 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: 'success' | 'warning' | 'error'; hint?: string }) {
  return (
    <div className="card stat-card">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone ?? ''}`}>{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}
