"use client";

import Image from "next/image";
import { useLightSidebar } from "../../lib/use-light-sidebar";

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

type BrandLockupProps = {
  paddingClassName?: string;
  subtitleClassName?: string;
};

export function BrandLockup({
  paddingClassName = "px-2 pb-6",
  subtitleClassName = "text-white/70",
}: BrandLockupProps) {
  const lightSidebar = useLightSidebar();

  return (
    <div className={cx("flex items-center gap-3", paddingClassName)}>
      <div className="relative h-12 w-[200px]">
        <Image
          src={
            lightSidebar
              ? "/branding/hinora-logo-colored-lockup.png"
              : "/branding/hinora-logo-white-lockup.png"
          }
          alt="Hinora AI Policy Library"
          fill
          sizes="200px"
          className="object-contain object-left object-center"
          priority
        />
      </div>
      <span className={cx("sr-only", subtitleClassName)}>Hinora AI Policy Library</span>
    </div>
  );
}
