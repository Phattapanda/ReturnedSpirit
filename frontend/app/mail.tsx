import { GARDEN_STORAGE_FULL_MESSAGE } from "@/src/game/garden-storage-limits";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Animated, Image, PanResponder, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { Text } from "@/src/i18n/localized-text";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import TavernLocationBar from "@/src/components/tavern-location-bar";
import TavernLocationTransition from "@/src/components/tavern-location-transition";
import TravelHeader from "@/src/components/travel-header";
import { useAudioManager } from "@/src/audio/AudioProvider";
import { useHaptics } from "@/src/feedback/haptics-provider";
import { guestTutorialHasReached, loadGuestTutorialIntroStep } from "@/src/game/guest-tutorial";
import {
  DEFAULT_MAILBOX_STATE,
  claimMailboxMessage,
  deleteMailboxMessage,
  loadMailboxState,
  mailboxRewardLabel,
  markMailboxMessageRead,
  redeemBonusCode,
  type MailboxState,
} from "@/src/game/mailbox-system";
import { loadCityState } from "@/src/game/city-system";
import { UI_NOTIFICATION_DURATION_MS } from "@/src/ui/timings";

type MailboxView = "inbox" | "send";

const LETTER_UNREAD_IMAGE = require("../assets/images/letter.png");
const LETTER_READ_IMAGE = require("../assets/images/letter_open.png");

type MailTextSegment = {
  text: string;
  bold: boolean;
};

function splitBoldMailText(text: string): MailTextSegment[] {
  const segments: MailTextSegment[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const boldStart = text.indexOf("**", cursor);
    if (boldStart < 0) {
      segments.push({ text: text.slice(cursor), bold: false });
      break;
    }
    const boldEnd = text.indexOf("**", boldStart + 2);
    if (boldEnd < 0) {
      segments.push({ text: text.slice(cursor), bold: false });
      break;
    }
    if (boldStart > cursor) segments.push({ text: text.slice(cursor, boldStart), bold: false });
    segments.push({ text: text.slice(boldStart + 2, boldEnd), bold: true });
    cursor = boldEnd + 2;
  }
  return segments;
}

function SwipeToDelete({ enabled, protectedMessage = false, onProtectedDelete, onDelete, children }: {
  enabled: boolean;
  protectedMessage?: boolean;
  onProtectedDelete?: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);

  const restore = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = false;
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4 }).start();
  }, [translateX]);

  const beginDelete = useCallback(() => {
    if (!enabled || pending.current) return;
    if (protectedMessage) {
      onProtectedDelete?.();
      restore();
      return;
    }
    pending.current = true;
    Animated.spring(translateX, { toValue: -112, useNativeDriver: true, speed: 25, bounciness: 2 }).start();
    timer.current = setTimeout(() => {
      timer.current = null;
      Animated.timing(translateX, { toValue: -520, duration: 230, useNativeDriver: true }).start(onDelete);
    }, 1400);
  }, [enabled, onDelete, onProtectedDelete, protectedMessage, restore, translateX]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => { if (!enabled) restore(); }, [enabled, restore]);

  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => enabled && Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderMove: (_, gesture) => {
      if (pending.current) translateX.setValue(Math.min(0, -112 + Math.max(0, gesture.dx)));
      else translateX.setValue(Math.min(0, gesture.dx));
    },
    onPanResponderRelease: (_, gesture) => {
      if (pending.current && gesture.dx > 34) { restore(); return; }
      if (!pending.current && (gesture.dx < -62 || gesture.vx < -0.55)) { beginDelete(); return; }
      if (!pending.current) restore();
    },
    onPanResponderTerminate: restore,
  }), [beginDelete, enabled, restore, translateX]);

  return <View style={styles.swipeClip}>
    <Animated.View style={{ transform: [{ translateX }] }} {...responder.panHandlers}>{children}</Animated.View>
  </View>;
}

export default function MailScreen() {
  const insets = useSafeAreaInsets();
  const audioManager = useAudioManager();
  const { triggerHaptic } = useHaptics();
  const [mailbox, setMailbox] = useState<MailboxState>(DEFAULT_MAILBOX_STATE);
  const [unlocked, setUnlocked] = useState(false);
  const [view, setView] = useState<MailboxView>("inbox");
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [bonusCode, setBonusCode] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [headerRefreshKey, setHeaderRefreshKey] = useState(0);
  const claimLock = useRef(false);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), UI_NOTIFICATION_DURATION_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  useFocusEffect(useCallback(() => {
    let active = true;
    (async () => {
      await loadCityState();
      return Promise.all([loadGuestTutorialIntroStep(), loadMailboxState()]);
    })().then(([tutorialStep, loadedMailbox]) => {
      if (!active) return;
      setUnlocked(guestTutorialHasReached(tutorialStep, "service_complete"));
      setMailbox(loadedMailbox);
    }).catch(() => setFeedback("The Courier’s Chest could not be loaded."));
    return () => { active = false; };
  }, []));

  const messages = useMemo(
    () => [...mailbox.messages].sort((a, b) => b.deliveredAt - a.deliveredAt),
    [mailbox.messages],
  );
  const unreadCount = mailbox.messages.filter((message) => !message.read).length;

  function selectView(nextView: MailboxView) {
    triggerHaptic("choice");
    setView(nextView);
    setFeedback(null);
  }

  function openMessage(messageId: string) {
    triggerHaptic("choice");
    setSelectedMessageId((current) => current === messageId ? null : messageId);
    const message = mailbox.messages.find((entry) => entry.id === messageId);
    if (!message || message.read) return;
    setMailbox((current) => ({
      ...current,
      messages: current.messages.map((entry) => entry.id === messageId ? { ...entry, read: true } : entry),
    }));
    void markMailboxMessageRead(messageId).then(setMailbox).catch(() => {});
  }

  async function claimMessage(messageId: string) {
    if (claimLock.current) return;
    claimLock.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await claimMailboxMessage(messageId);
      if (result.ok) {
        setMailbox(result.state);
        setHeaderRefreshKey((current) => current + 1);
        triggerHaptic("choice");
        audioManager.playSoundEffect("bling", { maxDurationMs: 2500 });
        setFeedback("Rewards claimed.");
      } else {
        setMailbox(result.state);
        setFeedback(
          result.reason === "garden_full" ? GARDEN_STORAGE_FULL_MESSAGE : result.reason === "bag_full" ? "Your bag is full. The package remains claimable." :
          result.reason === "bag_locked" ? "You need your bag before claiming this package." :
          result.reason === "already_claimed" ? "This package has already been claimed." :
          "This message is no longer available.",
        );
      }
    } catch {
      setFeedback("The package could not be claimed. Please try again.");
    } finally {
      setBusy(false);
      claimLock.current = false;
    }
  }

  async function deleteMessage(messageId: string) {
    try {
      const result = await deleteMailboxMessage(messageId);
      setMailbox(result.state);
      if (result.ok) {
        setSelectedMessageId((current) => current === messageId ? null : current);
        triggerHaptic("choice");
      } else setFeedback("Only read and claimed messages can be deleted.");
    } catch {
      setFeedback("The message could not be deleted.");
    }
  }

  async function sendBonusCode() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    triggerHaptic("choice");
    try {
      const result = await redeemBonusCode(bonusCode);
      setMailbox(result.state);
      if (result.ok) {
        setBonusCode("");
        setSelectedMessageId(null);
        setView("inbox");
        audioManager.playSoundEffect("new-recipe-found", { maxDurationMs: 3500 });
        setFeedback("Code accepted. New mail received.");
      } else {
        setFeedback(
          result.reason === "empty" ? "Enter a bonus code first." :
          result.reason === "already_redeemed" ? "This code has already been redeemed." :
          "This bonus code is not valid.",
        );
      }
    } catch {
      setFeedback("The code could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <TavernLocationTransition location="mail">
    <View style={styles.root}>
      <View style={styles.backgroundGlow} pointerEvents="none" />
      <TravelHeader
        locationName="Courier’s Chest"
        showPortraitRow
        refreshKey={headerRefreshKey}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!unlocked ? (
          <View style={styles.lockedPanel}>
            <Ionicons name="lock-closed" size={36} color="#C4943A" />
            <Text style={styles.lockedTitle}>Courier’s Chest locked</Text>
            <Text style={styles.lockedText}>The Courier’s Chest becomes available after the guest tutorial.</Text>
          </View>
        ) : (
          <>
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabButton, view === "inbox" && styles.tabButtonActive]}
                onPress={() => selectView("inbox")}
                activeOpacity={0.8}
              >
                <Ionicons name="mail-outline" size={20} color={view === "inbox" ? "#160B03" : "#E7C77A"} />
                <Text style={[styles.tabText, view === "inbox" && styles.tabTextActive]}>Inbox</Text>
                {unreadCount > 0 && <Text style={styles.unreadBadge}>{unreadCount}</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabButton, view === "send" && styles.tabButtonActive]}
                onPress={() => selectView("send")}
                activeOpacity={0.8}
              >
                <Ionicons name="send-outline" size={20} color={view === "send" ? "#160B03" : "#E7C77A"} />
                <Text style={[styles.tabText, view === "send" && styles.tabTextActive]}>Send Mail</Text>
              </TouchableOpacity>
            </View>

            {view === "inbox" && (
              <View style={styles.panel}>
                <View style={styles.panelHeadingRow}>
                  <Text style={styles.panelTitle}>Inbox</Text>
                  <Text style={styles.messageCount}>{messages.length} messages</Text>
                </View>
                {messages.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="mail-open-outline" size={34} color="rgba(196,148,58,0.52)" />
                    <Text style={styles.emptyTitle}>No mail yet.</Text>
                    <Text style={styles.emptyText}>Messages, quest letters, and commissioned packages will appear here.</Text>
                  </View>
                ) : <>
                  {messages.map((message) => {
                  const selected = selectedMessageId === message.id;
                  const claimable = message.rewards.length > 0 && !message.claimed;
                  const dimReadHeader = message.read && !claimable;
                  return (
                    <SwipeToDelete
                      key={message.id}
                      enabled={message.read || claimable}
                      protectedMessage={claimable}
                      onProtectedDelete={() => Alert.alert(
                        "Unclaimed package",
                        "This mail still contains unclaimed rewards. Claim the package before deleting the message.",
                        [{ text: "OK" }],
                      )}
                      onDelete={() => { void deleteMessage(message.id); }}
                    >
                    <View style={[
                      styles.messageCard,
                      !message.read && styles.messageCardUnread,
                      message.read && styles.messageCardRead,
                      message.claimed && styles.messageCardClaimed,
                      claimable && styles.messageCardClaimable,
                    ]}>
                      <TouchableOpacity style={styles.messageHeader} onPress={() => openMessage(message.id)} activeOpacity={0.8}>
                        <View style={styles.senderIcon}>
                          <Image
                            source={message.read ? LETTER_READ_IMAGE : LETTER_UNREAD_IMAGE}
                            style={styles.letterIcon}
                            resizeMode="contain"
                          />
                        </View>
                        <View style={styles.messageHeaderText}>
                          <View style={styles.senderRow}>
                            <Text style={[styles.sender, dimReadHeader && styles.messageHeaderTextRead]}>{message.sender}</Text>
                            {!message.read && <View style={styles.unreadDot} />}
                          </View>
                          <Text style={[styles.subject, dimReadHeader && styles.messageHeaderTextRead]}>{message.subject}</Text>
                        </View>
                        <Ionicons name={selected ? "chevron-up" : "chevron-down"} size={20} color={dimReadHeader ? "#81796C" : "#D6A33B"} />
                      </TouchableOpacity>
                      {selected && (
                        <View style={styles.messageBody}>
                          <Text selectable style={styles.bodyText}>
                            {splitBoldMailText(message.body).map((segment, index) => (
                              <Text key={`${message.id}-body-${index}`} style={segment.bold ? styles.bodyBold : undefined}>
                                {segment.text}
                              </Text>
                            ))}
                          </Text>
                          {message.rewards.length > 0 && (
                            <View style={styles.rewardsBox}>
                              <Text style={styles.rewardsTitle}>Package contents</Text>
                              {message.rewards.map((reward, index) => (
                                <View key={`${message.id}-reward-${index}`} style={styles.rewardRow}>
                                  <Ionicons name="gift-outline" size={16} color="#D6A33B" />
                                  <Text style={styles.rewardText}>{mailboxRewardLabel(reward)}</Text>
                                </View>
                              ))}
                            </View>
                          )}
                          {message.rewards.length > 0 && (
                            <TouchableOpacity
                              style={[styles.claimButton, (message.claimed || busy) && styles.buttonDisabled]}
                              disabled={message.claimed || busy}
                              onPress={() => { void claimMessage(message.id); }}
                              activeOpacity={0.8}
                            >
                              <Ionicons name={message.claimed ? "checkmark-circle" : "download-outline"} size={19} color="#FFF4D6" />
                              <Text style={styles.claimText}>{message.claimed ? "Claimed" : "Claim Package"}</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                    </SwipeToDelete>
                  );
                  })}
                  <Text style={styles.swipeHint}>Swipe left to delete</Text>
                </>}
              </View>
            )}

            {view === "send" && (
              <View style={styles.panel}>
                <View style={styles.sendIconWrap}>
                  <Ionicons name="paper-plane-outline" size={32} color="#E7C77A" />
                </View>
                <Text style={styles.sendTitle}>Send Mail</Text>
                <Text style={styles.sendDescription}>
                  Enter a bonus code. Valid rewards will arrive as a claimable message in your inbox.
                </Text>
                <Text style={styles.inputLabel}>Bonus code</Text>
                <TextInput
                  value={bonusCode}
                  onChangeText={setBonusCode}
                  placeholder="ENTER CODE"
                  placeholderTextColor="rgba(240,232,213,0.35)"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="send"
                  onSubmitEditing={() => { void sendBonusCode(); }}
                  editable={!busy}
                  style={styles.codeInput}
                  accessibilityLabel="Bonus code"
                />
                <TouchableOpacity
                  style={[styles.sendButton, busy && styles.buttonDisabled]}
                  disabled={busy}
                  onPress={() => { void sendBonusCode(); }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="send" size={18} color="#FFF4D6" />
                  <Text style={styles.sendButtonText}>{busy ? "Sending..." : "Send"}</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

      </ScrollView>

      {feedback && (
        <View pointerEvents="none" style={styles.feedbackOverlay}>
          <Text selectable style={styles.feedbackPopup}>{feedback}</Text>
        </View>
      )}

      <View style={{ paddingBottom: insets.bottom, backgroundColor: "rgba(10,5,1,0.98)" }}>
        <TavernLocationBar current="mail" mailboxUnread={unreadCount > 0} />
      </View>
    </View>
    </TavernLocationTransition>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0A0500" },
  backgroundGlow: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#241306",
    opacity: 0.78,
  },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 14, paddingBottom: 20, gap: 12 },
  lockedPanel: {
    alignItems: "center", gap: 10, padding: 24, borderRadius: 18, borderCurve: "continuous",
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.45)", backgroundColor: "rgba(18,9,2,0.94)",
  },
  lockedTitle: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 17 },
  lockedText: { color: "rgba(240,232,213,0.68)", fontSize: 13, lineHeight: 19, textAlign: "center" },
  tabRow: { flexDirection: "row", gap: 8 },
  tabButton: {
    flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
    borderRadius: 13, borderCurve: "continuous", borderWidth: 1, borderColor: "rgba(196,148,58,0.42)",
    backgroundColor: "rgba(34,17,4,0.94)",
  },
  tabButtonActive: { backgroundColor: "#C4943A", borderColor: "#E7C77A" },
  tabText: { color: "#E7C77A", fontFamily: "Oldenburg", fontSize: 13 },
  tabTextActive: { color: "#160B03", fontWeight: "700" },
  unreadBadge: {
    minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, textAlign: "center", textAlignVertical: "center",
    overflow: "hidden", backgroundColor: "#B9382D", color: "#FFF", fontSize: 10, fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  panel: {
    borderRadius: 18, borderCurve: "continuous", borderWidth: 1.5, borderColor: "rgba(196,148,58,0.52)",
    backgroundColor: "rgba(18,9,2,0.95)", padding: 14, gap: 10,
  },
  panelHeadingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  panelTitle: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 17 },
  messageCount: { color: "rgba(231,199,122,0.65)", fontSize: 11, fontVariant: ["tabular-nums"] },
  emptyState: { alignItems: "center", paddingVertical: 28, paddingHorizontal: 18, gap: 8 },
  emptyTitle: { color: "#F0E8D5", fontFamily: "Oldenburg", fontSize: 14 },
  emptyText: { color: "rgba(240,232,213,0.58)", fontSize: 12, lineHeight: 18, textAlign: "center" },
  messageCard: {
    borderRadius: 13, borderCurve: "continuous", borderWidth: 1, borderColor: "rgba(196,148,58,0.25)",
    backgroundColor: "rgba(48,27,7,0.68)", overflow: "hidden",
  },
  messageCardUnread: { borderColor: "rgba(231,199,122,0.72)", backgroundColor: "rgba(68,39,9,0.80)" },
  messageCardRead: { borderColor: "rgba(150,145,135,0.24)", backgroundColor: "rgba(36,32,27,0.72)" },
  messageCardClaimed: { borderColor: "rgba(128,124,117,0.18)", backgroundColor: "rgba(29,27,24,0.66)", opacity: 0.76 },
  messageCardClaimable: { borderColor: "rgba(242,215,142,0.88)", backgroundColor: "rgba(79,48,13,0.92)" },
  swipeClip: { borderRadius: 13, overflow: "hidden" },
  swipeHint: { color: "rgba(240,232,213,0.48)", fontSize: 11, textAlign: "center", paddingTop: 4 },
  messageHeader: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  senderIcon: {
    width: 50, height: 46, alignItems: "center", justifyContent: "center",
  },
  letterIcon: { width: 50, height: 46 },
  messageHeaderText: { flex: 1, gap: 4 },
  senderRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  sender: { color: "#C4943A", fontFamily: "Oldenburg", fontSize: 11 },
  subject: { color: "#F0E8D5", fontFamily: "Oldenburg", fontSize: 13, lineHeight: 18 },
  messageHeaderTextRead: { color: "rgba(190,185,176,0.68)" },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#69C56D" },
  messageBody: { paddingHorizontal: 12, paddingBottom: 12, gap: 11 },
  bodyText: { color: "rgba(240,232,213,0.82)", fontSize: 13, lineHeight: 20 },
  bodyBold: { color: "#F5E6C8", fontWeight: "800" },
  rewardsBox: {
    gap: 7, padding: 10, borderRadius: 11, borderWidth: 1, borderColor: "rgba(214,163,59,0.34)",
    backgroundColor: "rgba(11,6,1,0.62)",
  },
  rewardsTitle: { color: "#E7C77A", fontFamily: "Oldenburg", fontSize: 11 },
  rewardRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  rewardText: { flex: 1, color: "#F0E8D5", fontSize: 12, fontVariant: ["tabular-nums"] },
  claimButton: {
    minHeight: 46, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    borderWidth: 1.5, borderColor: "#D6A33B", backgroundColor: "rgba(112,73,18,0.92)",
  },
  claimText: { color: "#FFF4D6", fontFamily: "Oldenburg", fontSize: 13 },
  buttonDisabled: { opacity: 0.45 },
  sendIconWrap: {
    alignSelf: "center", width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center",
    borderWidth: 1.5, borderColor: "rgba(196,148,58,0.48)", backgroundColor: "rgba(48,27,7,0.72)",
  },
  sendTitle: { color: "#F5E6C8", fontFamily: "Oldenburg", fontSize: 18, textAlign: "center" },
  sendDescription: { color: "rgba(240,232,213,0.68)", fontSize: 13, lineHeight: 19, textAlign: "center" },
  inputLabel: { color: "#C4943A", fontFamily: "Oldenburg", fontSize: 11, paddingTop: 5 },
  codeInput: {
    minHeight: 50, borderRadius: 12, borderWidth: 1.5, borderColor: "rgba(196,148,58,0.52)",
    backgroundColor: "rgba(7,4,1,0.78)", color: "#F5E6C8", paddingHorizontal: 14,
    fontFamily: "Oldenburg", fontSize: 15, letterSpacing: 1.2,
  },
  sendButton: {
    minHeight: 48, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    borderWidth: 1.5, borderColor: "#D6A33B", backgroundColor: "rgba(112,73,18,0.92)",
  },
  sendButtonText: { color: "#FFF4D6", fontFamily: "Oldenburg", fontSize: 13 },
  feedbackOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 5000,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  feedbackPopup: {
    color: "#FFF4DC",
    fontFamily: "Oldenburg",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    backgroundColor: "rgba(18,9,2,0.95)",
    borderWidth: 1,
    borderColor: "#C4943A",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
});
