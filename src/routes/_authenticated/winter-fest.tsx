import { createFileRoute, useLocation } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { meQuery } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/winter-fest")({ component: WinterFest });

type Tab = "home" | "shop" | "inventory" | "ranking" | "admin";
type WinterAdminSection = "rewards" | "shop" | "missions" | "quiz" | "history";
type Mission = { id: string; title: string; description: string; mission_type: "daily" | "permanent"; verification: "automatic" | "admin"; snowflakes_reward: number; candy_reward: number; active?: boolean; available_on?: string | null };
type MissionDraft = { id: string; title: string; description: string; mission_type: "daily" | "permanent"; verification: "automatic" | "admin"; snowflakes_reward: string; candy_reward: string; active: boolean; available_on: string };
const emptyMissionDraft: MissionDraft = { id: "", title: "", description: "", mission_type: "daily", verification: "admin", snowflakes_reward: "50", candy_reward: "10", active: true, available_on: "" };

type QuizQuestion = { id: string; question: string; options: string[]; correct_option?: number; active?: boolean };
const blankQuiz = { question: "", options: ["", ""], correct: "0", allCorrect: false };


function formatWinterTitle(name: string) {
  return name === "Władca Zimy" || name === "Znawca Świąt" ? `Tytuł „${name}”` : name;
}

function getLootRewardInfo(reward: any): string | null {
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

const shopItems = [
  { id: "rocket", name: "Rakieta renifer", price: "500", currency: "Laski cukrowe", description: "Po zakupie trafia bezpośrednio do Arsenału jako rakieta I." },
  { id: "sleigh", name: "Sanie Świętego Mikołaja", price: "750", currency: "Laski cukrowe", description: "+30% zarobków przez 3 dni." },
  { id: "elf", name: "Elf", price: "400", currency: "Laski cukrowe", description: "+1 głos w wojnie. Maksymalnie 5 aktywnych na państwo." },
  { id: "gift", name: "Worek prezentów", price: "200", currency: "Laski cukrowe", description: "Trzy losowania z puli nagród Winter Fest." },
  { id: "coal_factory", name: "Świąteczna wytwórnia węgla", price: "500", currency: "Laski cukrowe", description: "Po rozmieszczeniu produkuje 200 jednostek węgla dziennie." },
  { id: "fort", name: "Fort śnieżny", price: "2500", currency: "Płatki śniegu", description: "Ochrona kraju po spełnieniu warunków eventu." },
];

function WinterFest() {
  const location = useLocation();
  const showInventory = location.searchStr.includes("inventory=1");
  const { data: me } = useQuery(meQuery);
  const qc = useQueryClient();
  const winterFestAccess = useQuery({
    queryKey: ["winter_fest_access_allowed"],
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("winter_fest_access_allowed");
      if (error) throw error;
      return data === true;
    },
    staleTime: 0,
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    enabled: !!me,
  });
  const [winterFestDeadlinePassed, setWinterFestDeadlinePassed] = useState(Date.now() >= Date.parse("2027-01-06T23:00:00.000Z"));
  useEffect(() => {
    if (winterFestDeadlinePassed) return;
    const timeout = window.setTimeout(
      () => setWinterFestDeadlinePassed(true),
      Math.max(0, Date.parse("2027-01-06T23:00:00.000Z") - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [winterFestDeadlinePassed]);
  const eventEnded = winterFestDeadlinePassed || winterFestAccess.data !== true;
  const [tab, setTab] = useState<Tab>("home");
  const [winterAdminSection, setWinterAdminSection] = useState<WinterAdminSection>("rewards");
  const [giftOddsOpen, setGiftOddsOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | "wallet" | "rewards" | "admin" | "gifts">("all");
  const [historyCountryId, setHistoryCountryId] = useState("all");
  const [selectedHistoryEntry, setSelectedHistoryEntry] = useState<any | null>(null);
  const [giftResult, setGiftResult] = useState<any[]>([]);
  const [giftStep, setGiftStep] = useState(-1);
  const [rankingType, setRankingType] = useState<"snowflakes" | "candy_canes" | "quiz">("snowflakes");
  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [selectedMissionId, setSelectedMissionId] = useState("");
  const [quizResetCountryId, setQuizResetCountryId] = useState("");
  const [quizResetCountryOpen, setQuizResetCountryOpen] = useState(false);
  const [dailyRestorePlayerId, setDailyRestorePlayerId] = useState("");
  const [adminCountryId, setAdminCountryId] = useState("");
  const [adminCurrency, setAdminCurrency] = useState<"snowflakes" | "candy_canes">("snowflakes");
  const [adminWalletMode, setAdminWalletMode] = useState<"grant" | "set">("grant");
  const [adminAmount, setAdminAmount] = useState("50");
  const [adminReason, setAdminReason] = useState("");
  const [missionDraft, setMissionDraft] = useState<MissionDraft>(emptyMissionDraft);
  const [editingMissionId, setEditingMissionId] = useState<string | null>(null);
  const [quizDraft, setQuizDraft] = useState(blankQuiz);
  const [editingQuizQuestionId, setEditingQuizQuestionId] = useState<string | null>(null);
  const [quizQuestionActive, setQuizQuestionActive] = useState(true);
  const [quizSession, setQuizSession] = useState<{session_id:string;expires_at:string;questions:QuizQuestion[]}|null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string,number>>({});
  const [quizQuestionIndex, setQuizQuestionIndex] = useState(0);
  const [quizQuestionDeadline, setQuizQuestionDeadline] = useState<number | null>(null);
  const [quizNow, setQuizNow] = useState(Date.now());
  const [quizMessage, setQuizMessage] = useState("");
  const [quizFeedback, setQuizFeedback] = useState<Record<string, { correctOption: number; isCorrect: boolean }>>({});
  const [quizResult, setQuizResult] = useState<{ score: number; total: number } | null>(null);
  const [shopDraft,setShopDraft]=useState({id:"",name:"",description:"",price:"0",currency:"candy_canes",secondaryPrice:"0",secondaryCurrency:"snowflakes",active:true});
  const [lootDraft,setLootDraft]=useState({id:"",name:"",type:"item",weight:"1",payload:"{}",active:true});
  const [placingInventoryId,setPlacingInventoryId]=useState("");
  const [placementRegionId,setPlacementRegionId]=useState("");
  const [giftRecipientCountryId,setGiftRecipientCountryId]=useState("");

  const wallet = useQuery({
    queryKey: ["winter_wallet", me?.userId],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_wallets").select("snowflakes,candy_canes").eq("user_id", me!.userId).maybeSingle();
      if (error) throw error;
      return data ?? { snowflakes: 0, candy_canes: 0 };
    },
  });
  const quizVisibility = useQuery({
    queryKey: ["winter_quiz_visibility"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_feature_flags").select("quiz_visible").eq("event_id", "winter_fest_2026").maybeSingle();
      if (error) throw error;
      return data?.quiz_visible === true;
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const updateQuizVisibility = useMutation({
    mutationFn: async (visible: boolean) => {
      const { error } = await (supabase as any).rpc("winter_fest_admin_set_quiz_visibility", { p_visible: visible });
      if (error) throw error;
    },
    onSuccess: async (_data, visible) => {
      await qc.invalidateQueries({ queryKey: ["winter_quiz_visibility"] });
      toast.success(visible ? "Quiz jest widoczny dla graczy" : "Quiz został ukryty");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Nie udało się zmienić widoczności quizu"),
  });
  const quizQuestions = useQuery({
    queryKey: ["winter_quiz_admin_questions"],
    enabled: !!me?.isAdmin && tab === "admin",
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_quiz_questions").select("id,question,options,correct_option,active").eq("event_id","winter_fest_2026").order("created_at",{ascending:false});
      if (error) throw error;
      return (data ?? []) as QuizQuestion[];
    },
  });
  const startQuiz = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_start_country_quiz");
      if (error) throw error;
      return data as {session_id:string;expires_at:string;questions:QuizQuestion[]};
    },
    onSuccess: (data) => { const now = Date.now(); setQuizSession(data); setQuizAnswers({}); setQuizFeedback({}); setQuizResult(null); setQuizQuestionIndex(0); setQuizQuestionDeadline(now + 60_000); setQuizMessage(""); setQuizNow(now); },
    onError: (e) => toast.error(e.message),
  });
  const checkQuizAnswer = useMutation({
    mutationFn: async ({ questionId, answer }: { questionId: string; answer: number }) => {
      if (!quizSession) throw new Error("Brak aktywnego quizu");
      const { data, error } = await (supabase as any).rpc("winter_fest_check_country_quiz_answer", {
        p_session_id: quizSession.session_id,
        p_question_id: questionId,
        p_answer: answer,
      });
      if (error) throw error;
      return data as { correct_option: number; is_correct: boolean };
    },
    onSuccess: (data, variables) => {
      setQuizFeedback((current) => ({
        ...current,
        [variables.questionId]: { correctOption: data.correct_option, isCorrect: data.is_correct },
      }));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Nie udało się sprawdzić odpowiedzi."),
  });
  const submitQuiz = useMutation({
    mutationFn: async () => {
      if (!quizSession) throw new Error("Brak aktywnego quizu");
      const answers = quizSession.questions.map(q => ({question_id:q.id,answer:quizAnswers[q.id]}));
      const { data, error } = await (supabase as any).rpc("winter_fest_submit_country_quiz",{p_session_id:quizSession.session_id,p_answers:answers});
      if (error) throw error;
      return data as {score:number;total:number;passed:boolean};
    },
    onSuccess: async (data) => {
      setQuizResult({ score: data.score, total: data.total });
      setQuizSession(null);
      setQuizQuestionDeadline(null);
      await qc.invalidateQueries({queryKey:["winter_mission_completions"]});
    },
    onError: (e) => toast.error(e.message),
  });
  const resetCountryQuiz = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_admin_reset_country_quiz", { p_country_id: quizResetCountryId });
      if (error) throw error;
      return data as { reset_count: number; country_name: string };
    },
    onSuccess: async (data) => {
      toast.success(`Zresetowano quiz dla kraju ${data.country_name}. Przywrócono podejście ${data.reset_count} graczom.`);
      setQuizResetCountryId("");
      await qc.invalidateQueries({ queryKey: ["winter_admin_quiz_sessions"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const undoCountryQuizReset = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_admin_undo_country_quiz_reset", { p_country_id: quizResetCountryId });
      if (error) throw error;
      return data as { restored_count: number; country_name: string };
    },
    onSuccess: async (data) => {
      toast.success(`Cofnięto reset quizu dla kraju ${data.country_name}. Przywrócono ${data.restored_count} podejść.`);
      await qc.invalidateQueries({ queryKey: ["winter_admin_quiz_sessions"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const deleteQuizQuestion = useMutation({
    mutationFn: async (questionId: string) => {
      const { error } = await (supabase as any).rpc("winter_fest_admin_delete_quiz_question", { p_question_id: questionId });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Usunięto pytanie z quizu");
      await qc.invalidateQueries({ queryKey: ["winter_quiz_admin_questions"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const saveQuizQuestion = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("winter_fest_admin_save_quiz_question",{
        p_id:editingQuizQuestionId,p_question:quizDraft.question,p_options:quizDraft.options,p_correct_option:quizDraft.allCorrect ? -1 : Number(quizDraft.correct),p_active:quizQuestionActive
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(editingQuizQuestionId ? "Zapisano zmiany pytania" : "Dodano pytanie");
      setQuizDraft(blankQuiz);
      setEditingQuizQuestionId(null);
      setQuizQuestionActive(true);
      await qc.invalidateQueries({queryKey:["winter_quiz_admin_questions"]});
    },
    onError: (e) => toast.error(e.message),
  });
  useEffect(() => {
    if (!quizSession) return;
    const timer = window.setInterval(() => setQuizNow(Date.now()),250);
    return () => window.clearInterval(timer);
  },[quizSession]);
  const quizSecondsLeft = quizSession && quizQuestionDeadline
    ? Math.max(0,Math.ceil((quizQuestionDeadline-quizNow)/1000))
    : 0;
  useEffect(() => {
    if (quizSession && quizQuestionDeadline !== null && quizSecondsLeft === 0) {
      setQuizMessage("Minęła minuta na odpowiedź. Quiz nie został zaliczony.");
      setQuizSession(null);
      setQuizQuestionDeadline(null);
    }
  },[quizSession,quizQuestionDeadline,quizSecondsLeft]);
  const missions = useQuery({
    queryKey: ["winter_missions"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_missions").select("id,title,description,mission_type,verification,snowflakes_reward,candy_reward,active,available_on").order("mission_type").order("title").order("mission_type").order("title");
      if (error) throw error;
      return (data ?? []) as Mission[];
    },
  });
  const dailyMissionAssignment = useQuery({
    queryKey: ["winter_daily_mission", me?.userId],
    enabled: !!me?.userId && !!me?.countryId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_get_daily_mission");
      if (error) throw error;
      return (data ?? []) as Mission[];
    },
  });
  const adminPlayerPendingMissions = useQuery({
    queryKey: ["winter_admin_player_pending_missions", selectedPlayerId],
    enabled: !!me?.isAdmin && !!selectedPlayerId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_admin_get_player_pending_missions", { p_user_id: selectedPlayerId });
      if (error) throw error;
      return (data ?? []) as Mission[];
    },
  });
  const ranking = useQuery({
    queryKey: ["winter_ranking"],
    enabled: tab === "ranking",
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_get_rankings", { p_limit: 50 });
      if (error) throw error;
      return data ?? [];
    },
  });
  const quizRanking = useQuery({
    queryKey: ["winter_quiz_ranking"],
    enabled: tab === "ranking" && rankingType === "quiz",
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_get_quiz_rankings", { p_limit: 50 });
      if (error) throw error;
      return data ?? [];
    },
  });
  const shopCatalog = useQuery({
    queryKey: ["winter_shop_catalog"],
    enabled: tab === "shop" || (!!me?.isAdmin && tab === "admin"),
    queryFn: async () => {
      let query = (supabase as any).from("winter_fest_shop_items").select("id,name,description,price,currency,secondary_price,secondary_currency,active").eq("event_id", "winter_fest_2026");
      if (!(me as any)?.isAdmin) query = query.eq("active", true);
      const { data, error } = await query.order("price");
      if (error) throw error;
      return data ?? [];
    },
  });
  const countriesForGift = useQuery({
    queryKey: ["winter_gift_countries"],
    enabled: !!me && tab === "home",
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("countries").select("id,name,flag").order("name");
      if (error) throw error;
      return (data ?? []) as Array<{id:string;name:string;flag:string|null}>;
    },
  });
  const inventory = useQuery({
    queryKey: ["winter_inventory", me?.userId],
    enabled: !!me && (tab === "shop" || tab === "home" || tab === "inventory"),
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_inventory").select("id,item_id,quantity,expires_at,metadata").eq("user_id", me!.userId).eq("event_id", "winter_fest_2026");
      if (error) throw error;
      return (data ?? []).filter((entry: any) => Number(entry.quantity) > 0);
    },
  });
  const december31EntryGift = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_claim_december_31_entry_gift");
      if (error) throw error;
      return data as { status: "granted" | "already_received"; inventory_id?: string };
    },
    onSuccess: async (data) => {
      if (data.status === "granted") {
        toast.success("Prezent na 31 grudnia czeka w Twoim ekwipunku: darmowy worek prezentów!");
      }
      await qc.invalidateQueries({ queryKey: ["winter_inventory", me?.userId] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Nie udało się odebrać darmowego worka prezentów"),
  });
  useEffect(() => {
    if (me?.userId && winterFestAccess.data === true) {
      december31EntryGift.mutate();
    }
  }, [me?.userId, winterFestAccess.data]);
  const sendCountryGift = useMutation({
    mutationFn: async () => {
      if (!giftRecipientCountryId) throw new Error("Wybierz kraj, do którego wysłać prezent");
      const { data, error } = await (supabase as any).rpc("winter_fest_send_country_gift", { p_country_id: giftRecipientCountryId });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      toast.success("Wysłano worek prezentów. Każdy gracz wybranego kraju może go otworzyć.");
      setGiftRecipientCountryId("");
      await qc.invalidateQueries({queryKey:["winter_mission_completions",me?.userId]});
      await qc.invalidateQueries({queryKey:["winter_country_inventory"]});
    },
    onError: (e) => toast.error(e.message),
  });
  const placementRegions = useQuery({
    queryKey: ["winter_placement_regions", me?.countryId],
    enabled: !!me?.countryId && (tab === "home" || tab === "shop" || tab === "inventory"),
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("regions").select("id,name").eq("country_id", me!.countryId).order("name");
      if (error) throw error;
      return (data ?? []) as Array<{id:string;name:string}>;
    },
  });
  const useWinterItem = useMutation({
    mutationFn: async (entry: { id: string; item_id: string }) => {
      const { data, error } = await (supabase as any).rpc("winter_fest_use_item", {
        p_inventory_id: entry.id,
        p_target: {},
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) throw error;
      return { data, itemId: entry.item_id };
    },
    onSuccess: async ({ itemId }) => {
      const label = itemId === "sleigh" ? "Aktywowano sanie: +30% zarobków przez 72 godziny."
        : itemId === "fort" ? "Aktywowano fort śnieżny: ochrona przez 48 godzin."
        : itemId === "elf" ? "Aktywowano Elfa: +1 głos w wojnie dla państwa."
        : itemId === "winter_expert" ? "Aktywowano Tytuł „Znawca Świąt”: +20% zarobków przez 7 dni."
        : "Aktywowano przedmiot.";
      toast.success(label);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["winter_inventory"] }),
        qc.invalidateQueries({ queryKey: ["winter_effects"] }),
        qc.invalidateQueries({ queryKey: ["country_stats"] }),
        qc.invalidateQueries({ queryKey: ["countries"] }),
        qc.invalidateQueries({ queryKey: ["economy_bonuses"] }),
        qc.invalidateQueries({ queryKey: ["winter_country_titles"] }),
      ]);
    },
    onError: (e) => toast.error(e.message),
  });
  const placeReward = useMutation({
    mutationFn: async (inventoryId: string) => {
      if (!placementRegionId) throw new Error("Wybierz region");
      const { data, error } = await (supabase as any).rpc("winter_fest_place_reward", {p_inventory_id:inventoryId,p_region_id:placementRegionId});
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      toast.success("Przedmiot rozmieszczony w wybranym regionie.");
      setPlacingInventoryId(""); setPlacementRegionId("");
      await Promise.all([qc.invalidateQueries({queryKey:["winter_inventory"]}),qc.invalidateQueries({queryKey:["country_stats"]}),qc.invalidateQueries({queryKey:["countries"]}),qc.invalidateQueries({queryKey:["regions"]}),qc.invalidateQueries({queryKey:["winter_region_placements"]})]);
    },
    onError: (e) => toast.error(e.message),
  });
  const assignWinterRuler = useMutation({
    mutationFn: async (inventoryId: string) => {
      if (!placementRegionId) throw new Error("Wybierz region");
      const { data, error } = await (supabase as any).rpc("winter_fest_assign_winter_ruler", {
        p_inventory_id: inventoryId,
        p_region_id: placementRegionId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      toast.success("Przypisano Władcę Zimy do regionu. Państwo otrzymuje +10% do dochodu.");
      setPlacingInventoryId("");
      setPlacementRegionId("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["winter_inventory"] }),
        qc.invalidateQueries({ queryKey: ["winter_region_titles"] }),
        qc.invalidateQueries({ queryKey: ["winter_region_titles_country"] }),
        qc.invalidateQueries({ queryKey: ["regions"] }),
        qc.invalidateQueries({ queryKey: ["countries"] }),
        qc.invalidateQueries({ queryKey: ["country_stats"] }),
        qc.invalidateQueries({ queryKey: ["winter_country_titles"] }),
      ]);
    },
    onError: (e) => toast.error(e.message),
  });
  const lootPool = useQuery({queryKey:["winter_loot_pool"],enabled:tab==="shop" || (!!me?.isAdmin && tab==="admin"),queryFn:async()=>{const {data,error}=await (supabase as any).from("winter_fest_loot_rewards").select("id,name,reward_type,weight,payload,active").eq("event_id","winter_fest_2026").order("weight",{ascending:false}).order("name",{ascending:true});if(error)throw error;return data??[];}});
  const saveShopItem = useMutation({mutationFn:async()=>{const {error}=await (supabase as any).rpc("winter_fest_admin_save_shop_item",{p_id:shopDraft.id,p_name:shopDraft.name,p_description:shopDraft.description,p_price:Number(shopDraft.price),p_currency:shopDraft.currency,p_secondary_price:Number(shopDraft.secondaryPrice),p_secondary_currency:shopDraft.secondaryPrice==="0"?"":shopDraft.secondaryCurrency,p_item_type:"item",p_active:shopDraft.active,p_metadata:{}});if(error)throw error;},onSuccess:async()=>{toast.success("Zapisano przedmiot");await qc.invalidateQueries({queryKey:["winter_shop_catalog"]});},onError:e=>toast.error(e.message)});
  const saveLootReward = useMutation({mutationFn:async()=>{let payload:any;try{payload=JSON.parse(lootDraft.payload);}catch{throw new Error("Nieprawidłowy JSON nagrody");}const {error}=await (supabase as any).rpc("winter_fest_admin_save_loot_reward",{p_id:lootDraft.id,p_name:lootDraft.name,p_reward_type:lootDraft.type,p_weight:Number(lootDraft.weight),p_payload:payload,p_active:lootDraft.active});if(error)throw error;},onSuccess:async()=>{toast.success("Zapisano nagrodę");await qc.invalidateQueries({queryKey:["winter_loot_pool"]});},onError:e=>toast.error(e.message)});
  const openGift = useMutation({ mutationFn: async (id: string) => { const {data,error}=await (supabase as any).rpc("winter_fest_open_gift_bag",{p_inventory_id:id,p_idempotency_key:crypto.randomUUID()}); if(error) throw error; return data; }, onSuccess: async (data:any) => { setGiftResult(data.rewards || []); setGiftStep(-1); await qc.invalidateQueries({queryKey:["winter_inventory"]}); await qc.invalidateQueries({queryKey:["winter_wallet"]}); await qc.invalidateQueries({queryKey:["country_stats"]}); await qc.invalidateQueries({queryKey:["countries"]}); }, onError:(e)=>toast.error(e.message) });
  const purchaseItem = useMutation({
    mutationFn: async ({ itemId, currency }: { itemId: string; currency: string }) => {
      const { data, error } = await (supabase as any).rpc("winter_fest_purchase", { p_item_id: itemId, p_idempotency_key: crypto.randomUUID(), p_payment_currency: currency });
      if (error) throw error;
      return data;
    },
    onSuccess: async (_data: any, variables: { itemId: string; currency: string }) => {
      toast.success(variables.itemId === "rocket" ? "Rakieta trafiła bezpośrednio do Arsenału." : "Zakupiono przedmiot");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["winter_wallet"] }),
        qc.invalidateQueries({ queryKey: ["winter_inventory"] }),
        qc.invalidateQueries({ queryKey: ["winter_transactions"] }),
        qc.invalidateQueries({ queryKey: ["country_stats"] }),
        qc.invalidateQueries({ queryKey: ["countries"] }),
        qc.invalidateQueries({ queryKey: ["reindeer_rocket_stock"] }),
      ]);
    },
    onError: (e) => toast.error(e.message),
  });
  const dailyClaim = useQuery({
    queryKey: ["winter_daily_claim", me?.userId], enabled: !!me,
    queryFn: async () => { const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()); const day = `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}-${parts.find((p) => p.type === "day")?.value}`; const { data, error } = await (supabase as any).from("winter_fest_claims").select("id").eq("user_id", me!.userId).eq("claim_type", "daily_login").eq("claim_key", day).maybeSingle(); if (error) throw error; return !!data; },
  });
  useEffect(() => {
    if (!me?.userId || tab !== "home") return;
    let active = true;
    const timeout = window.setTimeout(() => {
      void (supabase as any).rpc("winter_fest_complete_fresh_air_mission").then(({ error }: { error: { message: string } | null }) => {
      if (!active) return;
      if (error) {
        toast.error(error.message);
        return;
      }
      void qc.invalidateQueries({ queryKey: ["winter_mission_completions", me.userId] });
      });
    }, 5000);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [me?.userId, tab, qc]);
  const completedClaims = useQuery({
    queryKey: ["winter_mission_claims", me?.userId],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_claims").select("claim_key,created_at").eq("user_id", me!.userId).in("claim_type", ["mission", "mission_auto"]);
      if (error) throw error;
      return (data ?? []) as Array<{ claim_key: string; created_at: string }>;
    },
  });
  const missionCompletions = useQuery({
    queryKey: ["winter_mission_completions", me?.userId],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("winter_fest_mission_completions").select("mission_id,completion_key").eq("user_id", me!.userId);
      if (error) throw error;
      return (data ?? []) as Array<{ mission_id: string; completion_key: string }>;
    },
  });
  const claimMission = useMutation({
    mutationFn: async (missionId: string) => {
      const { error } = await (supabase as any).rpc("winter_fest_claim_mission", { p_mission_id: missionId });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Odebrano nagrodę za misję");
      await refresh();
      await qc.invalidateQueries({ queryKey: ["winter_mission_completions"] });
      await qc.invalidateQueries({ queryKey: ["winter_admin_player_daily_missions", selectedPlayerId] });
    },
    onError: (e) => toast.error(e.message),
  });
  const adminPlayers = useQuery({
    queryKey: ["winter_admin_players"],
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("profiles").select("id,display_name,username,country_id,created_at").order("created_at", { ascending: true }).limit(5000);
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; display_name: string | null; username: string | null; country_id: string | null; created_at: string }>;
    },
  });

  const adminCountries = useQuery({
    queryKey: ["winter_admin_countries"],
    enabled: !!me?.isAdmin && tab === "admin",
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("countries").select("id,name,flag").order("name");
      if (error) throw error;
      return (data ?? []) as Array<{id:string;name:string;flag:string|null}>;
    },
  });
  const adminHistory = useQuery({
    queryKey: ["winter_admin_history"],
    enabled: !!me?.isAdmin && tab === "admin" && winterAdminSection === "history",
    queryFn: async () => {
      const [audit, transactions, claims, openings] = await Promise.all([
        (supabase as any).from("winter_fest_audit_log").select("id,actor_id,target_user_id,action,entity_type,entity_id,details,created_at").eq("event_id", "winter_fest_2026").order("created_at", { ascending: false }).range(0, 4999),
        (supabase as any).from("winter_fest_transactions").select("id,user_id,currency,amount,balance_after,transaction_type,reference_type,reference_id,metadata,created_at").eq("event_id", "winter_fest_2026").order("created_at", { ascending: false }).range(0, 4999),
        (supabase as any).from("winter_fest_claims").select("id,user_id,claim_type,claim_key,snowflakes,candy_canes,created_at").order("created_at", { ascending: false }).range(0, 4999),
        (supabase as any).from("winter_fest_gift_openings").select("id,user_id,rewards,created_at").eq("event_id", "winter_fest_2026").order("created_at", { ascending: false }).range(0, 4999),
      ]);
      for (const result of [audit, transactions, claims, openings]) if (result.error) throw result.error;
      const rows = [
        ...(audit.data ?? []).map((row: any) => ({ id: "audit-" + row.id, actor_id: row.actor_id, target_user_id: row.target_user_id, action: row.action, entity_type: row.entity_type, entity_id: row.entity_id, details: row.details, created_at: row.created_at })),
        ...(transactions.data ?? []).map((row: any) => ({ id: "transaction-" + row.id, actor_id: row.user_id, action: "wallet_" + row.transaction_type, entity_type: row.reference_type || "waluta", entity_id: row.reference_id, details: { currency: row.currency, amount: row.amount, balance_after: row.balance_after, ...(row.metadata || {}) }, created_at: row.created_at })),
        ...(claims.data ?? []).map((row: any) => ({ id: "claim-" + row.id, actor_id: row.user_id, action: "claim_" + row.claim_type, entity_type: "nagroda", entity_id: row.claim_key, details: { snowflakes: row.snowflakes, candy_canes: row.candy_canes }, created_at: row.created_at })),
        ...(openings.data ?? []).map((row: any) => ({ id: "gift-" + row.id, actor_id: row.user_id, action: "gift_bag_rewards", entity_type: "worek prezentów", entity_id: row.id, details: { rewards: row.rewards }, created_at: row.created_at })),
      ];
      return rows.sort((a: any, b: any) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5000);
    },
  });
  const grantHolidayTitle = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_admin_grant_holiday_title", { p_country_id: adminCountryId });
      if (error) throw error;
      return data;
    },
    onSuccess: async (data: any) => {
      toast.success(data?.status === "already_granted" ? "Ten kraj już ma Tytuł „Znawca Świąt”." : "Przyznano Tytuł „Znawca Świąt”: +20% zwykłych zarobków do końca grudnia.");
      await qc.invalidateQueries({ queryKey: ["winter_admin_players"] });
      await qc.invalidateQueries({ queryKey: ["winter_country_title"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const countryWalletAdjust = useMutation({
    mutationFn: async () => {
      const rpcName = adminWalletMode === "set" ? "winter_fest_admin_set_country_wallet" : "winter_fest_admin_adjust_country_wallet";
      const args = adminWalletMode === "set"
        ? { p_country_id: adminCountryId, p_currency: adminCurrency, p_balance: Number(adminAmount), p_reason: "Ustawienie salda kraju przez administratora", p_idempotency_key: crypto.randomUUID() }
        : { p_country_id: adminCountryId, p_currency: adminCurrency, p_amount: Number(adminAmount), p_reason: "Przyznanie waluty krajowi przez administratora", p_idempotency_key: crypto.randomUUID() };
      const { data, error } = await (supabase as any).rpc(rpcName, args);
      if (error) throw error;
      return data;
    },
    onSuccess: async (data: any) => {
      toast.success(adminWalletMode === "set"
        ? data?.status === "unchanged" ? "Saldo kraju już ma tę wartość" : "Ustawiono saldo kraju"
        : "Waluta przyznana pierwszemu władcy kraju");
      setAdminAmount(adminWalletMode === "set" ? "0" : "50");
      await qc.invalidateQueries({ queryKey: ["winter_admin_players"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const refresh = async () => Promise.all([
    qc.invalidateQueries({ queryKey: ["winter_wallet"] }),
    qc.invalidateQueries({ queryKey: ["winter_mission_claims"] }),
    qc.invalidateQueries({ queryKey: ["winter_daily_claim"] }),
  ]);
  const daily = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc("winter_fest_claim_daily");
      if (error) throw error;
      return data as {snowflakes:number;candy_canes:number};
    },
    onSuccess: async () => { toast.success("Odebrano Daily: 50 ❄️ i 10 lasek cukrowych"); await refresh(); await dailyClaim.refetch(); },
    onError: (e) => toast.error(e.message),
  });
  const restoreDaily = useMutation({ mutationFn: async () => { const { error } = await (supabase as any).rpc("winter_fest_admin_restore_daily", { p_user_id: dailyRestorePlayerId }); if (error) throw error; }, onSuccess: async () => { toast.success("Przywrócono możliwość odebrania nagrody dziennej"); await qc.invalidateQueries({ queryKey: ["winter_daily_claim"] }); }, onError: (e) => toast.error(e.message) });
  const adminComplete = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("winter_fest_admin_complete_mission", { p_user_id: selectedPlayerId, p_mission_id: selectedMissionId });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Zatwierdzono wykonanie misji. Gracz może odebrać nagrodę.");
      await qc.invalidateQueries({ queryKey: ["winter_wallet"] });
      await qc.invalidateQueries({ queryKey: ["winter_mission_claims"] });
      await qc.invalidateQueries({ queryKey: ["winter_mission_completions"] });
      await qc.invalidateQueries({ queryKey: ["winter_admin_player_pending_missions", selectedPlayerId] });
    },
    onError: (e) => toast.error(e.message),
  });
  const adminUndoMission = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("winter_fest_admin_undo_mission", { p_user_id: selectedPlayerId, p_mission_id: selectedMissionId });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Cofnięto ukończenie misji. Gracz może wykonać ją ponownie.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["winter_admin_player_daily_missions", selectedPlayerId] }),
        qc.invalidateQueries({ queryKey: ["winter_mission_claims"] }),
        qc.invalidateQueries({ queryKey: ["winter_mission_completions"] }),
        qc.invalidateQueries({ queryKey: ["winter_admin_player_pending_missions", selectedPlayerId] }),
      ]);
    },
    onError: (e) => toast.error(e.message),
  });

  const saveMission = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).rpc("winter_fest_admin_save_mission", {
        p_id: missionDraft.id.trim(), p_title: missionDraft.title.trim(),
        p_description: missionDraft.description, p_mission_type: missionDraft.mission_type,
        p_verification: missionDraft.verification,
        p_snowflakes_reward: Number(missionDraft.snowflakes_reward),
        p_candy_reward: Number(missionDraft.candy_reward), p_active: missionDraft.active, p_available_on: missionDraft.available_on || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Zapisano misję");
      setEditingMissionId(null);
      setMissionDraft(emptyMissionDraft);
      await qc.invalidateQueries({ queryKey: ["winter_missions"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const editMission = (mission: Mission) => {
    setEditingMissionId(mission.id);
    setMissionDraft({ id: mission.id, title: mission.title, description: mission.description,
      mission_type: mission.mission_type, verification: mission.verification,
      snowflakes_reward: String(mission.snowflakes_reward), candy_reward: String(mission.candy_reward),
      active: mission.active !== false, available_on: mission.available_on ?? "" });
  };
  const warsawParts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const warsawDate = `${warsawParts.find((p) => p.type === "year")?.value}-${warsawParts.find((p) => p.type === "month")?.value}-${warsawParts.find((p) => p.type === "day")?.value}`;
  const dailyMissions = (missions.data ?? []).filter((m) =>
    m.mission_type === "daily" && m.active !== false && (m.id !== "daily_wishes" || warsawDate === "2026-12-24")
  );
  const permanentMissions = (missions.data ?? []).filter((m) => m.mission_type === "permanent" && m.active !== false);
  const christmasWishesMission = warsawDate === "2026-12-24"
    ? dailyMissions.find((m) => m.id === "daily_wishes")
    : undefined;
  const assignedDailyMissions = dailyMissionAssignment.data ?? [];
  const selectedPlayer = (adminPlayers.data ?? []).find((p) => p.id === selectedPlayerId);
  const adminDailyMission = christmasWishesMission ?? (selectedPlayer?.country_id && dailyMissions.length
    ? dailyMissions[[...(selectedPlayer.country_id + ":" + warsawDate)].reduce((hash, char) => (Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0), 2166136261) % dailyMissions.length]
    : undefined);
  const adminMissionOptions = adminPlayerPendingMissions.data ?? [];
  const missionKey = (m: Mission) => m.mission_type === "daily" || m.id === "permanent_country_quiz" ? m.id + ":" + warsawDate : m.id;
  const missionCompletion = (m: Mission) => (missionCompletions.data ?? []).find((completion) =>
    completion.mission_id === m.id && completion.completion_key === missionKey(m)
  );
  const isMissionClaimed = (m: Mission) => {
    const completion = missionCompletion(m);
    const expectedKey = completion?.completion_key ?? missionKey(m);
    return (completedClaims.data ?? []).some((claim) => claim.claim_key === expectedKey);
  };
  const isMissionApproved = (m: Mission) => !!missionCompletion(m) || isMissionClaimed(m);
  const missionCard = (m: Mission) => {
    if (m.id === "permanent_country_quiz" && quizVisibility.data !== true) return null;
    const claimed = isMissionClaimed(m);
    const approved = isMissionApproved(m) || claimed;
    return <article key={m.id} className="rounded-2xl border border-border/70 bg-card p-4">
      <div className="min-w-0"><h3 className="font-semibold">{m.title}</h3><p className="mt-1 text-sm text-muted-foreground">{m.description}</p></div>
      <p className="mt-3 text-xs text-muted-foreground">Nagroda: {m.snowflakes_reward} ❄️ · {m.candy_reward} <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-4 w-4 align-[-3px]" /></p>
      {m.id === "daily_gift" ? <div className="mt-3 space-y-2">{!approved ? <><label className="text-sm font-medium" htmlFor="winter-gift-country">Wybierz kraj, do którego wysłać prezent</label><select id="winter-gift-country" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={giftRecipientCountryId} onChange={(e) => setGiftRecipientCountryId(e.target.value)}><option value="">Wybierz kraj</option>{(countriesForGift.data ?? []).filter((country) => country.id !== me?.countryId).map((country) => <option key={country.id} value={country.id}>{country.flag ? country.flag + " " : ""}{country.name}</option>)}</select><Button className="w-full" disabled={!giftRecipientCountryId || sendCountryGift.isPending} onClick={() => sendCountryGift.mutate()}>{sendCountryGift.isPending ? "Wysyłanie…" : "Wyślij prezent"}</Button></> : <Button className="w-full" variant={claimed ? "outline" : "default"} disabled={claimed || claimMission.isPending} onClick={() => claimMission.mutate(m.id)}>{claimed ? "Odebrano nagrodę" : "Odbierz nagrodę"}</Button>}</div> : m.id === "permanent_country_quiz" ? (
        missionCompletion(m) ? (
          <p className="mt-3 rounded-xl border border-border/70 bg-muted/40 px-3 py-3 text-center text-sm font-medium text-muted-foreground">Wróć po kolejny quiz jutro</p>
        ) : (
          <Button className="mt-3 w-full" disabled={startQuiz.isPending || !!quizSession} onClick={() => startQuiz.mutate()}>
            {startQuiz.isPending ? "Przygotowanie…" : "Wykonaj quiz"}
          </Button>
        )
      ) : <Button className="mt-3 w-full" variant={claimed ? "outline" : "default"} disabled={!approved || claimed || claimMission.isPending} onClick={() => claimMission.mutate(m.id)}>{claimed ? "Odebrano" : "Odbierz"}</Button>}
    </article>;
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "home", label: "Start" }, { id: "shop", label: "Sklep" }, { id: "ranking", label: "Ranking" },
    ...(me?.isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
    { id: "inventory", label: "Ekwipunek" },
  ];

  if (showInventory && (winterFestDeadlinePassed || winterFestAccess.data === false)) {
    const itemLabels: Record<string, string> = {
      gift: "Worek prezentów",
      elf: "Elf",
      sleigh: "Sanie",
      fort: "Fort śnieżny",
      rocket: "Rakieta renifer",
      gift_factory: "Fabryka prezentów",
      coal_factory: "Wytwórnia węgla",
      gift_reward_kr_100b: "100 mld KR",
      gift_reward_kr_200b: "200 mld KR",
      gift_reward_kr_500b: "500 mld KR",
      gift_reward_kr_1t: "1 bln KR",
      gift_reward_opl_5: "5 OPL",
      gift_reward_opl_10: "10 OPL",
      rocket_1: "Rakieta I",
      rocket_2: "Rakieta II",
      rocket_3: "Rakieta III",
      winter_expert: "Tytuł „Znawca Świąt”",
      winter_ruler: "Władca Zimy",
    };
    return <AppShell me={me ?? null} title="Ekwipunek" subtitle="Przedmioty zachowane z Winter Fest">
      <section className="mx-auto w-full max-w-3xl space-y-4 pb-20">
        <div className="rounded-2xl border border-border/70 bg-card p-4">
          <p className="text-sm text-muted-foreground">Przedmioty z eventu zostały zachowane. W tej sekcji możesz sprawdzić ich ilość.</p>
        </div>
        {(inventory.data ?? []).length ? (inventory.data ?? []).map((entry: any) => (
          <article key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{itemLabels[entry.item_id] ?? entry.item_id.replaceAll("_", " ")}</p>
              {entry.item_id.startsWith("gift_reward_opl_") ? <p className="mt-1 text-xs text-muted-foreground">OPL nie można rozmieszczać podczas blokady rozgrywki.</p> : null}
            </div>
            <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-sm font-semibold tabular-nums">×{entry.quantity}</span>
          </article>
        )) : <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Ekwipunek jest pusty.</div>}
      </section>
    </AppShell>;
  }

  if (eventEnded) {
    return null;
  }

  return <AppShell me={me ?? null} title="Winter Fest">
    <section aria-label="Winter Fest" className="winter-fest-page min-w-0 w-full space-y-5 overflow-x-clip pb-24">
      <nav aria-label="Sekcje Winter Fest" className="winter-fest-tabs sticky top-0 z-20 -mx-1 flex gap-1 overflow-x-auto rounded-xl border border-border/70 bg-background/95 p-1 backdrop-blur">
        {tabs.map((item) => <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-current={tab === item.id ? "page" : undefined} className={`min-h-10 shrink-0 rounded-lg px-4 text-sm font-medium transition-colors ${tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{item.label}</button>)}
      </nav>

      {tab === "home" ? <div className="space-y-5">
        <div className="winter-wallet-grid grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border/70 bg-card p-4"><p className="text-sm text-muted-foreground">Płatki śniegu</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(wallet.data?.snowflakes ?? 0).toLocaleString("pl-PL")} ❄️</p></div>
          <div className="rounded-2xl border border-border/70 bg-card p-4"><p className="text-sm text-muted-foreground">Laski cukrowe</p><p className="mt-1 text-2xl font-semibold tabular-nums">{Number(wallet.data?.candy_canes ?? 0).toLocaleString("pl-PL")} <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-7 w-7 align-[-6px]" /></p></div>
        </div>
        {!dailyClaim.data ? <div className="rounded-2xl border border-border/70 bg-card p-4 sm:flex sm:items-center sm:justify-between">
          <div className="mt-3 flex flex-col items-start gap-2 sm:mt-0"><Button onClick={() => daily.mutate()} disabled={daily.isPending}>{daily.isPending ? "Odbieranie…" : "Dobierz nagrodę dzienną"}</Button><p className="text-sm font-medium">50 ❄️ i 10 <img src="/winter-candy.svg" alt="" aria-hidden="true" className="inline-block h-4 w-4 align-[-3px]" /></p></div>
        </div> : null}
        <div id="winter-daily-mission" className="scroll-mt-24 space-y-3"><h3 className="text-lg font-semibold">Misja dzienna</h3>

          {!me?.countryId ? <p className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">Przypisz kraj do konta, aby zobaczyć misje dzienne.</p> : dailyMissionAssignment.isLoading ? <p className="text-sm text-muted-foreground">Ładowanie misji…</p> : dailyMissionAssignment.error ? <p className="text-sm text-destructive">{(dailyMissionAssignment.error as Error).message}</p> : assignedDailyMissions.some((mission) => (mission.id !== "permanent_country_quiz" || quizVisibility.data === true) && !isMissionClaimed(mission)) ? <div className="grid gap-3 sm:grid-cols-2">{assignedDailyMissions.filter((mission) => (mission.id !== "permanent_country_quiz" || quizVisibility.data === true) && !isMissionClaimed(mission)).map(missionCard)}</div> : <p className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">Nie masz już nowych ani zaległych misji dziennych.</p>}
        </div>
        <div id="winter-permanent-missions" className="space-y-3"><h3 className="text-lg font-semibold">Misje stałe</h3><div className="grid gap-3 sm:grid-cols-2">{permanentMissions.filter((mission) => (mission.id !== "permanent_country_quiz" || quizVisibility.data === true) && !isMissionClaimed(mission)).map(missionCard)}</div></div>


      </div> : null}

      {tab === "shop" ? <div className="space-y-4">
        <div className="winter-shop-grid grid min-w-0 gap-3 sm:grid-cols-2">
          {(shopCatalog.data ?? []).map((item: {id:string;name:string;description:string;price:number;currency:string;secondary_price?:number;secondary_currency?:string}) => {
            const owned = (inventory.data ?? []).find((entry: {item_id:string;quantity:number}) => entry.item_id === item.id)?.quantity ?? 0;
            return <article key={item.id} className="winter-shop-card min-w-0 rounded-2xl border border-border/70 bg-card p-4">
              <div className="flex items-center gap-2"><h3 className="font-semibold">{item.name}</h3>{item.id === "gift" ? <button type="button" onClick={() => setGiftOddsOpen(true)} aria-label="Informacje o szansach nagród" title="Szanse nagród" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/70 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">i</button> : null}</div>
              <p className="mt-2 min-h-10 text-sm text-muted-foreground">{item.description}</p>
              
              <div className="winter-shop-buy-row mt-4 flex min-w-0 items-center justify-between gap-3 border-t border-border/70 pt-3">
                <div><p className="flex flex-wrap items-center gap-2 font-semibold tabular-nums">{item.price.toLocaleString("pl-PL")} {item.currency === "country_kr" ? "KR" : item.currency === "snowflakes" ? <span aria-label="Płatki śniegu">❄️</span> : <img src="/winter-candy.svg" alt="Laski cukrowe" aria-hidden="true" className="h-4 w-4" />}{item.secondary_price ? <span className="px-1 text-xs font-normal text-muted-foreground">lub</span> : null}{item.secondary_price ? <span className="inline-flex items-center gap-2">{item.secondary_price.toLocaleString("pl-PL")} {item.secondary_currency === "snowflakes" ? <span aria-label="Płatki śniegu">❄️</span> : <img src="/winter-candy.svg" alt="Laski cukrowe" aria-hidden="true" className="h-4 w-4" />}</span> : null}</p><p className="mt-1 text-xs text-muted-foreground">{item.secondary_price ? "Wybierz walutę przy zakupie" : "Cena"}</p></div>
                <div className="flex shrink-0 flex-col gap-2">{item.currency === "country_kr" || !item.secondary_price ? <Button size="sm" onClick={() => purchaseItem.mutate({itemId:item.id,currency:item.currency})} disabled={purchaseItem.isPending}>{purchaseItem.isPending ? "Kupowanie…" : "Kup"}</Button> : <><Button size="sm" onClick={() => purchaseItem.mutate({itemId:item.id,currency:item.currency})} disabled={purchaseItem.isPending}>{item.currency === "snowflakes" ? "Płać płatkami" : "Płać laskami"}</Button><Button size="sm" variant="outline" onClick={() => purchaseItem.mutate({itemId:item.id,currency:item.secondary_currency!})} disabled={purchaseItem.isPending}>{item.secondary_currency === "snowflakes" ? "Płać płatkami" : "Płać laskami"}</Button></>}</div>
              </div>
            </article>;
          })}
          {shopCatalog.isLoading ? <p className="text-sm text-muted-foreground">Ładowanie sklepu…</p> : null}
          {!shopCatalog.isLoading && !(shopCatalog.data?.length) ? <p className="text-sm text-muted-foreground">Sklep jest obecnie pusty.</p> : null}
        </div>
      </div> : null}

      {tab === "inventory" ? <div className="space-y-3">
          <h3 className="text-lg font-semibold">Twój ekwipunek</h3>
          {eventEnded ? <p className="text-sm text-muted-foreground">Winter Fest zakończony. Przedmioty pozostają w ekwipunku, ale nie można ich już używać ani rozmieszczać.</p> : null}
          {inventory.isLoading ? <p className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">Ładowanie ekwipunku…</p> : inventory.error ? <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive">Nie udało się pobrać ekwipunku: {(inventory.error as Error).message}</p> : (inventory.data ?? []).filter((entry: {quantity:number;item_id:string}) => entry.quantity > 0 && entry.item_id !== "rocket").length > 0 ? <div className="grid gap-2 sm:grid-cols-2">
            {(inventory.data ?? []).filter((entry: {quantity:number;item_id:string}) => entry.quantity > 0 && entry.item_id !== "rocket").map((entry: {id:string;item_id:string;quantity:number;expires_at:string|null}) => {
              const item = shopItems.find((candidate) => candidate.id === entry.item_id);
              const displayName = entry.item_id === "winter_expert" ? "Tytuł „Znawca Świąt”" : (entry as any).metadata?.reward_name || item?.name || (entry.item_id === "gift_factory" ? "Fabryka prezentów" : entry.item_id === "coal_factory" ? "Świąteczna wytwórnia węgla" : entry.item_id === "nuclear_plant" ? "Elektrownia atomowa" : entry.item_id === "snow_power_plant" ? "Elektrownia śnieżna" : entry.item_id.replaceAll("_"," "));
              return <div key={entry.id} className="winter-inventory-item flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card p-3">
                <div className="winter-inventory-info min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="break-words font-medium">{formatWinterTitle(displayName)}</p>{["gift_factory","coal_factory","nuclear_plant","snow_power_plant"].includes(entry.item_id) ? <details className="relative"><summary aria-label={entry.item_id === "gift_factory" ? "Informacje o Fabryce prezentów" : entry.item_id === "coal_factory" ? "Informacje o Świątecznej wytwórni węgla" : entry.item_id === "nuclear_plant" ? "Informacje o Elektrowni atomowej" : "Informacje o Elektrowni śnieżnej"} title="Informacje" className="flex h-6 w-6 cursor-pointer list-none items-center justify-center rounded-full border border-border text-xs font-semibold text-muted-foreground hover:bg-accent [&::-webkit-details-marker]:hidden">i</summary><div className="absolute left-0 top-8 z-30 w-64 rounded-xl border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-lg">{entry.item_id === "gift_factory" ? "Po rozmieszczeniu w wybranym regionie fabryka produkuje 500 mld KR dziennie dla Twojego państwa." : entry.item_id === "coal_factory" ? "Po rozmieszczeniu w wybranym regionie wytwórnia produkuje 200 jednostek węgla dziennie dla Twojego państwa." : entry.item_id === "nuclear_plant" ? "W slocie specjalnym zużywa 50 uranu dziennie i produkuje 1 BLN KR dziennie. Jeśli państwo nie ma wystarczającej ilości uranu, elektrownia wstrzymuje produkcję." : "W slocie specjalnym zużywa 200 węgla dziennie i produkuje 1 BLN KR dziennie. Jeśli państwo nie ma wystarczającej ilości węgla, elektrownia wstrzymuje produkcję."}</div></details> : null}</div><p className="text-xs text-muted-foreground">Ilość: {entry.quantity}{entry.expires_at ? " · Ważne do: " + new Date(entry.expires_at).toLocaleDateString("pl-PL") : ""}</p></div>
                {!eventEnded && entry.item_id === "gift" ? <Button size="sm" onClick={() => openGift.mutate(entry.id)} disabled={openGift.isPending}>{openGift.isPending ? "Otwieranie…" : "Otwórz"}</Button> : null}
                {!eventEnded && ["sleigh","fort","elf","winter_expert"].includes(entry.item_id) ? <Button size="sm" onClick={() => useWinterItem.mutate({id:entry.id,item_id:entry.item_id})} disabled={useWinterItem.isPending}>{useWinterItem.isPending ? "Używanie…" : "Użyj przedmiotu"}</Button> : null}

                {!eventEnded && entry.item_id === "winter_ruler" ? <div className="winter-inventory-actions flex min-w-0 flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => { setPlacingInventoryId(placingInventoryId === entry.id ? "" : entry.id); setPlacementRegionId(""); }}>Przypisz do regionu</Button>
                  {placingInventoryId === entry.id ? <div className="flex min-w-0 flex-wrap gap-2">
                    <select className="h-9 min-w-0 max-w-full rounded-md border bg-background px-2 text-sm" value={placementRegionId} onChange={(e) => setPlacementRegionId(e.target.value)}>
                      <option value="">Wybierz region</option>
                      {(placementRegions.data ?? []).map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
                    </select>
                    <Button size="sm" onClick={() => assignWinterRuler.mutate(entry.id)} disabled={!placementRegionId || assignWinterRuler.isPending}>{assignWinterRuler.isPending ? "Przypisywanie…" : "Potwierdź"}</Button>
                  </div> : null}
                </div> : null}
                {!eventEnded && ["gift_factory","coal_factory","nuclear_plant","snow_power_plant","gift_reward_opl_5","gift_reward_opl_10"].includes(entry.item_id) ? <div className="winter-inventory-actions flex min-w-0 flex-wrap items-center gap-2"><Button size="sm" variant="outline" onClick={() => {setPlacingInventoryId(placingInventoryId===entry.id?"":entry.id);setPlacementRegionId("");}}>Rozmieść</Button>
                  {placingInventoryId===entry.id ? <div className="flex min-w-0 flex-wrap gap-2">
                    <select className="h-9 min-w-0 max-w-full rounded-md border bg-background px-2 text-sm" value={placementRegionId} onChange={(e)=>setPlacementRegionId(e.target.value)}>
                      <option value="">Wybierz region</option>
                      {(placementRegions.data??[]).map((region)=> <option key={region.id} value={region.id}>{region.name}</option>)}
                    </select>
                    <Button size="sm" onClick={()=>placeReward.mutate(entry.id)} disabled={!placementRegionId||placeReward.isPending}>{placeReward.isPending?"Rozmieszczanie…":"Potwierdź"}</Button>
                  </div> : null}
                </div> : null}
              </div>;
            })}
          </div> : <p className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">Nie masz jeszcze żadnych przedmiotów.</p>}
      </div> : null}

      {tab === "ranking" ? <div className="space-y-5">
        <h3 className="text-lg font-semibold">Rankingi Winter Fest</h3>
        <div className="winter-ranking-tabs flex flex-wrap gap-2" role="tablist" aria-label="Wybór rankingu">
          <Button size="sm" variant={rankingType === "snowflakes" ? "default" : "outline"} onClick={() => setRankingType("snowflakes")}>❄️ Płatki śniegu</Button>
          <Button size="sm" variant={rankingType === "candy_canes" ? "default" : "outline"} onClick={() => setRankingType("candy_canes")}><img src="/winter-candy.svg" alt="" aria-hidden="true" className="mr-1 inline-block h-4 w-4 align-[-3px]" />Laski cukrowe</Button>
          <Button size="sm" variant={rankingType === "quiz" ? "default" : "outline"} onClick={() => setRankingType("quiz")}>Quiz</Button>
        </div>
        {rankingType === "quiz" ? <section className="space-y-2" aria-live="polite">
          <h4 className="text-sm font-semibold">Ranking poprawnych odpowiedzi w quizie</h4>
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
            {(quizRanking.data ?? []).map((player: {user_id:string;display_name:string|null;username:string|null;correct_answers:number;completed_quizzes:number;total_questions:number}, index:number) => <div key={player.user_id} className="winter-ranking-row flex min-w-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-3 last:border-0">
              <div className="flex min-w-0 items-center gap-3"><span className="w-7 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{index+1}.</span><div className="min-w-0"><p className="truncate text-sm font-medium">{player.display_name || player.username || "Gracz"}</p><p className="text-xs text-muted-foreground">{Number(player.completed_quizzes)} ukończonych quizów · {Number(player.total_questions)} pytań</p></div></div>
              <p className="shrink-0 text-right text-sm font-semibold tabular-nums">{Number(player.correct_answers).toLocaleString("pl-PL")} <span className="text-xs font-normal text-muted-foreground">poprawnych</span></p>
            </div>)}
            {quizRanking.isLoading ? <p className="p-4 text-sm text-muted-foreground">Ładowanie rankingu…</p> : null}
            {!quizRanking.isLoading && !(quizRanking.data?.length) ? <p className="p-4 text-sm text-muted-foreground">Ranking jest jeszcze pusty.</p> : null}
          </div>
        </section> : (() => {
          const group = rankingType === "snowflakes"
            ? { title: "Ranking płatków śniegu", currency: "❄️", field: "snowflakes" as const }
            : { title: "Ranking lasek cukrowych", currency: "candy_canes", field: "candy_canes" as const };
          const players = (ranking.data ?? []).filter((player: { ranking_type: string }) => player.ranking_type === rankingType);
          return <section className="space-y-2" aria-live="polite">
            <h4 className="text-sm font-semibold">{group.title}</h4>
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
              {players.map((player: {user_id:string;display_name:string|null;username:string|null;snowflakes:number;candy_canes:number}, index:number) => <div key={player.user_id} className="winter-ranking-row flex min-w-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-3 last:border-0">
                <div className="flex min-w-0 items-center gap-3"><span className="w-7 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{index+1}.</span><span className="truncate text-sm font-medium">{player.display_name || player.username || "Gracz"}</span></div>
                <div className="shrink-0 text-right"><p className="flex items-center justify-end gap-1 text-sm font-semibold tabular-nums">{Number(player[group.field]).toLocaleString("pl-PL")} {group.currency === "candy_canes" ? <img src="/winter-candy.svg" alt="laski cukrowe" className="inline-block h-4 w-4" /> : group.currency}</p></div>
              </div>)}
              {ranking.isLoading ? <p className="p-4 text-sm text-muted-foreground">Ładowanie rankingu…</p> : null}
              {!ranking.isLoading && !players.length ? <p className="p-4 text-sm text-muted-foreground">Ranking jest jeszcze pusty.</p> : null}
            </div>
          </section>;
        })()}
      </div> : null}

      {tab === "admin" && me?.isAdmin ? <div className="winter-admin-panel min-w-0 space-y-4">
        <div className="space-y-3">
          <div className="sm:hidden">
            <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="winter-admin-section">Sekcja panelu</label>
            <select id="winter-admin-section" className="h-12 w-full rounded-xl border border-border/70 bg-card px-3 text-sm" value={winterAdminSection} onChange={(event) => setWinterAdminSection(event.target.value as WinterAdminSection)}>
              <option value="rewards">Nagrody i kraje</option><option value="shop">Sklep i worki</option><option value="missions">Misje</option><option value="quiz">Quiz krajów</option><option value="history">Pełna historia</option>
            </select>
          </div>
          <div className="hidden sm:block">
            <div className="admin-scrollbar flex gap-2 overflow-x-auto rounded-xl border border-border/70 bg-card/70 p-2">
              {([{value:"rewards",label:"Nagrody i kraje"},{value:"shop",label:"Sklep i worki"},{value:"missions",label:"Misje"},{value:"quiz",label:"Quiz krajów"},{value:"history",label:"Pełna historia"}] as const).map((section) => <Button key={section.value} type="button" size="sm" variant={winterAdminSection === section.value ? "secondary" : "ghost"} className="min-h-10 shrink-0" onClick={() => setWinterAdminSection(section.value)}>{section.label}</Button>)}
            </div>
          </div>
        </div>

        <div className={`${winterAdminSection === "history" ? "" : "hidden"} min-w-0 rounded-2xl border border-border/70 bg-card p-3 sm:p-4 space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><h3 className="font-semibold">Pełna historia Winter Fest</h3><p className="mt-1 text-sm text-muted-foreground">Wszystkie zapisane działania: zmiany salda, nagrody, misje, zakupy i otwarcia worków.</p></div>
            <Button size="sm" variant="outline" onClick={() => adminHistory.refetch()} disabled={adminHistory.isFetching}>{adminHistory.isFetching ? "Odświeżanie…" : "Odśwież historię"}</Button>
          </div>
          {adminHistory.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Wczytywanie historii…</p> : adminHistory.error ? <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{(adminHistory.error as Error).message}</p> : (() => {
            const allEntries = adminHistory.data ?? [];
            const getEntryCountryId = (entry: any) => {
              const details = entry.details && typeof entry.details === "object" ? entry.details as Record<string, unknown> : {};
              const actor = (adminPlayers.data ?? []).find((player) => player.id === entry.actor_id);
              const target = (adminPlayers.data ?? []).find((player) => player.id === entry.target_user_id);
              const explicitCountryId = details.country_id ?? details.p_country_id ?? details.target_country_id;
              if (typeof explicitCountryId === "string" && explicitCountryId) return explicitCountryId;
              if (entry.entity_type === "country" && typeof entry.entity_id === "string") return entry.entity_id;
              return target?.country_id ?? actor?.country_id ?? null;
            };
            const filteredEntries = allEntries.filter((entry: any) => {
              const action = String(entry.action ?? "");
              const category = action.includes("gift") ? "gifts" : action.startsWith("wallet_") ? "wallet" : action.startsWith("claim_") ? "rewards" : "admin";
              if (historyFilter !== "all" && category !== historyFilter) return false;
              if (historyCountryId !== "all" && getEntryCountryId(entry) !== historyCountryId) return false;
              if (!historySearch.trim()) return true;
              const actor = (adminPlayers.data ?? []).find((player) => player.id === entry.actor_id);
              const target = (adminPlayers.data ?? []).find((player) => player.id === entry.target_user_id);
              const country = (adminCountries.data ?? []).find((item) => item.id === getEntryCountryId(entry));
              const searchable = [actor?.display_name, actor?.username, target?.display_name, target?.username, country?.name, entry.action, entry.entity_type, JSON.stringify(entry.details ?? {})].join(" ").toLocaleLowerCase("pl-PL");
              return searchable.includes(historySearch.trim().toLocaleLowerCase("pl-PL"));
            });
            return <>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px_220px]">
                <input aria-label="Szukaj w historii" value={historySearch} onChange={(e)=>setHistorySearch(e.target.value)} placeholder="Szukaj gracza lub operacji…" className="h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-sm" />
                <select aria-label="Filtruj historię według kraju" value={historyCountryId} onChange={(e)=>setHistoryCountryId(e.target.value)} className="h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-sm">
                  <option value="all">Wszystkie kraje</option>
                  {(adminCountries.data ?? []).map((country) => <option key={country.id} value={country.id}>{country.name}</option>)}
                </select>
                <select aria-label="Filtruj rodzaj historii" value={historyFilter} onChange={(e)=>setHistoryFilter(e.target.value as typeof historyFilter)} className="h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-sm">
                  <option value="all">Wszystkie zdarzenia</option><option value="wallet">Zmiany waluty</option><option value="rewards">Odbiory nagród</option><option value="gifts">Worki prezentów</option><option value="admin">Administracja i inne</option>
                </select>
              </div>
              {filteredEntries.length ? <div className="space-y-2">
                {filteredEntries.map((entry: any) => {
                  const actor = (adminPlayers.data ?? []).find((player) => player.id === entry.actor_id);
                  const target = (adminPlayers.data ?? []).find((player) => player.id === entry.target_user_id);
                  const actorName = actor?.display_name || actor?.username || (entry.actor_id ? "Nieznany gracz" : "System");
                  const targetName = target?.display_name || target?.username;
                  const actorCountry = (adminCountries.data ?? []).find((country) => country.id === actor?.country_id);
                  const details = entry.details && typeof entry.details === "object" ? entry.details as Record<string, unknown> : {};
                  const actionLabels: Record<string,string> = {
                    gift_bag_rewards:"Otwarcie worka prezentów",
                    wallet_purchase:"Zakup przedmiotu za walutę wydarzenia",
                    wallet_reward:"Przyznanie waluty wydarzenia",
                    wallet_admin_adjustment:"Dodanie lub odjęcie kwoty krajowi",
                    claim_daily_login:"Odebranie nagrody za codzienne logowanie",
                    claim_mission:"Odebranie nagrody za ukończenie misji",
                    claim_mission_auto:"Automatyczne zaliczenie misji",
                    country_wallet_set:"Ustawienie salda waluty kraju",
                    country_wallet_adjust:"Zmiana salda waluty kraju",
                    country_wallet_add:"Dodanie kwoty krajowi",
                    country_wallet_grant:"Dodanie kwoty krajowi",
                    country_wallet_remove:"Odjęcie kwoty krajowi",
                    country_wallet_subtract:"Odjęcie kwoty krajowi",
                    admin_country_wallet_adjustment:"Zmiana kwoty kraju przez administratora",
                    admin_country_wallet_grant:"Dodanie kwoty krajowi przez administratora",
                    admin_complete_mission:"Ręczne zaliczenie misji przez administratora",
                    admin_undo_mission:"Cofnięcie zaliczenia misji przez administratora",
                    daily_reward_restore:"Przywrócenie możliwości odebrania nagrody dziennej",
                    quiz_country_reset:"Zresetowanie podejść do quizu kraju",
                    quiz_country_reset_undo:"Cofnięcie resetu quizu kraju",
                    winter_ruler_assigned:"Przypisanie władcy wydarzenia",
                    winter_fest_admin_save_mission:"Zapisanie zmian w misji",
                    winter_fest_admin_adjust_country_wallet:"Ręczna zmiana salda kraju",
                    winter_fest_admin_set_country_wallet:"Ustawienie salda kraju",
                  purchase:"Zakup przedmiotu",
                  gift_bag_opened:"Otwarcie worka prezentów",
                  daily_login_claim:"Odebranie nagrody za codzienne logowanie",
                  daily_fresh_air_completed:"Ukończenie codziennego zadania na świeżym powietrzu",
                  mission_reward_claim:"Odebranie nagrody za misję",
                  wallet_adjustment:"Zmiana salda waluty",
                  country_ruler_wallet_adjustment:"Zmiana salda kraju przez władcę",
                  item_used:"Użycie przedmiotu",
                  christmas_visit_reward_granted:"Przyznanie nagrody za świąteczną wizytę",
                  permanent_flag_mission_completed:"Ukończenie misji specjalnej",
                  gift_opl_placed:"Ustawienie ozdoby",
                  gift_building_placed:"Ustawienie budynku z prezentu",
                  reindeer_rocket_strike:"Atak rakietą reniferów",
                  country_gift_sent:"Wysłanie prezentu do kraju",
                  quiz_question_deleted:"Usunięcie pytania z quizu",
                  country_quiz_reset:"Zresetowanie quizu kraju",
                  invalid_full_region_placement_reversed:"Cofnięcie nieprawidłowego ustawienia przedmiotu",
                  claim_history_backfill:"Uzupełnienie historii odebranych nagród",
                  mission_completion_undone:"Cofnięcie ukończenia misji"
                  };
                  const action = String(entry.action ?? "");
                  const title = actionLabels[action] ?? action.replaceAll("_"," ").replace(/^./,(s)=>s.toLocaleUpperCase("pl-PL"));
                  const date = new Date(entry.created_at);
                  const labelMap: Record<string,string> = {
                    currency:"Rodzaj waluty", amount:"Dodana lub odjęta kwota", p_amount:"Dodana lub odjęta kwota", delta:"Zmiana kwoty", balance_after:"Saldo po operacji",
                    snowflakes:"Płatki śniegu", candy_canes:"Laski cukrowe", reason:"Powód zmiany", p_reason:"Powód zmiany",
                    item_name:"Nazwa przedmiotu", item_id:"Identyfikator przedmiotu", quantity:"Liczba sztuk",
                    operation:"Rodzaj operacji", previous_balance:"Saldo przed zmianą",
                    granted_on:"Data przyznania", historical_backfill:"Uzupełnienie historyczne", claim_type:"Rodzaj odebranej nagrody",
                    claim_key:"Identyfikator nagrody", sender_country_id:"Kraj nadawcy", recipient_country_id:"Kraj odbiorcy",
                    day:"Dzień wydarzenia", country_name:"Nazwa kraju", reset_count:"Liczba zresetowanych podejść",
                    session_date:"Data sesji", archive_id:"Identyfikator archiwum", wallet_after:"Saldo po operacji",
                    inventory_id:"Identyfikator przedmiotu w ekwipunku", production_per_day:"Produkcja dzienna",
                    inventory_restored:"Przywrócono przedmiot do ekwipunku", effect_id:"Identyfikator efektu",
                    effect:"Opis efektu", completion_key:"Identyfikator ukończenia", claim_id:"Identyfikator odbioru nagrody",
                    price:"Cena", secondary_currency:"Druga waluta", secondary_price:"Cena w drugiej walucie",
                    arsenal_missile_1:"Liczba rakiet", defender_country_id:"Kraj obrońcy", destroyed:"Zniszczono",
                    rebuild_lock_hours:"Blokada odbudowy (godziny)", question:"Treść pytania", bonus_percent:"Premia procentowa",
                    economy_bonus_id:"Identyfikator premii", title:"Tytuł",
                    reward_type:"Rodzaj nagrody", slot:"Numer nagrody", country_id:"Identyfikator kraju", player_id:"Identyfikator gracza",
                    mission_id:"Identyfikator misji", mission_title:"Nazwa misji", username:"Nazwa gracza", display_name:"Nazwa wyświetlana",
                    source:"Źródło operacji", admin_note:"Notatka administratora", amount_added:"Dodana kwota", amount_removed:"Odjęta kwota",
                    p_country_id:"Identyfikator kraju", p_currency:"Rodzaj waluty", p_balance:"Ustawione saldo", new_balance:"Nowe saldo", old_balance:"Poprzednie saldo"
                  };
                  const formatValue = (key:string,value:unknown): string => {
                    if (value === null || value === undefined || value === "") return "—";
                    if (typeof value === "boolean") return value ? "Tak" : "Nie";
                    if (typeof value === "object") return Object.entries(value as Record<string,unknown>).map(([nestedKey,nestedValue]) => `${labelMap[nestedKey] ?? nestedKey.replaceAll("_"," ")}: ${formatValue(nestedKey,nestedValue)}`).join(" · ");
                    if (key === "currency") return value === "snowflakes" ? "Płatki śniegu" : value === "candy_canes" ? "Laski cukrowe" : String(value);
                    if (key === "reward_type") return ({item:"Przedmiot",currency:"Waluta",building:"Budynek",regional_title:"Tytuł regionalny"} as Record<string,string>)[String(value)] ?? String(value);
                    if (key === "entity_type") return ({country:"Kraj",player:"Gracz",mission:"Misja",item:"Przedmiot"} as Record<string,string>)[String(value)] ?? String(value).replaceAll("_"," ");
                    return String(value).replaceAll("_"," ");
                  };
                  const country = (adminCountries.data ?? []).find((item) => item.id === getEntryCountryId(entry));
                  return <button key={entry.id} type="button" onClick={() => setSelectedHistoryEntry(entry)} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-background p-3 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug">{title}</span>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">{country?.name ?? actorName}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">{date.toLocaleString("pl-PL",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>;
                })}
              </div> : <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{historySearch || historyFilter !== "all" ? "Brak wyników dla wybranego wyszukiwania." : "Historia jest jeszcze pusta."}</p>}
              {selectedHistoryEntry ? (() => {
                const entry = selectedHistoryEntry;
                const actor = (adminPlayers.data ?? []).find((player) => player.id === entry.actor_id);
                const target = (adminPlayers.data ?? []).find((player) => player.id === entry.target_user_id);
                const countryId = getEntryCountryId(entry);
                const country = (adminCountries.data ?? []).find((item) => item.id === countryId);
                const details = entry.details && typeof entry.details === "object" ? entry.details as Record<string, unknown> : {};
                const action = String(entry.action ?? "");
                const labels: Record<string,string> = {
                  gift_bag_rewards:"Otwarcie worka prezentów", wallet_purchase:"Zakup przedmiotu", wallet_reward:"Przyznanie waluty",
                  wallet_admin_adjustment:"Zmiana kwoty kraju", claim_daily_login:"Nagroda za codzienne logowanie",
                  claim_mission:"Nagroda za ukończenie misji", claim_mission_auto:"Automatyczne zaliczenie misji",
                  country_wallet_set:"Ustawienie salda kraju", country_wallet_adjust:"Zmiana salda kraju",
                  winter_fest_admin_adjust_country_wallet:"Zmiana kwoty kraju", winter_fest_admin_set_country_wallet:"Ustawienie salda kraju",
                  admin_complete_mission:"Ręczne zaliczenie misji", admin_undo_mission:"Cofnięcie zaliczenia misji",
                  daily_reward_restore:"Przywrócenie nagrody dziennej", quiz_country_reset:"Reset podejść do quizu",
                  quiz_country_reset_undo:"Cofnięcie resetu quizu", winter_ruler_assigned:"Przypisanie władcy wydarzenia",
                  purchase:"Zakup przedmiotu",
                  gift_bag_opened:"Otwarcie worka prezentów",
                  daily_login_claim:"Odebranie nagrody za codzienne logowanie",
                  daily_fresh_air_completed:"Ukończenie codziennego zadania na świeżym powietrzu",
                  mission_reward_claim:"Odebranie nagrody za misję",
                  wallet_adjustment:"Zmiana salda waluty",
                  country_ruler_wallet_adjustment:"Zmiana salda kraju przez władcę",
                  item_used:"Użycie przedmiotu",
                  christmas_visit_reward_granted:"Przyznanie nagrody za świąteczną wizytę",
                  permanent_flag_mission_completed:"Ukończenie misji specjalnej",
                  gift_opl_placed:"Ustawienie ozdoby",
                  gift_building_placed:"Ustawienie budynku z prezentu",
                  reindeer_rocket_strike:"Atak rakietą reniferów",
                  country_gift_sent:"Wysłanie prezentu do kraju",
                  quiz_question_deleted:"Usunięcie pytania z quizu",
                  country_quiz_reset:"Zresetowanie quizu kraju",
                  invalid_full_region_placement_reversed:"Cofnięcie nieprawidłowego ustawienia przedmiotu",
                  claim_history_backfill:"Uzupełnienie historii odebranych nagród",
                  mission_completion_undone:"Cofnięcie ukończenia misji"
                };
                const title = labels[action] ?? action.replaceAll("_"," ").replace(/^./,(value)=>value.toLocaleUpperCase("pl-PL"));
                const actorName = actor?.display_name || actor?.username || (entry.actor_id ? "Nieznany gracz" : "System");
                const date = new Date(entry.created_at);
                const detailLabels: Record<string,string> = {
                  currency:"Waluta", amount:"Kwota", p_amount:"Kwota", delta:"Zmiana", balance_after:"Saldo po zmianie",
                  previous_balance:"Saldo przed zmianą", old_balance:"Saldo przed zmianą", new_balance:"Nowe saldo",
                  snowflakes:"Płatki śniegu", candy_canes:"Laski cukrowe", reason:"Powód", p_reason:"Powód",
                  item_name:"Przedmiot", quantity:"Liczba sztuk", mission_title:"Misja", reward_type:"Rodzaj nagrody",
                  granted_on:"Data przyznania", historical_backfill:"Uzupełnienie historyczne", claim_type:"Rodzaj nagrody",
                  claim_key:"Identyfikator nagrody", sender_country_id:"Kraj nadawcy", recipient_country_id:"Kraj odbiorcy",
                  day:"Dzień wydarzenia", country_name:"Nazwa kraju", reset_count:"Liczba zresetowanych podejść",
                  session_date:"Data sesji", archive_id:"Identyfikator archiwum", wallet_after:"Saldo po operacji",
                  inventory_id:"Przedmiot w ekwipunku", production_per_day:"Produkcja dzienna",
                  inventory_restored:"Przywrócono przedmiot do ekwipunku", effect_id:"Identyfikator efektu",
                  effect:"Opis efektu", completion_key:"Identyfikator ukończenia", claim_id:"Identyfikator odbioru nagrody",
                  price:"Cena", secondary_currency:"Druga waluta", secondary_price:"Cena w drugiej walucie",
                  arsenal_missile_1:"Liczba rakiet", defender_country_id:"Kraj obrońcy", destroyed:"Zniszczono",
                  rebuild_lock_hours:"Blokada odbudowy (godziny)", question:"Treść pytania", bonus_percent:"Premia procentowa",
                  economy_bonus_id:"Identyfikator premii", title:"Tytuł"
                };
                const displayValue = (key:string,value:unknown) => {
                  if (value === null || value === undefined || value === "") return "—";
                  if (key === "currency") return value === "snowflakes" ? "Płatki śniegu" : value === "candy_canes" ? "Laski cukrowe" : String(value);
                  if (typeof value === "boolean") return value ? "Tak" : "Nie";
                  if (typeof value === "object") return "";
                  return String(value).replaceAll("_"," ");
                };
                const usefulDetails = Object.entries(details).filter(([key,value]) => detailLabels[key] && value !== null && value !== undefined && value !== "");
                const rewards = Array.isArray(details.rewards) ? details.rewards as any[] : [];
                return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 sm:p-4" onMouseDown={(event)=>{if(event.target===event.currentTarget)setSelectedHistoryEntry(null);}}>
                  <section role="dialog" aria-modal="true" aria-labelledby="winter-history-dialog-title" className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-xl">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><h4 id="winter-history-dialog-title" className="text-base font-semibold">{title}</h4><p className="mt-1 text-xs text-muted-foreground">{date.toLocaleString("pl-PL",{dateStyle:"medium",timeStyle:"short"})}</p></div>
                      <button type="button" aria-label="Zamknij szczegóły" onClick={()=>setSelectedHistoryEntry(null)} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"><span aria-hidden="true">×</span></button>
                    </div>
                    <div className="mt-4 space-y-3 text-sm">
                      {country ? <div><p className="text-xs text-muted-foreground">Kraj</p><p className="font-medium">{country.name}</p></div> : null}
                      <div><p className="text-xs text-muted-foreground">Wykonał</p><p className="font-medium">{actorName}</p></div>
                      {target ? <div><p className="text-xs text-muted-foreground">Odbiorca</p><p className="font-medium">{target.display_name || target.username}</p></div> : null}
                      {usefulDetails.map(([key,value])=><div key={key} className="flex items-start justify-between gap-4 border-t border-border/60 pt-2"><span className="text-muted-foreground">{detailLabels[key]}</span><span className="text-right font-medium">{displayValue(key,value)}</span></div>)}
                      {rewards.length ? <div className="border-t border-border/60 pt-3"><p className="mb-2 text-xs font-medium text-muted-foreground">Otrzymane nagrody</p>{rewards.map((reward:any,index:number)=><p key={index} className="text-sm">{formatWinterTitle(reward?.name ?? reward?.id ?? "Nagroda")}{reward?.payload?.amount != null ? ` · ${reward.payload.amount}` : ""}{reward?.payload?.currency ? ` ${displayValue("currency",reward.payload.currency)}` : ""}</p>)}</div> : null}
                    </div>
                    <div className="mt-5 flex justify-end"><Button size="sm" onClick={()=>setSelectedHistoryEntry(null)}>Zamknij</Button></div>
                  </section>
                </div>;
              })() : null}
            </>;
          })()}
        </div>

        <div className={`${winterAdminSection === "rewards" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-3`}>
          <h3 className="font-semibold">Waluta kraju</h3>
          <p className="text-xs text-muted-foreground">Zmiana dotyczy salda pierwszego gracza przypisanego do kraju według daty utworzenia konta.</p>
          <select className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={adminCountryId} onChange={(e) => setAdminCountryId(e.target.value)}>
            <option value="">Wybierz kraj</option>
            {(adminCountries.data ?? []).map((country) => { const hasRuler = (adminPlayers.data ?? []).some((player) => player.country_id === country.id); return <option key={country.id} value={country.id} disabled={!hasRuler}>{country.name}{hasRuler ? "" : " — brak przypisanego gracza"}</option>; })}
          </select>
          <div className="grid gap-3 sm:grid-cols-2">
            <select className="h-10 rounded-lg border border-input bg-background px-3 text-sm" value={adminCurrency} onChange={(e) => setAdminCurrency(e.target.value as "snowflakes" | "candy_canes")}><option value="snowflakes">Płatki śniegu ❄️</option><option value="candy_canes">Laski cukrowe</option></select>
            <select className="h-10 rounded-lg border border-input bg-background px-3 text-sm" value={adminWalletMode} onChange={(e) => { const mode = e.target.value as "grant" | "set"; setAdminWalletMode(mode); setAdminAmount(mode === "set" ? "0" : "50"); }}>
              <option value="grant">Przyznaj dodatkową ilość</option>
              <option value="set">Ustaw dokładne saldo</option>
            </select>
          </div>
          <input type="number" min={adminWalletMode === "set" ? "0" : "1"} max="1000000" step="1" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={adminAmount} onChange={(e) => setAdminAmount(e.target.value)} placeholder={adminWalletMode === "set" ? "Nowe saldo" : "Ilość do przyznania"} />
          <p className="text-xs text-muted-foreground">{adminWalletMode === "set" ? "Wpisana liczba zastąpi dotychczasowe saldo. Możesz też ustawić 0." : "Wpisana liczba zostanie dodana do obecnego salda."}</p>
          <Button type="button" onClick={() => countryWalletAdjust.mutate()} disabled={!adminCountryId || !/^\d+$/.test(adminAmount) || Number(adminAmount) < (adminWalletMode === "set" ? 0 : 1) || Number(adminAmount) > 1000000 || countryWalletAdjust.isPending}>{countryWalletAdjust.isPending ? "Zapisywanie…" : adminWalletMode === "set" ? "Zapisz saldo kraju" : "Przyznaj krajowi"}</Button>
          <div className="border-t border-border/60 pt-3 space-y-2">
            <h4 className="text-sm font-semibold">Tytuł „Znawca Świąt”</h4>
            <p className="text-xs text-muted-foreground">+20% wyłącznie do zwykłych zarobków państwa. Tytuł i bonus wygasają 1 stycznia 2027 r. o 00:00 czasu polskiego.</p>
            <Button type="button" variant="outline" onClick={() => grantHolidayTitle.mutate()} disabled={!adminCountryId || grantHolidayTitle.isPending}>{grantHolidayTitle.isPending ? "Przyznawanie…" : "Przyznaj tytuł wybranemu krajowi"}</Button>
          </div>
        </div>
        <div className={`${winterAdminSection === "rewards" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-3`}>
          <h3 className="font-semibold">Misja dzienna przypisana do kraju</h3>
          <div className="space-y-2">
            {(adminCountries.data ?? []).map((country) => {
              const ruler = (adminPlayers.data ?? []).find((player) => player.country_id === country.id);
              const hash = [...(country.id + ":" + warsawDate)].reduce((value, char) => (Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0), 2166136261);
              const mission = dailyMissions[hash % Math.max(dailyMissions.length, 1)];
              return <div key={country.id} className="rounded-xl border border-border/60 p-3">
                <p className="font-medium flex items-center gap-2">{country.flag?.startsWith("http") ? <img src={country.flag} alt="" className="h-5 w-7 rounded-sm object-cover" loading="lazy" /> : country.flag ? <span>{country.flag}</span> : null}{country.name}</p>
                <p className="text-xs text-muted-foreground">Pierwszy władca: {ruler ? (ruler.display_name || ruler.username || ruler.id) : "Brak przypisanego gracza"}</p>
                <p className="mt-1 text-sm">{mission?.title ?? "Brak aktywnej misji dziennej"}</p>
                {mission ? <p className="text-xs text-muted-foreground">{mission.snowflakes_reward} ❄️ · {mission.candy_reward} lasek · {mission.verification === "admin" ? "Weryfikacja administracji" : "Automatyczna"}</p> : null}
              </div>;
            })}
            {adminCountries.isLoading ? <p className="text-sm text-muted-foreground">Ładowanie krajów…</p> : null}
          </div>
        </div>
        <div className={`${winterAdminSection === "shop" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-3`}>
          <h3 className="font-semibold">Sklep — przedmioty</h3>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            <input className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="ID przedmiotu" value={shopDraft.id} onChange={e=>setShopDraft(d=>({...d,id:e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,"_")}))}/>
            <input className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="Nazwa" value={shopDraft.name} onChange={e=>setShopDraft(d=>({...d,name:e.target.value}))}/>
          </div>
          <textarea className="min-h-16 min-w-0 w-full resize-y rounded-lg border bg-background p-3 text-sm" placeholder="Opis" value={shopDraft.description} onChange={e=>setShopDraft(d=>({...d,description:e.target.value}))}/>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">Cena przedmiotu
              <input aria-label="Cena przedmiotu" type="number" min="1" step="1" className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm text-foreground" placeholder="Wpisz cenę" value={shopDraft.price} onChange={e=>setShopDraft(d=>({...d,price:e.target.value}))}/>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">Waluta ceny
              <select aria-label="Waluta ceny" className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm text-foreground" value={shopDraft.currency} onChange={e=>setShopDraft(d=>({...d,currency:e.target.value,secondaryPrice:e.target.value==="country_kr"?"0":d.secondaryPrice}))}><option value="candy_canes">Laski cukrowe</option><option value="snowflakes">Płatki śniegu</option><option value="country_kr">KR państwa</option></select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">Alternatywna cena (0 = brak)
              <input aria-label="Alternatywna cena" type="number" min="0" step="1" disabled={shopDraft.currency==="country_kr"} className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm text-foreground disabled:opacity-50" value={shopDraft.secondaryPrice} onChange={e=>setShopDraft(d=>({...d,secondaryPrice:e.target.value}))}/>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">Waluta alternatywnej ceny
              <select aria-label="Waluta alternatywnej ceny" disabled={shopDraft.currency==="country_kr"} className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm text-foreground disabled:opacity-50" value={shopDraft.secondaryCurrency} onChange={e=>setShopDraft(d=>({...d,secondaryCurrency:e.target.value}))}><option value="snowflakes">Płatki śniegu</option><option value="candy_canes">Laski cukrowe</option></select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={shopDraft.active} onChange={e=>setShopDraft(d=>({...d,active:e.target.checked}))}/>Aktywny</label>
          <Button onClick={()=>saveShopItem.mutate()} disabled={saveShopItem.isPending||!shopDraft.id||!shopDraft.name.trim()||!Number.isSafeInteger(Number(shopDraft.price))||Number(shopDraft.price)<=0||!Number.isSafeInteger(Number(shopDraft.secondaryPrice))||Number(shopDraft.secondaryPrice)<0}>Dodaj / zapisz przedmiot</Button>
          <div className="space-y-2">{(shopCatalog.data??[]).map((item:any)=><div key={item.id} className="flex min-w-0 flex-col items-stretch justify-between gap-3 rounded-xl border p-3 text-sm sm:flex-row sm:items-center"><div className="min-w-0 break-words"><p className="break-words font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.id} · {item.price} {item.currency}{item.secondary_price ? " lub "+item.secondary_price+" "+item.secondary_currency : ""}</p></div><Button size="sm" variant="outline" onClick={()=>setShopDraft({id:item.id,name:item.name,description:item.description||"",price:String(item.price),currency:item.currency,secondaryPrice:String(item.secondary_price||0),secondaryCurrency:item.secondary_currency||"snowflakes",active:item.active})}>Edytuj</Button></div>)}</div>
        </div>
        <div className={`${winterAdminSection === "shop" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-3`}>
          <h3 className="font-semibold">Worki prezentów — nagrody i szanse</h3>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            <input className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="ID nagrody" value={lootDraft.id} onChange={e=>setLootDraft(d=>({...d,id:e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,"_")}))}/>
            <input className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="Nazwa nagrody" value={lootDraft.name} onChange={e=>setLootDraft(d=>({...d,name:e.target.value}))}/>
            <select className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" value={lootDraft.type} onChange={e=>setLootDraft(d=>({...d,type:e.target.value}))}><option value="item">Przedmiot</option><option value="currency">Waluta</option><option value="building">Budynek</option><option value="regional_title">Tytuł regionalny</option></select>
            <input type="number" min="0" max="100" step="0.1" className="h-10 min-w-0 w-full rounded-lg border bg-background px-3 text-sm" placeholder="Szansa %" value={lootDraft.weight} onChange={e=>setLootDraft(d=>({...d,weight:e.target.value}))}/>
          </div>
          <textarea className="min-h-24 min-w-0 w-full max-w-full resize-y rounded-lg border bg-background p-3 font-mono text-xs" placeholder='Payload JSON, np. {"inventory_item_id":"winter_hat"}' value={lootDraft.payload} onChange={e=>setLootDraft(d=>({...d,payload:e.target.value}))}/>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lootDraft.active} onChange={e=>setLootDraft(d=>({...d,active:e.target.checked}))}/>Aktywna nagroda</label>
          <Button onClick={()=>saveLootReward.mutate()} disabled={saveLootReward.isPending||!lootDraft.id||!lootDraft.name.trim()||Number(lootDraft.weight)<0||Number(lootDraft.weight)>100}>Dodaj / zapisz nagrodę</Button>
          <p className="text-xs text-muted-foreground">Suma aktywnych szans nie może przekroczyć 100%. Przed otwieraniem worka musi wynosić dokładnie 100%.</p>
          <div className="space-y-2">{(lootPool.data??[]).map((r:any)=><div key={r.id} className="flex min-w-0 flex-col items-stretch justify-between gap-3 rounded-xl border p-3 text-sm sm:flex-row sm:items-center"><div className="min-w-0 break-words"><p className="break-words font-medium">{formatWinterTitle(r.name)} · {r.weight}%</p><p className="text-xs text-muted-foreground">{r.id} · {r.active?"Aktywna":"Nieaktywna"}</p></div><Button size="sm" variant="outline" onClick={()=>setLootDraft({id:r.id,name:r.name,type:r.reward_type,weight:String(r.weight),payload:JSON.stringify(r.payload,null,2),active:r.active})}>Edytuj</Button></div>)}</div>
        </div>
        <div className={`${winterAdminSection === "quiz" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-3`}>
          <div className="rounded-xl border border-border/70 bg-card p-3 space-y-3">
            <div className="flex items-center justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold">Widoczność quizu</h3><p className="text-xs text-muted-foreground">{quizVisibility.data === true ? "Quiz jest widoczny dla graczy." : "Quiz jest tymczasowo ukryty dla graczy."}</p></div><Button type="button" variant={quizVisibility.data === true ? "outline" : "default"} disabled={quizVisibility.isLoading || quizVisibility.isError || updateQuizVisibility.isPending} onClick={() => updateQuizVisibility.mutate(quizVisibility.data !== true)}>{updateQuizVisibility.isPending ? "Zapisywanie…" : quizVisibility.data === true ? "Ukryj quiz" : "Pokaż quiz"}</Button></div>
            {quizVisibility.isError ? <p className="text-xs text-destructive">Nie udało się odczytać ustawienia widoczności quizu.</p> : null}
          </div>
          <div className="rounded-xl border border-border/70 p-3 space-y-3">
            <div><h3 className="font-semibold">Reset quizu kraju</h3><p className="text-xs text-muted-foreground">Usuwa dzisiejsze podejścia quizowe wszystkich graczy wybranego kraju. Gracze będą mogli rozpocząć quiz ponownie.</p></div>
            <div className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={quizResetCountryOpen}
                onClick={() => setQuizResetCountryOpen(open => !open)}
                className="flex h-11 w-full items-center justify-between gap-3 rounded-xl border border-input bg-background px-3 text-left text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {(() => {
                    const country = (adminCountries.data ?? []).find(item => item.id === quizResetCountryId);
                    return country?.flag?.startsWith("http")
                      ? <img src={country.flag} alt="" className="h-5 w-7 shrink-0 rounded-sm object-cover" loading="lazy" />
                      : country?.flag ? <span className="shrink-0">{country.flag}</span> : null;
                  })()}
                  <span className="truncate">{(adminCountries.data ?? []).find(country => country.id === quizResetCountryId)?.name ?? "Wybierz kraj"}</span>
                </span>
                <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${quizResetCountryOpen ? "rotate-90" : ""}`} />
              </button>
              {quizResetCountryOpen ? (
                <div role="listbox" aria-label="Wybierz kraj do resetu quizu" className="absolute inset-x-0 top-full z-30 mt-2 max-h-60 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg">
                  {(adminCountries.data ?? []).map(country => (
                    <button
                      key={country.id}
                      type="button"
                      role="option"
                      aria-selected={quizResetCountryId === country.id}
                      onClick={() => { setQuizResetCountryId(country.id); setQuizResetCountryOpen(false); }}
                      className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent ${quizResetCountryId === country.id ? "bg-accent" : ""}`}
                    >
                      {country.flag?.startsWith("http")
                        ? <img src={country.flag} alt="" className="h-5 w-7 shrink-0 rounded-sm object-cover" loading="lazy" />
                        : country.flag ? <span className="shrink-0">{country.flag}</span> : null}
                      <span className="min-w-0 truncate">{country.name}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={()=>resetCountryQuiz.mutate()} disabled={!quizResetCountryId || resetCountryQuiz.isPending}>{resetCountryQuiz.isPending?"Resetowanie…":"Resetuj quiz kraju"}</Button>
              <Button variant="outline" onClick={()=>undoCountryQuizReset.mutate()} disabled={!quizResetCountryId || undoCountryQuizReset.isPending}>{undoCountryQuizReset.isPending?"Cofanie…":"Cofnij ostatni reset"}</Button>
            </div>
            <p className="text-xs text-muted-foreground">Cofnięcie przywraca podejścia zapisane podczas ostatniego resetu wykonanego po wdrożeniu tej funkcji.</p>
          </div>
          <h3 className="font-semibold">Pula pytań do quizu krajów</h3>
          <p className="text-xs text-muted-foreground">Quiz losuje 5 pytań z aktywnej puli. Gracz ma 1 minutę i musi odpowiedzieć poprawnie na wszystkie 5.</p>
          <h4 className="text-sm font-medium">{editingQuizQuestionId ? "Edytuj pytanie" : "Dodaj pytanie"}</h4>
          <input className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" placeholder="Treść pytania" value={quizDraft.question} onChange={e=>setQuizDraft(d=>({...d,question:e.target.value}))}/>
          <div className="space-y-2">
            {quizDraft.options.map((option,i)=><div key={i} className="flex items-center gap-2"><input className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" placeholder={`Odpowiedź ${i+1}`} value={option} onChange={e=>setQuizDraft(d=>({...d,options:d.options.map((v,j)=>j===i?e.target.value:v)}))}/><Button type="button" size="sm" variant="ghost" disabled={quizDraft.options.length<=2} onClick={()=>setQuizDraft(d=>{const options=d.options.filter((_,j)=>j!==i);const correct=Number(d.correct);return {...d,options,correct:String(correct===i?0:correct>i?correct-1:correct)}})}>Usuń</Button></div>)}
            <Button type="button" size="sm" variant="outline" disabled={quizDraft.options.length>=4} onClick={()=>setQuizDraft(d=>({...d,options:[...d.options,""]}))}>Dodaj odpowiedź</Button>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quizDraft.allCorrect} onChange={e=>setQuizDraft(d=>({...d,allCorrect:e.target.checked}))}/>Każda odpowiedź jest poprawna</label>
          {!quizDraft.allCorrect ? <label className="block text-sm">Poprawna odpowiedź<select className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3" value={quizDraft.correct} onChange={e=>setQuizDraft(d=>({...d,correct:e.target.value}))}>{quizDraft.options.map((o,i)=><option key={i} value={i}>{o.trim()||`Odpowiedź ${i+1}`}</option>)}</select></label> : null}
          <div className="flex flex-wrap gap-2">
            <Button onClick={()=>saveQuizQuestion.mutate()} disabled={saveQuizQuestion.isPending || quizDraft.question.trim().length<5 || quizDraft.options.length<2 || quizDraft.options.length>4 || quizDraft.options.some(o=>!o.trim())}>{saveQuizQuestion.isPending?"Zapisywanie…":editingQuizQuestionId?"Zapisz zmiany":"Dodaj pytanie"}</Button>
            {editingQuizQuestionId ? <Button type="button" variant="outline" onClick={()=>{setEditingQuizQuestionId(null);setQuizDraft(blankQuiz);setQuizQuestionActive(true);}}>Anuluj edycję</Button> : null}
          </div>
          <div className="space-y-2">{(quizQuestions.data??[]).map(q=><div key={q.id} className="flex items-start justify-between gap-3 rounded-xl border border-border/60 p-3 text-sm"><div className="min-w-0"><p className="font-medium">{q.question}</p><p className="text-xs text-muted-foreground">{q.active===false?"Nieaktywne":"Aktywne"} · {q.correct_option===-1?"Każda odpowiedź poprawna":`Poprawna: ${q.options[q.correct_option??0]}`}</p></div><div className="flex shrink-0 gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>{setEditingQuizQuestionId(q.id);setQuizDraft({question:q.question,options:[...q.options],correct:String(q.correct_option===-1?0:q.correct_option??0),allCorrect:q.correct_option===-1});setQuizQuestionActive(q.active!==false);}}>Edytuj</Button><Button type="button" size="sm" variant="destructive" onClick={()=>{if(window.confirm("Czy na pewno usunąć to pytanie z quizu?")) deleteQuizQuestion.mutate(q.id);}} disabled={deleteQuizQuestion.isPending}>Usuń</Button></div></div>)}</div>
        </div>
        <div className={`${winterAdminSection === "missions" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-3`}><h3 className="font-semibold">Zaliczenie misji</h3><select className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={selectedPlayerId} onChange={(e) => { setSelectedPlayerId(e.target.value); setSelectedMissionId(""); }}><option value="">Wybierz gracza</option>{(adminPlayers.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name || p.username || p.id}</option>)}</select><select className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={selectedMissionId} onChange={(e) => setSelectedMissionId(e.target.value)}><option value="">Wybierz misję</option>{adminMissionOptions.map((m) => <option key={m.id} value={m.id}>{m.title} ({m.mission_type === "daily" ? "Dzienna" : "Stała"})</option>)}</select><div className="flex flex-wrap gap-2"><Button onClick={() => adminComplete.mutate()} disabled={!selectedPlayerId || !selectedMissionId || adminComplete.isPending || adminUndoMission.isPending}>{adminComplete.isPending ? "Zapisywanie…" : "Oznacz jako ukończoną"}</Button><Button variant="outline" onClick={() => { if (window.confirm("Cofnąć ukończenie tej misji? Można to zrobić tylko przed odebraniem nagrody.")) adminUndoMission.mutate(); }} disabled={!selectedPlayerId || !selectedMissionId || adminComplete.isPending || adminUndoMission.isPending}>{adminUndoMission.isPending ? "Cofanie…" : "Cofnij ukończenie"}</Button></div></div>
        <div className={`${winterAdminSection === "missions" ? "" : "hidden"} rounded-2xl border border-border/70 bg-card p-4 space-y-4`}>
          <div className="rounded-xl border border-border/70 p-3 space-y-3"><h3 className="font-semibold">Przywróć nagrodę dzienną</h3><select className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={dailyRestorePlayerId} onChange={(e) => setDailyRestorePlayerId(e.target.value)}><option value="">Wybierz gracza</option>{(adminPlayers.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name || p.username || p.id}</option>)}</select><Button variant="outline" onClick={() => restoreDaily.mutate()} disabled={!dailyRestorePlayerId || restoreDaily.isPending}>{restoreDaily.isPending ? "Przywracanie…" : "Przywróć możliwość odbioru"}</Button></div>
          <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Zarządzanie misjami</h3><Button size="sm" onClick={() => { setEditingMissionId("new"); setMissionDraft(emptyMissionDraft); }}>Nowa misja</Button></div>
          <div className="space-y-2">
            {(missions.data ?? []).map((m) => <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 p-3">
              <div className="min-w-0"><p className="font-medium">{m.title}</p><p className="text-xs text-muted-foreground">{m.id} · {m.mission_type === "daily" ? "Dzienna" : "Stała"}{m.available_on ? ` · ${m.available_on}` : ""} · {m.active === false ? "Nieaktywna" : "Aktywna"}</p></div>
              <Button size="sm" variant="outline" onClick={() => editMission(m)}>Edytuj</Button>
            </div>)}
          </div>
          {editingMissionId !== null ? <div className="space-y-3 rounded-xl border border-border/70 p-3">
            <h4 className="font-medium">{editingMissionId === "new" ? "Nowa misja" : "Edycja misji"}</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm"><span>Identyfikator</span><input value={missionDraft.id} disabled={editingMissionId !== "new"} onChange={(e) => setMissionDraft(d => ({...d,id:e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,"-")}))} className="h-10 w-full rounded-lg border border-input bg-background px-3" placeholder="np. daily-chat" /></label>
              <label className="space-y-1 text-sm"><span>Nazwa</span><input value={missionDraft.title} onChange={(e) => setMissionDraft(d => ({...d,title:e.target.value}))} className="h-10 w-full rounded-lg border border-input bg-background px-3" maxLength={120} /></label>
            </div>
            <label className="block space-y-1 text-sm"><span>Opis</span><textarea value={missionDraft.description} onChange={(e) => setMissionDraft(d => ({...d,description:e.target.value}))} className="min-h-24 w-full rounded-lg border border-input bg-background p-3" maxLength={1000} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm"><span>Typ</span><select value={missionDraft.mission_type} onChange={(e) => setMissionDraft(d => ({...d,mission_type:e.target.value as MissionDraft["mission_type"]}))} className="h-10 w-full rounded-lg border border-input bg-background px-3"><option value="daily">Dzienna</option><option value="permanent">Stała</option></select></label>
              <label className="space-y-1 text-sm"><span>Data wyświetlania (opcjonalnie)</span><input type="date" value={missionDraft.available_on} onChange={(e) => setMissionDraft(d => ({...d,available_on:e.target.value}))} className="h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
              <label className="space-y-1 text-sm"><span>Weryfikacja</span><select value={missionDraft.verification} onChange={(e) => setMissionDraft(d => ({...d,verification:e.target.value as MissionDraft["verification"]}))} className="h-10 w-full rounded-lg border border-input bg-background px-3"><option value="admin">Administracja</option><option value="automatic">Automatyczna</option></select></label>
              <label className="space-y-1 text-sm"><span>Nagroda – płatki śniegu</span><input type="number" min="0" max="1000000" value={missionDraft.snowflakes_reward} onChange={(e) => setMissionDraft(d => ({...d,snowflakes_reward:e.target.value}))} className="h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
              <label className="space-y-1 text-sm"><span>Nagroda – laski cukrowe</span><input type="number" min="0" max="1000000" value={missionDraft.candy_reward} onChange={(e) => setMissionDraft(d => ({...d,candy_reward:e.target.value}))} className="h-10 w-full rounded-lg border border-input bg-background px-3" /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={missionDraft.active} onChange={(e) => setMissionDraft(d => ({...d,active:e.target.checked}))} />Misja aktywna</label>
            <div className="flex flex-wrap gap-2"><Button onClick={() => saveMission.mutate()} disabled={saveMission.isPending || !missionDraft.id.trim() || !missionDraft.title.trim() || !/^\d+$/.test(missionDraft.snowflakes_reward) || !/^\d+$/.test(missionDraft.candy_reward)}>{saveMission.isPending ? "Zapisywanie…" : "Zapisz misję"}</Button><Button variant="outline" onClick={() => {setEditingMissionId(null);setMissionDraft(emptyMissionDraft);}}>Anuluj</Button></div>
          </div> : null}
        </div>
      </div> : null}
      {quizSession && quizSession.questions[quizQuestionIndex] ? (() => {
        const question = quizSession.questions[quizQuestionIndex];
        const answer = quizAnswers[question.id];
        const feedback = quizFeedback[question.id];
        const isLastQuestion = quizQuestionIndex + 1 === quizSession.questions.length;
        return <div className="winter-fullscreen-modal fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto bg-background p-4">
          <div className="winter-quiz-modal-content w-full max-w-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Quiz krajów</h2>
              <span className="rounded-full border px-3 py-1 font-mono text-lg tabular-nums">{Math.floor(quizSecondsLeft/60)}:{String(quizSecondsLeft%60).padStart(2,"0")}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{width:`${((quizQuestionIndex+1)/quizSession.questions.length)*100}%`}} /></div>
            <p className="text-sm text-muted-foreground">Pytanie {quizQuestionIndex+1} z {quizSession.questions.length} · masz minutę na odpowiedź.</p>
            <div key={question.id} className="rounded-2xl border border-border/70 p-4">
              <p className="mb-3 font-semibold">{quizQuestionIndex+1}. {question.question}</p>
              <div className="grid gap-2">
                {question.options.map((option, index) => {
                  const isCorrectOption = feedback?.correctOption === index;
                  const isChosenWrong = !!feedback && answer === index && !feedback.isCorrect;
                  const optionClass = feedback
                    ? isCorrectOption
                      ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : isChosenWrong
                        ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-400"
                        : "border-border opacity-60"
                    : answer === index ? "border-primary bg-primary/10" : "border-border";
                  return <button key={index} type="button" disabled={!!feedback || checkQuizAnswer.isPending} onClick={() => setQuizAnswers((current) => ({...current,[question.id]:index}))} className={`rounded-xl border p-3 text-left text-sm transition-colors ${optionClass}`}>{option}</button>;
                })}
              </div>
              {feedback ? <p className={`mt-4 rounded-xl p-3 text-sm font-semibold ${feedback.isCorrect ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-red-500/10 text-red-700 dark:text-red-400"}`}>{feedback.isCorrect ? "Poprawna odpowiedź" : "Niepoprawna odpowiedź"}</p> : null}
            </div>
            {!feedback ? (
              <Button className="w-full" disabled={answer === undefined || checkQuizAnswer.isPending || quizSecondsLeft===0} onClick={() => { if (answer !== undefined) checkQuizAnswer.mutate({questionId:question.id,answer}); }}>{checkQuizAnswer.isPending ? "Sprawdzanie…" : "Sprawdź odpowiedź"}</Button>
            ) : (
              <Button className="w-full" disabled={submitQuiz.isPending || quizSecondsLeft===0} onClick={() => {
                if (isLastQuestion) submitQuiz.mutate();
                else {
                  const now = Date.now();
                  setQuizQuestionIndex((current) => current + 1);
                  setQuizQuestionDeadline(now + 60_000);
                  setQuizNow(now);
                }
              }}>{submitQuiz.isPending ? "Zapisywanie wyniku…" : isLastQuestion ? "Zakończ quiz" : "Następne pytanie"}</Button>
            )}
          </div>
        </div>;
      })() : null}
      {quizResult ? <div className="winter-fullscreen-modal fixed inset-0 z-[97] flex items-center justify-center overflow-y-auto bg-background p-5">
        <div className="winter-quiz-modal-content w-full max-w-md space-y-6 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/10 text-4xl">❄️</div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Podsumowanie quizu</p>
          <h2 className="text-3xl font-bold tabular-nums">{quizResult.score}/{quizResult.total}</h2>
          <p className="text-sm text-muted-foreground">Poprawne odpowiedzi</p>
          <p className="text-base font-semibold">Wróć jutro po kolejny quiz</p>
          <Button className="w-full" onClick={() => setQuizResult(null)}>Zamknij</Button>
        </div>
      </div> : null}
      {quizMessage ? <div className="fixed inset-x-4 bottom-4 z-[96] mx-auto max-w-md rounded-2xl border bg-background p-4 shadow-xl"><p className="text-sm">{quizMessage}</p><Button className="mt-3 w-full" onClick={()=>setQuizMessage("")}>Zamknij</Button></div> : null}
      {giftOddsOpen ? <div className="winter-fullscreen-modal fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/60 p-4" onClick={() => setGiftOddsOpen(false)}><div className="winter-odds-modal-content w-full max-w-md rounded-2xl border border-border bg-background p-5" onClick={(e) => e.stopPropagation()}><h3 className="mb-3 text-lg font-semibold">Szanse nagród</h3>{(lootPool.data??[]).filter((r:any)=>r.active).map((r:any)=>{const info = getLootRewardInfo(r);return <div key={r.id} className="flex items-center justify-between gap-3 border-b border-border/60 py-2 text-sm"><div className="flex min-w-0 items-center gap-2"><span className="min-w-0 break-words">{formatWinterTitle(r.name)}</span>{info ? <details className="relative shrink-0"><summary aria-label={`Informacje o ${r.name}`} title="Informacje" className="flex h-6 w-6 cursor-pointer list-none items-center justify-center rounded-full border border-border text-xs font-semibold text-muted-foreground hover:bg-accent [&::-webkit-details-marker]:hidden">i</summary><div className="absolute left-0 top-8 z-30 w-64 rounded-xl border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-lg">{info}</div></details> : null}</div><b className="shrink-0 tabular-nums">{r.weight}%</b></div>;})}<Button className="mt-4 w-full" variant="outline" onClick={() => setGiftOddsOpen(false)}>Zamknij</Button></div></div> : null}
      {!eventEnded && giftResult.length > 0 ? <div className="winter-fullscreen-modal fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-background p-5"><div className="winter-gift-modal-content w-full max-w-md text-center"><p className="mb-5 text-sm text-muted-foreground">OTWIERANIE WORKA · NAGRODA {giftStep < 0 ? 0 : giftStep+1} / 3</p>{giftStep < 0 ? <button type="button" className="mx-auto flex h-64 w-64 flex-col items-center justify-center rounded-3xl border bg-card text-8xl" onClick={() => setGiftStep(0)}>🎁<span className="mt-4 text-base font-semibold">Otwórz worek</span></button> : <button type="button" className="mx-auto block w-full rounded-3xl border bg-card p-8 text-center transition hover:border-primary hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => giftStep < 2 ? setGiftStep(giftStep+1) : (setGiftResult([]),setGiftStep(-1))}><div className="text-7xl">🎁</div><h2 className="mt-5 text-2xl font-bold">{formatWinterTitle(giftResult[giftStep]?.name ?? "")}</h2><p className="mt-2 text-sm text-muted-foreground">Szansa: {giftResult[giftStep]?.weight}%</p><p className="mt-5 text-xs font-medium text-primary">{giftStep < 2 ? "Kliknij nagrodę, aby odkryć następną" : "Kliknij, aby zakończyć"}</p></button>}</div></div> : null}
    </section>
  </AppShell>;
}
