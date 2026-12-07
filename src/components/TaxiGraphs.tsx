import { useMemo, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { useData } from '../store/DataContext';
import { buildReport, dailySeries, presetPeriod, PRESETS } from '../utils/report';
import { formatCurrency, formatDate, parseDate } from '../utils';

const CASH = '#D99A00';
const EXPENSES = '#1976D2';
const KEYS = ['this-week', 'last-week', 'this-month', 'last-30'] as const;

/** One small graph per taxi. All share the same scale so they can be compared. */
export function TaxiGraphs() {
  const { vehicles, drivers, entries, maintenance, fees } = useData();
  const [preset, setPreset] = useState<(typeof KEYS)[number]>('this-week');
  const [only, setOnly] = useState('');
  const { from, to } = presetPeriod(preset);

  const taxis = useMemo(() => {
    const period = { from, to, label: '' };
    const report = buildReport(period, { vehicles, drivers, entries, maintenance, fees });
    return report.byVehicle
      .filter(r => r.vehicle.isActive)
      .sort((a, b) => a.vehicle.registration.localeCompare(b.vehicle.registration))
      .map(r => ({ ...r, series: dailySeries(report.entries.filter(e => e.vehicleId === r.vehicle.id), period) }));
  }, [from, to, vehicles, drivers, entries, maintenance, fees]);

  const max = Math.max(100, ...taxis.flatMap(t => t.series.map(s => s.cashIn + s.expenses)));
  const selected = taxis.filter(t => t.vehicle.id === only);
  const shown = selected.length ? selected : taxis;
  const weekly = preset === 'this-week' || preset === 'last-week';

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c: { dataset: { label?: string }; parsed: { y: number | null } }) => `${c.dataset.label}: ${formatCurrency(c.parsed.y ?? 0)}` } },
    },
    scales: {
      x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } },
      y: { stacked: true, beginAtZero: true, suggestedMax: max, ticks: { maxTicksLimit: 5, callback: (v: string | number) => `R${Number(v).toLocaleString()}` } },
    },
  };

  return (
    <section className="taxi-graphs">
      <div className="screen-header"><h2>Graphs by taxi</h2></div>
      <div className="graph-filters">
        <div className="preset-row">
          {KEYS.map(k => (
            <button key={k} className={`pill ${preset === k ? 'active' : ''}`} aria-pressed={preset === k} onClick={() => setPreset(k)}>
              {PRESETS.find(p => p.key === k)!.label}
            </button>
          ))}
        </div>
        <select value={only} onChange={e => setOnly(e.target.value)} aria-label="Choose a taxi">
          <option value="">All taxis</option>
          {taxis.map(t => <option key={t.vehicle.id} value={t.vehicle.id}>{t.vehicle.registration}</option>)}
        </select>
      </div>
      <div className="graph-legend muted">
        <span><i style={{ background: CASH }} /> Hard cash</span>
        <span><i style={{ background: EXPENSES }} /> Day's expenses</span>
        <span>{formatDate(from)} – {formatDate(to)}</span>
      </div>
      <div className={shown.length > 1 ? 'graph-grid' : ''}>
        {shown.map(({ vehicle, totals: t, series }) => (
          <div key={vehicle.id} className="card">
            <h3>{vehicle.registration}{vehicle.route && <span className="muted small"> {vehicle.route}</span>}</h3>
            {t.daysWorked === 0 ? <div className="graph-box graph-empty muted">No cash-ins in this period</div> : (
              <div className="graph-box">
                <Bar
                  aria-label={`${vehicle.registration}: total made ${formatCurrency(t.takings)}, net profit ${formatCurrency(t.net)}`}
                  options={options}
                  data={{
                    labels: series.map(s => parseDate(s.date).toLocaleDateString('en-ZA', weekly ? { weekday: 'short' } : { day: 'numeric', month: 'short' })),
                    datasets: [
                      { label: 'Hard cash', data: series.map(s => s.cashIn), backgroundColor: CASH, maxBarThickness: 24 },
                      {
                        label: "Day's expenses", data: series.map(s => s.expenses), backgroundColor: EXPENSES, maxBarThickness: 24,
                        borderColor: '#fff', borderWidth: { bottom: 2 }, borderSkipped: false, borderRadius: { topLeft: 4, topRight: 4 },
                      },
                    ],
                  }}
                />
              </div>
            )}
            <div className="graph-totals">
              <div><span>Hard cash</span><strong>{formatCurrency(t.cashIn)}</strong></div>
              <div><span>Total made</span><strong>{formatCurrency(t.takings)}</strong></div>
              <div><span>All costs</span><strong>{formatCurrency(t.costs)}</strong></div>
              <div><span>Net profit</span><strong className={t.net >= 0 ? 'text-success' : 'text-error'}>{formatCurrency(t.net)}</strong></div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
