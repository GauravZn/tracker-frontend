import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid 
} from 'recharts';
import { Terminal, Zap, Target, Activity, Clock, List, ArrowUp, ArrowDown, ChevronDown, Calendar, Trophy } from 'lucide-react';
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
function App() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState('all');
  const [heatmapFilter, setHeatmapFilter] = useState('last12months');
  const [visibleLogs, setVisibleLogs] = useState(10);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    axios.get(`${API_BASE_URL}/api/history?days=${timeframe}`)
      .then(res => {
        setHistory(res.data);
        setLoading(false);
      })
      .catch(err => console.error("Error fetching data:", err));
  }, [timeframe]);

  // --- Helper: Format Seconds into Human Readable Time ---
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

  const chartData = useMemo(() => {
    const windowSize = timeframe === '7' ? 1 : timeframe === '30' ? 3 : 10;
    return history.map((point, index, arr) => {
      const start = Math.max(0, index - windowSize + 1);
      const subset = arr.slice(start, index + 1);
      const avgWpm = subset.reduce((sum, p) => sum + (p.wpm || 0), 0) / subset.length;
      return { 
        ...point, 
        displayWpm: Math.round(avgWpm)
      };
    });
  }, [history, timeframe]);

  const availableYears = useMemo(() => {
    const years = history.map(t => new Date(t.timestamp).getFullYear());
    return [...new Set(years)].sort((a, b) => b - a);
  }, [history]);

  const durationTests = useMemo(() => {
    const now = new Date();
    let start, end;

    if (heatmapFilter === 'last12months') {
      end = now;
      // 🔥 FIX: 11 months prior + current month = exactly 12 months (removes 13th month overflow)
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

  // Duration Specific Stats
  const durationTotal = durationTests.length;
  const durationTotalTime = durationTests.reduce((acc, t) => acc + (t.testDuration || 0), 0);
  const durationPeakWpm = durationTotal > 0 ? Math.max(...durationTests.map(t => t.wpm || 0)) : 0;
  const durationPeakAcc = durationTotal > 0 ? Math.max(...durationTests.map(t => t.acc || 0)) : 0;

  const heatmapMonths = useMemo(() => {
    if (history.length === 0) return [];
    
    const counts = {};
    const times = {};
    
    durationTests.forEach(t => {
      const d = new Date(t.timestamp);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      counts[dateStr] = (counts[dateStr] || 0) + 1;
      times[dateStr] = (times[dateStr] || 0) + (t.testDuration || 0); // Accumulate daily time
    });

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
          time: times[dateStr] || 0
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
    if (count === 0) return 'bg-transparent border-cyan-800/80'; 
    if (count < 5) return 'bg-cyan-900 border-cyan-800 hover:border-cyan-400';
    if (count < 15) return 'bg-cyan-700 border-cyan-500 hover:border-cyan-300';
    if (count < 30) return 'bg-cyan-500 border-cyan-300 hover:border-white';
    return 'bg-cyan-300 border-cyan-100 shadow-[0_0_10px_rgba(103,232,249,0.8)] hover:bg-white hover:border-white';
  };

  const selectHeatmapFilter = (val) => {
    setHeatmapFilter(val);
    setIsDropdownOpen(false);
  };

  if (loading && history.length === 0) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center font-mono text-cyan-400 animate-pulse gap-2">
        <Terminal size={24} /> <span>FETCHING_TELEMETRY...</span>
      </div>
    );
  }

  // --- STATS ENGINE ---
  const totalTests = history.length;
  const allTimeDuration = history.reduce((acc, curr) => acc + (curr.testDuration || 0), 0);
  
  const peakTest = history.reduce((max, test) => (test.wpm || 0) > (max.wpm || 0) ? test : max, history[0] || {});
  const peakWpm = peakTest.wpm || 0;
  const peakAcc = peakTest.acc || 0;
  const peakDur = peakTest.testDuration ? `${Math.round(peakTest.testDuration)}s` : (peakTest.mode2 ? `[${peakTest.mode2}]` : 'N/A');

  const allTimeAvgWpm = Math.round(history.reduce((acc, curr) => acc + (curr.wpm || 0), 0) / (totalTests || 1));
  const recentTestsForStats = history.slice(-20);
  const recentAvgWpm = Math.round(recentTestsForStats.reduce((acc, curr) => acc + (curr.wpm || 0), 0) / (recentTestsForStats.length || 1));
  const recentAvgAcc = Math.round(recentTestsForStats.reduce((acc, curr) => acc + (curr.acc || 0), 0) / (recentTestsForStats.length || 1));
  
  const wpmDelta = recentAvgWpm - allTimeAvgWpm;
  const isWpmUp = wpmDelta >= 0;

  const displayedLogs = [...history].reverse().slice(0, visibleLogs);

  const CustomChartTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const rawPoint = history.find(p => p.timestamp === payload[0].payload.timestamp);
      return (
        <div className="bg-black/95 border border-cyan-500 p-4 rounded-lg shadow-[0_0_15px_rgba(6,182,212,0.3)] font-mono z-50">
          <p className="text-cyan-600 text-xs mb-2">{new Date(label).toLocaleString('en-GB')}</p>
          <div className="flex flex-col gap-1">
            <p className="text-cyan-300 font-bold">Trend Value: <span className="text-white">{payload[0].value} WPM</span></p>
            {timeframe !== '7' && <p className="text-cyan-600 text-xs">Raw Score: {rawPoint?.wpm} WPM</p>}
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-black text-cyan-400 p-4 sm:p-6 md:p-10 font-mono selection:bg-cyan-900 selection:text-white pb-20 overflow-x-hidden">
      
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 border-b border-cyan-900/50 pb-6 gap-4">
        <div className="flex items-center gap-4 group cursor-default">
          <div className="p-3 bg-cyan-950/30 rounded-lg border border-cyan-900/50 transition-all duration-300 group-hover:bg-cyan-900/40 group-hover:border-cyan-500/50 group-hover:shadow-[0_0_15px_rgba(6,182,212,0.2)]">
            <Terminal size={28} className="text-cyan-400 group-hover:text-cyan-300 transition-colors" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-white group-hover:text-cyan-50 transition-colors">ZEN_COMMANDER</h1>
            <p className="text-cyan-700 text-xs sm:text-sm tracking-widest mt-1">TYPING_TELEMETRY_SYSTEM</p>
          </div>
        </div>
      </header>

      {/* Expanded Grid for Total Time */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 mb-8">
        <div className="col-span-1 sm:col-span-2 bg-gradient-to-br from-cyan-950/40 to-black border border-cyan-800/50 p-6 rounded-xl relative overflow-hidden group transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_20px_rgba(6,182,212,0.15)] hover:border-cyan-500/50 cursor-default flex flex-col justify-between">
          <h2 className="text-xs text-cyan-600 font-semibold tracking-wider flex items-center gap-2 mb-2 group-hover:text-cyan-400 transition-colors">
            <Zap size={14} /> PEAK_PERFORMANCE
          </h2>
          <div className="flex items-baseline gap-2 mb-3">
            <p className="text-5xl sm:text-6xl font-black text-white">{peakWpm}</p>
            <span className="text-cyan-600 font-bold">WPM</span>
          </div>
          <div className="flex items-center gap-4 border-t border-cyan-900/50 pt-3">
            <span className="text-xs text-cyan-700 tracking-widest">ACC: <span className="text-cyan-300 font-bold">{peakAcc}%</span></span>
            <span className="text-xs text-cyan-700 tracking-widest">DUR: <span className="text-cyan-300 font-bold">{peakDur}</span></span>
          </div>
        </div>
        
        <div className="bg-black border border-cyan-900/50 p-5 rounded-xl flex flex-col justify-between group transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_15px_rgba(6,182,212,0.1)] hover:border-cyan-600/50 cursor-default">
          <h2 className="text-xs text-cyan-700 flex items-center gap-2 group-hover:text-cyan-500 transition-colors">
            <Activity size={14} /> CURRENT_FORM
          </h2>
          <div>
            <div className="flex items-baseline gap-2">
              <p className="text-3xl font-bold text-cyan-100 group-hover:text-white transition-colors">{recentAvgWpm}</p>
              <span className="text-sm text-cyan-800">WPM</span>
            </div>
            <div className="mt-2 text-[10px] sm:text-xs text-cyan-700 tracking-wide font-semibold">
              VS BASELINE: <span className={isWpmUp ? 'text-green-400' : 'text-red-400'}>{wpmDelta > 0 ? '+' : ''}{wpmDelta} WPM</span>
            </div>
          </div>
        </div>
        
        <div className="bg-black border border-cyan-900/50 p-5 rounded-xl flex flex-col justify-between group transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_15px_rgba(6,182,212,0.1)] hover:border-cyan-600/50 cursor-default">
          <h2 className="text-xs text-cyan-700 flex items-center gap-2 group-hover:text-cyan-500 transition-colors"><Target size={14} /> RECENT_ACCURACY</h2>
          <p className="text-3xl font-bold text-cyan-100 group-hover:text-white transition-colors">{recentAvgAcc}%</p>
        </div>
        
        <div className="bg-black border border-cyan-900/50 p-5 rounded-xl flex flex-col justify-between group transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_15px_rgba(6,182,212,0.1)] hover:border-cyan-600/50 cursor-default">
          <h2 className="text-xs text-cyan-700 flex items-center gap-2 group-hover:text-cyan-500 transition-colors"><Activity size={14} /> ALL_TIME_BASELINE</h2>
          <p className="text-3xl font-bold text-cyan-800 group-hover:text-cyan-600 transition-colors">{allTimeAvgWpm} <span className="text-sm font-normal">WPM</span></p>
        </div>

        {/* 🔥 NEW ALL-TIME TIME CARD 🔥 */}
        <div className="bg-black border border-cyan-900/50 p-5 rounded-xl flex flex-col justify-between group transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_15px_rgba(6,182,212,0.1)] hover:border-cyan-600/50 cursor-default">
          <h2 className="text-xs text-cyan-700 flex items-center gap-2 group-hover:text-cyan-500 transition-colors"><Clock size={14} /> TOTAL_TIME_TYPED</h2>
          <p className="text-2xl font-bold text-cyan-800 group-hover:text-cyan-600 transition-colors">{formatDuration(allTimeDuration)}</p>
        </div>
      </div>

      <div className="bg-black border border-cyan-900/50 p-4 sm:p-6 rounded-xl mb-8 transition-all duration-300 hover:border-cyan-800/80 hover:shadow-[0_0_30px_rgba(6,182,212,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-4">
          <h2 className="text-sm font-semibold tracking-widest text-cyan-600 flex items-center gap-2">
            <Calendar size={16} /> ACTIVITY_MATRIX
          </h2>
          
          <div className="relative z-20 w-full sm:w-auto">
            <button 
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              onBlur={() => setTimeout(() => setIsDropdownOpen(false), 200)} 
              className="flex items-center justify-between w-full sm:w-48 bg-black border border-cyan-900 text-cyan-400 text-xs font-semibold tracking-widest rounded-md px-4 py-2 hover:border-cyan-500 hover:bg-cyan-950/30 transition-all focus:outline-none"
            >
              {heatmapFilter === 'last12months' ? 'LAST 12 MONTHS' : heatmapFilter === 'all' ? 'ALL TIME' : heatmapFilter}
              <ChevronDown size={14} className={`text-cyan-600 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
            
            {isDropdownOpen && (
              <div className="absolute right-0 sm:right-auto mt-2 w-full sm:w-48 bg-black border border-cyan-900 rounded-md shadow-[0_0_20px_rgba(0,0,0,0.9)] overflow-hidden">
                <button onMouseDown={() => selectHeatmapFilter('last12months')} className="w-full text-left px-4 py-3 text-xs tracking-widest text-cyan-400 hover:bg-cyan-900 hover:text-white transition-colors">
                  LAST 12 MONTHS
                </button>
                <button onMouseDown={() => selectHeatmapFilter('all')} className="w-full text-left px-4 py-3 text-xs tracking-widest text-cyan-400 hover:bg-cyan-900 hover:text-white transition-colors border-t border-cyan-900/50">
                  ALL TIME
                </button>
                {availableYears.map(year => (
                  <button key={year} onMouseDown={() => selectHeatmapFilter(year.toString())} className="w-full text-left px-4 py-3 text-xs tracking-widest text-cyan-400 hover:bg-cyan-900 hover:text-white transition-colors border-t border-cyan-900/50">
                    {year}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 sm:gap-3 mb-6">
          <div className="bg-cyan-950/20 px-3 py-2 rounded-md border border-cyan-900/40 flex items-center gap-2 shadow-inner">
            <span className="text-cyan-700 text-[10px] sm:text-xs tracking-widest">TESTS:</span>
            <span className="text-cyan-100 font-bold text-xs sm:text-sm">{durationTotal}</span>
          </div>
          {/* 🔥 NEW DURATION BANNER (Dynamic to Matrix Range) 🔥 */}
          <div className="bg-cyan-950/20 px-3 py-2 rounded-md border border-cyan-900/40 flex items-center gap-2 shadow-inner">
            <span className="text-cyan-700 text-[10px] sm:text-xs tracking-widest">TIME:</span>
            <span className="text-cyan-300 font-bold text-xs sm:text-sm">{formatDuration(durationTotalTime)}</span>
          </div>
          <div className="bg-cyan-950/20 px-3 py-2 rounded-md border border-cyan-900/40 flex items-center gap-2 shadow-inner">
            <span className="text-cyan-700 text-[10px] sm:text-xs tracking-widest">PEAK:</span>
            <span className="text-cyan-300 font-bold text-xs sm:text-sm">{durationPeakWpm}</span>
          </div>
          <div className="bg-cyan-950/20 px-3 py-2 rounded-md border border-cyan-900/40 flex items-center gap-2 shadow-inner">
            <span className="text-cyan-700 text-[10px] sm:text-xs tracking-widest">ACC:</span>
            <span className="text-cyan-300 font-bold text-xs sm:text-sm">{durationPeakAcc}%</span>
          </div>
        </div>
        
        <div className={`w-full pb-4 pt-4 ${heatmapFilter !== 'all' ? 'overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:\'none\'] [scrollbar-width:\'none\']' : ''}`}>
          <div className={`flex gap-x-6 sm:gap-x-8 gap-y-10 ${heatmapFilter === 'all' ? 'flex-wrap' : 'flex-nowrap min-w-max pr-4'}`}>
            {heatmapMonths.map((month) => (
              <div key={month.id} className="flex flex-col gap-2">
                <div className="grid grid-rows-7 grid-flow-col gap-[3px] sm:gap-1">
                  {month.days.map((day) => {
                    if (day.isPadding) {
                      return <div key={day.id} className={`w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] md:w-[14px] md:h-[14px] rounded-[2px] border ${getHeatmapColor(0, true)}`} />;
                    }
                    return (
                      <div 
                        key={day.id} 
                        className={`w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] md:w-[14px] md:h-[14px] rounded-[2px] border transition-all duration-300 hover:scale-150 hover:z-10 ${getHeatmapColor(day.count, false)}`}
                        /* 🔥 FIX: Added Total Time Typed into the Native Tooltip! + Removed Crosshair Cursor */
                        title={`${day.count} tests (${formatDuration(day.time)}) on ${day.rawDate.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`}
                      />
                    );
                  })}
                </div>
                <span className="text-cyan-800 text-[10px] sm:text-xs text-center font-semibold tracking-widest">{month.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[10px] sm:text-xs text-cyan-800 mt-6 justify-end">
          <span>Less</span>
          <div className="w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-[2px] bg-transparent border border-cyan-800/80" />
          <div className="w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-[2px] bg-cyan-900 border border-cyan-800" />
          <div className="w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-[2px] bg-cyan-700 border border-cyan-600" />
          <div className="w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-[2px] bg-cyan-500 border border-cyan-400" />
          <div className="w-[10px] h-[10px] sm:w-[12px] sm:h-[12px] rounded-[2px] bg-cyan-300 border border-cyan-200" />
          <span>More</span>
        </div>
      </div>

      <div className="bg-black border border-cyan-900/50 p-4 sm:p-6 rounded-xl h-[350px] sm:h-[400px] relative overflow-hidden mb-8 transition-all duration-300 hover:border-cyan-800/80 hover:shadow-[0_0_30px_rgba(6,182,212,0.03)]">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-cyan-500 to-transparent opacity-20"></div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
          <h2 className="text-sm font-semibold tracking-widest text-cyan-600 flex items-center gap-2">
            <Activity size={16} /> VELOCITY_TRENDS 
            <span className="hidden sm:inline">
              {timeframe === '7' ? '(RAW DATA)' : timeframe === '30' ? '(LIGHT SMOOTHING)' : '(10-TEST MOVING AVG)'}
            </span>
          </h2>
          <div className="flex items-center bg-cyan-950/20 p-1 rounded-lg border border-cyan-900/30 w-full sm:w-auto justify-between">
            <button onClick={() => setTimeframe('7')} className={`px-3 sm:px-4 py-1.5 text-xs rounded-md transition-all ${timeframe === '7' ? 'bg-cyan-900 text-white shadow-md' : 'text-cyan-700 hover:text-cyan-300 hover:bg-cyan-950/50'}`}>7D</button>
            <button onClick={() => setTimeframe('30')} className={`px-3 sm:px-4 py-1.5 text-xs rounded-md transition-all ${timeframe === '30' ? 'bg-cyan-900 text-white shadow-md' : 'text-cyan-700 hover:text-cyan-300 hover:bg-cyan-950/50'}`}>30D</button>
            <button onClick={() => setTimeframe('all')} className={`px-3 sm:px-4 py-1.5 text-xs rounded-md transition-all ${timeframe === 'all' ? 'bg-cyan-900 text-white shadow-md' : 'text-cyan-700 hover:text-cyan-300 hover:bg-cyan-950/50'}`}>ALL</button>
          </div>
        </div>
        
        <ResponsiveContainer width="100%" height="80%">
          <AreaChart data={chartData} margin={{ top: 10, right: 0, bottom: 0, left: -25 }}>
            <defs>
              <linearGradient id="colorWpm" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.4}/>
                <stop offset="95%" stopColor="#22d3ee" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#083344" vertical={false} />
            <XAxis dataKey="timestamp" tickFormatter={(unixTime) => new Date(unixTime).toLocaleDateString('en-GB')} stroke="#0e7490" tick={{fill: '#0e7490', fontSize: 10}} axisLine={false} tickLine={false} dy={10} minTickGap={40} />
            <YAxis stroke="#0e7490" tick={{fill: '#0e7490', fontSize: 10}} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomChartTooltip />} cursor={{ stroke: '#22d3ee', strokeWidth: 1, strokeDasharray: '4 4' }} />
            <Area type="monotone" dataKey="displayWpm" stroke="#22d3ee" strokeWidth={timeframe === '7' ? 2 : 3} fillOpacity={1} fill="url(#colorWpm)" activeDot={{ r: 6, fill: '#000', stroke: '#22d3ee', strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-black border border-cyan-900/50 rounded-xl overflow-hidden transition-all duration-300 hover:border-cyan-800/80 hover:shadow-[0_0_30px_rgba(6,182,212,0.03)]">
        <div className="bg-cyan-950/20 p-4 border-b border-cyan-900/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <List size={16} className="text-cyan-600"/>
            <h2 className="text-sm font-semibold tracking-widest text-cyan-600">TEST_LOGS</h2>
          </div>
          <span className="text-xs text-cyan-800">SHOWING {displayedLogs.length} OF {totalTests}</span>
        </div>
        
        <div className="divide-y divide-cyan-900/30">
          {displayedLogs.map((test, idx) => {
            const durationStr = test.testDuration ? `${Math.round(test.testDuration)}s` : '-';
            const wordsCount = test.testDuration ? Math.round((test.wpm * test.testDuration) / 60) : (test.mode === 'words' ? test.mode2 : '-');
            const consistencyStr = test.consistency ? `${test.consistency}%` : '-';
            const modeSettings = test.mode2 ? ` [${test.mode2}]` : '';

            return (
              <div key={idx} className="p-4 flex flex-col xl:flex-row xl:items-center justify-between hover:bg-cyan-950/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg border-l-2 border-transparent hover:border-cyan-500 gap-4 cursor-default">
                <div className="flex items-center gap-3">
                  <Clock size={16} className="text-cyan-800 hidden sm:block" />
                  <span className="text-cyan-100 text-xs sm:text-sm whitespace-nowrap">
                    {new Date(test.timestamp).toLocaleString('en-GB', { 
                      day: '2-digit', month: '2-digit', year: 'numeric', 
                      hour: '2-digit', minute:'2-digit' 
                    })}
                  </span>
                </div>
                
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center xl:justify-end gap-x-4 gap-y-2 text-[11px] sm:text-sm">
                  <span className="text-cyan-700 tracking-wider">MODE: <span className="text-cyan-400">{test.mode || 'N/A'}{modeSettings}</span></span>
                  <span className="text-cyan-700 tracking-wider">DUR: <span className="text-cyan-400">{durationStr}</span></span>
                  <span className="text-cyan-700 tracking-wider">WORDS: <span className="text-cyan-400">{wordsCount}</span></span>
                  <span className="text-cyan-700 tracking-wider">CON: <span className="text-cyan-400">{consistencyStr}</span></span>
                  <span className="text-cyan-700 tracking-wider">ACC: <span className="text-cyan-400">{test.acc}%</span></span>
                  <span className="text-cyan-700 tracking-wider">WPM: <span className="text-white font-bold">{test.wpm}</span></span>
                </div>
              </div>
            );
          })}
        </div>

        {visibleLogs < history.length && (
          <button 
            onClick={() => setVisibleLogs(prev => prev + 10)}
            className="w-full p-4 text-cyan-600 hover:text-cyan-300 hover:bg-cyan-900/40 flex items-center justify-center gap-2 transition-all duration-300 font-semibold tracking-widest text-xs border-t border-cyan-900/50"
          >
            LOAD_MORE_LOGS <ChevronDown size={16} className="animate-bounce" />
          </button>
        )}
      </div>

    </div>
  );
}

export default App;