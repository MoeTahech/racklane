import { useSyncExternalStore } from "react";
import { MOTION_QUERY, motionAllowed } from "@/lib/motion";

function onMotionSetting(listener: () => void): () => void {
  const setting = matchMedia(MOTION_QUERY);
  setting.addEventListener("change", listener);
  return () => setting.removeEventListener("change", listener);
}

/** Whether something may move by itself: false on the server and until the script runs, then the visitor's setting, also when it changes. */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(onMotionSetting, motionAllowed, () => false);
}
