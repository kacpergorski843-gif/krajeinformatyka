/**
 * Zakładka zarządzania użytkownikami panelu administratora.
 * Zawiera przypisywanie państw, zmianę flag i ról oraz usuwanie kont.
 */
import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Search, ShieldAlert, Trash2, Users } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { FlagImagePicker } from "@/components/FlagImagePicker";
import { ConfirmDialog, Field, HudState, LoadingRows } from "@/components/admin/AdminShared";
import { Panel } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { adminUsersQuery, countriesQuery, rpc } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/format";
import { deletePlayerAccount } from "@/lib/admin.functions";

type AdminUser = {
  id: string;
  email: string | null;
  display_name: string | null;
  country_id: string | null;
  country_name: string | null;
  role: "PLAYER" | "ADMIN" | "MAIN_ADMIN" | null;
};

export function UsersTab({ isMainAdmin }: { isMainAdmin: boolean }) {
  const userQuery = useQuery(adminUsersQuery);
  const countryQuery = useQuery(countriesQuery);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [newCountryFor, setNewCountryFor] = useState<AdminUser | null>(null);
  const [newCountryName, setNewCountryName] = useState("");
  const [newCountryFile, setNewCountryFile] = useState<File | null>(null);
  const [newCountryPreview, setNewCountryPreview] = useState<string | null>(null);
  const [editFlagCountry, setEditFlagCountry] = useState<{ id: string; name: string; flag: string } | null>(null);
  const [editFlagFile, setEditFlagFile] = useState<File | null>(null);
  const [editFlagPreview, setEditFlagPreview] = useState<string | null>(null);
  const users = useMemo(() => (Array.isArray(userQuery.data) ? userQuery.data : []).filter((user) => `${user.display_name ?? ""} ${user.country_name ?? ""}`.toLowerCase().includes(deferredSearch.trim().toLowerCase())), [userQuery.data, deferredSearch]);

  const assign = useMutation({
    mutationFn: ({ userId, countryId }: { userId: string; countryId: string }) =>
      rpc("admin_assign_country", { p_user_id: userId, p_country_id: countryId }),
    onSuccess: () => {
      toast.success("Państwo przypisane");
      void queryClient.invalidateQueries({ queryKey: ["admin_users"] });
      void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const createAndAssign = useMutation({
    mutationFn: () =>
      newCountryFor
        ? rpc<string>("admin_create_country_for_user", {
            p_user_id: newCountryFor.id,
            p_name: newCountryName.trim(),
            p_flag: "",
          })
        : Promise.reject(new Error("Nie wybrano gracza")),
    onSuccess: async (countryId) => {
      if (newCountryFile && countryId) {
        const extension = newCountryFile.name.split(".").pop()?.toLowerCase() || "png";
        const path = countryId + "/flag-" + Date.now() + "." + extension;
        const upload = await supabase.storage.from("country-flags").upload(path, newCountryFile, {
          upsert: true,
          contentType: newCountryFile.type,
        });
        if (upload.error) throw upload.error;
        const { data } = supabase.storage.from("country-flags").getPublicUrl(path);
        const { error } = await supabase.rpc("admin_set_country_flag", {
          p_country_id: countryId,
          p_flag: data.publicUrl,
        });
        if (error) throw error;
      }
      toast.success("Nowe państwo utworzone i przypisane graczowi");
      setNewCountryFor(null);
      setNewCountryName("");
      setNewCountryFile(null);
      setNewCountryPreview(null);
      void queryClient.invalidateQueries({ queryKey: ["admin_users"] });
      void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
      void queryClient.invalidateQueries({ queryKey: ["public_countries"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const editFlag = useMutation({
    mutationFn: async () => {
      if (!editFlagCountry || !editFlagFile) throw new Error("Wybierz plik z flagą");
      const extension = editFlagFile.name.split(".").pop()?.toLowerCase() || "png";
      const path = editFlagCountry.id + "/flag-" + Date.now() + "." + extension;
      const upload = await supabase.storage.from("country-flags").upload(path, editFlagFile, {
        upsert: true,
        contentType: editFlagFile.type,
      });
      if (upload.error) throw upload.error;
      const { data } = supabase.storage.from("country-flags").getPublicUrl(path);
      const { error } = await supabase.rpc("admin_set_country_flag", {
        p_country_id: editFlagCountry.id,
        p_flag: data.publicUrl,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Flaga państwa została zmieniona");
      setEditFlagCountry(null);
      setEditFlagFile(null);
      setEditFlagPreview(null);
      void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
      void queryClient.invalidateQueries({ queryKey: ["public_countries"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const setRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      rpc("set_user_role", { p_user_id: userId, p_role: role }),
    onSuccess: () => {
      toast.success("Uprawnienia zmienione");
      void queryClient.invalidateQueries({ queryKey: ["admin_users"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const [toDelete, setToDelete] = useState<AdminUser | null>(null);
  const deleteUser = useServerFn(deletePlayerAccount);
  const removeUser = useMutation({
    mutationFn: (userId: string) => deleteUser({ data: { userId } }),
    onSuccess: () => {
      toast.success("Konto gracza usunięte");
      setToDelete(null);
      void queryClient.invalidateQueries({ queryKey: ["admin_users"] });
      void queryClient.invalidateQueries({ queryKey: ["country_stats"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (userQuery.isError) {
    return <HudState icon={<ShieldAlert />} title="Nie udało się otworzyć użytkowników" description={userQuery.error instanceof Error ? userQuery.error.message : "Nie udało się pobrać listy użytkowników. Sprawdź połączenie z bazą i spróbuj ponownie."}>
      <Button variant="outline" onClick={() => void userQuery.refetch()}>Spróbuj ponownie</Button>
    </HudState>;
  }

  return (
    <div className="space-y-4">
      <Panel className="p-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Szukaj użytkownika lub państwa…" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
      </Panel>

      {userQuery.isLoading ? <LoadingRows /> : users.length === 0 ? (
        <HudState icon={<Users />} title="Brak użytkowników" description="Nie znaleziono użytkowników dla podanego wyszukiwania." />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {users.map((user) => (
            <Panel key={user.id} className="min-w-0 p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{user.display_name ?? "Użytkownik"}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.country_name ?? "Bez przypisanego państwa"}</p>
                </div>
                <Badge variant="outline" className="shrink-0 border-primary/40 text-primary">{ROLE_LABELS[user.role ?? "PLAYER"]}</Badge>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Przypisane państwo">
                  <Select value={user.country_id ?? "unassigned"} onValueChange={(value) => value !== "unassigned" && assign.mutate({ userId: user.id, countryId: value })}>
                    <SelectTrigger className="min-w-0"><SelectValue placeholder="Brak" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned" disabled>Brak przypisania</SelectItem>
                      {(countryQuery.data ?? []).map((country) => (
                        <SelectItem key={country.country_id} value={country.country_id}><CountryFlag flag={country.flag} alt="" className="mr-1 inline-block h-4 w-6 rounded-sm align-middle text-base" />{country.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <div className="grid gap-2 sm:grid-cols-2">
                  <Button type="button" variant="outline" className="w-full" onClick={() => {
                    setNewCountryFor(user);
                    setNewCountryName("");
                    setNewCountryFile(null);
                    setNewCountryPreview(null);
                  }}>
Dodaj nowe państwo
                  </Button>
                  {user.country_id ? (
                    <Button type="button" variant="outline" className="w-full" onClick={() => {
                      const country = (countryQuery.data ?? []).find((item) => item.country_id === user.country_id);
                      if (!country) return;
                      setEditFlagCountry({ id: country.country_id, name: country.name, flag: country.flag });
                      setEditFlagFile(null);
                      setEditFlagPreview(null);
                    }}>
                      Zmień flagę
                    </Button>
                  ) : null}
                </div>

                {isMainAdmin ? (
                  <Field label="Uprawnienia">
                    <Select value={user.role ?? "PLAYER"} onValueChange={(role) => setRole.mutate({ userId: user.id, role })}>
                      <SelectTrigger className="min-w-0"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PLAYER">Gracz</SelectItem>
                        <SelectItem value="ADMIN">Administrator</SelectItem>
                        <SelectItem value="MAIN_ADMIN">Główny administrator</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                ) : null}
              </div>

              <div className="mt-3 flex justify-end">
                <Button size="sm" variant="destructive" onClick={() => setToDelete(user)}><Trash2 />Usuń konto</Button>
              </div>
            </Panel>
          ))}
        </div>
      )}

      {!isMainAdmin ? <p className="text-xs text-muted-foreground">Zmiana uprawnień jest dostępna wyłącznie dla głównego administratora.</p> : null}

      <Dialog open={!!newCountryFor} onOpenChange={(open) => !open && setNewCountryFor(null)}>
        <DialogContent className="admin-dialog w-[calc(100%-1rem)] max-w-lg sm:w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle>Dodaj nowe państwo dla gracza</DialogTitle>
            <DialogDescription>
              Nowe państwo zostanie od razu przypisane do {newCountryFor?.display_name ?? "wybranego gracza"}.
            </DialogDescription>
          </DialogHeader>
          <Field label="Nazwa państwa">
            <Input value={newCountryName} onChange={(event) => setNewCountryName(event.target.value)} placeholder="Nazwa" />
          </Field>
          <Field label="Własna flaga (opcjonalnie)">
            <div className="space-y-2">
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  if (!file) return;
                  if (file.size > 2 * 1024 * 1024) {
                    toast.error("Flaga może mieć maksymalnie 2 MB");
                    event.target.value = "";
                    return;
                  }
                  setNewCountryFile(file);
                  setNewCountryPreview(URL.createObjectURL(file));
                }}
              />
              {newCountryPreview ? (
                <div className="flex items-center gap-3 border border-border p-2">
                  <img src={newCountryPreview} alt="Podgląd flagi" className="h-12 w-20 rounded-sm object-cover" />
                  <span className="truncate text-xs text-muted-foreground">{newCountryFile?.name}</span>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">PNG, JPG lub WebP · maks. 2 MB</p>
              )}
            </div>
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={() => setNewCountryFor(null)}>Anuluj</Button>
            <Button
              disabled={!newCountryName.trim() || createAndAssign.isPending}
              onClick={() => createAndAssign.mutate()}
            >
              {createAndAssign.isPending ? "Tworzenie…" : "Utwórz i przypisz"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editFlagCountry} onOpenChange={(open) => !open && setEditFlagCountry(null)}>
        <DialogContent className="admin-dialog w-[calc(100%-1rem)] max-w-lg sm:w-[calc(100%-2rem)]">
          <DialogHeader>
            <DialogTitle>Zmień flagę państwa</DialogTitle>
            <DialogDescription>{editFlagCountry?.name ?? "Wybrane państwo"}</DialogDescription>
          </DialogHeader>
          {editFlagCountry?.flag ? (
            <div className="flex items-center gap-3 border border-border p-2">
              <CountryFlag flag={editFlagCountry.flag} alt="Aktualna flaga" className="h-12 w-20 rounded-sm object-cover text-2xl" />
              <span className="text-xs text-muted-foreground">Aktualna flaga</span>
            </div>
          ) : null}
          <Field label="Nowa flaga">
            <FlagImagePicker onChange={(file, preview) => { setEditFlagFile(file); setEditFlagPreview(preview); }} />
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={() => setEditFlagCountry(null)}>Anuluj</Button>
            <Button disabled={!editFlagFile || editFlag.isPending} onClick={() => editFlag.mutate()}>
              {editFlag.isPending ? "Zapisywanie…" : "Zapisz flagę"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Usunąć konto ${toDelete?.display_name ?? "gracza"}?`}
        description="Operacja jest NIEODWRACALNA. Konto, profil i uprawnienia zostaną trwale usunięte, a państwo zwolnione. Operacja zostanie zapisana w audycie."
        confirmLabel="Usuń trwale"
        destructive
        pending={removeUser.isPending}
        onConfirm={() => toDelete && removeUser.mutate(toDelete.id)}
      />
    </div>
  );
}
