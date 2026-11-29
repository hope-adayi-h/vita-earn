"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface MaintenanceCountdownProps {
  reopeningAt: string; // ISO string
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeTimeLeft(targetIso: string): TimeLeft | null {
  if (!targetIso) return null;
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) return null;
  const now = Date.now();
  const diff = target - now;
  if (diff <= 0) return null;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return { days, hours, minutes, seconds };
}

export function MaintenanceCountdown({
  reopeningAt,
}: MaintenanceCountdownProps) {
  const [mounted, setMounted] = useState(false);
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null);

  useEffect(() => {
    setMounted(true);
    const update = () => {
      const t = computeTimeLeft(reopeningAt);
      setTimeLeft(t);
      return t;
    };

    const initial = update();
    if (!initial) return;

    const interval = setInterval(() => {
      const t = update();
      if (!t) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [reopeningAt]);

  if (!mounted) {
    return (
      <div className="flex items-center justify-center gap-2 text-xs text-red-600 font-semibold">
        <Clock className="w-4 h-4 text-red-600" />
        <span>Calcul du compte à rebours...</span>
      </div>
    );
  }

  if (!timeLeft) {
    return (
      <div className="flex items-center justify-center gap-2 text-red-600 font-black text-sm">
        <Clock className="w-4 h-4" />
        <span>Réouverture imminente...</span>
      </div>
    );
  }

  const units = [
    { label: "Jours", value: timeLeft.days },
    { label: "Heures", value: timeLeft.hours },
    { label: "Min", value: timeLeft.minutes },
    { label: "Sec", value: timeLeft.seconds },
  ];

  return (
    <div className="flex items-center gap-2.5 justify-center flex-wrap">
      {units.map((u) => (
        <div
          key={u.label}
          className="flex flex-col items-center bg-red-50/70 border border-red-200 rounded-2xl px-3.5 py-3 min-w-[64px] shadow-xs"
        >
          <span className="text-2xl font-black text-red-600 tabular-nums">
            {String(u.value).padStart(2, "0")}
          </span>
          <span className="text-[10px] font-bold text-red-700/70 uppercase tracking-wider mt-0.5">
            {u.label}
          </span>
        </div>
      ))}
    </div>
  );
}
