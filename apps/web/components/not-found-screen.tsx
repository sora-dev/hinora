"use client";

import Image from "next/image";
import Link from "next/link";

type NotFoundScreenProps = {
  homeHref?: string;
  homeLabel?: string;
};

export function NotFoundScreen({
  homeHref = "/",
  homeLabel = "Back to sign in",
}: NotFoundScreenProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 px-6">
      <section className="w-full max-w-lg text-center">
        <div className="relative mx-auto h-12 w-[200px]">
          <Image
            src="/branding/hinora-logo-colored-lockup.png"
            alt="Hinora"
            fill
            sizes="200px"
            className="object-contain object-center"
            priority
          />
        </div>
        <p className="mt-10 text-7xl font-extrabold tracking-tight text-slate-900">404</p>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">This page is not available</h1>
        <p className="mt-3 text-[0.95rem] leading-6 text-slate-500">
          The address you entered does not exist, or you do not have access to it.
        </p>
        <Link
          href={homeHref}
          className="mt-8 inline-flex h-12 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          {homeLabel}
        </Link>
      </section>
    </main>
  );
}
