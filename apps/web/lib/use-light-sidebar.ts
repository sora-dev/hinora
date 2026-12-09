"use client";

import { useEffect, useState } from "react";

export function useLightSidebar() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () =>
      setLight(
        root.getAttribute("data-sidebar") === "light" && !root.classList.contains("dark"),
      );
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-sidebar", "class"] });
    return () => observer.disconnect();
  }, []);

  return light;
}
