"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useApp } from "@/context/AppContext";

export function Footer() {
  const { t } = useApp();
  const pathname = usePathname() || "";

  // Ne pas afficher le footer public sur l'administration ni sur la page de maintenance
  if (
    pathname.startsWith("/admin") ||
    pathname === "/maintenance" ||
    pathname.startsWith("/maintenance/")
  ) {
    return null;
  }

  return (
    <footer className="w-full py-6 text-center text-xs text-[#5B6B60] dark:text-[#94A3B8] tracking-wide select-none transition-colors">
      <p>{t("footer.copyright")}</p>
    </footer>
  );
}
