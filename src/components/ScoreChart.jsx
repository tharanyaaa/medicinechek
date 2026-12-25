import React, { useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts';

export default function ScoreChart({ breakdown = [] }) {
  const [mode, setMode] = useState('radar');

  const data = breakdown.map((item) => ({
    name: item.label.replace(' / GS1', ''),
    pct: item.pct,
    score: item.score,
    max: item.maxScore,
    status: item.status,
  }));

  const colorOf = (status) =>
    status === 'good' ? '#0d9488' : status === 'warn' ? '#d97706' : '#dc2626';

  return (
    <div>
      <div className="flex items-center justify-end gap-1 mb-3">
        <button
          type="button"
          onClick={() => setMode('radar')}
          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
            mode === 'radar' ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Radar
        </button>
        <button
          type="button"
          onClick={() => setMode('bar')}
          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
            mode === 'bar' ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Bars
        </button>
      </div>

      <div className="w-full h-64">
        <ResponsiveContainer width="100%" height="100%">
          {mode === 'radar' ? (
            <RadarChart data={data} outerRadius="72%">
              <PolarGrid stroke="#cbd5e1" />
              <PolarAngleAxis dataKey="name" tick={{ fill: '#334155', fontSize: 11 }} />
              <Tooltip
                formatter={(val, _n, props) => [`${val}% (${props.payload.score}/${props.payload.max})`, 'Signal']}
              />
              <Radar
                name="Trust"
                dataKey="pct"
                stroke="#0f766e"
                fill="#14b8a6"
                fillOpacity={0.38}
                strokeWidth={2}
              />
            </RadarChart>
          ) : (
            <BarChart data={data} layout="vertical" margin={{ left: 10, right: 18 }}>
              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
              <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 11, fill: '#334155' }} />
              <Tooltip
                formatter={(val, _n, props) => [`${val}% (${props.payload.score}/${props.payload.max})`, 'Signal']}
              />
              <Bar dataKey="pct" radius={[0, 6, 6, 0]}>
                {data.map((entry, idx) => (
                  <Cell key={idx} fill={colorOf(entry.status)} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
