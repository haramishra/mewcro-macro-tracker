"use client";

import { useEffect, useState } from "react";
import { indexFoods, type FoodIndex, type KnownFood } from "@/lib/quick-log";

/** Null until the foods arrive. Text sent before that goes to Gemini, as it does for unknown foods. */
export function useFoodIndex(known: Promise<KnownFood[]>): FoodIndex | null {
  const [index, setIndex] = useState<FoodIndex | null>(null);
  useEffect(() => {
    let current = true;
    known.then(
      (list) => current && setIndex(indexFoods(list)),
      () => {}
    );
    return () => {
      current = false;
    };
  }, [known]);
  return index;
}
