"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { Settings } from "lucide-react";

export function MaintenanceSecretAccess() {
  const router = useRouter();
  const clicksRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClick = () => {
    clicksRef.current += 1;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (clicksRef.current >= 3) {
      clicksRef.current = 0;
      router.push("/auth/login?acces=admin&redirect=/admin");
      return;
    }

    timerRef.current = setTimeout(() => {
      clicksRef.current = 0;
    }, 1500);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="fixed top-3 right-3 z-50 p-2 rounded-full text-slate-300/60 hover:text-slate-400/80 transition-colors cursor-default select-none focus:outline-none"
      tabIndex={-1}
      aria-label="Paramètres"
    >
      <Settings className="w-4 h-4" />
    </button>
  );
}
