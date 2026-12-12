import { SMITHY_QUEST_KEY, type SmithyQuest } from "./smithy-quest";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadGuestState, scheduledGuestRoster, type GuestState } from "./guest-system";
import { loadPostGuestTutorialState } from "./post-guest-tutorial";
import { loadElapsedDays, loadTitheState, type TitheState } from "./tithe-system";
import { CITY_STATE_KEY } from "./city-system";

export const CALENDAR_MAX_DAY_OFFSET = 7;
export const CALENDAR_WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
export type CalendarData = {
  elapsed: number; weekday: number; guests: GuestState;
  unlocks: Awaited<ReturnType<typeof loadPostGuestTutorialState>>;
  tithe: TitheState; contractDueDays: number[]; smithy?: SmithyQuest | null;
};
export async function loadCalendarData(): Promise<CalendarData> {
  const [elapsed, guests, unlocks, tithe, rawCity, rawDay, rawSmithy] = await Promise.all([
    loadElapsedDays(), loadGuestState(), loadPostGuestTutorialState(), loadTitheState(),
    AsyncStorage.getItem(CITY_STATE_KEY), AsyncStorage.getItem("@game:day_index"), AsyncStorage.getItem(SMITHY_QUEST_KEY),
  ]);
  const city = rawCity ? JSON.parse(rawCity) : null;
  return { elapsed, weekday: ((Number(rawDay) || 0) % 7 + 7) % 7, guests, unlocks, tithe,
    smithy: rawSmithy ? JSON.parse(rawSmithy) : null,
    contractDueDays: (city?.activeMerchantContracts ?? []).map((entry: { dueDay: number }) => entry.dueDay).filter((day: number) => Number.isInteger(day)),
  };
}
export function calendarDay(data: CalendarData, offset: number) {
  const elapsed = data.elapsed + Math.max(0, Math.min(CALENDAR_MAX_DAY_OFFSET, Math.floor(offset) || 0));
  const delta = elapsed - data.elapsed;
  const weekday = ((data.weekday + delta) % 7 + 7) % 7;
  const serial = data.guests.calendarDaySerial + delta;
  const known = (id: string) => data.guests.knownGuestIds.includes(id) || Object.prototype.hasOwnProperty.call(data.guests.favors, id)
    || data.guests.visitTrades[id] !== undefined || data.guests.servedDaySerial[id] !== undefined
    || data.guests.talkedDaySerial[id] !== undefined || (id === "merchant" && data.guests.merchantDiningIntroductionSeen);
  const guests = scheduledGuestRoster({ ...data.guests, calendarDaySerial: serial }, data.unlocks, weekday).filter(guest => known(guest.id));
  // Contracts expire on arrival at dueDay, so the final playable submission day is dueDay - 1.
  const questDeadline = data.contractDueDays.some(due => due - 1 === serial) || data.smithy?.status === "active" && data.smithy.dueDay !== null && data.smithy.dueDay - 1 === elapsed;
  const titheDeadline = elapsed > 0 && elapsed % 14 === 0 && data.tithe.lastCompletedEventDay !== elapsed
    || delta === 0 && data.tithe.phase !== "idle" && data.tithe.phase !== "bad_ending";
  return { day: elapsed + 1, weekday: CALENDAR_WEEKDAYS[weekday], guests, questDeadline, titheDeadline };
}
