"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/common/Toaster";
import { Tooltip } from "@/components/common/Tooltip";
import { AppShell } from "@/components/layout/AppShell";
import { Splash } from "@/components/layout/Splash";
import { ThemeController } from "@/components/layout/ThemeController";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { useAuth } from "@/store/auth";

export default function Home() {
  const status = useAuth((s) => s.status);
  const bootstrap = useAuth((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <>
      <ThemeController />
      {status === "loading" ? <Splash /> : status === "anon" ? <Onboarding /> : <AppShell />}
      <Toaster />
      <Tooltip />
    </>
  );
}
