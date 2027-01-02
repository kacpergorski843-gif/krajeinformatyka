/**
 * Wspólne typy, wartości domyślne i czyste helpery domeny Winter Fest.
 * Moduł nie wykonuje zapytań ani operacji na stanie aplikacji.
 */

export type Tab = "home" | "shop" | "inventory" | "ranking" | "admin";
export type WinterAdminSection = "rewards" | "shop" | "missions" | "quiz" | "history";
export type Mission = { id: string; title: string; description: string; mission_type: "daily" | "permanent"; verification: "automatic" | "admin"; snowflakes_reward: number; candy_reward: number; active?: boolean; available_on?: string | null };
export type MissionDraft = { id: string; title: string; description: string; mission_type: "daily" | "permanent"; verification: "automatic" | "admin"; snowflakes_reward: string; candy_reward: string; active: boolean; available_on: string };
export const emptyMissionDraft: MissionDraft = { id: "", title: "", description: "", mission_type: "daily", verification: "admin", snowflakes_reward: "50", candy_reward: "10", active: true, available_on: "" };

export type QuizQuestion = { id: string; question: string; options: string[]; correct_option?: number; active?: boolean };
export const blankQuiz = { question: "", options: ["", ""], correct: "0", allCorrect: false };

export function formatWinterTitle(name: string) {
  return name === "Władca Zimy" || name === "Znawca Świąt" ? `Tytuł „${name}”` : name;
}

export function getLootRewardInfo(reward: any): string | null {
  const payload = reward.payload && typeof reward.payload === "object" ? reward.payload : {};
  const itemId = String(payload.item_id ?? payload.building_id ?? payload.reward_id ?? reward.id ?? "").toLowerCase();
  const name = String(reward.name ?? "").toLowerCase();
  if (itemId.includes("gift_factory") || name.includes("fabryka prezentów")) {
    return "Po rozmieszczeniu w wybranym regionie fabryka produkuje 500 mld KR dziennie dla Twojego państwa.";
  }
  if (itemId.includes("coal_factory") || name.includes("wytwórnia węgla")) {
    return "Po rozmieszczeniu w wybranym regionie wytwórnia produkuje 200 jednostek węgla dziennie dla Twojego państwa.";
  }
  if (itemId.includes("nuclear_plant") || name.includes("elektrownia atomowa")) {
    return "Wymaga slotu specjalnego nr 9. Zużywa 50 uranu dziennie i produkuje 1 BLN KR dziennie. Jeśli państwo nie ma wystarczającej ilości uranu, elektrownia wstrzymuje produkcję.";
  }
  if (itemId.includes("snow_power_plant") || name.includes("elektrownia śnieżna")) {
    return "Wymaga slotu specjalnego nr 9. Zużywa 200 węgla dziennie i produkuje 1 BLN KR dziennie. Jeśli państwo nie ma wystarczającej ilości węgla, elektrownia wstrzymuje produkcję.";
  }
  return null;
}

export const shopItems = [
  { id: "rocket", name: "Rakieta renifer", price: "500", currency: "Laski cukrowe", description: "Po zakupie trafia bezpośrednio do Arsenału jako rakieta I." },
  { id: "sleigh", name: "Sanie Świętego Mikołaja", price: "750", currency: "Laski cukrowe", description: "+30% zarobków przez 3 dni." },
  { id: "elf", name: "Elf", price: "400", currency: "Laski cukrowe", description: "+1 głos w wojnie. Maksymalnie 5 aktywnych na państwo." },
  { id: "gift", name: "Worek prezentów", price: "200", currency: "Laski cukrowe", description: "Trzy losowania z puli nagród Winter Fest." },
  { id: "coal_factory", name: "Świąteczna wytwórnia węgla", price: "500", currency: "Laski cukrowe", description: "Po rozmieszczeniu produkuje 200 jednostek węgla dziennie." },
  { id: "fort", name: "Fort śnieżny", price: "2500", currency: "Płatki śniegu", description: "Ochrona kraju po spełnieniu warunków eventu." },
];
