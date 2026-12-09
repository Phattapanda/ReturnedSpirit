import React from "react";
import { useRouter } from "expo-router";
import { ItemGlossary } from "@/src/components/item-glossary";

export default function GlossaryScreen() {
  const router = useRouter();
  return <ItemGlossary onClose={() => router.canGoBack() ? router.back() : router.replace("/")} />;
}
