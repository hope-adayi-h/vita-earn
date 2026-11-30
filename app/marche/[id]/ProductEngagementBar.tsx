"use client";

import { useEffect, useState } from "react";
import { Eye, Heart } from "lucide-react";

const LIKED_STORAGE_KEY = "vita_liked_products";

function readLikedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeLikedSet(set: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

interface ProductEngagementBarProps {
  productId: string;
  initialViews: number;
  initialLikes: number;
  autoTrackView?: boolean;
}

export function ProductEngagementBar({
  productId,
  initialViews,
  initialLikes,
  autoTrackView = false,
}: ProductEngagementBarProps) {
  const [viewsCount, setViewsCount] = useState(initialViews);
  const [likesCount, setLikesCount] = useState(initialLikes);
  const [isLiked, setIsLiked] = useState(false);

  useEffect(() => {
    setIsLiked(readLikedSet().has(productId));

    if (!autoTrackView) return;
    let active = true;
    fetch("/api/marche/engage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, action: "view" }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.ok && typeof data.viewsCount === "number") {
          setViewsCount(data.viewsCount);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [productId, autoTrackView]);

  const handleToggleLike = async () => {
    const nextLiked = !isLiked;
    const action = nextLiked ? "like" : "unlike";

    const likedSet = readLikedSet();
    if (nextLiked) likedSet.add(productId);
    else likedSet.delete(productId);
    writeLikedSet(likedSet);

    setIsLiked(nextLiked);
    setLikesCount((prev) => (nextLiked ? prev + 1 : Math.max(0, prev - 1)));

    try {
      const res = await fetch("/api/marche/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, action }),
      });
      const data = await res.json();
      if (data?.ok && typeof data.likesCount === "number") {
        setLikesCount(data.likesCount);
      }
    } catch {}
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2.5 px-3.5 rounded-2xl bg-[#F4F7F0] border border-[#1B4D0F]/15">
      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B6B60]">
        <Eye className="w-4 h-4 text-[#2F7A1A]" />
        <span>
          {viewsCount} vue{viewsCount > 1 ? "s" : ""}
        </span>
      </div>

      <button
        type="button"
        onClick={handleToggleLike}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
          isLiked
            ? "bg-rose-500 text-white shadow-xs"
            : "bg-white text-[#14201A] border border-slate-200 hover:border-rose-300 hover:text-rose-600"
        }`}
      >
        <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-current" : ""}`} />
        <span>{likesCount}</span>
      </button>
    </div>
  );
}
