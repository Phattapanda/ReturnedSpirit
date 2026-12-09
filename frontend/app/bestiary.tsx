import React from "react";
import { useRouter } from "expo-router";
import { Bestiary } from "@/src/components/bestiary";
export default function BestiaryScreen() {
  const router = useRouter();
  return <Bestiary onClose={() => router.canGoBack() ? router.back() : router.replace("/")} />;
}
