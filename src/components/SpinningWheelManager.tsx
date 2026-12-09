import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Student } from '../types';
import { Award, Play, Plus, RotateCcw, Trash2, Users } from 'lucide-react';

interface SpinningWheelManagerProps {
  students: Student[];
}

const SLICE_PALETTE = [
  '#047857', // emerald-700
  '#0369a1', // sky-700
  '#b45309', // amber-700
  '#4338ca', // indigo-700
  '#0f766e', // teal-700
  '#be123c', // rose-700
  '#1d4ed8', // blue-700
  '#6d28d9', // violet-700
];

export const SpinningWheelManager: React.FC<SpinningWheelManagerProps> = ({ students }) => {
  const [bulkInput, setBulkInput] = useState('');
  const [singleInput, setSingleInput] = useState('');
  const [participants, setParticipants] = useState<string[]>([]);
  const [removeWinnerAfterSpin, setRemoveWinnerAfterSpin] = useState(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerName, setWinnerName] = useState<string | null>(null);
  const [rotationRad, setRotationRad] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const drawWheel = useCallback((names: string[], currentRot: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const cssSize = canvas.clientWidth || 360;
    const targetPx = Math.round(cssSize * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const radius = Math.max(40, cx - 12);

    if (names.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '700 14px Cairo, Tajawal, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('أضف أسماء الطلاب ثم اضغط ابدأ', cx, cy);
      ctx.restore();
      return;
    }

    const n = names.length;
    const sliceRad = (Math.PI * 2) / n;

    for (let i = 0; i < n; i++) {
      const startAngle = currentRot + i * sliceRad;
      const endAngle = startAngle + sliceRad;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = SLICE_PALETTE[i % SLICE_PALETTE.length];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Label along radial bisect
      const midAngle = startAngle + sliceRad / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(midAngle);
      ctx.fillStyle = '#ffffff';
      const fontSize = n > 16 ? 11 : n > 10 ? 12 : 14;
      ctx.font = `700 ${fontSize}px Cairo, Tajawal, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const label = names[i].length > 18 ? names[i].slice(0, 17) + '…' : names[i];
      ctx.fillText(label, radius - 14, 0);
      ctx.restore();
    }

    // Outer rim ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Center hub
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    ctx.restore();
  }, []);

  useEffect(() => {
    drawWheel(participants, rotationRad);
  }, [participants, rotationRad, drawWheel]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleAddBulkNames = () => {
    const parsed = bulkInput
      .split(/[\n،,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length === 0) return;
    setParticipants((prev) => Array.from(new Set([...prev, ...parsed])));
    setBulkInput('');
  };

  const handleAddSingleName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = singleInput.trim();
    if (!clean) return;
    setParticipants((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setSingleInput('');
  };

  const handleLoadRegisteredStudents = () => {
    const regNames = (students || []).map((s) => s.fullName?.trim()).filter(Boolean) as string[];
    if (regNames.length === 0) return;
    setParticipants((prev) => Array.from(new Set([...prev, ...regNames])));
  };

  const handleSpinStart = () => {
    if (isSpinning || participants.length === 0) return;

    // If previous winner should be removed before next spin
    let pool = participants;
    if (removeWinnerAfterSpin && winnerName && participants.length > 1) {
      pool = participants.filter((p) => p !== winnerName);
      setParticipants(pool);
    }
    if (pool.length === 0) return;

    setWinnerName(null);
    setIsSpinning(true);

    const startRot = rotationRef.current;
    const extraTurns = (5 + Math.floor(Math.random() * 4)) * Math.PI * 2;
    const randomOffset = Math.random() * Math.PI * 2;
    const targetRot = startRot + extraTurns + randomOffset;
    const durationMs = 4200;
    const startedAt = performance.now();

    const step = (now: number) => {
      const elapsed = now - startedAt;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth quartic ease-out
      const eased = 1 - Math.pow(1 - t, 4);
      const curr = startRot + (targetRot - startRot) * eased;
      rotationRef.current = curr;
      setRotationRad(curr);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setIsSpinning(false);
        rafRef.current = null;

        // Top pointer sits strictly at 12 o'clock (-Math.PI / 2 == 1.5 * Math.PI)
        const n = pool.length;
        const sliceRad = (Math.PI * 2) / n;
        const pointerAngleLocal = (((1.5 * Math.PI - curr) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const winnerIndex = Math.floor(pointerAngleLocal / sliceRad) % n;
        setWinnerName(pool[winnerIndex] || null);
      }
    };

    rafRef.current = requestAnimationFrame(step);
  };

  return (
    <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5" dir="rtl">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-lg font-black text-slate-900">
          الدائرة الدوارة لاختيار طالب فائز
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          أضف مجموعة أسماء الطلاب ثم اضغط «ابدأ» لتدور الدائرة ويتوقف السهم على اسم الفائز.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleAddSingleName} className="flex items-center gap-2">
            <input
              type="text"
              disabled={isSpinning}
              value={singleInput}
              onChange={(e) => setSingleInput(e.target.value)}
              placeholder="اكتب اسم طالب..."
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold min-h-[40px]"
            />
            <button
              type="submit"
              disabled={isSpinning}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-black rounded-xl flex items-center gap-1 cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة</span>
            </button>
          </form>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              أو اكتب مجموعة أسماء (اسم في كل سطر أو بينها فاصلة):
            </label>
            <textarea
              rows={4}
              disabled={isSpinning}
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
              placeholder={'أحمد محمد\nخالد سعد\nعبدالله فهد'}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSpinning || !bulkInput.trim()}
                onClick={handleAddBulkNames}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black rounded-xl cursor-pointer min-h-[38px]"
              >
                إضافة المجموعة للدائرة
              </button>

              {students.length > 0 && (
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={handleLoadRegisteredStudents}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-900 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[38px]"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>إدراج الطلاب المسجلين ({students.length})</span>
                </button>
              )}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={removeWinnerAfterSpin}
              onChange={(e) => setRemoveWinnerAfterSpin(e.target.checked)}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>إزالة الفائز تلقائياً قبل السحب التالي</span>
          </label>

          {/* Current Wheel Entries */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-slate-800 tabular-nums">
                الأسماء داخل الدائرة ({participants.length})
              </span>
              {participants.length > 0 && (
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => {
                    setParticipants([]);
                    setWinnerName(null);
                  }}
                  className="text-rose-600 hover:text-rose-800 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>مسح الكل</span>
                </button>
              )}
            </div>

            {participants.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {participants.map((name, idx) => (
                  <div
                    key={`${name}-${idx}`}
                    className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                  >
                    <span className="truncate">
                      <span className="tabular-nums text-slate-400 ml-1.5">{idx + 1}.</span>
                      {name}
                    </span>
                    <button
                      type="button"
                      disabled={isSpinning}
                      onClick={() =>
                        setParticipants((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                      title="حذف الاسم"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Wheel Visual Stage */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center space-y-5 bg-slate-50/70 p-5 sm:p-6 rounded-2xl border border-slate-200">
          {/* Top Pointer Arrow + Wheel Canvas */}
          <div className="relative flex flex-col items-center">
            {/* Fixed Top Arrow */}
            <div
              className="z-10 -mb-3 drop-shadow-md"
              aria-hidden="true"
            >
              <svg width="34" height="32" viewBox="0 0 34 32">
                <polygon points="17,31 2,2 32,2" fill="#e11d48" stroke="#ffffff" strokeWidth="2.5" />
              </svg>
            </div>

            <canvas
              ref={canvasRef}
              className="w-[290px] h-[290px] sm:w-[360px] sm:h-[360px] block select-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isSpinning || participants.length === 0}
              onClick={handleSpinStart}
              className="px-8 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-black rounded-xl shadow-sm flex items-center gap-2 transition-colors cursor-pointer min-h-[46px]"
            >
              {isSpinning ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{isSpinning ? 'جاري التدوير...' : 'ابدأ'}</span>
            </button>
          </div>

          {winnerName && (
            <div className="w-full max-w-md p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-center space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-800">
                <Award className="w-4 h-4" />
                <span>الاسم الفائز</span>
              </div>
              <div className="text-xl font-black text-slate-900">{winnerName}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
