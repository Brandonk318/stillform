import { useMemo } from 'react';
import { EXERCISE_MAP, HUB_META } from '../data/exercises';
import { todayIsoDate } from '../services/format';
import type { CategoryHub, SessionHistoryItem, WellnessDayLog } from '../types/domain';

type MuscleCoverageRingProps = {
  coveredCount: number;
  total?: number;
  size?: number;
  label?: string;
};

export function MuscleCoverageRing({
  coveredCount,
  total = 57,
  size = 112,
  label = 'of 57 muscles',
}: MuscleCoverageRingProps) {
  const safeTotal = Math.max(1, total);
  const safeCount = Math.max(0, Math.min(safeTotal, Math.round(coveredCount)));
  const ratio = safeCount / safeTotal;
  const pct = Math.round(ratio * 100);

  const strokeWidth = Math.max(6, Math.round(size * 0.088));
  const center = size / 2;
  const radius = center - strokeWidth / 2 - 1;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const valueFontSize = Math.max(18, Math.round(size * 0.27));
  const subFontSize = Math.max(10, Math.round(size * 0.1));
  const showPctInside = size >= 96;

  return (
    <div className="analytics-ring">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${safeCount} ${label} (${pct}%)`}
        className="analytics-ring-svg"
      >
        <title>{`${safeCount} ${label} (${pct}%)`}</title>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="analytics-ring-track"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
          className={`analytics-ring-arc ${safeCount === 0 ? 'is-empty' : ''}`}
        />
        <text
          x={center}
          y={showPctInside ? center + valueFontSize * 0.16 : center + valueFontSize * 0.34}
          textAnchor="middle"
          fontSize={valueFontSize}
          className="analytics-ring-value"
        >
          {safeCount}
        </text>
        {showPctInside && (
          <text
            x={center}
            y={center + valueFontSize * 0.16 + subFontSize + 5}
            textAnchor="middle"
            fontSize={subFontSize}
            className="analytics-ring-pct"
          >
            {`${pct}%`}
          </text>
        )}
      </svg>
      {label && <span className="analytics-ring-label">{label}</span>}
    </div>
  );
}

type WeeklyMinutesChartProps = {
  wellnessLogs: Record<string, WellnessDayLog>;
};

type WeekBucket = {
  key: string;
  startLabel: string;
  rangeLabel: string;
  minutes: number;
  sessions: number;
  isCurrent: boolean;
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonthDay(d: Date): string {
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function niceAxisMax(rawMax: number): number {
  if (rawMax <= 0) return 30;
  if (rawMax <= 30) return Math.ceil(rawMax / 10) * 10;
  if (rawMax <= 100) return Math.ceil(rawMax / 20) * 20;
  if (rawMax <= 300) return Math.ceil(rawMax / 50) * 50;
  return Math.ceil(rawMax / 100) * 100;
}

export function WeeklyMinutesChart({ wellnessLogs }: WeeklyMinutesChartProps) {
  const { buckets, totalMinutes, activeWeeks, yMax, peakMinutes } = useMemo(() => {
    const anchor = new Date(`${todayIsoDate()}T12:00:00`);
    const dayOfWeekMon = (anchor.getDay() + 6) % 7;
    const currentWeekStart = new Date(anchor);
    currentWeekStart.setDate(currentWeekStart.getDate() - dayOfWeekMon);

    const out: WeekBucket[] = [];
    let sumAll = 0;
    let active = 0;
    let peak = 0;

    for (let w = 0; w < 12; w++) {
      const start = new Date(currentWeekStart);
      start.setDate(start.getDate() - (11 - w) * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);

      let mins = 0;
      let sess = 0;
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(cur.getDate() + d);
        const log = wellnessLogs[toLocalIso(cur)];
        if (log) {
          mins += Math.max(0, log.minutesPracticed || 0);
          sess += Math.max(0, log.sessionsCompleted || 0);
        }
      }

      sumAll += mins;
      if (mins > 0) active++;
      if (mins > peak) peak = mins;

      out.push({
        key: toLocalIso(start),
        startLabel: formatMonthDay(start),
        rangeLabel: `${formatMonthDay(start)} – ${formatMonthDay(end)}`,
        minutes: mins,
        sessions: sess,
        isCurrent: w === 11,
      });
    }

    return {
      buckets: out,
      totalMinutes: sumAll,
      activeWeeks: active,
      yMax: niceAxisMax(peak),
      peakMinutes: peak,
    };
  }, [wellnessLogs]);

  const width = 420;
  const height = 152;
  const padTop = 14;
  const padRight = 8;
  const padBottom = 26;
  const padLeft = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotW = plotW / 12;
  const barW = 18;
  const baselineY = padTop + plotH;
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const ariaSummary =
    totalMinutes === 0
      ? 'Weekly practice minutes over the last 12 weeks: 0 minutes logged so far.'
      : `Weekly practice minutes over the last 12 weeks: ${totalMinutes} total minutes across ${activeWeeks} active weeks, peaking at ${peakMinutes} minutes in one week.`;

  return (
    <div className="analytics-weekly">
      <div className="analytics-head">
        <div>
          <p className="eyebrow">12-week cadence</p>
          <h3 className="analytics-title">Weekly minutes</h3>
        </div>
        <div className="analytics-summary tabular">
          <span className="analytics-summary-strong">{`${totalMinutes} min`}</span>
          <span className="analytics-summary-sub">{`${activeWeeks} of 12 active wks`}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaSummary}
        className="analytics-weekly-svg"
      >
        <title>{ariaSummary}</title>
        {yTicks.map((tick) => {
          const y = baselineY - (tick / yMax) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className={tick === 0 ? 'analytics-axis-base' : 'analytics-axis-grid'}
              />
              <text x={padLeft - 7} y={y + 3.5} textAnchor="end" className="analytics-axis-label">
                {tick}
              </text>
            </g>
          );
        })}

        {buckets.map((bucket, idx) => {
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const hasMins = bucket.minutes > 0;
          const barH = hasMins ? Math.max(6, (bucket.minutes / yMax) * plotH) : 3;
          const y = baselineY - barH;
          const showLabel = idx === 0 || idx === 3 || idx === 6 || idx === 9 || idx === 11;
          const sessionWord = bucket.sessions === 1 ? 'session' : 'sessions';
          const tooltip = `${bucket.rangeLabel}: ${bucket.minutes} min (${bucket.sessions} ${sessionWord})`;

          return (
            <g key={bucket.key} className="analytics-bar-group">
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={hasMins ? 4 : 1.5}
                className={
                  !hasMins
                    ? 'analytics-bar is-zero'
                    : bucket.isCurrent
                      ? 'analytics-bar is-current'
                      : 'analytics-bar is-active'
                }
              >
                <title>{tooltip}</title>
              </rect>
              {showLabel && (
                <text
                  x={x + barW / 2}
                  y={height - 7}
                  textAnchor={idx === 11 ? 'end' : idx === 0 ? 'start' : 'middle'}
                  dx={idx === 11 ? barW / 2 : idx === 0 ? -barW / 2 : 0}
                  className={`analytics-axis-label ${bucket.isCurrent ? 'is-current' : ''}`}
                >
                  {bucket.isCurrent ? 'This wk' : bucket.startLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {totalMinutes === 0 ? (
        <p className="analytics-empty-note">
          No practiced minutes logged yet. Complete any routine to chart your 12-week rhythm.
        </p>
      ) : (
        <div className="analytics-inline-legend" aria-hidden="true">
          <span className="analytics-inline-legend-item">
            <span className="analytics-dot is-sage" /> Earlier weeks
          </span>
          <span className="analytics-inline-legend-item">
            <span className="analytics-dot is-accent" /> Current week
          </span>
        </div>
      )}
    </div>
  );
}

type ModalitySplitBarProps = {
  history: SessionHistoryItem[];
};

const HUB_ORDER: CategoryHub[] = ['facial', 'bed', 'chair', 'yoga'];

function resolveHistoryHub(item: SessionHistoryItem): CategoryHub {
  if (item.hub && HUB_META[item.hub]) return item.hub;
  const firstEx = item.exerciseIds[0] ? EXERCISE_MAP[item.exerciseIds[0]] : undefined;
  return firstEx?.hub ?? 'facial';
}

export function ModalitySplitBar({ history }: ModalitySplitBarProps) {
  const { segments, total } = useMemo(() => {
    const counts: Record<CategoryHub, number> = {
      facial: 0,
      bed: 0,
      chair: 0,
      yoga: 0,
    };
    for (const item of history) {
      counts[resolveHistoryHub(item)] += 1;
    }
    const countTotal = history.length;

    // Largest-remainder rounding so percentages sum to 100% whenever total > 0
    const raw = HUB_ORDER.map((hub) => {
      const exact = countTotal > 0 ? (counts[hub] / countTotal) * 100 : 0;
      const floor = Math.floor(exact);
      return { hub, count: counts[hub], floor, rem: exact - floor };
    });

    if (countTotal > 0) {
      let remaining = 100 - raw.reduce((s, r) => s + r.floor, 0);
      const ranked = [...raw].sort((a, b) => b.rem - a.rem);
      for (const entry of ranked) {
        if (remaining <= 0) break;
        if (entry.count > 0) {
          entry.floor += 1;
          remaining -= 1;
        }
      }
    }

    return {
      total: countTotal,
      segments: raw.map((r) => ({
        hub: r.hub,
        label: HUB_META[r.hub].shortTitle,
        count: r.count,
        pct: r.floor,
      })),
    };
  }, [history]);

  const ariaLabel =
    total === 0
      ? 'Session split across modalities: no completed sessions yet.'
      : `Session split across ${total} sessions: ${segments
          .filter((s) => s.count > 0)
          .map((s) => `${s.label} ${s.pct}%`)
          .join(', ')}.`;

  return (
    <div className="analytics-split">
      <div className="analytics-head">
        <div>
          <p className="eyebrow">Practice mix</p>
          <h3 className="analytics-title">Modality share</h3>
        </div>
        <span className="analytics-summary-sub tabular">
          {`${total} ${total === 1 ? 'session' : 'sessions'}`}
        </span>
      </div>

      <div className="analytics-split-track" role="img" aria-label={ariaLabel}>
        {total === 0 ? (
          <div className="analytics-split-empty" />
        ) : (
          segments
            .filter((s) => s.count > 0)
            .map((seg) => (
              <div
                key={seg.hub}
                className={`analytics-split-seg is-${seg.hub}`}
                style={{ flexGrow: seg.count }}
                title={`${seg.label}: ${seg.pct}% (${seg.count})`}
              />
            ))
        )}
      </div>

      <ul className="analytics-split-legend">
        {segments.map((seg) => (
          <li key={seg.hub} className="analytics-split-item">
            <span className="analytics-split-name">
              <span className={`analytics-dot is-${seg.hub}`} aria-hidden="true" />
              {seg.label}
            </span>
            <span className="analytics-split-val tabular">
              {`${seg.pct}%`}
              <span className="analytics-split-count">{` (${seg.count})`}</span>
            </span>
          </li>
        ))}
      </ul>

      {total === 0 && (
        <p className="analytics-empty-note">
          Complete sessions across hubs to see your balance between sculpting, bed, chair, and restorative care.
        </p>
      )}
    </div>
  );
}
