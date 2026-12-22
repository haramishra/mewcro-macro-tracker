"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { todayIso } from "@/lib/dates";

/** A tab left open overnight would still show yesterday as today. Reload the data when I come back to it. */
export function NewDay() {
  const router = useRouter();
  useEffect(() => {
    let day = todayIso();
    function check() {
      if (document.visibilityState !== "visible" || todayIso() === day) return;
      day = todayIso();
      router.refresh();
    }
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [router]);
  return null;
}
