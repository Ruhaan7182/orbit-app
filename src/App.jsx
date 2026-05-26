import React, { useState, useRef, useEffect } from 'react';

const CATEGORIES = [
  { label: 'Work', color: '#06b6d4', emoji: '💻', type: 'productive' },
  { label: 'Exercise', color: '#10b981', emoji: '🏃', type: 'productive' },
  { label: 'Sleep', color: '#6366f1', emoji: '😴', type: 'relaxing' },
  { label: 'Chill', color: '#f59e0b', emoji: '🎮', type: 'relaxing' },
];

function App() {
  const [hoverTime, setHoverTime] = useState("12:00");
  const [activeCategory, setActiveCategory] = useState(CATEGORIES[0]);
  const [selectionStart, setSelectionStart] = useState(null);
  const [currentMouseHour, setCurrentMouseHour] = useState(0);
  const [customLabel, setCustomLabel] = useState("");
  const [now, setNow] = useState(new Date());
  const [dragging, setDragging] = useState(null); 

  const [blocks, setBlocks] = useState(() => {
    const saved = localStorage.getItem('orbit_blocks');
    return saved ? JSON.parse(saved) : [];
  });

  const [templates, setTemplates] = useState(() => {
    const saved = localStorage.getItem('orbit_templates');
    return saved ? JSON.parse(saved) : [];
  });
  const [templateName, setTemplateName] = useState("");

  const svgRef = useRef(null);
  const hours = Array.from({ length: 24 }, (_, i) => i);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    localStorage.setItem('orbit_blocks', JSON.stringify(blocks));
    localStorage.setItem('orbit_templates', JSON.stringify(templates));
  }, [blocks, templates]);

  // --- NEW: HELPER TO FORMAT DECIMAL TO HH:MM ---
  const formatTime = (decimalHour) => {
    const h = Math.floor(decimalHour) % 24;
    const m = Math.round((decimalHour % 1) * 60);
    
    // Handle the 60-minute overflow
    const finalH = m === 60 ? (h + 1) % 24 : h;
    const finalM = m === 60 ? 0 : m;

    return `${finalH.toString().padStart(2, '0')}:${finalM.toString().padStart(2, '0')}`;
  };

  // --- PHYSICS ENGINE ---
  const isHourInRange = (h, s, e) => {
    if (s <= e) return h >= s && h <= e;
    return h >= s || h <= e; 
  };

  const isOverlap = (s1, e1, excludeId = null) => {
    return blocks.some(b => {
      if (excludeId && b.id === excludeId) return false;
      const s2 = b.start;
      const e2 = b.end;
      return isHourInRange(s1, s2, e2) || isHourInRange(e1, s2, e2) || 
             isHourInRange(s2, s1, e1) || isHourInRange(e2, s1, e1);
    });
  };

  const getHourFromEvent = (e) => {
    if (!svgRef.current) return 0;
    const rect = svgRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const angleRad = Math.atan2(e.clientY - centerY, e.clientX - centerX);
    let angleDeg = (angleRad * 180) / Math.PI + 90;
    if (angleDeg < 0) angleDeg += 360;
    return (angleDeg / 360) * 24;
  };

  const handleMouseMove = (e) => {
    const totalHours = getHourFromEvent(e);
    setCurrentMouseHour(totalHours);
    setHoverTime(formatTime(totalHours));

    if (dragging) {
      setBlocks(prev => prev.map(b => {
        if (b.id === dragging.blockId) {
          const updated = { ...b, [dragging.type]: totalHours };
          if (isOverlap(updated.start, updated.end, b.id)) return b;
          return updated;
        }
        return b;
      }));
    }
  };

  const handleClick = (e) => {
    if (dragging) return;
    const hour = getHourFromEvent(e);
    if (selectionStart === null) {
      if (blocks.some(b => isHourInRange(hour, b.start, b.end))) return;
      setSelectionStart(hour);
    } else {
      if (isOverlap(selectionStart, hour)) {
        setSelectionStart(null);
        return;
      }
      const finalLabel = customLabel.trim() || activeCategory.label;
      setBlocks([...blocks, { 
        id: Date.now(), start: selectionStart, end: hour, 
        color: activeCategory.color, label: finalLabel, type: activeCategory.type 
      }]);
      setSelectionStart(null);
      setCustomLabel("");
    }
  };

  const saveAsTemplate = () => {
    if (!templateName.trim() || blocks.length === 0) return;
    setTemplates([...templates, { id: Date.now(), name: templateName, data: blocks }]);
    setTemplateName("");
  };

  const applyTemplate = (template) => {
    if (window.confirm(`Apply "${template.name}"?`)) {
      setBlocks(template.data.map(b => ({ ...b, id: Date.now() + Math.random() })));
    }
  };

  const polarToCartesian = (centerX, centerY, radius, angleInDegrees) => {
    const radians = ((angleInDegrees - 90) * Math.PI) / 180.0;
    return { x: centerX + radius * Math.cos(radians), y: centerY + radius * Math.sin(radians) };
  };

  const describeArc = (startHour, endHour, radius) => {
    const startAngle = (startHour / 24) * 360;
    let endAngle = (endHour / 24) * 360;
    if (endAngle < startAngle) endAngle += 360; 
    const start = polarToCartesian(50, 50, radius, endAngle);
    const end = polarToCartesian(50, 50, radius, startAngle);
    const largeArcFlag = (endAngle - startAngle <= 180) ? "0" : "1";
    return ["M", start.x, start.y, "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y].join(" ");
  };

  const prodHours = blocks.reduce((acc, b) => {
    if (b.type !== 'productive') return acc;
    let d = b.end - b.start; if (d < 0) d += 24; return acc + d;
  }, 0);
  const relaxHours = blocks.reduce((acc, b) => {
    if (b.type !== 'relaxing') return acc;
    let d = b.end - b.start; if (d < 0) d += 24; return acc + d;
  }, 0);
  const prodPercent = (prodHours / (prodHours + relaxHours || 1)) * 100;
  const nowHour = now.getHours() + now.getMinutes() / 60;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white font-sans p-4 select-none overflow-hidden" onMouseUp={() => setDragging(null)}>
      
      <header className="mb-6 text-center">
        <h1 className="text-6xl font-black tracking-tighter bg-gradient-to-b from-white to-slate-500 bg-clip-text text-transparent">ORBIT</h1>
        <p className="text-slate-600 mt-1 font-bold tracking-[0.5em] uppercase text-[10px]">High Precision Build</p>
      </header>

      <div className="flex flex-col lg:flex-row items-start justify-center gap-10 w-full max-w-[1600px]">
        
        {/* LEFT PANEL */}
        <div className="w-80 space-y-6">
          <div className="bg-slate-900/60 border border-white/10 p-7 rounded-[2.5rem] backdrop-blur-xl shadow-2xl">
            <h2 className="text-[11px] font-black tracking-widest text-cyan-400 uppercase mb-5">Balance</h2>
            <div className="h-2 w-full bg-slate-800 rounded-full flex overflow-hidden p-0.5 border border-white/5">
               <div className="h-full bg-cyan-400 shadow-[0_0_20px_#22d3ee] rounded-full transition-all duration-1000" style={{ width: `${prodPercent}%` }} />
               <div className="h-full bg-indigo-600 rounded-full ml-0.5 transition-all duration-1000" style={{ width: `${100 - prodPercent}%` }} />
            </div>
            <div className="flex justify-between mt-4 font-mono text-[11px] text-slate-500 font-bold uppercase">
               <span className="text-cyan-400">{prodHours.toFixed(1)}H FOCUS</span>
               <span className="text-indigo-400">{relaxHours.toFixed(1)}H REST</span>
            </div>
          </div>

          <div className="bg-slate-900/60 border border-white/5 p-6 rounded-[2.5rem] backdrop-blur-md">
            <h2 className="text-[11px] font-black tracking-widest text-indigo-400 uppercase mb-4">Routines</h2>
            <div className="space-y-2 mb-6 max-h-32 overflow-y-auto scrollbar-hide">
              {templates.map(t => (
                <div key={t.id} className="flex items-center justify-between bg-white/5 px-4 py-2.5 rounded-xl border border-white/5 group">
                  <span onClick={() => applyTemplate(t)} className="text-xs font-bold text-white/60 cursor-pointer hover:text-white">{t.name}</span>
                  <button onClick={() => setTemplates(templates.filter(x => x.id !== t.id))} className="text-[10px] text-red-500/30 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">✕</button>
                </div>
              ))}
            </div>
            <input 
              type="text" value={templateName} onChange={(e) => setTemplateName(e.target.value)}
              placeholder="New Routine..."
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-[10px] outline-none mb-2"
            />
            <button onClick={saveAsTemplate} className="w-full py-2 bg-indigo-500/10 border border-indigo-500/30 rounded-xl text-[10px] font-black tracking-widest text-indigo-400 hover:bg-indigo-500 hover:text-white transition-all uppercase">Save Template</button>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
             {CATEGORIES.map(c => (
               <button key={c.label} onClick={() => setActiveCategory(c)} className={`p-7 rounded-[2.2rem] border transition-all ${activeCategory.label === c.label ? 'bg-white/10 border-white/20 scale-105' : 'bg-transparent border-white/5 opacity-30'}`}>
                 <div className="text-4xl mb-2">{c.emoji}</div>
                 <div className="text-[12px] font-black uppercase tracking-tight">{c.label}</div>
               </button>
             ))}
          </div>
        </div>

        {/* CENTER: THE CLOCK */}
        <div className="flex flex-col items-center">
          <input 
            type="text" value={customLabel} onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="What's happening?"
            className="mb-8 w-full max-w-sm bg-slate-900/50 border border-white/10 rounded-2xl px-6 py-4 text-sm outline-none text-center focus:border-cyan-500/50 shadow-inner"
          />

          <div className="relative">
            <div className="absolute -inset-10 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none"></div>
            <div className="relative bg-slate-950 rounded-full p-4 border border-white/5 shadow-2xl">
              <svg ref={svgRef} onMouseMove={handleMouseMove} onClick={handleClick} viewBox="0 0 100 100" className="w-[320px] h-[320px] md:w-[450px] md:h-[450px]">
                {hours.map((h) => {
                  const angle = (h / 24) * 360;
                  const p1 = polarToCartesian(50, 50, 46, angle);
                  const p2 = polarToCartesian(50, 50, 49, angle);
                  return <line key={h} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} className="stroke-slate-800 stroke-[0.3]" />;
                })}

                {blocks.map((block) => {
                  const sPos = polarToCartesian(50, 50, 42, (block.start/24)*360);
                  const ePos = polarToCartesian(50, 50, 42, (block.end/24)*360);
                  return (
                    <g key={block.id}>
                      <path d={describeArc(block.start, block.end, 42)} fill="none" stroke={block.color} strokeWidth="8" strokeLinecap="round" className="opacity-90" />
                      <circle cx={sPos.x} cy={sPos.y} r="1.5" fill="white" className="cursor-pointer" onMouseDown={(e) => { e.stopPropagation(); setDragging({ blockId: block.id, type: 'start' }); }} />
                      <circle cx={ePos.x} cy={ePos.y} r="1.5" fill="white" className="cursor-pointer" onMouseDown={(e) => { e.stopPropagation(); setDragging({ blockId: block.id, type: 'end' }); }} />
                    </g>
                  );
                })}

                {selectionStart !== null && (
                  <path d={describeArc(selectionStart, currentMouseHour, 42)} fill="none" stroke={activeCategory.color} strokeWidth="8" strokeLinecap="round" className="opacity-20" strokeDasharray="1,2" />
                )}

                <line x1="50" y1="50" x2={polarToCartesian(50, 50, 48, (nowHour/24)*360).x} y2={polarToCartesian(50, 50, 48, (nowHour/24)*360).y} className="stroke-red-500 stroke-[0.3]" />
                <circle cx="50" cy="50" r="1.2" className="fill-red-500 shadow-[0_0_10px_red]" />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-8xl font-mono font-extralight tracking-tighter text-white/95 drop-shadow-2xl">{hoverTime}</span>
                <span className="text-[11px] text-cyan-400 font-black tracking-[0.5em] uppercase mt-4 bg-slate-900/90 px-4 py-1.5 rounded-full border border-white/5">
                  Orbiting
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: CHRONICLE (Minute Precision Fixed) */}
        <div className="w-80 h-[550px] flex flex-col">
          <h2 className="text-[11px] font-black tracking-[0.4em] text-slate-600 uppercase mb-5">Chronicle</h2>
          <div className="flex-1 overflow-y-auto space-y-3 pr-3 scrollbar-hide">
             {blocks.sort((a,b) => a.start - b.start).map(b => (
               <div key={b.id} className="group bg-slate-900/50 border border-white/5 p-5 rounded-[2rem] relative overflow-hidden backdrop-blur-sm hover:bg-slate-900/80 transition-all">
                 <div className="absolute left-0 top-0 bottom-0 w-1.5" style={{ backgroundColor: b.color }}></div>
                 <div className="flex justify-between items-center mb-1">
                   <span className="text-sm font-black text-white/80 tracking-tight">{b.label}</span>
                   <button onClick={() => setBlocks(blocks.filter(x => x.id !== b.id))} className="text-[10px] text-red-500 font-black opacity-0 group-hover:opacity-100 transition-opacity">DELETE</button>
                 </div>
                 {/* THIS LINE NOW USES formatTime FOR MINUTE PRECISION */}
                 <div className="text-[11px] font-mono text-slate-600">
                    {formatTime(b.start)} — {formatTime(b.end)}
                 </div>
               </div>
             ))}
          </div>
          <button onClick={() => setBlocks([])} className="mt-6 py-4 text-[10px] font-black tracking-[0.3em] text-white/5 hover:text-red-500 border border-white/5 rounded-2xl transition-all uppercase hover:bg-red-500/5">Factory Reset</button>
        </div>
      </div>
    </div>
  );
}

export default App;