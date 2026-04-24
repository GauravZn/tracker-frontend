import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid 
} from 'recharts';
import { Sparkles, Zap, Target, Activity, Clock, List, ChevronDown, Calendar, Keyboard, Trophy, Download } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Precision Helpers
const formatExact = (val) => Number(val || 0).toFixed(2);
const formatRounded = (val) => Math.round(val || 0);

function App() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [heatmapFilter, setHeatmapFilter] = useState('last12months');
  const [visibleLogs, setVisibleLogs] = useState(10);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // --- Chart Filters ---
  const [chartMode, setChartMode] = useState('time');
  const [chartSetting, setChartSetting] = useState('15'); 
  
  // --- Personal Bests Filters ---
  const [pbMode, setPbMode] = useState('time');
  const [pbSetting, setPbSetting] = useState('15'); 

  // Tooltip State for Heatmap
  const [heatmapTooltip, setHeatmapTooltip] = useState({ visible: false, x: 0, y: 0, content: null });

  useEffect(() => {
    setLoading(true);
    axios.get(`${API_BASE_URL}/api/history?days=all`) 
      .then(res => {
        setHistory(res.data);
        setLoading(false);
      })
      .catch(err => console.error("Error fetching data:", err));
  }, []);

  // --- Export CSV Logic ---
  const exportToCSV = () => {
    if (!history || history.length === 0) return;
    const headers = ['timestamp', 'mode', 'mode2', 'wpm', 'acc', 'consistency', 'testDuration'];
    const csvRows = [];
    csvRows.push(headers.join(','));
    
    const exportData = [...history].reverse();
    
    exportData.forEach(row => {
      const values = headers.map(header => row[header] || '');
      csvRows.push(values.join(','));
    });
    
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', `ZenCommander_Telemetry_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formatDuration = (totalSeconds) => {
    if (!totalSeconds || isNaN(totalSeconds)) return '0s';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = Math.floor(totalSeconds % 60);
    
    let str = '';
    if (hrs > 0) str += `${hrs}h `;
    if (mins > 0 || hrs > 0) str += `${mins}m `;
    str += `${secs}s`;
    return str.trim();
  };

  // --- Filter Logic for the Chart ---
  const chartData = useMemo(() => {
    const filteredHistory = history.filter(test => {
      if (test.mode !== chartMode) return false;
      if (chartSetting !== 'all' && String(test.mode2) !== chartSetting) return false;
      return true;
    });

    const sortedData = [...filteredHistory].sort((a, b) => a.timestamp - b.timestamp);
    
    return sortedData.map(point => ({ 
      ...point, 
      displayWpm: formatRounded(point.wpm),
      displayAcc: formatRounded(point.acc)
    }));
  }, [history, chartMode, chartSetting]);

  const availableSettingsForMode = useMemo(() => {
    const testsForMode = history.filter(t => t.mode === chartMode);
    const settings = [...new Set(testsForMode.map(t => String(t.mode2)))].filter(Boolean);
    return settings.sort((a, b) => Number(a) - Number(b)); 
  }, [history, chartMode]);

  // --- Logic for Personal Bests Section ---
  const availablePbSettings = useMemo(() => {
    const testsForMode = history.filter(t => t.mode === pbMode);
    const settings = [...new Set(testsForMode.map(t => String(t.mode2)))].filter(Boolean);
    return settings.sort((a, b) => Number(a) - Number(b));
  }, [history, pbMode]);

  useEffect(() => {
    if (availablePbSettings.length > 0 && !availablePbSettings.includes(pbSetting)) {
      setPbSetting(availablePbSettings[0]);
    }
  }, [availablePbSettings, pbSetting]);

  const pbStats = useMemo(() => {
    const tests = history.filter(t => t.mode === pbMode && String(t.mode2) === pbSetting);
    if (tests.length === 0) return null;
    
    let bestSpeedTest = tests[0];
    let bestAccTest = tests[0];
    let bestConsTest = tests[0];
    let sumWpm = 0, sumAcc = 0, sumCons = 0;
    let validConsCount = 0;
    
    tests.forEach(t => {
      if (t.wpm > bestSpeedTest.wpm) bestSpeedTest = t;
      if (t.acc > bestAccTest.acc) bestAccTest = t;
      if (t.consistency && (!bestConsTest.consistency || t.consistency > bestConsTest.consistency)) bestConsTest = t;
      
      sumWpm += t.wpm;
      sumAcc += t.acc;
      if (t.consistency) {
         sumCons += t.consistency;
         validConsCount++;
      }
    });
    
    return {
      total: tests.length,
      bestSpeed: { wpm: bestSpeedTest.wpm, acc: bestSpeedTest.acc, cons: bestSpeedTest.consistency, date: bestSpeedTest.timestamp },
      bestAcc: { acc: bestAccTest.acc, wpm: bestAccTest.wpm, cons: bestAccTest.consistency, date: bestAccTest.timestamp },
      bestCons: { cons: bestConsTest.consistency || 0, wpm: bestConsTest.wpm || 0, acc: bestConsTest.acc, date: bestConsTest.timestamp },
      avgSpeed: sumWpm / tests.length,
      avgAcc: sumAcc / tests.length,
      avgCons: validConsCount > 0 ? sumCons / validConsCount : 0
    };
  }, [history, pbMode, pbSetting]);

  // --- NEW: Peak Performance Day Ever ---
  const peakActivityDay = useMemo(() => {
    if (history.length === 0) return null;
    const dayMap = {};
    history.forEach(t => {
      const d = new Date(t.timestamp);
      // Format like "23rd Apr 2025"
      const dateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      if (!dayMap[dateStr]) dayMap[dateStr] = { tests: 0, time: 0, date: dateStr };
      dayMap[dateStr].tests += 1;
      dayMap[dateStr].time += (t.testDuration || 0);
    });
    let bestDay = null;
    Object.values(dayMap).forEach(day => {
      if (!bestDay || day.time > bestDay.time) bestDay = day;
    });
    return bestDay;
  }, [history]);

  // --- Heatmap Logic ---
  const availableYears = useMemo(() => {
    const years = history.map(t => new Date(t.timestamp).getFullYear());
    return [...new Set(years)].sort((a, b) => b - a);
  }, [history]);

  const durationTests = useMemo(() => {
    const now = new Date();
    let start, end;

    if (heatmapFilter === 'last12months') {
      end = now;
      start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    } else if (heatmapFilter === 'all') {
      return history;
    } else {
      const year = parseInt(heatmapFilter);
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31, 23, 59, 59);
    }

    return history.filter(t => {
      const d = new Date(t.timestamp);
      return d >= start && d <= end;
    });
  }, [history, heatmapFilter]);

  const durationTotal = durationTests.length;
  const durationTotalTime = durationTests.reduce((acc, t) => acc + (t.testDuration || 0), 0);
  
  const peakTest = history.reduce((max, test) => (test.wpm || 0) > (max.wpm || 0) ? test : max, history[0] || {});
  const peakWpmExact = peakTest.wpm || 0;
  const peakAccExact = peakTest.acc || 0;
  const peakDur = peakTest.testDuration ? `${formatRounded(peakTest.testDuration)}s` : (peakTest.mode2 ? `[${peakTest.mode2}]` : 'N/A');

  const totalTests = history.length;
  const allTimeDuration = history.reduce((acc, curr) => acc + (curr.testDuration || 0), 0);
  
  const allTimeAvgWpmExact = history.reduce((acc, curr) => acc + (curr.wpm || 0), 0) / (totalTests || 1);
  const recentTestsForStats = history.slice(-20);
  const recentAvgWpmExact = recentTestsForStats.reduce((acc, curr) => acc + (curr.wpm || 0), 0) / (recentTestsForStats.length || 1);
  const recentAvgAccExact = recentTestsForStats.reduce((acc, curr) => acc + (curr.acc || 0), 0) / (recentTestsForStats.length || 1);
  
  const wpmDeltaExact = recentAvgWpmExact - allTimeAvgWpmExact;
  const isWpmUp = wpmDeltaExact >= 0;

  const heatmapMonths = useMemo(() => {
    if (history.length === 0) return [];
    
    const counts = {};
    const times = {};
    const weeklyBests = new Set();
    const weekMap = {};
    
    durationTests.forEach(t => {
      const d = new Date(t.timestamp);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      counts[dateStr] = (counts[dateStr] || 0) + 1;
      times[dateStr] = (times[dateStr] || 0) + (t.testDuration || 0);

      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const weekKey = weekStart.toDateString();

      if (!weekMap[weekKey] || t.wpm > weekMap[weekKey].wpm) {
        weekMap[weekKey] = { wpm: t.wpm, dateStr };
      }
    });

    Object.values(weekMap).forEach(best => weeklyBests.add(best.dateStr));

    let start, end;
    const now = new Date();

    if (heatmapFilter === 'last12months') {
      end = now;
      start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    } else if (heatmapFilter === 'all') {
      const firstTimestamp = Math.min(...history.map(t => t.timestamp));
      const firstDate = new Date(firstTimestamp);
      start = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1); 
      end = now;
    } else {
      const year = parseInt(heatmapFilter);
      start = new Date(year, 0, 1);
      end = new Date(year, 11, 31); 
    }

    const months = [];
    let current = new Date(start.getFullYear(), start.getMonth(), 1);
    const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);

    while (current <= endMonth) {
      const year = current.getFullYear();
      const monthIndex = current.getMonth();
      const monthName = current.toLocaleString('default', { month: 'short' });
      const monthLabel = (heatmapFilter === 'all' || heatmapFilter === 'last12months') 
        ? `${monthName} '${year.toString().slice(-2)}` 
        : monthName;

      const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
      const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
      const monthDays = [];

      for (let i = 0; i < firstDayOfWeek; i++) {
        monthDays.push({ isPadding: true, id: `pad-start-${year}-${monthIndex}-${i}` });
      }

      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        monthDays.push({
          isPadding: false,
          id: dateStr,
          rawDate: new Date(year, monthIndex, d),
          count: counts[dateStr] || 0,
          time: times[dateStr] || 0,
          isBestOfWeek: weeklyBests.has(dateStr) 
        });
      }

      const remainder = monthDays.length % 7;
      if (remainder !== 0) {
        for (let i = 0; i < 7 - remainder; i++) {
          monthDays.push({ isPadding: true, id: `pad-end-${year}-${monthIndex}-${i}` });
        }
      }

      months.push({ id: `${year}-${monthIndex}`, label: monthLabel, days: monthDays });
      current.setMonth(current.getMonth() + 1);
    }
    return months;
  }, [durationTests, heatmapFilter, history]);

  const getHeatmapColor = (count, isPadding) => {
    if (isPadding) return 'bg-transparent border-transparent'; 
    if (count === 0) return 'bg-slate-800/40 border-slate-700/50'; 
    if (count < 5) return 'bg-emerald-700 border-emerald-600 hover:border-emerald-400';
    if (count < 15) return 'bg-emerald-500 border-emerald-400 hover:border-emerald-200';
    if (count < 30) return 'bg-emerald-400 border-emerald-300 hover:border-white';
    return 'bg-emerald-300 border-emerald-100 hover:bg-white hover:border-white';
  };

  const selectHeatmapFilter = (val) => {
    setHeatmapFilter(val);
    setIsDropdownOpen(false);
  };

  const handleHeatmapMouseEnter = (e, day) => {
    if (day.isPadding || day.count === 0) return;
    
    const rect = e.target.getBoundingClientRect();
    setHeatmapTooltip({
      visible: true,
      x: rect.left + window.scrollX + (rect.width / 2),
      y: rect.top + window.scrollY - 8,
      content: {
        date: day.rawDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        count: day.count,
        time: formatDuration(day.time)
      }
    });
  };

  const handleHeatmapMouseLeave = () => {
    setHeatmapTooltip({ ...heatmapTooltip, visible: false });
  };

  if (loading && history.length === 0) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex items-center justify-center font-sans text-slate-400 animate-pulse gap-3">
        <Sparkles size={24} className="text-emerald-400" /> <span className="text-lg font-medium">Gathering your typing history...</span>
      </div>
    );
  }

  const displayedLogs = [...history].reverse().slice(0, visibleLogs);

  const CustomChartTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const rawPoint = chartData.find(p => p.timestamp === payload[0].payload.timestamp);
      return (
        <div className="bg-slate-800 border border-slate-700 p-4 rounded-2xl shadow-xl font-sans z-50">
          <p className="text-slate-400 text-xs mb-2 font-medium">{new Date(label).toLocaleString('en-GB')}</p>
          <div className="flex flex-col gap-1">
            <p className="text-emerald-400 font-bold text-lg">WPM: <span className="text-white">{payload[0].value}</span></p>
            <p className="text-slate-400 font-medium text-sm">Accuracy: <span className="text-slate-200">{rawPoint?.displayAcc}%</span></p>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200 p-4 sm:p-6 md:p-10 font-sans selection:bg-emerald-500/30 selection:text-emerald-100 pb-20 overflow-x-hidden">
      
      {/* Clean, One-Line Tooltip for Heatmap */}
      {heatmapTooltip.visible && (
        <div 
          className="absolute z-50 pointer-events-none bg-slate-800 border border-slate-700 px-4 py-2.5 rounded-xl shadow-2xl flex flex-col items-center gap-1 transition-opacity duration-150 -translate-x-1/2 -translate-y-full"
          style={{ top: `${heatmapTooltip.y}px`, left: `${heatmapTooltip.x}px` }}
        >
          <span className="text-slate-300 text-sm font-medium whitespace-nowrap">
             <span className="text-emerald-400 font-bold">{heatmapTooltip.content.count} tests</span> ({heatmapTooltip.content.time}) on {heatmapTooltip.content.date}
          </span>
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-slate-700"></div>
          <div className="absolute -bottom-[7px] left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[7px] border-t-slate-800"></div>
        </div>
      )}

      {/* --- HEADER --- */}
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-10 pb-6 gap-4">
        <div className="flex items-center gap-4 group cursor-default">
          <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700 transition-all duration-300 group-hover:bg-slate-700 group-hover:shadow-[0_0_20px_rgba(52,211,153,0.15)] group-hover:border-emerald-500/30">
            <Sparkles size={28} className="text-emerald-400" strokeWidth={2.5} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Welcome, Gaurav.</h1>
            <p className="text-slate-400 text-sm font-medium mt-1">Typing Analytics Dashboard</p>
          </div>
        </div>
        
        {/* EXPORT CSV BUTTON */}
        <button 
          onClick={exportToCSV} 
          className="flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl border border-slate-600 transition-all shadow-sm hover:shadow-lg hover:border-emerald-500/50"
        >
          <Download size={18} className="text-emerald-400" /> Export CSV
        </button>
      </header>

      {/* --- PERFECTLY ALIGNED STATS GRID --- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-5 mb-10 items-stretch">
        <StatCard 
          title="Peak Speed" 
          icon={Zap} 
          value={formatRounded(peakWpmExact)} 
          exactStr={`${formatExact(peakWpmExact)} wpm`}
          unit="wpm" 
          colSpan="col-span-1 sm:col-span-2"
          footer={
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 w-full">
              <span className="text-sm text-slate-400 font-medium">
                Accuracy: <span className="text-emerald-400 font-bold cursor-help" title={`${formatExact(peakAccExact)}%`}>{formatRounded(peakAccExact)}%</span>
              </span>
              <span className="text-sm text-slate-400 font-medium">
                Duration: <span className="text-emerald-400 font-bold">{peakDur}</span>
              </span>
            </div>
          } 
        />
        
        <StatCard 
          title="Current Speed" 
          icon={Activity} 
          value={formatRounded(recentAvgWpmExact)} 
          exactStr={`${formatExact(recentAvgWpmExact)} wpm`}
          unit="wpm" 
          footer={
            <div className="text-sm text-slate-400 font-medium w-full">
              vs Baseline: <span className={`${isWpmUp ? 'text-emerald-400' : 'text-rose-400'} font-bold cursor-help`} title={`${wpmDeltaExact > 0 ? '+' : ''}${formatExact(wpmDeltaExact)} wpm`}>
                {wpmDeltaExact > 0 ? '+' : ''}{formatRounded(wpmDeltaExact)} wpm
              </span>
            </div>
          } 
        />
        
        <StatCard 
          title="Recent Accuracy" 
          icon={Target} 
          value={formatRounded(recentAvgAccExact)} 
          exactStr={`${formatExact(recentAvgAccExact)}%`}
          unit="%" 
        />
        
        <StatCard 
          title="All-Time Avg" 
          icon={Activity} 
          value={formatRounded(allTimeAvgWpmExact)} 
          exactStr={`${formatExact(allTimeAvgWpmExact)} wpm`}
          unit="wpm" 
        />

        <StatCard 
          title="Time Typed" 
          icon={Clock} 
          value={formatDuration(allTimeDuration)} 
          exactStr={`${allTimeDuration} total seconds`}
        />
      </div>

      {/* --- ACTIVITY CALENDAR --- */}
      <div className="bg-slate-800/40 border border-slate-700/50 p-6 sm:p-8 rounded-3xl mb-10 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Calendar size={20} className="text-emerald-400" /> Activity Calendar
          </h2>
          
          <div className="relative z-20 w-full sm:w-auto">
            <button 
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              onBlur={() => setTimeout(() => setIsDropdownOpen(false), 200)} 
              className="flex items-center justify-between w-full sm:w-48 bg-slate-800 border border-slate-600 text-slate-200 text-sm font-medium rounded-xl px-4 py-2.5 hover:border-emerald-400 transition-all focus:outline-none"
            >
              {heatmapFilter === 'last12months' ? 'Last 12 Months' : heatmapFilter === 'all' ? 'All Time' : heatmapFilter}
              <ChevronDown size={16} className={`text-slate-400 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
            
            {isDropdownOpen && (
              <div className="absolute right-0 sm:right-auto mt-2 w-full sm:w-48 bg-slate-800 border border-slate-600 rounded-xl shadow-2xl overflow-hidden py-1">
                <button onMouseDown={() => selectHeatmapFilter('last12months')} className="w-full text-left px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-700 hover:text-emerald-300 transition-colors">
                  Last 12 Months
                </button>
                <button onMouseDown={() => selectHeatmapFilter('all')} className="w-full text-left px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-700 hover:text-emerald-300 transition-colors border-t border-slate-700/50">
                  All Time
                </button>
                {availableYears.map(year => (
                  <button key={year} onMouseDown={() => selectHeatmapFilter(year.toString())} className="w-full text-left px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-700 hover:text-emerald-300 transition-colors border-t border-slate-700/50">
                    {year}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-8">
          {peakActivityDay && (
            <div className="bg-slate-800/80 px-4 py-2 rounded-xl border border-slate-700 flex items-center gap-2">
              <span className="text-slate-400 font-medium text-sm">Peak Day Ever:</span>
              <span className="text-emerald-400 font-bold text-sm">{peakActivityDay.date}</span>
              <span className="text-slate-300 font-medium text-sm ml-1">({formatDuration(peakActivityDay.time)}, {peakActivityDay.tests} tests)</span>
            </div>
          )}
          <div className="bg-slate-800/80 px-4 py-2 rounded-xl border border-slate-700 flex items-center gap-2">
            <span className="text-slate-400 font-medium text-sm">Total Tests:</span>
            <span className="text-white font-bold text-sm">{durationTotal}</span>
          </div>
          <div className="bg-slate-800/80 px-4 py-2 rounded-xl border border-slate-700 flex items-center gap-2">
            <span className="text-slate-400 font-medium text-sm">Time:</span>
            <span className="text-emerald-400 font-bold text-sm">{formatDuration(durationTotalTime)}</span>
          </div>
        </div>
        
        {/* NO HORIZONTAL SCROLL */}
        <div className="w-full pb-4 pt-4 overflow-hidden">
          <div className="flex flex-wrap justify-center gap-x-3 sm:gap-x-4 gap-y-8">
            {heatmapMonths.map((month) => (
              <div key={month.id} className="flex flex-col gap-2.5">
                <div className="grid grid-rows-7 grid-flow-col gap-1 sm:gap-1.5">
                  {month.days.map((day) => {
                    if (day.isPadding) {
                      return <div key={day.id} className={`w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-md border ${getHeatmapColor(0, true)}`} />;
                    }
                    
                    // The subtle "Aura" effect without the harsh white border
                    const auraClass = day.isBestOfWeek ? 'shadow-[0_0_8px_rgba(52,211,153,0.5)] border-emerald-400/30 scale-110 z-10' : '';

                    return (
                      <div 
                        key={day.id} 
                        className={`w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-[4px] border transition-all duration-300 hover:scale-125 hover:z-20 cursor-pointer ${getHeatmapColor(day.count, false)} ${auraClass}`}
                        onMouseEnter={(e) => handleHeatmapMouseEnter(e, day)}
                        onMouseLeave={handleHeatmapMouseLeave}
                      />
                    );
                  })}
                </div>
                <span className="text-slate-400 text-[10px] sm:text-xs text-center font-medium">{month.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400 mt-6 justify-center sm:justify-end">
          <span>Less</span>
          <div className="w-3.5 h-3.5 rounded-md bg-slate-800/40 border border-slate-700/50" />
          <div className="w-3.5 h-3.5 rounded-md bg-emerald-700 border border-emerald-600" />
          <div className="w-3.5 h-3.5 rounded-md bg-emerald-500 border border-emerald-400" />
          <div className="w-3.5 h-3.5 rounded-md bg-emerald-400 border border-emerald-300" />
          <div className="w-3.5 h-3.5 rounded-md bg-emerald-300 border border-emerald-100" />
          <span>More</span>
        </div>
      </div>

      {/* --- PERSONAL BESTS & AVERAGES BY SETTING --- */}
      <div className="bg-slate-800/40 border border-slate-700/50 p-6 sm:p-8 rounded-3xl mb-10 shadow-sm flex flex-col">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Trophy size={20} className="text-emerald-400" /> Personal Bests & Averages
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-8 border-b border-slate-700/50 pb-6">
          <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700">
            {['time', 'words', 'quote', 'custom'].map(mode => (
              <button 
                key={mode}
                onClick={() => setPbMode(mode)} 
                className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all capitalize ${pbMode === mode ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="h-8 w-px bg-slate-700 hidden sm:block mx-2"></div>

          <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 overflow-x-auto max-w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
            {availablePbSettings.map(setting => (
              <button 
                key={setting}
                onClick={() => setPbSetting(setting)} 
                className={`px-3 py-2 text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${pbSetting === setting ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {setting}
              </button>
            ))}
          </div>
        </div>

        {/* Detailed Stats Grid for the selected setting */}
        {pbStats ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Best Speed - Human Readable Footer */}
            <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/50 hover:bg-slate-800 transition-colors flex flex-col justify-between">
              <div>
                <div className="text-slate-400 text-sm font-semibold mb-3">Best Speed</div>
                <div className="text-4xl font-extrabold text-white mb-2 tracking-tight cursor-help w-fit" title={`${formatExact(pbStats.bestSpeed.wpm)} wpm`}>
                  {formatRounded(pbStats.bestSpeed.wpm)} <span className="text-emerald-400 text-xl font-semibold">wpm</span>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-700/50 text-slate-400 text-sm font-medium leading-relaxed">
                with <span className="text-white font-bold">{formatRounded(pbStats.bestSpeed.acc)}%</span> accuracy on <span className="text-slate-200">{new Date(pbStats.bestSpeed.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>.
              </div>
            </div>

            {/* Best Accuracy - Human Readable Footer */}
            <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/50 hover:bg-slate-800 transition-colors flex flex-col justify-between">
              <div>
                <div className="text-slate-400 text-sm font-semibold mb-3">Best Accuracy</div>
                <div className="text-4xl font-extrabold text-white mb-2 tracking-tight cursor-help w-fit" title={`${formatExact(pbStats.bestAcc.acc)}%`}>
                  {formatRounded(pbStats.bestAcc.acc)} <span className="text-slate-400 text-2xl font-semibold">%</span>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-700/50 text-slate-400 text-sm font-medium leading-relaxed">
                at <span className="text-white font-bold">{formatRounded(pbStats.bestAcc.wpm)} wpm</span> on <span className="text-slate-200">{new Date(pbStats.bestAcc.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>.
              </div>
            </div>

            {/* Best Consistency - Human Readable Footer */}
            <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/50 hover:bg-slate-800 transition-colors flex flex-col justify-between">
              <div>
                <div className="text-slate-400 text-sm font-semibold mb-3">Best Consistency</div>
                <div className="text-4xl font-extrabold text-white mb-2 tracking-tight cursor-help w-fit" title={`${formatExact(pbStats.bestCons.cons)}%`}>
                  {formatRounded(pbStats.bestCons.cons)} <span className="text-slate-400 text-2xl font-semibold">%</span>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-slate-700/50 text-slate-400 text-sm font-medium leading-relaxed">
                at <span className="text-white font-bold">{formatRounded(pbStats.bestCons.wpm)} wpm</span> on <span className="text-slate-200">{new Date(pbStats.bestCons.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>.
              </div>
            </div>

            {/* Average Speed */}
            <div className="bg-slate-800/30 p-6 rounded-3xl border border-slate-700/50 hover:bg-slate-800/50 transition-colors">
              <div className="text-slate-400 text-sm font-semibold mb-3">Average Speed</div>
              <div className="text-3xl font-extrabold text-slate-200 tracking-tight cursor-help w-fit" title={`${formatExact(pbStats.avgSpeed)} wpm`}>
                {formatRounded(pbStats.avgSpeed)} <span className="text-emerald-400 text-lg font-semibold">wpm</span>
              </div>
            </div>

            {/* Average Accuracy */}
            <div className="bg-slate-800/30 p-6 rounded-3xl border border-slate-700/50 hover:bg-slate-800/50 transition-colors">
              <div className="text-slate-400 text-sm font-semibold mb-3">Average Accuracy</div>
              <div className="text-3xl font-extrabold text-slate-200 tracking-tight cursor-help w-fit" title={`${formatExact(pbStats.avgAcc)}%`}>
                {formatRounded(pbStats.avgAcc)} <span className="text-slate-500 text-xl font-semibold">%</span>
              </div>
            </div>

            {/* Average Consistency */}
            <div className="bg-slate-800/30 p-6 rounded-3xl border border-slate-700/50 hover:bg-slate-800/50 transition-colors">
              <div className="text-slate-400 text-sm font-semibold mb-3">Average Consistency</div>
              <div className="text-3xl font-extrabold text-slate-200 tracking-tight cursor-help w-fit" title={`${formatExact(pbStats.avgCons)}%`}>
                {formatRounded(pbStats.avgCons)} <span className="text-slate-500 text-xl font-semibold">%</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full min-h-[200px] flex flex-col items-center justify-center text-slate-500 font-medium">
            <Target size={32} className="mb-3 opacity-20" />
            <p>No tests found for {pbMode} {pbSetting !== 'all' ? `(${pbSetting})` : ''}</p>
          </div>
        )}
      </div>

      {/* --- SPEED TRENDS CHART --- */}
      <div className="bg-slate-800/40 border border-slate-700/50 p-6 sm:p-8 rounded-3xl h-[500px] sm:h-[550px] relative overflow-hidden mb-10 shadow-sm flex flex-col">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-30"></div>
        
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Activity size={20} className="text-emerald-400" /> Speed Trends 
          </h2>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 mb-8 border-b border-slate-700/50 pb-6">
          <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700">
            {['time', 'words', 'quote', 'custom'].map(mode => (
              <button 
                key={mode}
                onClick={() => {
                  setChartMode(mode);
                  setChartSetting('all');
                }} 
                className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all capitalize ${chartMode === mode ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="h-8 w-px bg-slate-700 hidden sm:block mx-2"></div>

          <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 overflow-x-auto max-w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
            <button 
              onClick={() => setChartSetting('all')} 
              className={`px-3 py-2 text-sm font-semibold rounded-lg transition-all ${chartSetting === 'all' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
            >
              all
            </button>
            {availableSettingsForMode.map(setting => (
              <button 
                key={setting}
                onClick={() => setChartSetting(setting)} 
                className={`px-3 py-2 text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${chartSetting === setting ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {setting}
              </button>
            ))}
          </div>
        </div>
        
        <div className="flex-1 w-full min-h-[300px]">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 0, bottom: 0, left: -25 }}>
                <defs>
                  <linearGradient id="colorWpm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="#334155" vertical={false} opacity={0.5} />
                <XAxis dataKey="timestamp" tickFormatter={(unixTime) => new Date(unixTime).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })} stroke="#64748b" tick={{fill: '#94a3b8', fontSize: 12, fontWeight: 500}} axisLine={false} tickLine={false} dy={15} minTickGap={40} />
                <YAxis stroke="#64748b" tick={{fill: '#94a3b8', fontSize: 12, fontWeight: 500}} axisLine={false} tickLine={false} dx={-10} />
                <Tooltip content={<CustomChartTooltip />} cursor={{ stroke: '#34d399', strokeWidth: 1.5, strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="displayWpm" stroke="#34d399" strokeWidth={2.5} fillOpacity={1} fill="url(#colorWpm)" activeDot={{ r: 6, fill: '#0B1120', stroke: '#34d399', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
             <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 font-medium">
                <Target size={32} className="mb-3 opacity-20" />
                <p>No tests found for {chartMode} {chartSetting !== 'all' ? `(${chartSetting})` : ''}</p>
             </div>
          )}
        </div>
      </div>

      {/* --- RECENT TESTS LIST --- */}
      <div className="bg-slate-800/40 border border-slate-700/50 rounded-3xl overflow-hidden shadow-sm">
        <div className="bg-slate-800/60 p-6 border-b border-slate-700/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <List size={20} className="text-emerald-400"/>
            <h2 className="text-base font-bold text-white">Recent Tests</h2>
          </div>
          <span className="text-sm font-medium text-slate-400 bg-slate-800 px-3 py-1 rounded-full border border-slate-700">Showing {displayedLogs.length} of {totalTests}</span>
        </div>
        
        <div className="divide-y divide-slate-700/50">
          {displayedLogs.map((test, idx) => {
            const durationStr = test.testDuration ? `${formatRounded(test.testDuration)}s` : '-';
            const wordsCount = test.testDuration ? formatRounded((test.wpm * test.testDuration) / 60) : (test.mode === 'words' ? test.mode2 : '-');
            const modeSettings = test.mode2 ? ` [${test.mode2}]` : '';

            return (
              <div key={idx} className="p-5 flex flex-col xl:flex-row xl:items-center justify-between hover:bg-slate-800/80 transition-all duration-200 border-l-4 border-transparent hover:border-emerald-400 gap-4">
                <div className="flex items-center gap-3">
                  <div className="bg-slate-800 p-2 rounded-xl hidden sm:block">
                    <Keyboard size={16} className="text-emerald-500" />
                  </div>
                  <span className="text-slate-300 font-medium text-sm">
                    {new Date(test.timestamp).toLocaleString('en-GB', { 
                      day: 'numeric', month: 'short', year: 'numeric', 
                      hour: '2-digit', minute:'2-digit' 
                    })}
                  </span>
                </div>
                
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center xl:justify-end gap-x-6 gap-y-3 text-sm">
                  <span className="text-slate-400 font-medium">Mode: <span className="text-slate-200">{test.mode || 'N/A'}{modeSettings}</span></span>
                  <span className="text-slate-400 font-medium">Duration: <span className="text-slate-200">{durationStr}</span></span>
                  <span className="text-slate-400 font-medium">Words: <span className="text-slate-200">{wordsCount}</span></span>
                  
                  <span className="text-slate-400 font-medium">Consistency: <span className="text-slate-200 cursor-help" title={`${formatExact(test.consistency)}%`}>{formatRounded(test.consistency)}%</span></span>
                  <span className="text-slate-400 font-medium">Accuracy: <span className="text-slate-200 cursor-help" title={`${formatExact(test.acc)}%`}>{formatRounded(test.acc)}%</span></span>
                  
                  <span className="text-slate-400 font-medium bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700">
                    Speed: <span className="text-emerald-400 text-base font-bold ml-1 cursor-help" title={`${formatExact(test.wpm)} wpm`}>{formatRounded(test.wpm)}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {visibleLogs < history.length && (
          <button 
            onClick={() => setVisibleLogs(prev => prev + 10)}
            className="w-full p-5 text-slate-300 hover:text-white hover:bg-slate-700/50 flex items-center justify-center gap-2 transition-all duration-300 font-medium text-sm border-t border-slate-700/50"
          >
            Load More Tests <ChevronDown size={18} className="text-emerald-400" />
          </button>
        )}
      </div>

    </div>
  );
}

function StatCard({ title, icon: Icon, value, exactStr, unit, footer, colSpan = "" }) {
  return (
    <div className={`bg-slate-800/40 border border-slate-700/50 p-6 rounded-3xl flex flex-col h-full hover:bg-slate-800/60 transition-colors shadow-sm ${colSpan}`}>
      <h2 className="text-sm font-semibold text-slate-400 flex items-center gap-2 mb-4">
        <Icon size={18} className="text-emerald-400" /> {title}
      </h2>
      <div className="flex items-baseline gap-2 group w-fit cursor-help" title={exactStr}>
        <p className="text-4xl lg:text-5xl font-extrabold text-white tracking-tight leading-none">{value}</p>
        {unit && <span className="text-emerald-400 font-semibold text-sm">{unit}</span>}
      </div>
      <div className="mt-auto pt-6 border-t border-slate-700/50 min-h-[70px] flex items-center">
        {footer ? footer : <span className="text-transparent select-none">-</span>}
      </div>
    </div>
  );
}

export default App;