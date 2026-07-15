import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import type { Student, Teacher, Coordinator, AuditLog, DailyReport } from '../lib/types';
import {
  getAllStudents,
  getAllTeachers,
  getAllCoordinators,
  deleteStudent,
  deleteTeacher,
  addStudent,
  addTeacher,
  addAuditLog,
  getAuditLog,
  getAllDailyReports,
  getDailyReportsByStudent,
  getStudentById,
  updateStudent,
  getCompleteProgressStats,
  getStudentProgressStats
} from '../lib/database';

type Tab =
  | 'students'
  | 'teachers'
  | 'coordinators'
  | 'reports'
  | 'stats'
  | 'add'
  | 'pending'
  | 'dashboard';

const RISK_COLORS: Record<string, string> = { high: '#e74c3c', medium: '#f39c12', low: '#27ae60' };

// ============================================================
// 📊 GRÁFICOS DEL DASHBOARD
// ============================================================

// 1. 🥧 PIE CHART
const PieChart = ({ data, size = 120, showLabels = true }: { data: { label: string; value: number; color: string }[]; size?: number; showLabels?: boolean }) => {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = size / 2 - 10;
  const center = size / 2;
  let currentAngle = 0;

  const slices = data.map((item) => {
    const percentage = (item.value / total) * 100;
    const angle = (item.value / total) * 2 * Math.PI;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angle;
    currentAngle = endAngle;

    const x1 = center + radius * Math.cos(startAngle);
    const y1 = center + radius * Math.sin(startAngle);
    const x2 = center + radius * Math.cos(endAngle);
    const y2 = center + radius * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;

    const pathData = [`M ${center} ${center}`, `L ${x1} ${y1}`, `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`, 'Z'].join(' ');
    return { ...item, percentage, pathData };
  });

  return (
    <div className="flex flex-col items-center">
      <div style={{ width: size, height: size }}>
        <svg width={size} height={size}>
          {slices.map((item, index) => (
            <path key={index} d={item.pathData} fill={item.color} stroke="#fff" strokeWidth="1.5" className="transition-all duration-300 hover:opacity-80 cursor-pointer" />
          ))}
        </svg>
      </div>
      {showLabels && (
        <div className="space-y-0.5 mt-1">
          {slices.map((item, index) => (
            <div key={index} className="flex items-center gap-1 text-[8px]">
              <span className="w-2 h-2 rounded" style={{ background: item.color }} />
              <span className="font-medium">{item.label}</span>
              <span className="text-muted-foreground">{item.percentage.toFixed(0)}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// 2. 📊 HORIZONTAL BAR CHART
const HorizontalBarChart = ({ data, height = 18 }: { data: { label: string; value: number; max: number; color: string }[]; height?: number }) => {
  return (
    <div className="space-y-0.5">
      {data.map((item, index) => {
        const percentage = Math.round((item.value / item.max) * 100);
        return (
          <div key={index} className="flex items-center gap-1">
            <span className="text-[7px] font-medium w-10 text-right truncate">{item.label}</span>
            <div className="flex-1 relative rounded-full overflow-hidden" style={{ height, background: '#e5e7eb' }}>
              <div className="absolute top-0 left-0 h-full rounded-full flex items-center px-1 text-[6px] text-white font-medium transition-all duration-1000" style={{ width: `${percentage}%`, background: item.color, minWidth: percentage > 0 ? '12px' : '0' }}>
                {percentage >= 20 && `${percentage}%`}
              </div>
            </div>
            <span className="text-[6px] text-muted-foreground w-4 text-center">{item.value}</span>
          </div>
        );
      })}
    </div>
  );
};

// 3. 📊 VERTICAL BAR CHART
const VerticalBarChart = ({ data, height = 100, barWidth = 22 }: { data: { label: string; value: number; max: number; color: string }[]; height?: number; barWidth?: number }) => {
  const maxValue = Math.max(...data.map(d => d.value || 1));
  return (
    <div className="flex justify-center items-end gap-1" style={{ height }}>
      {data.map((item, index) => {
        const percentage = (item.value / item.max) * 100;
        const barHeight = Math.max((item.value / maxValue) * (height - 16), 4);
        return (
          <div key={index} className="flex flex-col items-center">
            <div className="relative rounded-t transition-all duration-1000" style={{ height: barHeight, width: barWidth, background: item.color, minHeight: '4px' }}>
              <div className="absolute inset-0 flex items-center justify-center text-[6px] text-white font-medium">{percentage >= 15 && `${Math.round(percentage)}%`}</div>
            </div>
            <span className="text-[6px] text-muted-foreground mt-0.5 text-center max-w-[24px] leading-tight">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
};

// 4. ⭕ PROGRESS RING
const ProgressRing = ({ value, max, label, color, size = 50 }: { value: number; max: number; label: string; color: string; size?: number }) => {
  const percentage = Math.round((value / max) * 100);
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="transform -rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e5e7eb" strokeWidth={strokeWidth} />
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={strokeWidth} strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-1000" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center flex-col">
          <span className="text-[10px] font-bold">{percentage}%</span>
          <span className="text-[5px] text-muted-foreground">{value}/{max}</span>
        </div>
      </div>
      <span className="text-[6px] text-muted-foreground mt-0.5 text-center max-w-[40px] leading-tight">{label}</span>
    </div>
  );
};

// 5. 🌡️ THERMOMETER
const ThermometerChart = ({ value, max, label, color = '#3b82f6', unit = '%', size = 28 }: { value: number; max: number; label: string; color?: string; unit?: string; size?: number }) => {
  const percentage = Math.min((value / max) * 100, 100);
  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size * 2.8 }}>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full h-[60%] bg-muted rounded-full overflow-hidden">
          <div className="absolute bottom-0 left-0 right-0 transition-all duration-1000 rounded-full" style={{ height: `${percentage}%`, background: `linear-gradient(to top, ${color}, ${color}dd)`, borderBottomLeftRadius: '9999px', borderBottomRightRadius: '9999px' }} />
        </div>
        <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-[70%] aspect-square rounded-full bg-muted" style={{ border: `2px solid ${color}` }} />
        <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-[40%] aspect-square rounded-full transition-all duration-1000" style={{ background: color, opacity: percentage / 100 }} />
      </div>
      <div className="mt-0.5 text-center">
        <span className="text-[10px] font-bold" style={{ color }}>{value}{unit}</span>
        <p className="text-[5px] text-muted-foreground max-w-[40px] text-center leading-tight">{label}</p>
      </div>
    </div>
  );
};

// 6. 🚦 TRAFFIC LIGHT
const TrafficLight = ({ status, label, value, max, size = 24 }: { status: 'success' | 'warning' | 'danger'; label: string; value?: number; max?: number; size?: number }) => {
  const colors = { success: 'bg-green-500 shadow-green-500/40', warning: 'bg-yellow-500 shadow-yellow-500/40', danger: 'bg-red-500 shadow-red-500/40' };
  const percentage = value !== undefined && max !== undefined ? Math.round((value / max) * 100) : undefined;
  return (
    <div className="flex flex-col items-center">
      <div className={`rounded-full ${colors[status]} shadow-lg animate-pulse`} style={{ width: size, height: size }} />
      <span className="text-[6px] font-medium mt-0.5 text-center max-w-[40px] leading-tight">{label}</span>
      {percentage !== undefined && <span className="text-[5px] text-muted-foreground">{percentage}%</span>}
    </div>
  );
};

// 7. 🍩 DONUT CHART
const DonutChart = ({ data, size = 80, strokeWidth = 10 }: { data: { label: string; value: number; max: number; color: string }[]; size?: number; strokeWidth?: number }) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {data.map((item, index) => {
        const percentage = Math.round((item.value / item.max) * 100);
        const offset = circumference - (percentage / 100) * circumference;
        return (
          <div key={index} className="flex flex-col items-center">
            <div className="relative" style={{ width: size, height: size }}>
              <svg width={size} height={size} className="transform -rotate-90">
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e5e7eb" strokeWidth={strokeWidth} />
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={item.color} strokeWidth={strokeWidth} strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-1000" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center flex-col">
                <span className="text-[10px] font-bold">{percentage}%</span>
                <span className="text-[5px] text-muted-foreground">{item.value}/{item.max}</span>
              </div>
            </div>
            <span className="text-[6px] mt-0.5 text-center max-w-[40px] font-medium leading-tight">{item.label}</span>
          </div>
        );
      })}
    </div>
  );
};

// 8. 🔥 HEATMAP
const ComplianceHeatmap = ({ data }: { data: { label: string; items: { name: string; status: 'success' | 'warning' | 'danger' }[] }[] }) => {
  const statusColors = { success: 'bg-green-500', warning: 'bg-yellow-500', danger: 'bg-red-500' };
  const statusSymbols = { success: '✓', warning: '!', danger: '✗' };
  return (
    <div className="space-y-0.5">
      {data.map((row, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-1">
          <span className="text-[6px] w-10 text-right font-medium">{row.label}</span>
          <div className="flex gap-0.5">
            {row.items.map((item, colIndex) => (
              <div key={colIndex} className={`w-4 h-4 text-[6px] rounded ${statusColors[item.status]} flex items-center justify-center text-white font-bold`} title={`${row.label}: ${item.name}`}>
                {statusSymbols[item.status]}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

// 9. 🕸️ RADAR CHART
const RadarChart = ({ data, labels, size = 160, maxVal = 5, color = '#3b82f6' }: { data: number[]; labels: string[]; size?: number; maxVal?: number; color?: string }) => {
  const center = size / 2;
  const radius = size / 2 - 20;
  const angleStep = (2 * Math.PI) / labels.length;
  const points = data.map((val, i) => {
    const angle = i * angleStep - Math.PI / 2;
    const r = Math.min((val / maxVal) * radius, radius);
    return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle) };
  });
  const polygonPoints = points.map(p => `${p.x},${p.y}`).join(' ');
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size}>
        {[0.2, 0.4, 0.6, 0.8, 1].map((level, i) => {
          const r = level * radius;
          return <circle key={i} cx={center} cy={center} r={r} fill="none" stroke="#d1d5db" strokeWidth="0.5" strokeDasharray={i === 4 ? 'none' : '2,2'} />;
        })}
        {labels.map((_, i) => {
          const angle = i * angleStep - Math.PI / 2;
          return <line key={i} x1={center} y1={center} x2={center + radius * Math.cos(angle)} y2={center + radius * Math.sin(angle)} stroke="#d1d5db" strokeWidth="0.5" />;
        })}
        <polygon points={polygonPoints} fill={`${color}33`} stroke={color} strokeWidth="1.5" />
        {points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2.5" fill={color} />)}
        {labels.map((label, i) => {
          const angle = i * angleStep - Math.PI / 2;
          const r = radius + 12;
          const x = center + r * Math.cos(angle);
          const y = center + r * Math.sin(angle);
          return <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="5" fill="#6b7280" className="font-medium">{label}</text>;
        })}
      </svg>
    </div>
  );
};

// ============================================================
// 🎛️ SELECTOR DE VISUALIZACIÓN
// ============================================================
const ViewSelector = ({ options, activeView, onChange }: { options: { id: string; label: string; icon: string }[]; activeView: string; onChange: (id: string) => void }) => {
  return (
    <div className="flex gap-0.5 bg-muted/50 rounded-full p-0.5 flex-wrap">
      {options.map((opt) => (
        <button key={opt.id} onClick={() => onChange(opt.id)} className={`px-1.5 py-0.5 text-[7px] rounded-full transition-all ${activeView === opt.id ? 'bg-blue-600 text-white shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}>
          {opt.icon} {opt.label}
        </button>
      ))}
    </div>
  );
};

// ============================================================
// 📊 QUALITY DASHBOARD - COMPONENTE PRINCIPAL
// ============================================================
const QualityDashboard = () => {
  // ============================================================
  // 📋 DATOS - ¡MODIFICA AQUÍ LOS VALORES!
  // ============================================================

  // 🔹 DATOS DE ANÁLISIS (INVEST)
  const INVEST_DATA = {
    barData: [
      { label: 'Correcto', value: 5, max: 5, color: '#27ae60' },
      { label: 'Factible', value: 5, max: 5, color: '#2ecc71' },
      { label: 'Completo', value: 2, max: 5, color: '#f39c12' },
      { label: 'No Ambiguo', value: 2, max: 5, color: '#e74c3c' },
      { label: 'Priorizado', value: 0, max: 5, color: '#c0392b' },
    ],
    pieData: [
      { label: '✅ Cumplen', value: 5, color: '#27ae60' },
      { label: '⚠️ Parcial', value: 2, color: '#f39c12' },
      { label: '❌ No cumplen', value: 2, color: '#e74c3c' },
    ],
    verticalData: [
      { label: 'Correcto', value: 5, max: 5, color: '#27ae60' },
      { label: 'Factible', value: 5, max: 5, color: '#2ecc71' },
      { label: 'Completo', value: 2, max: 5, color: '#f39c12' },
      { label: 'No Amb.', value: 2, max: 5, color: '#e74c3c' },
      { label: 'Prioriz.', value: 0, max: 5, color: '#c0392b' },
    ],
    donutData: [
      { label: 'Correcto', value: 5, max: 5, color: '#27ae60' },
      { label: 'Factible', value: 5, max: 5, color: '#2ecc71' },
      { label: 'Completo', value: 2, max: 5, color: '#f39c12' },
      { label: 'No Ambiguo', value: 2, max: 5, color: '#e74c3c' },
      { label: 'Priorizado', value: 0, max: 5, color: '#c0392b' },
    ],
    heatmapData: [
      { label: 'RF3', items: [{ name: 'Completo', status: 'success' as const }, { name: 'Correcto', status: 'success' as const }, { name: 'Abstracto', status: 'success' as const }, { name: 'Factible', status: 'success' as const }, { name: 'Necesario', status: 'success' as const }, { name: 'Priorizado', status: 'danger' as const }, { name: 'No Ambiguo', status: 'warning' as const }] },
      { label: 'RF4', items: [{ name: 'Completo', status: 'success' as const }, { name: 'Correcto', status: 'success' as const }, { name: 'Abstracto', status: 'success' as const }, { name: 'Factible', status: 'success' as const }, { name: 'Necesario', status: 'success' as const }, { name: 'Priorizado', status: 'danger' as const }, { name: 'No Ambiguo', status: 'warning' as const }] },
      { label: 'RF6', items: [{ name: 'Completo', status: 'danger' as const }, { name: 'Correcto', status: 'success' as const }, { name: 'Abstracto', status: 'success' as const }, { name: 'Factible', status: 'success' as const }, { name: 'Necesario', status: 'success' as const }, { name: 'Priorizado', status: 'danger' as const }, { name: 'No Ambiguo', status: 'danger' as const }] },
      { label: 'RF10', items: [{ name: 'Completo', status: 'danger' as const }, { name: 'Correcto', status: 'success' as const }, { name: 'Abstracto', status: 'success' as const }, { name: 'Factible', status: 'success' as const }, { name: 'Necesario', status: 'success' as const }, { name: 'Priorizado', status: 'danger' as const }, { name: 'No Ambiguo', status: 'danger' as const }] },
      { label: 'RF11', items: [{ name: 'Completo', status: 'danger' as const }, { name: 'Correcto', status: 'success' as const }, { name: 'Abstracto', status: 'success' as const }, { name: 'Factible', status: 'success' as const }, { name: 'Necesario', status: 'success' as const }, { name: 'Priorizado', status: 'danger' as const }, { name: 'No Ambiguo', status: 'success' as const }] },
    ],
    hallazgos: [
      'Ningún requisito tiene prioridad formal asignada',
      'RF6, RF10 y RF11 presentan ambigüedades y falta de detalle',
    ]
  };

  // 🔹 DATOS DE DESARROLLO (ISO/IEC 25010)
  const DEVELOPMENT_DATA = {
    usabilidadBar: [
      { label: 'Inteligibilidad', value: 5, max: 5, color: '#27ae60' },
      { label: 'Aprendizaje', value: 3, max: 5, color: '#f39c12' },
      { label: 'Operabilidad', value: 4, max: 5, color: '#2ecc71' },
      { label: 'Prot. Errores', value: 2, max: 5, color: '#e74c3c' },
      { label: 'Estética', value: 4, max: 5, color: '#2ecc71' },
      { label: 'Accesibilidad', value: 5, max: 5, color: '#27ae60' },
    ],
    funcionalidadBar: [
      { label: 'Completitud', value: 5, max: 5, color: '#27ae60' },
      { label: 'Corrección', value: 3, max: 5, color: '#f39c12' },
      { label: 'Adecuación', value: 4, max: 5, color: '#2ecc71' },
    ],
    usabilidadPie: [
      { label: '✅ Cumplen', value: 3, color: '#27ae60' },
      { label: '⚠️ Parcial', value: 2, color: '#f39c12' },
      { label: '❌ No cumplen', value: 1, color: '#e74c3c' },
    ],
    verticalData: [
      { label: 'Complet.', value: 5, max: 5, color: '#27ae60' },
      { label: 'Correc.', value: 3, max: 5, color: '#f39c12' },
      { label: 'Adecuac.', value: 4, max: 5, color: '#2ecc71' },
      { label: 'Prot.Err.', value: 2, max: 5, color: '#e74c3c' },
      { label: 'Aprend.', value: 3, max: 5, color: '#f39c12' },
    ],
    radarData: [5, 3, 4, 5, 3, 4, 2, 4, 5],
    radarLabels: ['Complet.', 'Correc.', 'Adecuac.', 'Intelig.', 'Aprend.', 'Operab.', 'Prot.Err.', 'Estét.', 'Acces.'],
    hallazgos: [
      'Protección contra errores es el atributo más crítico (solo 2/5 cumplen)',
      'RF11 no exporta en PDF como se especifica',
    ]
  };

  // 🔹 DATOS DE PRUEBAS
  const TESTING_DATA = {
    ringsData: [
      { label: 'Diseñados', value: 17, max: 17, color: '#8e44ad' },
      { label: 'Documentados', value: 10, max: 17, color: '#3498db' },
      { label: 'Exitosos', value: 10, max: 17, color: '#27ae60' },
    ],
    pieData: [
      { label: '✅ Exitosos', value: 10, color: '#27ae60' },
      { label: '⚠️ No Documentados', value: 7, color: '#f39c12' },
    ],
    barData: [
      { label: 'Diseñados', value: 17, max: 17, color: '#8e44ad' },
      { label: 'Documentados', value: 10, max: 17, color: '#3498db' },
      { label: 'Exitosos', value: 10, max: 17, color: '#27ae60' },
    ],
    thermometerData: [
      { label: 'Tasa Éxito', value: 100, max: 100, color: '#27ae60', unit: '%' },
      { label: 'Cobertura', value: 59, max: 100, color: '#f39c12', unit: '%' },
    ],
    trafficData: [
      { status: 'success' as const, label: 'Tasa Éxito', value: 100, max: 100 },
      { status: 'warning' as const, label: 'Cobertura', value: 59, max: 100 },
      { status: 'danger' as const, label: 'No Documentados', value: 7, max: 17 },
    ],
    hallazgos: [
      'Solo se documentó el 59% de los casos de prueba diseñados',
      'Tasa de éxito del 100% en los casos ejecutados'
    ]
  };

  // ============================================================
  // 🎛️ ESTADOS PARA SELECTORES
  // ============================================================
  const [analysisView, setAnalysisView] = useState('bars');
  const [developmentView, setDevelopmentView] = useState('usabilidad');
  const [testingView, setTestingView] = useState('rings');

  const analysisOptions = [
    { id: 'bars', label: 'Barras H', icon: '📊' },
    { id: 'vertical', label: 'Barras V', icon: '📊' },
    { id: 'pie', label: 'Pastel', icon: '🥧' },
    { id: 'donut', label: 'Donut', icon: '🍩' },
    { id: 'heatmap', label: 'Heatmap', icon: '🔥' },
  ];

  const developmentOptions = [
    { id: 'usabilidad', label: 'Usabilidad', icon: '👤' },
    { id: 'funcional', label: 'Funcional', icon: '🎯' },
    { id: 'pie', label: 'Pastel', icon: '🥧' },
    { id: 'radar', label: 'Radar', icon: '🕸️' },
  ];

  const testingOptions = [
    { id: 'rings', label: 'Anillos', icon: '⭕' },
    { id: 'pie', label: 'Pastel', icon: '🥧' },
    { id: 'bars', label: 'Barras', icon: '📊' },
    { id: 'thermometer', label: 'Termómetros', icon: '🌡️' },
    { id: 'traffic', label: 'Semáforos', icon: '🚦' },
  ];

  // ============================================================
  // 🎨 RENDER DE CADA ETAPA (3 gráficos lado a lado)
  // ============================================================

  // 🔹 ANÁLISIS - 3 gráficos lado a lado
  const renderAnalysisView = () => {
    switch (analysisView) {
      case 'bars':
        return (
          <>
            <div className="col-span-1"><HorizontalBarChart data={INVEST_DATA.barData} height={18} /></div>
            <div className="col-span-1 flex justify-center"><VerticalBarChart data={INVEST_DATA.verticalData} height={100} barWidth={22} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={INVEST_DATA.pieData} size={110} /></div>
          </>
        );
      case 'vertical':
        return (
          <>
            <div className="col-span-1 flex justify-center"><VerticalBarChart data={INVEST_DATA.verticalData} height={100} barWidth={26} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={INVEST_DATA.pieData} size={110} /></div>
            <div className="col-span-1"><HorizontalBarChart data={INVEST_DATA.barData} height={18} /></div>
          </>
        );
      case 'pie':
        return (
          <>
            <div className="col-span-1 flex justify-center"><PieChart data={INVEST_DATA.pieData} size={120} /></div>
            <div className="col-span-1"><HorizontalBarChart data={INVEST_DATA.barData} height={18} /></div>
            <div className="col-span-1 flex justify-center"><DonutChart data={INVEST_DATA.donutData} size={80} strokeWidth={10} /></div>
          </>
        );
      case 'donut':
        return (
          <>
            <div className="col-span-1 flex justify-center"><DonutChart data={INVEST_DATA.donutData} size={90} strokeWidth={10} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={INVEST_DATA.pieData} size={110} /></div>
            <div className="col-span-1"><HorizontalBarChart data={INVEST_DATA.barData} height={18} /></div>
          </>
        );
      case 'heatmap':
        return (
          <>
            <div className="col-span-3 flex justify-center"><ComplianceHeatmap data={INVEST_DATA.heatmapData} /></div>
          </>
        );
      default:
        return (
          <>
            <div className="col-span-1"><HorizontalBarChart data={INVEST_DATA.barData} height={18} /></div>
            <div className="col-span-1 flex justify-center"><VerticalBarChart data={INVEST_DATA.verticalData} height={100} barWidth={22} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={INVEST_DATA.pieData} size={110} /></div>
          </>
        );
    }
  };

  // 🔹 DESARROLLO - 3 gráficos lado a lado
  const renderDevelopmentView = () => {
    switch (developmentView) {
      case 'usabilidad':
        return (
          <>
            <div className="col-span-1"><HorizontalBarChart data={DEVELOPMENT_DATA.usabilidadBar} height={16} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={DEVELOPMENT_DATA.usabilidadPie} size={110} /></div>
            <div className="col-span-1 flex justify-center"><RadarChart data={DEVELOPMENT_DATA.radarData} labels={DEVELOPMENT_DATA.radarLabels} size={150} /></div>
          </>
        );
      case 'funcional':
        return (
          <>
            <div className="col-span-1"><HorizontalBarChart data={DEVELOPMENT_DATA.funcionalidadBar} height={20} /></div>
            <div className="col-span-1 flex justify-center"><VerticalBarChart data={DEVELOPMENT_DATA.verticalData} height={100} barWidth={26} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={DEVELOPMENT_DATA.usabilidadPie} size={110} /></div>
          </>
        );
      case 'pie':
        return (
          <>
            <div className="col-span-1 flex justify-center"><PieChart data={DEVELOPMENT_DATA.usabilidadPie} size={120} /></div>
            <div className="col-span-1"><HorizontalBarChart data={DEVELOPMENT_DATA.usabilidadBar} height={16} /></div>
            <div className="col-span-1 flex justify-center"><RadarChart data={DEVELOPMENT_DATA.radarData} labels={DEVELOPMENT_DATA.radarLabels} size={150} /></div>
          </>
        );
      case 'radar':
        return (
          <>
            <div className="col-span-1 flex justify-center"><RadarChart data={DEVELOPMENT_DATA.radarData} labels={DEVELOPMENT_DATA.radarLabels} size={160} /></div>
            <div className="col-span-1"><HorizontalBarChart data={DEVELOPMENT_DATA.usabilidadBar} height={16} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={DEVELOPMENT_DATA.usabilidadPie} size={110} /></div>
          </>
        );
      default:
        return (
          <>
            <div className="col-span-1"><HorizontalBarChart data={DEVELOPMENT_DATA.usabilidadBar} height={16} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={DEVELOPMENT_DATA.usabilidadPie} size={110} /></div>
            <div className="col-span-1 flex justify-center"><RadarChart data={DEVELOPMENT_DATA.radarData} labels={DEVELOPMENT_DATA.radarLabels} size={150} /></div>
          </>
        );
    }
  };

  // 🔹 PRUEBAS - 3 gráficos lado a lado
  const renderTestingView = () => {
    switch (testingView) {
      case 'rings':
        return (
          <>
            <div className="col-span-1 flex justify-center gap-1 flex-wrap">
              {TESTING_DATA.ringsData.map((item, i) => (
                <ProgressRing key={i} value={item.value} max={item.max} label={item.label} color={item.color} size={50} />
              ))}
            </div>
            <div className="col-span-1 flex justify-center"><PieChart data={TESTING_DATA.pieData} size={110} /></div>
            <div className="col-span-1"><HorizontalBarChart data={TESTING_DATA.barData} height={18} /></div>
          </>
        );
      case 'pie':
        return (
          <>
            <div className="col-span-1 flex justify-center"><PieChart data={TESTING_DATA.pieData} size={120} /></div>
            <div className="col-span-1"><HorizontalBarChart data={TESTING_DATA.barData} height={18} /></div>
            <div className="col-span-1 flex justify-center gap-2 flex-wrap">
              {TESTING_DATA.ringsData.map((item, i) => (
                <ProgressRing key={i} value={item.value} max={item.max} label={item.label} color={item.color} size={45} />
              ))}
            </div>
          </>
        );
      case 'bars':
        return (
          <>
            <div className="col-span-1"><HorizontalBarChart data={TESTING_DATA.barData} height={20} /></div>
            <div className="col-span-1 flex justify-center"><PieChart data={TESTING_DATA.pieData} size={110} /></div>
            <div className="col-span-1 flex justify-center gap-4">
              {TESTING_DATA.thermometerData.map((item, i) => (
                <ThermometerChart key={i} value={item.value} max={item.max} label={item.label} color={item.color} unit={item.unit} size={28} />
              ))}
            </div>
          </>
        );
      case 'thermometer':
        return (
          <>
            <div className="col-span-1 flex justify-center gap-4">
              {TESTING_DATA.thermometerData.map((item, i) => (
                <ThermometerChart key={i} value={item.value} max={item.max} label={item.label} color={item.color} unit={item.unit} size={30} />
              ))}
            </div>
            <div className="col-span-1 flex justify-center"><PieChart data={TESTING_DATA.pieData} size={110} /></div>
            <div className="col-span-1"><HorizontalBarChart data={TESTING_DATA.barData} height={18} /></div>
          </>
        );
      case 'traffic':
        return (
          <>
            <div className="col-span-1 flex justify-center gap-3">
              {TESTING_DATA.trafficData.map((item, i) => (
                <TrafficLight key={i} status={item.status} label={item.label} value={item.value} max={item.max} size={24} />
              ))}
            </div>
            <div className="col-span-1 flex justify-center"><PieChart data={TESTING_DATA.pieData} size={110} /></div>
            <div className="col-span-1"><HorizontalBarChart data={TESTING_DATA.barData} height={18} /></div>
          </>
        );
      default:
        return (
          <>
            <div className="col-span-1 flex justify-center gap-1 flex-wrap">
              {TESTING_DATA.ringsData.map((item, i) => (
                <ProgressRing key={i} value={item.value} max={item.max} label={item.label} color={item.color} size={50} />
              ))}
            </div>
            <div className="col-span-1 flex justify-center"><PieChart data={TESTING_DATA.pieData} size={110} /></div>
            <div className="col-span-1"><HorizontalBarChart data={TESTING_DATA.barData} height={18} /></div>
          </>
        );
    }
  };

  // ============================================================
  // 🖥️ RENDER PRINCIPAL - Etapa 1 ARRIBA, Etapa 2 y 3 ABAJO
  // ============================================================
  return (
    <div className="space-y-4">
      {/* TÍTULO */}
      <div className="text-center border-b border-border pb-2">
        <h2 className="text-lg font-bold text-blue-700 dark:text-blue-400">
          📊 Sistema Integral de Gestión para la DEO
        </h2>
        <p className="text-[10px] text-muted-foreground">
          Evaluación de Calidad de Software - Dashboard de Resultados
        </p>
      </div>

      {/* ============================================================ */}
      {/* 🎯 ETAPA 1: ANÁLISIS - ARRIBA (OCUPA TODO EL ANCHO) */}
      {/* ============================================================ */}
      <div className="bg-card rounded-xl p-3 shadow-sm border border-border">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-bold text-[11px] flex items-center gap-1">
            <span className="text-blue-600">📋</span> Etapa de Análisis - INVEST
            <span className="text-[7px] font-normal text-muted-foreground">(5 requisitos)</span>
          </h3>
          <ViewSelector options={analysisOptions} activeView={analysisView} onChange={setAnalysisView} />
        </div>

        <div className="grid grid-cols-3 gap-3 min-h-[130px]">
          {renderAnalysisView()}
        </div>

        <div className="mt-2 bg-amber-50 dark:bg-amber-950/20 rounded-lg p-1.5 border border-amber-200 dark:border-amber-800">
          <p className="text-[7px] font-medium text-amber-800 dark:text-amber-400">🔍 Hallazgos:</p>
          <ul className="text-[6px] text-amber-700 dark:text-amber-300 list-disc pl-3 space-y-0">
            {INVEST_DATA.hallazgos.map((h, i) => <li key={i}>{h}</li>)}
          </ul>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 🎯 ETAPA 2 y 3 - ABAJO EN HORIZONTAL (grid-cols-2) */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        
        {/* ===== ETAPA 2: DESARROLLO ===== */}
        <div className="bg-card rounded-xl p-3 shadow-sm border border-border">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-[11px] flex items-center gap-1">
              <span className="text-green-600">💻</span> Desarrollo - ISO/IEC 25010
              <span className="text-[7px] font-normal text-muted-foreground">(5 func.)</span>
            </h3>
            <ViewSelector options={developmentOptions} activeView={developmentView} onChange={setDevelopmentView} />
          </div>

          <div className="grid grid-cols-3 gap-2 min-h-[130px]">
            {renderDevelopmentView()}
          </div>

          <div className="mt-2 bg-amber-50 dark:bg-amber-950/20 rounded-lg p-1.5 border border-amber-200 dark:border-amber-800">
            <p className="text-[7px] font-medium text-amber-800 dark:text-amber-400">🔍 Hallazgos:</p>
            <ul className="text-[6px] text-amber-700 dark:text-amber-300 list-disc pl-3 space-y-0">
              {DEVELOPMENT_DATA.hallazgos.map((h, i) => <li key={i}>{h}</li>)}
            </ul>
          </div>
        </div>

        {/* ===== ETAPA 3: PRUEBAS ===== */}
        <div className="bg-card rounded-xl p-3 shadow-sm border border-border">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-[11px] flex items-center gap-1">
              <span className="text-purple-600">🧪</span> Pruebas
              <span className="text-[7px] font-normal text-muted-foreground">(17 casos)</span>
            </h3>
            <ViewSelector options={testingOptions} activeView={testingView} onChange={setTestingView} />
          </div>

          <div className="grid grid-cols-3 gap-2 min-h-[130px]">
            {renderTestingView()}
          </div>

          <div className="mt-2 bg-amber-50 dark:bg-amber-950/20 rounded-lg p-1.5 border border-amber-200 dark:border-amber-800">
            <p className="text-[7px] font-medium text-amber-800 dark:text-amber-400">🔍 Hallazgos:</p>
            <ul className="text-[6px] text-amber-700 dark:text-amber-300 list-disc pl-3 space-y-0">
              {TESTING_DATA.hallazgos.map((h, i) => <li key={i}>{h}</li>)}
            </ul>
          </div>
        </div>
      </div>

      {/* PIE DE PÁGINA */}
      <div className="text-center text-[7px] text-muted-foreground border-t border-border pt-1.5">
        <p>📌 Grupo: Desarrollo de Software - Calidad</p>
        <p className="mt-0.5">Integrantes: Onassis Alvarez · Iveth Vega · Ernesto Botacio · Isaac Vergara</p>
        <p className="mt-0.5">Universidad Tecnológica de Panamá · 2026</p>
      </div>
    </div>
  );
};

// ============================================================
// 🖥️ ADMIN DASHBOARD - COMPONENTE PRINCIPAL
// ============================================================
export default function AdminDashboard() {
  const { currentUser } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [coordinators, setCoordinators] = useState<Coordinator[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLog[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [selectedStudentStats, setSelectedStudentStats] = useState<any>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [absenceThreshold, setAbsenceThreshold] = useState(3);
  const [moodThreshold, setMoodThreshold] = useState(2);
  const [saved, setSaved] = useState('');
  const [reportFilterStudent, setReportFilterStudent] = useState<number | 'all'>('all');
  const [statsFilterStudent, setStatsFilterStudent] = useState<number | null>(null);

  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sCedula, setSCedula] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sDisability, setSDisability] = useState('');
  const [sGrade, setSGrade] = useState('');
  const [sRisk, setSRisk] = useState<'low' | 'medium' | 'high'>('low');
  const [sCourses, setSCourses] = useState('');
  const [sCoordinatorId, setSCoordinatorId] = useState<number>(1);
  const [sMsg, setSMsg] = useState('');

  const [tName, setTName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tCedula, setTCedula] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tSpecialty, setTSpecialty] = useState('');
  const [tMsg, setTMsg] = useState('');

  async function load() {
    const [s, t, c, log, reports] = await Promise.all([
      getAllStudents(),
      getAllTeachers(),
      getAllCoordinators(),
      getAuditLog(),
      getAllDailyReports()
    ]);
    setStudents(s);
    setTeachers(t);
    setCoordinators(c);
    setAuditLog(log);
    setDailyReports(reports);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (editingStudent) {
      setActiveTab('students');
    }
  }, [editingStudent]);

  async function handleDeleteStudent(id: number, name: string) {
    if (!confirm(`¿Eliminar a ${name}?`)) return;
    await deleteStudent(id);
    await addAuditLog(`Estudiante ${name} eliminado por ${currentUser!.name}`, currentUser!.email, 'admin');
    await load();
  }

  async function handleDeleteTeacher(id: number, name: string) {
    if (!confirm(`¿Eliminar a ${name}?`)) return;
    await deleteTeacher(id);
    await addAuditLog(`Profesor ${name} eliminado por ${currentUser!.name}`, currentUser!.email, 'admin');
    await load();
  }

  async function handleUpdateStudent() {
    if (!editingStudent) return;
    await updateStudent(editingStudent);
    await addAuditLog(`Estudiante ${editingStudent.name} actualizado por ${currentUser!.name}`, currentUser!.email, 'admin', `Campos editados: datos personales`);
    setEditingStudent(null);
    await load();
    alert('✅ Estudiante actualizado correctamente');
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    await addStudent({
      email: sEmail,
      password: '123456',
      name: sName,
      status: 'pending',
      cedula: sCedula,
      phone: sPhone,
      birthDate: '',
      address: '',
      emergencyContact: { name: '', phone: '', relationship: '' },
      disability: sDisability,
      disabilityCertificate: '',
      avgGrade: parseInt(sGrade),
      moodHistory: [3, 3, 3, 3, 3, 3, 3],
      absences: 0,
      risk: sRisk,
      courses: sCourses.split(',').map(c => ({ courseId: 0, courseName: c.trim(), teacherId: 0, teacherName: '', schedule: '', classroom: '' })),
      alerts: [],
      avatar: '👨‍🎓',
      coordinatorId: sCoordinatorId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    } as any);
    await addAuditLog(`Estudiante ${sName} agregado por ${currentUser!.name}`, currentUser!.email, 'admin');
    setSMsg('✅ Estudiante agregado exitosamente');
    setSName(''); setSEmail(''); setSCedula(''); setSPhone(''); setSDisability(''); setSGrade(''); setSCourses('');
    await load();
    setTimeout(() => setSMsg(''), 3000);
  }

  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault();
    await addTeacher({
      email: tEmail,
      password: '123456',
      name: tName,
      cedula: tCedula,
      phone: tPhone,
      specialty: tSpecialty,
      department: '',
      courses: [],
      avatar: '👩‍🏫',
      coordinatorId: 1
    } as any);
    await addAuditLog(`Profesor ${tName} agregado por ${currentUser!.name}`, currentUser!.email, 'admin');
    setTMsg('✅ Profesor agregado exitosamente');
    setTName(''); setTEmail(''); setTCedula(''); setTPhone(''); setTSpecialty('');
    await load();
    setTimeout(() => setTMsg(''), 3000);
  }

  async function handleSaveRules() {
    localStorage.setItem('systemRules', JSON.stringify({ absenceThreshold, moodThreshold }));
    await addAuditLog(`Reglas del sistema actualizadas por ${currentUser!.name}`, currentUser!.email, 'admin');
    setSaved('✅ Configuración guardada correctamente');
    setTimeout(() => setSaved(''), 3000);
  }

  const activeAlerts = students.filter(s => s.alerts.length > 0).length;

  function assignTeachersToStudent(student: Student, teachers: Teacher[]) {
    const shuffled = [...teachers].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 2).map(t => ({
      teacherId: t.id,
      teacherName: t.name,
    }));
  }

  const filteredReports = reportFilterStudent === 'all'
    ? dailyReports
    : dailyReports.filter(r => r.studentId === reportFilterStudent);
  const sortedReports = [...filteredReports].sort((a, b) => b.date.localeCompare(a.date));

  if (loading) return <div className="flex items-center justify-center h-64 text-muted-foreground">Cargando...</div>;

  const inputClass = "w-full bg-muted rounded-xl px-3 py-2 text-sm outline-none mt-1";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Administración DEO</h1>
        <p className="text-muted-foreground mt-1">Gestión de usuarios, reportes diarios, estadísticas y reglas del sistema</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { icon: '👥', val: students.length, lbl: 'Estudiantes', color: '#1e4668' },
          { icon: '👨‍🏫', val: teachers.length, lbl: 'Profesores', color: '#3a7b5c' },
          { icon: '📋', val: dailyReports.length, lbl: 'Reportes Diarios', color: '#8e44ad' },
          { icon: '⚠️', val: activeAlerts, lbl: 'Alertas Activas', color: '#e74c3c' },
        ].map(s => (
          <div key={s.lbl} className="rounded-2xl p-4 text-white text-center" style={{ background: s.color }}>
            <div className="text-2xl mb-1">{s.icon}</div>
            <div className="text-2xl font-bold">{s.val}</div>
            <div className="text-xs opacity-90 mt-1">{s.lbl}</div>
          </div>
        ))}
      </div>

      {/* Tabs principales */}
      <div className="bg-card rounded-2xl p-6 shadow-sm border border-border">
        <div className="flex flex-wrap gap-1 border-b border-border mb-5 pb-0">
          {[
            ['dashboard', '📊 Dashboard Calidad'],
            ['students', '📚 Estudiantes'],
            ['teachers', '👨‍🏫 Profesores'],
            ['coordinators', '👔 Coordinadores'],
            ['reports', '📋 Reportes Diarios'],
            ['stats', '📊 Estadísticas'],
            ['add', '➕ Agregar'],
            ['pending', '📂 Expedientes Pendientes'],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id as Tab)}
              className={`px-4 py-2 text-sm font-medium transition-all border-b-2 -mb-px ${activeTab === id ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* DASHBOARD DE CALIDAD */}
        {activeTab === 'dashboard' && <QualityDashboard />}

        {/* ========== TABLA DE ESTUDIANTES ========== */}
        {activeTab === 'students' && (
          <div className="overflow-x-auto">
            {editingStudent ? (
              <div className="space-y-4">
                <h3 className="font-semibold text-lg">✏️ Editando: {editingStudent.name}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input type="text" value={editingStudent.name} onChange={e => setEditingStudent({ ...editingStudent, name: e.target.value })} className={inputClass} placeholder="Nombre" />
                  <input type="email" value={editingStudent.email} onChange={e => setEditingStudent({ ...editingStudent, email: e.target.value })} className={inputClass} placeholder="Email" />
                  <input type="text" value={editingStudent.cedula || ''} onChange={e => setEditingStudent({ ...editingStudent, cedula: e.target.value })} className={inputClass} placeholder="Cédula" />
                  <input type="text" value={editingStudent.phone || ''} onChange={e => setEditingStudent({ ...editingStudent, phone: e.target.value })} className={inputClass} placeholder="Teléfono" />
                  <input type="text" value={editingStudent.disability || ''} onChange={e => setEditingStudent({ ...editingStudent, disability: e.target.value })} className={inputClass} placeholder="Discapacidad" />
                  <input type="text" value={editingStudent.disabilityCertificate || ''} onChange={e => setEditingStudent({ ...editingStudent, disabilityCertificate: e.target.value })} className={inputClass} placeholder="Certificado" />
                  <select value={editingStudent.disabilityLevel || ''} onChange={e => setEditingStudent({ ...editingStudent, disabilityLevel: e.target.value })} className={inputClass}>
                    <option value="">Nivel de discapacidad</option>
                    <option value="Leve">Leve</option>
                    <option value="Moderado">Moderado</option>
                    <option value="Severo">Severo</option>
                  </select>
                  <input type="text" value={editingStudent.academicImpact || ''} onChange={e => setEditingStudent({ ...editingStudent, academicImpact: e.target.value })} className={inputClass} placeholder="Impacto académico" />
                  <input type="text" value={editingStudent.reasonableAdjustments?.join(', ') || ''} onChange={e => setEditingStudent({ ...editingStudent, reasonableAdjustments: e.target.value.split(',').map(a => a.trim()) })} className={inputClass} placeholder="Ajustes razonables" />
                  <textarea value={editingStudent.supportPlan || ''} onChange={e => setEditingStudent({ ...editingStudent, supportPlan: e.target.value })} className={inputClass} placeholder="Plan de apoyo" />
                  <input type="text" value={editingStudent.supportDocuments?.join(', ') || ''} onChange={e => setEditingStudent({ ...editingStudent, supportDocuments: e.target.value.split(',').map(d => d.trim()) })} className={inputClass} placeholder="Documentos soporte" />
                  <select value={editingStudent.risk} onChange={e => setEditingStudent({ ...editingStudent, risk: e.target.value as any })} className={inputClass}>
                    <option value="low">Bajo Riesgo</option>
                    <option value="medium">Riesgo Medio</option>
                    <option value="high">Alto Riesgo</option>
                  </select>
                  <select value={editingStudent.coordinatorId} onChange={e => setEditingStudent({ ...editingStudent, coordinatorId: Number(e.target.value) })} className={inputClass}>
                    {coordinators.map(c => <option key={c.id} value={c.id}>{c.name} ({c.department})</option>)}
                  </select>
                </div>
                <div className="flex gap-3">
                  <button onClick={handleUpdateStudent} className="px-4 py-2 rounded-full text-white text-sm" style={{ background: '#27ae60' }}>💾 Guardar Cambios</button>
                  <button onClick={() => setEditingStudent(null)} className="px-4 py-2 rounded-full bg-muted text-sm">Cancelar</button>
                </div>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-3 font-medium">Nombre</th>
                    <th className="pb-3 font-medium">Cédula</th>
                    <th className="pb-3 font-medium">Discapacidad</th>
                    <th className="pb-3 font-medium">Riesgo</th>
                    <th className="pb-3 font-medium">Coordinador</th>
                    <th className="pb-3 font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map(s => (
                    <tr key={s.id} className="border-t border-border">
                      <td className="py-3">{s.avatar} {s.name}</td>
                      <td className="py-3 text-muted-foreground">{s.cedula || '—'}</td>
                      <td className="py-3">{s.disability || 'Ninguna'}</td>
                      <td className="py-3">
                        <span className="px-2 py-1 rounded-full text-xs text-white font-medium" style={{ background: RISK_COLORS[s.risk] }}>
                          {s.risk === 'high' ? 'Alto' : s.risk === 'medium' ? 'Medio' : 'Bajo'}
                        </span>
                      </td>
                      <td className="py-3 text-xs">{coordinators.find(c => c.id === s.coordinatorId)?.name || '—'}</td>
                      <td className="py-3 flex gap-2">
                        <button onClick={() => setEditingStudent(s)} className="text-xs px-3 py-1 rounded-full text-white font-medium" style={{ background: '#f39c12' }}>✏️ Editar</button>
                        <button onClick={() => handleDeleteStudent(s.id!, s.name)} className="text-xs px-3 py-1 rounded-full text-white font-medium" style={{ background: '#e74c3c' }}>🗑️</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* ========== EXPEDIENTES PENDIENTES ========== */}
        {activeTab === 'pending' && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold">📂 Expedientes Pendientes</h2>
            <p className="text-muted-foreground text-sm">Estudiantes que requieren validación y activación del expediente.</p>
            {students.filter(s => s.status === 'pending').length === 0 ? (
              <div className="bg-muted/30 rounded-xl p-6 text-center">
                <p className="text-muted-foreground">✅ No hay expedientes pendientes</p>
              </div>
            ) : (
              <div className="space-y-3">
                {students.filter(s => s.status === 'pending').map(s => (
                  <div key={s.id} className="bg-muted/30 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                      <h3 className="font-semibold text-lg">{s.avatar} {s.name}</h3>
                      <div className="text-sm text-muted-foreground mt-1 space-y-1">
                        <p>📧 {s.email}</p>
                        <p>🪪 {s.cedula || 'Sin cédula'}</p>
                        <p>♿ {s.disability || 'Sin discapacidad registrada'}</p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <button onClick={async () => {
                        if (!s.disability || !s.disabilityLevel || !s.academicImpact || !s.supportPlan || !s.reasonableAdjustments?.length || !s.supportDocuments?.length) {
                          alert('⚠️ Complete todas las secciones del expediente');
                          return;
                        }
                        const assignedTeachers = assignTeachersToStudent(s, teachers);
                        await updateStudent({ ...s, status: 'active', assignedTeachers } as any);
                        await addAuditLog(`Expediente activado y profesores asignados a ${s.name}`, currentUser!.email, 'admin');
                        await load();
                        alert('✅ Expediente activado y profesores asignados');
                      }} className="px-4 py-2 rounded-full text-white text-sm" style={{ background: '#27ae60' }}>
                        ✅ Activar Expediente
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========== TABLA DE PROFESORES ========== */}
        {activeTab === 'teachers' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th>Nombre</th><th>Email</th><th>Cédula</th><th>Especialidad</th><th>Acciones</th></tr></thead>
              <tbody>
                {teachers.map(t => (
                  <tr key={t.id} className="border-t"><td className="py-3">{t.avatar} {t.name}</td><td>{t.email}</td><td>{t.cedula || '—'}</td><td>{t.specialty || 'General'}</td><td><button onClick={() => handleDeleteTeacher(t.id!, t.name)} className="text-xs px-3 py-1 rounded-full text-white bg-red-500">Eliminar</button></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ========== COORDINADORES ========== */}
        {activeTab === 'coordinators' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th>Nombre</th><th>Email</th><th>Cédula</th><th>Facultad</th></tr></thead>
              <tbody>
                {coordinators.map(c => (
                  <tr key={c.id} className="border-t"><td className="py-3">{c.avatar} {c.name}</td><td>{c.email}</td><td>{c.cedula || '—'}</td><td>{c.department}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ========== REPORTES DIARIOS ========== */}
        {activeTab === 'reports' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 items-center">
              <label className="text-sm font-medium">Filtrar por estudiante:</label>
              <select value={reportFilterStudent} onChange={e => setReportFilterStudent(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="bg-muted rounded-full px-4 py-2 text-sm">
                <option value="all">📊 Todos los estudiantes</option>
                {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="max-h-96 overflow-y-auto space-y-2">
              {sortedReports.map(r => {
                const student = students.find(s => s.id === r.studentId);
                return (
                  <div key={r.id} className="bg-muted/30 rounded-xl p-3">
                    <div className="flex justify-between items-start flex-wrap">
                      <div><span className="font-medium">{student?.name || r.studentEmail}</span><span className="text-xs text-muted-foreground ml-2">{r.date}</span></div>
                      <div className="flex gap-2 text-xs"><span>Ánimo: {r.mood}/5</span><span>Asistió: {r.attended ? '✅' : '❌'}</span>{r.riskDetected && <span className="text-red-500">🚨 Riesgo detectado</span>}</div>
                    </div>
                    {r.difficulties.length > 0 && <p className="text-xs mt-1">⚠️ Dificultades: {r.difficulties.join(', ')}</p>}
                    {r.achievements.length > 0 && <p className="text-xs text-green-600">🌟 Logros: {r.achievements.join(', ')}</p>}
                    {r.supportRequest && <p className="text-xs text-blue-600">📢 Apoyo: {r.supportRequest}</p>}
                  </div>
                );
              })}
              {sortedReports.length === 0 && <p className="text-center text-muted-foreground py-8">📭 No hay reportes diarios registrados</p>}
            </div>
          </div>
        )}

        {/* ========== ESTADÍSTICAS ========== */}
        {activeTab === 'stats' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 items-center">
              <label className="text-sm font-medium">Estudiante:</label>
              <select value={statsFilterStudent || ''} onChange={async e => {
                const id = Number(e.target.value);
                setStatsFilterStudent(id);
                if (id) {
                  const stats = await getCompleteProgressStats(id);
                  setSelectedStudentStats(stats);
                  setSelectedStudentId(id);
                }
              }} className="bg-muted rounded-full px-4 py-2 text-sm">
                <option value="">Seleccionar estudiante</option>
                {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            {selectedStudentStats && selectedStudentId && (
              <div className="bg-muted/30 rounded-xl p-4 space-y-3">
                <h3 className="font-bold">📊 Estadísticas de {students.find(s => s.id === selectedStudentId)?.name}</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <div>📈 Ánimo semanal: {selectedStudentStats.weeklyMood.slice(-7).reduce((a: number, b: number) => a + b, 0) / 7 || 0}/5</div>
                  <div>📚 Asistencia: {((selectedStudentStats.attendanceTrend.filter((a: number) => a === 100).length / (selectedStudentStats.attendanceTrend.length || 1)) * 100).toFixed(0)}%</div>
                  <div>🔥 Racha positiva: {selectedStudentStats.positiveStreak} días</div>
                  <div className={selectedStudentStats.riskLevel === 'high' ? 'text-red-600 font-bold' : selectedStudentStats.riskLevel === 'medium' ? 'text-yellow-600' : 'text-green-600'}>⚠️ Riesgo: {selectedStudentStats.riskLevel === 'high' ? 'Alto' : selectedStudentStats.riskLevel === 'medium' ? 'Medio' : 'Bajo'}</div>
                </div>
                <div><p className="font-medium mb-1">💡 Recomendaciones:</p><ul className="list-disc pl-5 text-sm">{selectedStudentStats.recommendations.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul></div>
              </div>
            )}
          </div>
        )}

        {/* ========== AGREGAR PERSONAS ========== */}
        {activeTab === 'add' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-muted/30 rounded-2xl p-5">
              <h3 className="font-semibold mb-4">👨‍🎓 Agregar Estudiante</h3>
              {sMsg && <p className="text-sm text-green-600 mb-3">{sMsg}</p>}
              <form onSubmit={handleAddStudent} className="space-y-3">
                <input required value={sName} onChange={e => setSName(e.target.value)} className={inputClass} placeholder="Nombre completo *" />
                <input required type="email" value={sEmail} onChange={e => setSEmail(e.target.value)} className={inputClass} placeholder="Email *" />
                <input required value={sCedula} onChange={e => setSCedula(e.target.value)} className={inputClass} placeholder="Cédula *" />
                <input value={sPhone} onChange={e => setSPhone(e.target.value)} className={inputClass} placeholder="Teléfono" />
                <input value={sDisability} onChange={e => setSDisability(e.target.value)} className={inputClass} placeholder="Discapacidad" />
                <input required type="number" value={sGrade} onChange={e => setSGrade(e.target.value)} className={inputClass} placeholder="Promedio (%) *" />
                <select required value={sRisk} onChange={e => setSRisk(e.target.value as any)} className={inputClass}>
                  <option value="low">Bajo Riesgo</option>
                  <option value="medium">Riesgo Medio</option>
                  <option value="high">Alto Riesgo</option>
                </select>
                <input required value={sCourses} onChange={e => setSCourses(e.target.value)} className={inputClass} placeholder="Cursos (separados por coma) *" />
                <select value={sCoordinatorId} onChange={e => setSCoordinatorId(Number(e.target.value))} className={inputClass}>
                  {coordinators.map(c => <option key={c.id} value={c.id}>{c.name} ({c.department})</option>)}
                </select>
                <button type="submit" className="w-full py-2 rounded-full font-semibold text-white" style={{ background: '#1e4668' }}>Agregar Estudiante</button>
              </form>
            </div>

            <div className="bg-muted/30 rounded-2xl p-5">
              <h3 className="font-semibold mb-4">👩‍🏫 Agregar Profesor</h3>
              {tMsg && <p className="text-sm text-green-600 mb-3">{tMsg}</p>}
              <form onSubmit={handleAddTeacher} className="space-y-3">
                <input required value={tName} onChange={e => setTName(e.target.value)} className={inputClass} placeholder="Nombre completo *" />
                <input required type="email" value={tEmail} onChange={e => setTEmail(e.target.value)} className={inputClass} placeholder="Email *" />
                <input required value={tCedula} onChange={e => setTCedula(e.target.value)} className={inputClass} placeholder="Cédula *" />
                <input value={tPhone} onChange={e => setTPhone(e.target.value)} className={inputClass} placeholder="Teléfono" />
                <input value={tSpecialty} onChange={e => setTSpecialty(e.target.value)} className={inputClass} placeholder="Especialidad" />
                <button type="submit" className="w-full py-2 rounded-full font-semibold text-white" style={{ background: '#3a7b5c' }}>Agregar Profesor</button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Reglas de alertas + auditoría */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-card rounded-2xl p-6 shadow-sm border border-border">
          <h3 className="font-semibold text-lg mb-4">⚠️ Reglas de Alertas</h3>
          <div className="space-y-5">
            <div><label className="text-sm font-medium">Umbral de inasistencias: <strong>{absenceThreshold}</strong></label><input type="range" min="1" max="10" value={absenceThreshold} onChange={e => setAbsenceThreshold(Number(e.target.value))} className="w-full accent-blue-700" /></div>
            <div><label className="text-sm font-medium">Umbral de estado anímico: <strong>{moodThreshold}</strong></label><input type="range" min="1" max="5" value={moodThreshold} onChange={e => setMoodThreshold(Number(e.target.value))} className="w-full accent-blue-700" /></div>
            {saved && <p className="text-sm text-green-600">{saved}</p>}
            <button onClick={handleSaveRules} className="w-full py-3 rounded-full font-semibold text-white" style={{ background: '#1e4668' }}>Guardar Configuración</button>
          </div>
        </div>

        <div className="bg-card rounded-2xl p-6 shadow-sm border border-border">
          <h3 className="font-semibold text-lg mb-4">📜 Bitácora de auditoría</h3>
          <div className="bg-muted rounded-xl p-3 max-h-64 overflow-y-auto">
            {auditLog.length === 0 ? <p className="text-xs text-muted-foreground">Sin registros</p> : (
              <div className="space-y-1">
                {auditLog.slice(-30).reverse().map((log, i) => (
                  <div key={i} className="text-xs p-2 bg-card rounded-lg">
                    <span className="text-muted-foreground">[{new Date(log.timestamp).toLocaleString('es-PA')}]</span>
                    <span className="ml-2">{log.action}</span>
                    <span className="ml-1 text-muted-foreground">— {log.user}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}