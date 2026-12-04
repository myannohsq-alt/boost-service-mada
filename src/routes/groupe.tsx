import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Download, ImagePlus, Loader2, MessagesSquare, Mic, Send, Square, Trash2, X } from "lucide-react";
import { Layout } from "@/components/Layout";
import { AuthGate } from "@/components/AuthGate";
import { DisplayName } from "@/components/AdminBadge";
import { useAuth } from "@/lib/useAuth";
import { formatAr } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { useChatFee, useChatLocked } from "@/components/ChatFeeToggle";
import { moderateChat } from "@/lib/chat-moderation.functions";

function BanAdmin() {
  const [list, setList] = useState<{ user_id: string; author_name: string; reason: string; message: string; banned_until: string }[]>([]);
  const [open, setOpen] = useState(false);
  const load = async () => {
    const { data } = await db.from("chat_bans").select("*").gt("banned_until", new Date().toISOString()).order("created_at", { ascending: false });
    setList(data ?? []);
  };
  useEffect(() => { void load(); }, []);
  const unban = async (id: string) => {
    const { error } = await db.from("chat_bans").delete().eq("user_id", id);
    if (error) toast.error(error.message); else { toast.success("Voavaha ✅"); void load(); }
  };
  if (!list.length) return null;
  return (
    <div className="absolute right-3 top-16 z-50">
      <button onClick={() => setOpen(!open)} className="rounded-full bg-destructive px-3 py-1 text-[11px] font-bold text-destructive-foreground shadow">🚫 {list.length} voasakana</button>
      {open ? (
        <div className="mt-2 max-h-80 w-72 overflow-auto rounded-xl border border-border bg-card p-2 shadow-xl">
          {list.map((b) => (
            <div key={b.user_id} className="mb-2 rounded-lg border border-border p-2 text-xs">
              <p className="font-semibold">{b.author_name || "Membre"}</p>
              <p className="text-muted-foreground">{b.reason} · hatramin'ny {new Date(b.banned_until).toLocaleDateString("fr-FR")}</p>
              <p className="mt-1 line-clamp-2 italic opacity-70">« {b.message} »</p>
              <button onClick={() => void unban(b.user_id)} className="bsm-btn bsm-btn-primary mt-1 !px-2 !py-1 !text-[11px]">🔓 Débloquer</button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = supabase as any;
const LS_KEY = "messages_groupe";
const MAX_IMG = 5 * 1024 * 1024;
const IMG_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export const Route = createFileRoute("/groupe")({
  head: () => ({
    meta: [
      { title: "Groupe BOOST SERVICE MADA — Discussion publique" },
      { name: "description", content: "Discussion publique en temps réel des clients BOOST SERVICE MADA : messages et images." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "Groupe BOOST SERVICE MADA — Discussion publique" },
      { property: "og:description", content: "Discutez et partagez des images avec la communauté BoostMada." },
    ],
  }),
  component: GroupPage,
});

type ChatMsg = { id: string; user_id: string; author_name: string; content: string; created_at: string; type?: string; src?: string; media_path?: string | null; duration?: number | null; reply_to?: string | null };

const loadLocal = (): ChatMsg[] => { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; } };
const saveLocal = (list: ChatMsg[]) => { try { localStorage.setItem(LS_KEY, JSON.stringify(list.slice(-50))); } catch { toast.error("Mémoire du téléphone pleine"); } };
const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });

function GroupPage() {
  const { user, profile, refresh, isAdmin } = useAuth();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [local, setLocal] = useState<ChatMsg[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState<{ url: string; path: string } | null>(null);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [recStart, setRecStart] = useState(0);
  const [replyTo, setReplyTo] = useState<ChatMsg | null>(null);
  const [avatars, setAvatars] = useState<Record<string, { name: string; avatar_url: string }>>({});
  const messagesRef = useRef<HTMLDivElement>(null);
  const sending = useRef(false);

  useEffect(() => { setLocal(user ? loadLocal().filter((m) => m.user_id === user.id && m.type === "vocal") : []); }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    void supabase.from("chat_messages").select("*").in("type", ["text", "image"]).order("created_at", { ascending: false }).limit(200)
      .then(({ data }) => { if (alive) setMsgs(((data ?? []) as ChatMsg[]).reverse()); });
    const ch = supabase.channel("chat_messages_live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (p) => {
        const m = p.new as ChatMsg;
        if (m.type === "vocal") return;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setMsgs((cur) => cur.filter((x) => x.id !== id));
      })
      .subscribe();
    return () => { alive = false; void supabase.removeChannel(ch); };
  }, [user]);

  useEffect(() => {
    const ids = [...new Set(msgs.map((m) => m.user_id))].filter((id) => !avatars[id]);
    if (!ids.length) return;
    void db.rpc("chat_member_profiles", { _ids: ids }).then(({ data }: any) => {
      const n: Record<string, { name: string; avatar_url: string }> = {};
      ids.forEach((id) => { n[id] = { name: "", avatar_url: "" }; });
      (data ?? []).forEach((p: any) => { n[p.id] = { name: p.name, avatar_url: p.avatar_url }; });
      setAvatars((a) => ({ ...a, ...n }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs]);

  // Signed URLs for stored images (bucket is private)
  useEffect(() => {
    const missing = msgs.filter((m) => m.type === "image" && m.media_path && !urls[m.media_path]).map((m) => m.media_path as string);
    if (!missing.length) return;
    void supabase.storage.from("uploads").createSignedUrls(missing, 60 * 60 * 6).then(({ data }) => {
      const next: Record<string, string> = {};
      (data ?? []).forEach((d) => { if (d.path && d.signedUrl) next[d.path] = d.signedUrl; });
      setUrls((u) => ({ ...u, ...next }));
    });
  }, [msgs, urls]);

  // Reactions
  const [reacts, setReacts] = useState<Record<string, Reaction[]>>({});
  const [picker, setPicker] = useState<string | null>(null);
  const loadReacts = async () => {
    const { data } = await db.from("chat_message_reactions").select("id,message_id,user_id,emoji");
    const g: Record<string, Reaction[]> = {};
    ((data ?? []) as Reaction[]).forEach((r) => { (g[r.message_id] ||= []).push(r); });
    setReacts(g);
  };
  useEffect(() => {
    if (!user) return;
    void loadReacts();
    const ch = supabase.channel("chat_reactions_live")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_message_reactions" }, () => { void loadReacts(); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  const react = async (messageId: string, emoji: string) => {
    if (!user) return;
    setPicker(null);
    const mine = (reacts[messageId] ?? []).find((r) => r.user_id === user.id);
    const res = mine && mine.emoji === emoji
      ? await db.from("chat_message_reactions").delete().eq("id", mine.id)
      : mine
        ? await db.from("chat_message_reactions").update({ emoji }).eq("id", mine.id)
        : await db.from("chat_message_reactions").insert({ message_id: messageId, user_id: user.id, emoji });
    if (res.error) toast.error(res.error.message);
    void loadReacts();
  };

  const all = [...msgs, ...local].sort((a, b) => a.created_at.localeCompare(b.created_at));
  useEffect(() => { if (messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight; }, [all.length]);

  const pickImage = (f: File) => {
    if (!IMG_TYPES[f.type]) { toast.error("Formats acceptés : JPG, PNG, WEBP"); return; }
    if (f.size > MAX_IMG) { toast.error("Image trop lourde (max 5 Mo)"); return; }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };
  const clearImage = () => { if (preview) URL.revokeObjectURL(preview); setPreview(null); setFile(null); };

  const [ban, setBan] = useState<{ until: string; reason: string } | null>(null);
  const loadBan = async () => {
    if (!user) return;
    if (isAdmin) { setBan(null); return; }
    const { data } = await db.from("chat_bans").select("banned_until,reason").eq("user_id", user.id).gt("banned_until", new Date().toISOString()).maybeSingle();
    setBan(data ? { until: data.banned_until, reason: data.reason } : null);
  };
  useEffect(() => { void loadBan(); }, [user?.id, isAdmin]);
  const feeOn = useChatFee().data ?? true;
  const chatLocked = (useChatLocked().data ?? false) && !isAdmin;
  const send = async () => {
    if (!user || sending.current) return;
    const value = text.trim();
    if (!file && !value) return;
    if (value && feeOn && !isAdmin && (profile?.balance ?? 0) < 1) { toast.error("Solde insuffisant, rechargez"); return; }
    sending.current = true; setBusy(true);
    try {
      if (file) {
        const path = `${user.id}/chat-${Date.now()}.${IMG_TYPES[file.type]}`;
        const up = await supabase.storage.from("uploads").upload(path, file, { contentType: file.type });
        if (up.error) throw new Error("Échec de l'envoi de l'image");
        const { error } = await db.rpc("send_chat_message", { _content: value, _type: "image", _media_path: path, _reply_to: replyTo?.id ?? null });
        if (error) throw error;
        clearImage();
        setText(""); setReplyTo(null);
        void refresh();
      } else if (value) {
        const mod = await moderateChat({ data: { text: value } });
        if (!mod.ok && !isAdmin) { setBan({ until: mod.until, reason: mod.reason }); setText(""); throw new Error("🚫 Voasakana 30 andro ianao noho ny teny ratsy."); }
        const { error } = await db.rpc("send_chat_message", { _content: value, _reply_to: replyTo?.id ?? null });
        if (error) throw error;
        setText(""); setReplyTo(null);
        void refresh();
      }
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (msg.includes("LOCKED:")) { toast.error("🔒 Mihidy ny Groupe amin'izao fotoana izao."); return; }
      if (msg.includes("BANNED:")) { void loadBan(); toast.error("🚫 Voasakana tsy afaka miresaka ao amin'ny Groupe ianao."); return; }
      toast.error(msg.includes("Solde") ? "Solde insuffisant, rechargez" : msg);
    } finally { sending.current = false; setBusy(false); }
  };

  const download = async (path: string) => {
    const { data, error } = await supabase.storage.from("uploads").download(path);
    if (error || !data) { toast.error("Téléchargement impossible"); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(data);
    a.download = path.split("/").pop() || "image.jpg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const toggleRec = async () => {
    if (rec) { rec.stop(); setRec(null); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const start = Date.now();
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
        if (!blob.size) { toast.error("Vocal vide, réessayez"); return; }
        const src = await toDataUrl(blob).catch(() => URL.createObjectURL(blob));
        const msg: ChatMsg = { id: `local-${Date.now()}`, user_id: user?.id ?? "", author_name: profile?.name || "Moi", content: "", created_at: new Date().toISOString(), type: "vocal", src, duration: Math.max(1, Math.round((Date.now() - start) / 1000)) };
        setLocal((cur) => { const next = [...cur, msg]; saveLocal(next); return next; });
      };
      r.start(); setRecStart(start); setRec(r);
    } catch { toast.error("Micro non autorisé"); }
  };

  const remove = async (m: ChatMsg) => {
    if (m.id.startsWith("local-")) { setLocal((c) => { const n = c.filter((x) => x.id !== m.id); saveLocal(n); return n; }); return; }
    if (!confirm("Supprimer ce message ?")) return;
    const { error } = await supabase.from("chat_messages").delete().eq("id", m.id);
    if (error) toast.error(error.message);
  };

  return (
    <AuthGate>
      <Layout hideAnnouncement>
        <section className="fixed inset-0 z-40 mx-auto flex h-[100dvh] w-full max-w-3xl flex-col bg-background">
          <div className="flex items-center gap-3 border-b border-border bg-card/95 px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] shadow-md backdrop-blur">
            <Link to="/services" aria-label="Retour" className="rounded-full p-1.5 hover:bg-secondary"><ArrowLeft className="h-5 w-5" /></Link>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><MessagesSquare className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-bold">Groupe BOOST SERVICE MADA</h1>
              <p className="text-[11px] text-muted-foreground">Discussion publique · {feeOn ? "1 Ar / message texte" : "Messages gratuits"}</p>
            </div>
            <span className="shrink-0 rounded-full border border-border bg-background px-2.5 py-1 text-[11px]">
              <strong className="text-primary">{formatAr(profile?.balance ?? 0)}</strong>
            </span>
          </div>

          <div ref={messagesRef} className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-background px-3 py-3">
            {all.map((m) => {
              const mine = m.user_id === user?.id;
              const imgUrl = m.media_path ? urls[m.media_path] : undefined;
              const av = avatars[m.user_id];
              const name = av?.name || m.author_name;
              const parent = m.reply_to ? msgs.find((x) => x.id === m.reply_to) : undefined;
              return (
                <div key={m.id} className={`flex items-start gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                  <img src={av?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`} alt="" className="h-9 w-9 shrink-0 rounded-full border border-border object-cover" />
                  <div className={`flex max-w-[80%] flex-col ${mine ? "items-end" : "items-start"}`}>
                    <p className="mb-0.5 flex items-center gap-1.5 px-1 text-[11px]">
                      <span className="font-semibold text-foreground"><DisplayName name={name} /></span>
                      <span className="text-muted-foreground">{new Date(m.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                    </p>
                    <div className={`overflow-hidden rounded-2xl shadow-sm ${mine ? "rounded-tr-sm bg-primary text-primary-foreground" : "rounded-tl-sm border border-border bg-card text-card-foreground"}`}>
                      {parent ? (
                        <div className="m-1.5 rounded-lg border-l-4 border-primary bg-background/40 px-2 py-1 text-[11px]">
                          <p className="font-semibold">{avatars[parent.user_id]?.name || parent.author_name}</p>
                          <p className="line-clamp-2 opacity-80">{parent.content || "📷 Photo"}</p>
                        </div>
                      ) : null}
                      {m.type === "image" ? (
                        imgUrl ? (
                          <button type="button" onClick={() => setViewer({ url: imgUrl, path: m.media_path! })} className="block w-full">
                            <img src={imgUrl} alt="Image partagée" loading="lazy" className="max-h-80 w-full min-w-[200px] max-w-[280px] object-cover" />
                          </button>
                        ) : <div className="flex h-40 w-56 items-center justify-center bg-secondary"><Loader2 className="h-5 w-5 animate-spin" /></div>
                      ) : null}
                      {m.content ? <p className="whitespace-pre-wrap break-words px-3 py-2 text-sm"><Linkified text={m.content} /></p> : null}
                      {m.type === "vocal" && m.src ? <audio controls src={m.src} className="m-2 w-48" /> : null}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
                      {!m.id.startsWith("local-") ? (
                        <>
                          <Reactions list={reacts[m.id] ?? []} me={user?.id} open={picker === m.id}
                            onOpen={() => setPicker(picker === m.id ? null : m.id)} onPick={(e) => void react(m.id, e)} />
                          <button type="button" onClick={() => setReplyTo(m)} className="font-semibold hover:text-primary">↰ Répondre</button>
                        </>
                      ) : null}
                      {(isAdmin || (mine && m.id.startsWith("local-"))) ? <button onClick={() => void remove(m)} aria-label="Supprimer"><Trash2 className="h-3 w-3" /></button> : null}
                    </div>
                  </div>
                </div>
              );
            })}
            {!all.length ? (
              <div className="flex flex-col items-center pt-16 text-center text-muted-foreground">
                <MessagesSquare className="h-10 w-10 text-primary/60" />
                <p className="mt-2 text-sm font-semibold">Tsy mbola misy message</p>
                <p className="text-xs">Manorata voalohany ! 👋</p>
              </div>
            ) : null}
          </div>

          {replyTo ? (
            <div className="flex items-center gap-2 border-t border-border bg-card px-3 py-2 text-xs">
              <div className="flex-1 border-l-4 border-primary pl-2">
                <p className="font-semibold text-primary">↰ Répondre à {avatars[replyTo.user_id]?.name || replyTo.author_name}</p>
                <p className="line-clamp-1 text-muted-foreground">{replyTo.content || "📷 Photo"}</p>
              </div>
              <button type="button" aria-label="Annuler" onClick={() => setReplyTo(null)} className="rounded-full p-1 hover:bg-secondary"><X className="h-4 w-4" /></button>
            </div>
          ) : null}
          {preview ? (
            <div className="flex items-start gap-2 border-t border-border bg-card px-3 py-2">
              <img src={preview} alt="Aperçu" className="max-h-40 max-w-[180px] rounded-lg object-contain" />
              <button type="button" aria-label="Retirer l'image" onClick={clearImage} className="rounded-full p-1 hover:bg-secondary"><X className="h-4 w-4" /></button>
            </div>
          ) : null}

          {ban ? (
            <div className="border-t border-destructive/40 bg-destructive/10 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
              <p className="text-sm font-bold text-destructive">🚫 Voasakana tsy afaka miresaka ianao</p>
              <p className="mt-1 text-xs text-muted-foreground">Antony : {ban.reason}</p>
              <p className="mt-1 text-xs">Hiverina afaka miresaka ianao amin'ny <strong>{new Date(ban.until).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}</strong>, na rehefa avahan'ny Admin.</p>
              <p className="mt-2 text-[11px] text-muted-foreground">Afaka mamaky ny hafatra ianao fa tsy afaka manoratra.</p>
            </div>
          ) : chatLocked ? (
            <div className="border-t border-border bg-card px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
              <p className="text-sm font-bold">🔒 Mihidy ny Groupe</p>
              <p className="mt-1 text-xs text-muted-foreground">Admin ihany no afaka mandefa hafatra amin'izao fotoana izao. Afaka mamaky ianao.</p>
            </div>
          ) : (
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-end gap-2 border-t border-border bg-card px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <label aria-label="Joindre une image" className="cursor-pointer rounded-full p-2 text-primary hover:bg-secondary">
              <ImagePlus className="h-5 w-5" />
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickImage(f); }} />
            </label>
            <button type="button" onClick={() => void toggleRec()} aria-label={rec ? "Arrêter" : "Vocal"} className={`rounded-full p-2 ${rec ? "bg-destructive text-destructive-foreground" : "hover:bg-secondary"}`}>
              {rec ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            {rec ? <RecTimer start={recStart} /> : (
              <textarea value={text} maxLength={4000} rows={1}
                onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; }}
                placeholder={file ? "Légende (optionnel)…" : "Message…"} className="bsm-input !py-2 !text-sm resize-none leading-snug" style={{ maxHeight: 160 }} />
            )}
            <button type="submit" aria-label="Envoyer" disabled={busy || !!rec || (!file && !text.trim())} className="bsm-btn bsm-btn-primary !px-3 !py-2">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
          )}
          {!ban && !chatLocked && feeOn ? <p className="bg-card pb-1 text-center text-[10.5px] text-muted-foreground">💬 -1 Ar / message{isAdmin ? " (Admin : gratuit)" : ""}</p> : null}
          {isAdmin ? <BanAdmin /> : null}
        </section>

        {viewer ? (
          <div className="fixed inset-0 z-[90] flex flex-col bg-background/95" onClick={() => setViewer(null)}>
            <div className="flex justify-between p-3" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => void download(viewer.path)} className="bsm-btn bsm-btn-primary !px-3 !py-2 !text-xs"><Download className="h-4 w-4" /> Télécharger l'image</button>
              <button onClick={() => setViewer(null)} aria-label="Fermer" className="rounded-full border border-border p-2"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto p-2">
              <img src={viewer.url} alt="Image en grand" className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
            </div>
          </div>
        ) : null}
      </Layout>
    </AuthGate>
  );
}

type Reaction = { id: string; message_id: string; user_id: string; emoji: string };
const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

function Reactions({ list, me, open, onOpen, onPick }: { list: Reaction[]; me?: string | undefined; open: boolean; onOpen: () => void; onPick: (e: string) => void }) {
  const counts = EMOJIS.map((e) => ({ e, n: list.filter((r) => r.emoji === e).length, mine: list.some((r) => r.emoji === e && r.user_id === me) })).filter((x) => x.n);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {counts.map((c) => (
        <button key={c.e} type="button" onClick={() => onPick(c.e)}
          className={`rounded-full border px-1.5 py-0.5 text-[11px] ${c.mine ? "border-primary bg-primary/20" : "border-border bg-background/40"}`}>
          <span>{c.e}</span> {c.n}
        </button>
      ))}
      {open ? (
        <div className="flex gap-1 rounded-full border border-border bg-card px-2 py-1 shadow-lg">
          {EMOJIS.map((e) => <button key={e} type="button" onClick={() => onPick(e)} className="emo-tap text-lg transition-transform hover:scale-125"><span>{e}</span></button>)}
        </div>
      ) : (
        <button type="button" onClick={onOpen} aria-label="Réagir" className="rounded-full px-1.5 py-0.5 text-[11px] opacity-60 hover:opacity-100">☺︎+</button>
      )}
    </div>
  );
}

const URL_RE = /((?:https?:\/\/|www\.)[^\s<]+|(?:m\.|web\.)?(?:facebook\.com|fb\.watch|fb\.com|youtu\.be|youtube\.com|tiktok\.com|instagram\.com)\/[^\s<]*)/gi;
function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        const clean = p.replace(/[.,!?;:)]+$/, "");
        const tail = p.slice(clean.length);
        const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
        return (
          <span key={i}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 break-all">🔗 {clean}</a>{tail}
          </span>
        );
      })}
    </>
  );
}

function RecTimer({ start }: { start: number }) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const s = Math.floor((Date.now() - start) / 1000);
  return <span className="flex-1 text-sm text-destructive">● {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}
