import { useState, useEffect, useRef, Fragment } from "react";
import { createClient } from "@supabase/supabase-js";
import AboutUs from './AboutUs';
import WhyKaziApa from './WhyKaziApa';
import './AboutPages.css';

// ─── SUPABASE ────────────────────────────────────────────────────────────────
const SUPABASE_URL = "https://dalaawxoiecrmfwxwrdn.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRhbGFhd3hvaWVjcm1md3h3cmRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE1MTg1NjksImV4cCI6MjA5NzA5NDU2OX0.vl3NdmbF4suNoSeDXLwksYIhx8V-TddrKT0ZShHZwws";
// Login token (issued by /api/verify-otp after a correct OTP). When present and not expired it is sent with
// database requests (REST only) so the database knows which phone number is asking. Without it, requests use the public key as before.
function getLoginToken() {
  try {
    const t = JSON.parse(localStorage.getItem("kaziapa_token") || "null");
    if (t && t.token && t.exp && t.exp > Math.floor(Date.now()/1000) + 60) return t.token;
  } catch(e) {}
  return null;
}
// AI helper (listing writer + smart search). Talks to /api/ai-assist with the login token; never throws.
async function callAI(mode, payload) {
  const tok = getLoginToken();
  if (!tok) return { ok:false, error:"Please log in again to use the AI helper." };
  try {
    const res = await fetch("/api/ai-assist", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:tok, mode, ...payload }) });
    const j = await res.json().catch(()=>null);
    if (res.ok && j && j.ok) return j;
    return { ok:false, code:j && j.code, error:(j && j.error) || "The AI helper is busy. Try again." };
  } catch(e) { return { ok:false, error:"No connection. Try again." }; }
}
// Keeps only safe characters so a keyword can be used inside a database filter
function cleanKeyword(k) { return String(k||"").toLowerCase().replace(/[^a-z0-9' -]/g," ").replace(/\s+/g," ").trim().slice(0,24); }
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: {
    fetch: (url, opts = {}) => {
      try {
        const tok = getLoginToken();
        if (tok && (String(url).includes("/rest/v1/") || (String(url).includes("/storage/v1/") && String(url).includes("rent-docs")))) {
          const h = new Headers(opts.headers || {});
          h.set("Authorization", "Bearer " + tok);
          return fetch(url, { ...opts, headers: h });
        }
      } catch(e) {}
      return fetch(url, opts);
    }
  }
});

// Someone logged in on an older version has no login token yet: they confirm their number once more (new SMS code), then it is stored.
const RELOGIN = (() => {
  try {
    const u = JSON.parse(localStorage.getItem("kaziapa_user") || "null");
    return !!(u && u.phone && u.name && !getLoginToken());
  } catch(e) { return false; }
})();

// ─── DESIGN TOKENS ───────────────────────────────────────────────────────────
const T = {
  primary:"#0066CC",primaryMid:"#0055AA",primaryLight:"#3385D6",primarySoft:"#E8F2FF",
  accent:"#F5A623",accentSoft:"#FFF8E7",accentDark:"#C4841A",
  coral:"#E84040",coralSoft:"#FFF0F0",
  success:"#1E9B5A",successSoft:"#E8F5EE",
  surface:"#F5F8FF",card:"#FFFFFF",
  text:"#0A1628",textMid:"#3A4A5C",textMuted:"#7A8A9C",
  border:"#DCE8F5",overlay:"rgba(0,51,102,0.6)",
};

const ROLE_LABELS = { property_manager:"Property Manager", caretaker:"Caretaker", accountant:"Accountant" };
const ROLE_DESCRIPTIONS = {
  property_manager: "Full access — properties, tenants, payments, maintenance, settings. Can't manage the team.",
  caretaker: "Views tenants and units, handles maintenance requests. No payment or financial access.",
  accountant: "Views and confirms payments, records manual entries. No property or maintenance access.",
};

const CATEGORIES = [
  { id:"mitumba",en:"Mitumba", sw:"Mitumba", subSw:"Nguo za Mitumba", sub:"Secondhand Clothes",icon:"👕",color:"#0066CC" },
  { id:"shamba", en:"Shamba",  sw:"Shamba",  subSw:"Shamba na Ardhi", sub:"Farm & Land",        icon:"🌽",color:"#1E9B5A" },
  { id:"vitu",   en:"Goods",   sw:"Vitu",    subSw:"Vitu vya Kawaida", sub:"General Items",      icon:"📦",color:"#C2680A" },
  { id:"kazi",   en:"Jobs",    sw:"Kazi",    subSw:"Kazi na Vibarua", sub:"Jobs & Gigs",        icon:"💼",color:"#6C3483" },
  { id:"nyumba", en:"Housing", sw:"Nyumba",  subSw:"Nyumba na Mawakala", sub:"Rentals & Agents",   icon:"🏠",color:"#0E8F8A" },
  { id:"fundi",  en:"Services",sw:"Fundi",   subSw:"Mafundi na Wataalamu", sub:"Fundis & Pros",      icon:"🔧",color:"#1A5276" },
  { id:"usafiri",en:"Transport",sw:"Usafiri",subSw:"Boda, Teksi na Zaidi", sub:"Boda, Taxi & More",  icon:"🏍️",color:"#B5385A" },
];
const SW = {
 "Home": "Nyumbani",
 "Browse": "Vinjari",
 "Requests": "Maombi",
 "Post": "Weka",
 "Profile": "Wasifu",
 "Search item or town...": "Tafuta bidhaa au mji...",
 "Upgrade": "Boresha",
 "CONCIERGE SERVICE": "HUDUMA MAALUM",
 "Can't find what you need?": "Huwezi kupata unachohitaji?",
 "Tell us — we'll find it within 3–6 hours. →": "Tuambie — tutakipata ndani ya saa 3–6. →",
 "Need something sourced or done?": "Unahitaji kitu kitafutwe au kifanywe?",
 "Shopping, fashion sourcing, event photography & more. →": "Ununuzi, mitindo, picha za matukio na zaidi. →",
 "MY MARKET": "SOKO LANGU",
 "Find your local market": "Tafuta soko lako la karibu",
 "Gikomba, Kibuye, and 60+ markets across Kenya": "Gikomba, Kibuye, na masoko zaidi ya 60 kote Kenya",
 "MY HOOD": "MTAA WANGU",
 "Find your estate or area": "Tafuta mtaa au eneo lako",
 "Notices, jobs & requests just for your hood": "Matangazo, kazi na maombi ya mtaa wako",
 "Explore KaziApa": "Gundua KaziApa",
 "Find what you need, closer to home.": "Pata unachohitaji, karibu na nyumbani.",
 "7 categories": "Makundi 7",
 "Latest Listings": "Bidhaa Mpya",
 "See All →": "Ona Zote →",
 "No listings yet.": "Hakuna bidhaa bado.",
 "No opportunities posted here yet. Be the first to help your community.": "Hakuna fursa zilizowekwa hapa bado. Kuwa wa kwanza kusaidia jamii yako.",
 "All Listings": "Bidhaa Zote",
 "Listings": "Bidhaa",
 "Special Request": "Ombi Maalum",
 "Town...": "Mji...",
 "📍 Locating...": "📍 Inatafuta...",
 "✕ Nearest": "✕ Karibu zaidi",
 "📍 Near Me": "📍 Karibu Nami",
 "All": "Zote",
 "Nothing here yet.": "Hakuna kitu hapa bado.",
 "Make a Request": "Weka Ombi",
 "Post a Listing": "Weka Bidhaa",
 "Title": "Kichwa",
 "Price (Ksh)": "Bei (Ksh)",
 "Description": "Maelezo",
 "Category": "Aina",
 "Your Town / Area": "Mji / Eneo Lako",
 "Publish — Free": "Chapisha — Bure",
 "Listings go live immediately on KaziApa.": "Bidhaa zinaonekana mara moja kwenye KaziApa.",
 "WhatsApp Notifications": "Arifa za WhatsApp",
 "My Kiosk": "Kioski Yangu",
 "My Chats": "Mazungumzo Yangu",
 "My Listings": "Bidhaa Zangu",
 "My Orders": "Oda Zangu",
 "Housing & Rentals": "Nyumba na Pango",
 "Upgrade Plan": "Boresha Mpango",
 "Get Verified Badge": "Pata Alama ya Uthibitisho",
 "Language": "Lugha",
 "Community Guidelines": "Miongozo ya Jamii",
 "Privacy Policy": "Sera ya Faragha",
 "Terms & Conditions": "Masharti na Vigezo",
 "About KaziApa": "Kuhusu KaziApa",
 "Why KaziApa": "Kwa Nini KaziApa",
 "Contact Us": "Wasiliana Nasi",
 "Log Out": "Toka",
 "Admin Panel": "Paneli ya Msimamizi"
};
const tr = (lang, s) => (lang==="sw" && SW[s]) ? SW[s] : s;
const CAT_COLOR = Object.fromEntries(CATEGORIES.map(c=>[c.id,c.color]));
const CAT_ICON  = Object.fromEntries(CATEGORIES.map(c=>[c.id,c.icon]));

const PHONE_RGX   = /(\+?254|0)[17]\d{8}|\b07\d{8}\b|\b01\d{8}\b/g;
const ADMIN_PHONES = ["0768761424"]; // only these phone numbers see the Admin Panel
const CONTACT_RGX = /(@[\w]+|wa\.me|whatsapp|instagram|facebook|nipe.*nambari|number yangu)/i;
const DEAL_RGX    = /\b(sawa|deal|nataka|nimechukua|confirmed|bei sawa|niko tayari|agreed)\b/i;

const RIDERS = [
  { id:1,name:"Brian M.",  stage:"Kibuye Stage",    town:"Kisumu", rating:4.8,trips:234,available:true },
  { id:2,name:"Kevin O.",  stage:"Kondele Stage",   town:"Kisumu", rating:4.9,trips:187,available:true },
  { id:3,name:"Peter N.",  stage:"Westlands Stage", town:"Nairobi",rating:5.0,trips:89, available:true },
  { id:4,name:"Hassan A.", stage:"Nyali Stage",     town:"Mombasa",rating:4.6,trips:156,available:true },
  { id:5,name:"James K.",  stage:"Nakuru CBD",      town:"Nakuru", rating:4.7,trips:312,available:true },
];
const BUS = [
  { name:"Bus Parcel (Standard)", price:250, time:"Same/Next day" },
];
const DELIVERY_ZONES = [
  { id:"same",     label:"Same Stage / Area",     price:50,  time:"15–30 mins" },
  { id:"cbd",      label:"Within Town CBD",        price:100, time:"30–60 mins" },
  { id:"outskirts",label:"Outskirts / Estate",     price:150, time:"45–90 mins" },
  { id:"parcel",   label:"Bus Parcel (Other Town)",price:250, time:"Same/Next day" },
];

// ─── HELPERS ─────────────────────────────────────────────────────────────────
// Payment screenshots are private: they open through a link that works for 10 minutes
function RentShot({ url, style }) {
  const [src,setSrc] = useState("");
  useEffect(()=>{
    let live = true;
    const u = String(url||"");
    if(!u.startsWith("private:")) { setSrc(u); return; }
    sb.storage.from("rent-docs").createSignedUrl(u.slice(8), 600).then(({ data })=>{ if(live) setSrc(data?.signedUrl||""); });
    return ()=>{ live = false; };
  },[url]);
  return src ? <img src={src} alt="Payment screenshot" style={style} /> : null;
}
function Stars({ rating,size=11 }) {
  return <span style={{ color:T.accent,fontSize:size }}>{"★".repeat(Math.floor(rating||0))}{"☆".repeat(5-Math.floor(rating||0))}<span style={{ color:T.textMuted,marginLeft:3 }}>{rating||"New"}</span></span>;
}
function Pill({ children,color=T.primary,bg=T.primarySoft }) {
  return <span style={{ background:bg,color,fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20 }}>{children}</span>;
}
function Btn({ children,onClick,color=T.primary,text="#fff",style={},disabled=false }) {
  return <button onClick={onClick} disabled={disabled} style={{ padding:"13px 0",width:"100%",background:disabled?"#ccc":color,color:text,border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:disabled?"default":"pointer",...style }}>{children}</button>;
}
function Icon({ n, s=16, c="currentColor", fill="none", style={} }) {
  const P = {
    zap:<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>,
    phone:<><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></>,
    unlock:<><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></>,
    lock:<><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>,
    card:<><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></>,
    check:<polyline points="20 6 9 17 4 12"/>,
    checkCircle:<><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></>,
    star:<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>,
    alert:<><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
    boost:<><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
    gift:<><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></>,
    home:<><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></>,
    search:<><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
    clipboard:<><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></>,
    plus:<><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    user:<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    bell:<><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></>,
    chat:<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>,
    pin:<><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></>,
    chevron:<polyline points="9 18 15 12 9 6"/>,
    arrow:<><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
  };
  return <svg width={s} height={s} viewBox="0 0 24 24" fill={fill} stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign:"-0.2em", flexShrink:0, ...style }}>{P[n]}</svg>;
}
function CatImg({ id, emoji, size=44 }) {
  const [bad,setBad] = useState(false);
  if (bad) return <div style={{ fontSize:Math.round(size*0.62),lineHeight:1,height:size,display:"flex",alignItems:"center",justifyContent:"center" }}>{emoji}</div>;
  return <img src={`/cats/${id}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" onError={()=>setBad(true)} style={{ display:"block",margin:"0 auto",objectFit:"contain",maxWidth:"100%",filter:"saturate(1.12) contrast(1.03)" }} />;
}
function BannerArt({ name, size=64 }) {
  const [bad,setBad] = useState(false);
  if (bad) return null;
  return <img src={`/banners/${name}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" onError={()=>setBad(true)} style={{ display:"block",objectFit:"contain",flexShrink:0 }} />;
}
function CatCard({ cat, label, sub, onClick }) {
  return (
    <div role="button" tabIndex={0} aria-label={`${label} — ${sub||cat.sub}`} className="ka-press ka-category-card ka-category-3d" onClick={onClick}
      onKeyDown={e=>{ if (e.key==="Enter"||e.key===" ") { e.preventDefault(); onClick(); } }}
      style={{ background:`linear-gradient(145deg,#FFFFFF 0%,${cat.color}0D 100%)`,border:`1px solid ${cat.color}35`,borderRadius:19,padding:"12px 6px 11px",textAlign:"center",cursor:"pointer",position:"relative",minHeight:122,boxSizing:"border-box",boxShadow:"0 7px 0 rgba(14,39,70,.035),0 10px 22px rgba(18,47,82,.08),inset 0 1px 0 #fff",overflow:"hidden" }}>
      <div aria-hidden="true" style={{ position:"absolute",width:62,height:62,borderRadius:"50%",top:4,left:"50%",transform:"translateX(-50%)",background:`radial-gradient(circle at 28% 20%,#FFFFFF 0%,${cat.color}20 45%,${cat.color}08 100%)`,border:`1px solid ${cat.color}20`,boxShadow:`inset 0 3px 7px rgba(255,255,255,.95),inset 0 -5px 9px ${cat.color}12,0 5px 10px rgba(15,35,60,.07)` }} />
      <div style={{ position:"absolute",top:8,right:7,color:cat.color,opacity:0.7,display:"flex" }}><Icon n="chevron" s={12} /></div>
      <div style={{ position:"relative",zIndex:1,margin:"0 auto 7px",height:56,width:60,display:"flex",alignItems:"center",justifyContent:"center",filter:"drop-shadow(0 8px 5px rgba(15,35,60,0.22))" }}>
        <CatImg id={cat.id} emoji={cat.icon} size={48} />
      </div>
      <div style={{ fontSize:12.5,fontWeight:850,color:T.text,letterSpacing:-0.15 }}>{label}</div>
      <div style={{ fontSize:10,color:T.textMuted,marginTop:3,lineHeight:1.25 }}>{sub||cat.sub}</div>
      <div aria-hidden="true" style={{ position:"absolute",bottom:0,left:"20%",right:"20%",height:3,borderRadius:"5px 5px 0 0",background:`linear-gradient(90deg,${cat.color}30,${cat.color}95,${cat.color}30)` }} />
    </div>
  );
}
function ListingSkeleton({ count=4 }) {
  return (
    <div aria-hidden="true">
      <style>{`@keyframes kaShimmer{0%,100%{opacity:.55}50%{opacity:1}}@media (prefers-reduced-motion:reduce){.ka-skel{animation:none!important}}`}</style>
      {Array.from({ length:count }).map((_,i)=>(
        <div key={i} className="ka-skel" style={{ display:"flex",gap:10,alignItems:"center",background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"10px 12px 10px 13px",marginBottom:10,animation:"kaShimmer 1.2s ease-in-out infinite" }}>
          <div style={{ width:80,height:80,borderRadius:8,background:T.border,flexShrink:0 }} />
          <div style={{ flex:1 }}>
            <div style={{ height:12,width:"70%",background:T.border,borderRadius:6,marginBottom:9 }} />
            <div style={{ height:10,width:"45%",background:T.border,borderRadius:6,marginBottom:14 }} />
            <div style={{ height:14,width:"35%",background:T.border,borderRadius:6,marginLeft:"auto" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Consistent empty / error message used across screens
function StateMessage({ icon="📦", title, text, actionLabel, onAction, tone="neutral" }) {
  return (
    <div role={tone==="error"?"alert":undefined} style={{ textAlign:"center",padding:"40px 20px",color:T.textMuted }}>
      <div style={{ fontSize:44 }}>{icon}</div>
      <div style={{ marginTop:12,fontWeight:800,fontSize:15,color:T.text }}>{title}</div>
      {text && <div style={{ fontSize:13,marginTop:6,lineHeight:1.5 }}>{text}</div>}
      {actionLabel && <button onClick={onAction} style={{ marginTop:16,background:T.primary,color:"#fff",border:"none",borderRadius:10,padding:"10px 22px",fontSize:13,fontWeight:700,cursor:"pointer" }}>{actionLabel}</button>}
    </div>
  );
}

// Skeleton rows for chat lists while loading
function ChatSkeleton({ count=4 }) {
  return (
    <div aria-hidden="true">
      <style>{`@keyframes kaShimmer{0%,100%{opacity:.55}50%{opacity:1}}@media (prefers-reduced-motion:reduce){.ka-skel{animation:none!important}}`}</style>
      {Array.from({ length:count }).map((_,i)=>(
        <div key={i} className="ka-skel" style={{ display:"flex",gap:12,alignItems:"center",background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:14,marginBottom:10,animation:"kaShimmer 1.4s ease-in-out infinite" }}>
          <div style={{ width:42,height:42,borderRadius:"50%",background:T.border,flexShrink:0 }} />
          <div style={{ flex:1 }}>
            <div style={{ height:12,width:"45%",background:T.border,borderRadius:6,marginBottom:8 }} />
            <div style={{ height:10,width:"65%",background:T.border,borderRadius:6,marginBottom:7 }} />
            <div style={{ height:10,width:"85%",background:T.border,borderRadius:6 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ───────── Seller availability + 24-hour status ─────────
// Seller availability for listing cards (filled by App after listings load)
const presenceStore = { map:{} };
const AVAIL = {
  available: { label:"Available today", dot:"🟢", color:"#16a34a" },
  busy:      { label:"Busy",            dot:"🟡", color:"#B7791F" },
  closed:    { label:"Closed",          dot:"🔴", color:"#dc2626" },
};
function timeAgo(iso) {
  const ms = Date.now() - Date.parse(iso);
  if(!(ms>=0)) return "";
  const m = Math.floor(ms/60000);
  if(m < 2) return "just now";
  if(m < 60) return `${m}m ago`;
  const h = Math.floor(m/60);
  if(h < 24) return `${h}h ago`;
  return `${Math.floor(h/24)}d ago`;
}
// Availability is only trusted for 24 hours, so an old "Available" never misleads buyers
function availabilityOf(u) {
  if(!u?.availability || !u.availability_updated_at) return null;
  if(Date.now() - Date.parse(u.availability_updated_at) > 24*3600*1000) return null;
  return AVAIL[u.availability] ? { key:u.availability, ...AVAIL[u.availability] } : null;
}
function compressImageFile(file, MAX=900, q=0.8) {
  return new Promise(resolve=>{
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        let w = img.width, h = img.height;
        if(w > MAX) { h = Math.round(h*MAX/w); w = MAX; }
        if(h > MAX) { w = Math.round(w*MAX/h); h = MAX; }
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img,0,0,w,h);
        c.toBlob(b=>resolve(b),"image/jpeg",q);
      };
      img.onerror = () => resolve(null);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

// Small "🟢 Available today · Active 2h ago" line for a seller
function SellerPresence({ phone, light }) {
  const [u,setU] = useState(null);
  useEffect(()=>{
    if(!phone) return;
    let on = true;
    (async ()=>{
      try {
        const { data } = await sb.from("users").select("availability,availability_updated_at,last_active").eq("phone",phone).single();
        if(on) setU(data||null);
      } catch(e) {}
    })();
    return ()=>{ on = false; };
  },[phone]);
  const a = availabilityOf(u);
  const act = u?.last_active ? timeAgo(u.last_active) : "";
  if(!a && !act) return null;
  return (
    <div style={{ fontSize:11,marginTop:2,display:"flex",gap:8,flexWrap:"wrap" }}>
      {a && <span style={{ color:light?"#fff":a.color,fontWeight:700 }}>{a.dot} {a.label}</span>}
      {act && <span style={{ color:light?"rgba(255,255,255,0.7)":T.textMuted }}>Active {act}</span>}
    </div>
  );
}

// Post a 24-hour status (photo and/or short text)
function StatusComposer({ phone, name, town, avatar, onClose, onPosted, showToast }) {
  const [file,setFile] = useState(null);
  const [preview,setPreview] = useState("");
  const [caption,setCaption] = useState("");
  const [busy,setBusy] = useState(false);
  async function post() {
    if(busy) return;
    if(!file && !caption.trim()) { showToast("Add a photo or some text first","error"); return; }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const { data:mine } = await sb.from("statuses").select("id").eq("seller_phone",phone).gt("expires_at",nowIso);
      if((mine||[]).length >= 5) { showToast("You already have 5 active statuses. Delete one first.","error"); setBusy(false); return; }
      let image_url = null;
      if(file) {
        const blob = await compressImageFile(file);
        if(!blob) throw new Error("image");
        const nm = `status-${phone}-${Date.now()}.jpg`;
        const { error:upErr } = await sb.storage.from("kaziapa-photos").upload(nm, blob, { contentType:"image/jpeg" });
        if(upErr) throw upErr;
        image_url = sb.storage.from("kaziapa-photos").getPublicUrl(nm).data.publicUrl;
      }
      const { error } = await sb.from("statuses").insert({ seller_phone:phone, seller_name:name, seller_avatar:avatar||null, town:town||null, image_url, caption:caption.trim()||null });
      if(error) throw error;
      showToast("Status posted — visible for 24 hours ✅");
      onPosted();
    } catch(e) {
      showToast("Couldn't post your status. Check your connection and try again.","error");
      setBusy(false);
    }
  }
  return (
    <div role="dialog" aria-modal="true" style={{ position:"fixed",inset:0,background:"rgba(10,22,40,0.6)",zIndex:10000,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"#fff",borderRadius:"20px 20px 0 0",padding:20,width:"100%",maxWidth:430,maxHeight:"90vh",overflowY:"auto" }}>
        <div style={{ fontSize:17,fontWeight:800,color:T.text }}>Add to your status</div>
        <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Shows to everyone for 24 hours — great for today's stock or prices.</div>
        <label style={{ display:"block",marginTop:14,border:`2px dashed ${T.border}`,borderRadius:14,textAlign:"center",cursor:"pointer",overflow:"hidden",background:T.surface }}>
          {preview
            ? <img src={preview} alt="" style={{ width:"100%",maxHeight:260,objectFit:"cover",display:"block" }} />
            : <div style={{ padding:"30px 10px",color:T.textMuted,fontSize:13 }}>📷 Tap to add a photo</div>}
          <input type="file" accept="image/*" style={{ display:"none" }} onChange={e=>{ const f=e.target.files?.[0]; if(f){ setFile(f); setPreview(URL.createObjectURL(f)); } }} />
        </label>
        <textarea value={caption} maxLength={140} onChange={e=>setCaption(e.target.value)} placeholder="e.g. Fresh roses in, Ksh 1,800 per bunch" rows={3}
          style={{ width:"100%",marginTop:12,border:`1px solid ${T.border}`,borderRadius:12,padding:12,fontSize:14,boxSizing:"border-box",resize:"none",fontFamily:"inherit" }} />
        <div style={{ fontSize:11,color:T.textMuted,textAlign:"right" }}>{caption.length}/140</div>
        <div style={{ display:"flex",gap:10,marginTop:10 }}>
          <button onClick={onClose} style={{ flex:1,padding:"12px 0",background:T.surface,color:T.text,border:`1px solid ${T.border}`,borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>Cancel</button>
          <button onClick={post} disabled={busy} style={{ flex:2,padding:"12px 0",background:T.primary,color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer",opacity:busy?0.7:1 }}>{busy ? "Posting..." : "Post status"}</button>
        </div>
      </div>
    </div>
  );
}

// Full-screen status viewer: tap right = next, left = back, auto-advances
function StatusViewer({ group, phone, onClose, onSeen, onChat, onDelete, onReport, onReply }) {
  const [idx,setIdx] = useState(0);
  const [dlg,setDlg] = useState(null);
  const [typing,setTyping] = useState(false);
  const [reply,setReply] = useState("");
  const items = group.items;
  const cur = items[Math.min(idx, items.length-1)];
  const mine = group.seller_phone === phone;
  useEffect(()=>{ if(cur) onSeen(cur.id); },[cur?.id]);
  useEffect(()=>{
    if(dlg || typing || !cur) return;
    const t = setTimeout(()=>{ if(idx < items.length-1) setIdx(idx+1); else onClose(); }, 6000);
    return ()=>clearTimeout(t);
  },[idx, dlg, typing, items.length]);
  if(!cur) return null;
  const go = (d) => { const n = idx + d; if(n < 0) return; if(n >= items.length) { onClose(); return; } setIdx(n); };
  return (
    <div role="dialog" aria-modal="true" style={{ position:"fixed",inset:0,background:"#0A1628",zIndex:10001,display:"flex",flexDirection:"column",maxWidth:430,margin:"0 auto" }}>
      <style>{"@keyframes kzbar{from{width:0}to{width:100%}}"}</style>
      <div style={{ display:"flex",gap:4,padding:"10px 12px 0" }}>
        {items.map((it,i)=>(
          <div key={it.id} style={{ flex:1,height:3,borderRadius:2,background:"rgba(255,255,255,0.3)",overflow:"hidden" }}>
            <div key={i===idx?`a${idx}`:`s${i}`} style={{ height:"100%",background:"#fff",width:i<idx?"100%":i===idx?undefined:"0%",animation:i===idx&&!dlg&&!typing?"kzbar 6s linear forwards":"none" }} />
          </div>
        ))}
      </div>
      <div style={{ display:"flex",alignItems:"center",gap:10,padding:"12px 14px" }}>
        <div style={{ width:38,height:38,borderRadius:"50%",background:T.accent,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,color:"#fff",overflow:"hidden",flexShrink:0 }}>
          {group.seller_avatar ? <img src={group.seller_avatar} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} /> : (group.seller_name||"?")[0]?.toUpperCase()}
        </div>
        <div style={{ flex:1,minWidth:0 }}>
          <div style={{ color:"#fff",fontWeight:700,fontSize:14 }}>{mine ? "Your status" : group.seller_name}</div>
          <div style={{ color:"rgba(255,255,255,0.65)",fontSize:11 }}>{group.town ? `${group.town} · ` : ""}{timeAgo(cur.created_at)}</div>
        </div>
        <div onClick={onClose} aria-label="Close" style={{ color:"#fff",fontSize:26,cursor:"pointer",padding:"0 6px" }}>✕</div>
      </div>
      <div style={{ flex:1,position:"relative",display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden" }}>
        {cur.image_url
          ? <img src={cur.image_url} alt="" style={{ maxWidth:"100%",maxHeight:"100%",objectFit:"contain" }} />
          : <div style={{ padding:30,color:"#fff",fontSize:22,fontWeight:700,textAlign:"center",lineHeight:1.4 }}>{cur.caption}</div>}
        <div onClick={()=>go(-1)} style={{ position:"absolute",left:0,top:0,bottom:0,width:"35%" }} />
        <div onClick={()=>go(1)} style={{ position:"absolute",right:0,top:0,bottom:0,width:"65%" }} />
      </div>
      <div style={{ padding:"12px 16px 18px",background:"rgba(0,0,0,0.35)" }}>
        {cur.image_url && cur.caption && <div style={{ color:"#fff",fontSize:15,lineHeight:1.45,marginBottom:12 }}>{cur.caption}</div>}
        {!mine && (
          <div style={{ display:"flex",gap:8,marginBottom:10 }}>
            <input value={reply} maxLength={200} onChange={e=>setReply(e.target.value)} onFocus={()=>setTyping(true)} onBlur={()=>setTyping(false)}
              placeholder={`Reply to ${group.seller_name?.split(" ")[0] || "seller"}...`}
              style={{ flex:1,minWidth:0,padding:"11px 14px",borderRadius:22,border:"1px solid rgba(255,255,255,0.4)",background:"rgba(255,255,255,0.12)",color:"#fff",fontSize:14,outline:"none" }} />
            <button onClick={()=>{ if(reply.trim()) onReply(cur, reply.trim()); }} disabled={!reply.trim()}
              style={{ padding:"0 18px",borderRadius:22,border:"none",background:reply.trim()?T.primary:"rgba(255,255,255,0.2)",color:"#fff",fontSize:14,fontWeight:700,cursor:reply.trim()?"pointer":"default" }}>Send</button>
          </div>
        )}
        <div style={{ display:"flex",gap:10 }}>
          {mine ? (
            <button onClick={()=>setDlg({ title:"Delete this status?", text:"It will be removed for everyone.", okLabel:"Delete", onOk:()=>{ setDlg(null); onDelete(cur); } })} style={{ flex:1,padding:"12px 0",background:"rgba(255,255,255,0.15)",color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>🗑 Delete</button>
          ) : (<>
            <button onClick={()=>onChat(cur)} style={{ flex:2,padding:"12px 0",background:T.primary,color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>💬 Message {group.seller_name?.split(" ")[0]}</button>
            <button onClick={()=>setDlg({ title:"Report this status?", text:"Only report content that is fake, a scam, or against the rules. It will be hidden for you.", okLabel:"Report", onOk:()=>{ setDlg(null); onReport(cur); } })} style={{ flex:1,padding:"12px 0",background:"rgba(255,255,255,0.15)",color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>🚩 Report</button>
          </>)}
        </div>
      </div>
      {dlg && <ConfirmDialog {...dlg} onCancel={()=>setDlg(null)} />}
    </div>
  );
}

// In-app confirmation dialog (shows "KaziApa" styling instead of the browser's "kaziapa.co.ke says")
function ConfirmDialog({ title, text, okLabel="OK", cancelLabel="Cancel", onOk, onCancel }) {
  return (
    <div role="dialog" aria-modal="true" onClick={onCancel} style={{ position:"fixed",inset:0,background:"rgba(10,22,40,0.55)",zIndex:10000,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"#fff",borderRadius:18,padding:22,width:"100%",maxWidth:340,boxShadow:"0 10px 40px rgba(0,0,0,0.3)" }}>
        <div style={{ fontSize:17,fontWeight:800,color:T.text }}>{title}</div>
        <div style={{ fontSize:14,color:T.textMid,marginTop:10,lineHeight:1.55 }}>{text}</div>
        <div style={{ display:"flex",gap:10,marginTop:20 }}>
          <button onClick={onCancel} style={{ flex:1,padding:"12px 0",background:T.surface,color:T.text,border:`1px solid ${T.border}`,borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>{cancelLabel}</button>
          <button onClick={onOk} style={{ flex:1,padding:"12px 0",background:T.primary,color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>{okLabel}</button>
        </div>
      </div>
    </div>
  );
}

// KaziApa-styled replacements for the browser's confirm / prompt / alert popups
// (those show "kaziapa.co.ke says" and can be blocked inside installed apps).
const dialogHost = { open:null };
function askConfirm(text, opts = {}) {
  return new Promise(resolve => {
    if(!dialogHost.open) { resolve(window.confirm(text)); return; }
    dialogHost.open({ type:"confirm", text, okLabel:opts.okLabel||"Yes", resolve });
  });
}
function askPrompt(text, opts = {}) {
  return new Promise(resolve => {
    if(!dialogHost.open) { resolve(window.prompt(text)); return; }
    dialogHost.open({ type:"prompt", text, okLabel:opts.okLabel||"Send", resolve });
  });
}
function askNotice(text) {
  if(!dialogHost.open) { window.alert(text); return; }
  dialogHost.open({ type:"notice", text, okLabel:"OK", resolve:()=>{} });
}
function DialogHost() {
  const [d,setD] = useState(null);
  const [val,setVal] = useState("");
  useEffect(()=>{
    dialogHost.open = (x)=>{ setVal(""); setD(x); };
    return ()=>{ dialogHost.open = null; };
  },[]);
  if(!d) return null;
  const finish = (v) => { const r = d.resolve; setD(null); r(v); };
  const cancelValue = d.type==="prompt" ? null : false;
  return (
    <div role="dialog" aria-modal="true" onClick={()=>finish(d.type==="notice" ? undefined : cancelValue)} style={{ position:"fixed",inset:0,background:"rgba(10,22,40,0.55)",zIndex:10002,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"#fff",borderRadius:18,padding:22,width:"100%",maxWidth:340,boxShadow:"0 10px 40px rgba(0,0,0,0.3)" }}>
        <div style={{ fontSize:16,fontWeight:800,color:T.text,lineHeight:1.4 }}>{d.text}</div>
        {d.type==="prompt" && (
          <input autoFocus value={val} onChange={e=>setVal(e.target.value)} maxLength={300}
            style={{ width:"100%",marginTop:14,padding:"12px 14px",borderRadius:10,border:`1px solid ${T.border}`,fontSize:14,boxSizing:"border-box" }} />
        )}
        <div style={{ display:"flex",gap:10,marginTop:20 }}>
          {d.type!=="notice" && <button onClick={()=>finish(d.type==="prompt" ? null : false)} style={{ flex:1,padding:"12px 0",background:T.surface,color:T.text,border:`1px solid ${T.border}`,borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>Cancel</button>}
          <button onClick={()=>finish(d.type==="prompt" ? (val.trim() || null) : d.type==="confirm" ? true : undefined)} style={{ flex:1,padding:"12px 0",background:T.primary,color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer" }}>{d.okLabel}</button>
        </div>
      </div>
    </div>
  );
}
function Field({ label,value,onChange,placeholder,type="text",rows }) {
  const s = { width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,color:T.text,boxSizing:"border-box",background:T.card,outline:"none" };
  return (
    <div style={{ marginBottom:14 }}>
      <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>{label}</label>
      {rows ? <textarea value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} rows={rows} style={{ ...s,resize:"none" }} />
             : <input value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} type={type} style={s} />}
    </div>
  );
}
function BackHeader({ title,onBack,right }) {
  return (
    <div style={{ background:T.primary,padding:"16px",display:"flex",alignItems:"center",gap:10 }}>
      <div onClick={onBack} style={{ color:"#fff",fontSize:22,cursor:"pointer" }}>←</div>
      <div style={{ color:"#fff",fontWeight:700,fontSize:15,flex:1 }}>{title}</div>
      {right}
    </div>
  );
}

// ─── PHOTO UPLOAD ────────────────────────────────────────────────────────────
function MarketPicker({ marketId, marketName, onPick, label="Tag to a Market (optional)" }) {
  const [q, setQ] = useState(marketName || "");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);

  async function search(text) {
    setQ(text);
    if(!text.trim()) { setResults([]); onPick(null,""); return; }
    const { data } = await sb.from("markets").select("id,name,town,county,type,level").eq("status","ACTIVE").ilike("name",`%${text}%`).limit(6);
    setResults(data||[]);
    setOpen(true);
  }

  return (
    <div style={{ marginBottom:14,position:"relative" }}>
      <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>{label}</label>
      <input value={q} onChange={e=>search(e.target.value)} onFocus={()=>{ if(results.length) setOpen(true); }} placeholder="Type a market name, then tap it below..."
        style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,color:T.text,background:T.card }} />
      {!marketId && <div style={{ fontSize:11,color:T.textMuted,marginTop:4 }}>Tap a suggestion to tag it — typing alone won't tag it</div>}
      {marketId && <div style={{ fontSize:11,color:T.success,marginTop:4,fontWeight:700 }}>✅ Tagged to {marketName}</div>}
      {open && results.length>0 && (
        <div style={{ position:"absolute",top:"100%",left:0,right:0,background:T.card,border:`1px solid ${T.border}`,borderRadius:11,marginTop:4,zIndex:20,maxHeight:200,overflowY:"auto" }}>
          {results.map(m=>(
            <div key={m.id} onClick={()=>{ onPick(m.id,m.name,m); setQ(m.name); setOpen(false); }} style={{ padding:"10px 13px",borderBottom:`1px solid ${T.border}`,cursor:"pointer",fontSize:13 }}>
              {m.name} <span style={{ color:T.textMuted,fontSize:11 }}>{m.type==="hood" ? `— 🏘️ ${(m.level||"").toLowerCase()}, ${m.county||""}` : `— ${m.town||m.county||""}`}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HoodPicker({ hoodId, hoodName, onPick, label="Tag to a Hood (optional)" }) {
  const [q, setQ] = useState(hoodName || "");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);

  async function search(text) {
    setQ(text);
    if(!text.trim()) { setResults([]); onPick(null,""); return; }
    const { data } = await sb.from("markets").select("id,name,level,county").eq("type","hood").eq("status","ACTIVE").ilike("name",`%${text}%`).limit(6);
    setResults(data||[]);
    setOpen(true);
  }

  return (
    <div style={{ marginBottom:14,position:"relative" }}>
      <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>{label}</label>
      <input value={q} onChange={e=>search(e.target.value)} onFocus={()=>{ if(results.length) setOpen(true); }} placeholder="Type your estate or area..."
        style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,color:T.text,background:T.card }} />
      {!hoodId && <div style={{ fontSize:11,color:T.textMuted,marginTop:4 }}>Tap a suggestion to tag it — typing alone won't tag it</div>}
      {hoodId && <div style={{ fontSize:11,color:T.success,marginTop:4,fontWeight:700 }}>✅ Tagged to {hoodName}</div>}
      {open && results.length>0 && (
        <div style={{ position:"absolute",top:"100%",left:0,right:0,background:T.card,border:`1px solid ${T.border}`,borderRadius:11,marginTop:4,zIndex:20,maxHeight:200,overflowY:"auto" }}>
          {results.map(h=>(
            <div key={h.id} onClick={()=>{ onPick(h.id,h.name); setQ(h.name); setOpen(false); }} style={{ padding:"10px 13px",borderBottom:`1px solid ${T.border}`,cursor:"pointer",fontSize:13 }}>
              {h.name} <span style={{ color:T.textMuted,fontSize:11 }}>— {h.level.toLowerCase()}, {h.county}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PhotoUploader({ photos,setPhotos,maxPhotos=5 }) {
  const fileRef = useRef();
  const cameraRef = useRef();
  const [uploading,setUploading] = useState(false);
  const [progress,setProgress]  = useState(0);

  // Compress image before upload — reduces 3MB photo to ~150KB
  async function compressImage(file) {
    return new Promise((resolve)=>{
      const reader = new FileReader();
      reader.onload = (e)=>{
        const img = new Image();
        img.onload = ()=>{
          const canvas = document.createElement("canvas");
          const MAX = 900; // max width/height in pixels
          let w = img.width, h = img.height;
          if(w > MAX) { h = Math.round(h * MAX / w); w = MAX; }
          if(h > MAX) { w = Math.round(w * MAX / h); h = MAX; }
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img,0,0,w,h);
          canvas.toBlob((blob)=>resolve(blob),"image/jpeg",0.75);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(e) {
    const files = Array.from(e.target.files);
    if(!files.length) return;
    setUploading(true); setProgress(0);
    const urls = [];
    for(let i=0; i<files.length; i++) {
      if(photos.length + urls.length >= maxPhotos) break;
      setProgress(Math.round((i/files.length)*100));
      try {
        const compressed = await compressImage(files[i]);
        const name = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
        const { error } = await sb.storage.from("kaziapa-photos").upload(name, compressed, { contentType:"image/jpeg" });
        if(!error) {
          const { data:pub } = sb.storage.from("kaziapa-photos").getPublicUrl(name);
          urls.push(pub.publicUrl);
        }
      } catch(err) {
        console.error("Upload error:", err);
      }
    }
    setPhotos([...photos,...urls]);
    setUploading(false); setProgress(0);
  }

  return (
    <div style={{ marginBottom:16 }}>
      <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>
        Photos ({photos.length}/{maxPhotos})
      </label>
      <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
        {photos.map((url,i)=>(
          <div key={i} style={{ position:"relative",width:80,height:80 }}>
            <img src={url} alt="" style={{ width:80,height:80,borderRadius:10,objectFit:"cover",border:`1px solid ${T.border}` }} />
            <div onClick={()=>setPhotos(photos.filter((_,j)=>j!==i))}
              style={{ position:"absolute",top:-6,right:-6,width:20,height:20,borderRadius:"50%",background:T.coral,color:"#fff",fontSize:14,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",fontWeight:700 }}>×</div>
          </div>
        ))}
        {photos.length < maxPhotos && (
          <div onClick={()=>!uploading&&cameraRef.current?.click()}
            style={{ width:80,height:80,borderRadius:10,border:`2px dashed ${uploading?T.primary:T.border}`,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:uploading?"default":"pointer",background:uploading?T.primarySoft:T.surface,transition:"all 0.2s" }}>
            <div style={{ fontSize:24 }}>📸</div>
            <div style={{ fontSize:9,color:T.textMuted,marginTop:2 }}>Take Photo</div>
          </div>
        )}
        {photos.length < maxPhotos && (
          <div onClick={()=>!uploading&&fileRef.current?.click()}
            style={{ width:80,height:80,borderRadius:10,border:`2px dashed ${uploading?T.primary:T.border}`,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",cursor:uploading?"default":"pointer",background:uploading?T.primarySoft:T.surface,transition:"all 0.2s" }}>
            {uploading
              ? <div style={{ textAlign:"center" }}>
                  <div style={{ fontSize:13,fontWeight:800,color:T.primary }}>{progress}%</div>
                  <div style={{ fontSize:9,color:T.textMuted,marginTop:2 }}>Uploading...</div>
                </div>
              : <>
                  <div style={{ fontSize:24 }}>🖼️</div>
                  <div style={{ fontSize:9,color:T.textMuted,marginTop:2 }}>Gallery</div>
                </>
            }
          </div>
        )}
      </div>
      {uploading && (
        <div style={{ marginTop:8,background:T.border,borderRadius:4,height:4,overflow:"hidden" }}>
          <div style={{ height:"100%",background:T.primary,width:`${progress}%`,transition:"width 0.3s",borderRadius:4 }} />
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple onChange={handleFiles} style={{ display:"none" }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handleFiles} style={{ display:"none" }} />
      <div style={{ fontSize:11,color:T.textMuted,marginTop:6 }}>
        📸 Photos are auto-compressed for fast upload. Up to {maxPhotos} photos.
      </div>
    </div>
  );
}

// Haversine distance in km between two lat/lng points.
function distanceKm(lat1,lng1,lat2,lng2) {
  const R = 6371;
  const dLat = (lat2-lat1)*Math.PI/180;
  const dLng = (lng2-lng1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

// ─── LISTING CARD ─────────────────────────────────────────────────────────────
function ListingCard({ listing,onClick }) {
  const cat = CATEGORIES.find(c=>c.id===listing.category);
  const photo = listing.photos?.[0];
  const av = availabilityOf(presenceStore.map[listing.seller_phone]);
  return (
    <div onClick={onClick} style={{ background:T.card,borderRadius:14,marginBottom:10,cursor:"pointer",border:listing.boosted?`1.5px solid ${T.accent}`:`1px solid ${T.border}`,overflow:"hidden",display:"flex" }}>
      <div style={{ width:5,flexShrink:0,background:CAT_COLOR[listing.category]||T.primary }} />
      {photo
        ? <img src={photo} alt="" loading="lazy" decoding="async" width={80} height={80} style={{ width:80,height:80,objectFit:"cover",flexShrink:0,alignSelf:"center",marginLeft:8,borderRadius:8 }} />
        : <div style={{ width:80,height:80,flexShrink:0,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",fontSize:36,marginLeft:8,borderRadius:8,alignSelf:"center" }}>{cat?.icon||"📦"}</div>
      }
      <div style={{ padding:"10px 12px",flex:1,minWidth:0 }}>
        <div style={{ display:"flex",gap:5,flexWrap:"wrap",marginBottom:3 }}>
          {listing.featured  && <Pill color={T.accentDark} bg={T.accentSoft}>🚀 Featured</Pill>}
          {listing.verified && <Pill color={T.success} bg={T.successSoft}>✓ Verified</Pill>}
          {listing.sold && <Pill color={T.coral} bg={T.coralSoft}>SOLD</Pill>}
        </div>
        <div style={{ fontWeight:700,color:T.text,fontSize:14,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{listing.title}</div>
        <div style={{ fontSize:11,color:T.textMuted,marginTop:2,display:"flex",alignItems:"center",gap:4 }}>
          📍 {listing.town} ·
          {listing.seller_avatar_url
            ? <img src={listing.seller_avatar_url} alt="" style={{ width:14,height:14,borderRadius:"50%",objectFit:"cover" }} />
            : null
          }
          {listing.seller_name}{listing._distanceKm!=null ? ` · ${listing._distanceKm<1 ? Math.round(listing._distanceKm*1000)+"m" : listing._distanceKm.toFixed(1)+"km"} away` : ""}
          {av && <span style={{ color:av.color,fontWeight:700,marginLeft:4 }}>· {av.dot} {av.label}</span>}
        </div>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:4 }}>
          <Stars rating={listing.rating} />
          <div style={{ fontSize:15,fontWeight:800,color:T.primary }}>{fmtListingPrice(listing)}</div>
        </div>
      </div>
    </div>
  );
}

// ─── SMART CHAT (REAL, SUPABASE-BACKED) ──────────────────────────────────────
// Shared by every chat thread component (SmartChat, SimpleChatThread,
// NitumeChatThread, UsafiriChatThread) — compresses then uploads a
// single image, returns its public URL.
async function compressAndUploadChatImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX = 900;
        let w = img.width, h = img.height;
        if(w > MAX) { h = Math.round(h * MAX / w); w = MAX; }
        if(h > MAX) { w = Math.round(w * MAX / h); h = MAX; }
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img,0,0,w,h);
        canvas.toBlob(async (blob) => {
          try {
            const name = `chat-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
            const { error } = await sb.storage.from("kaziapa-photos").upload(name, blob, { contentType:"image/jpeg" });
            if(error) { reject(error); return; }
            const { data:pub } = sb.storage.from("kaziapa-photos").getPublicUrl(name);
            resolve(pub.publicUrl);
          } catch(err) { reject(err); }
        }, "image/jpeg", 0.75);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function SmartChat({ listing, currentPhone, currentName, buyerPhone, buyerName, sellerPhone, sellerName, onBack, onCheckout, onNeedUpgrade, onViewListing, initialText }) {
  const [msgs, setMsgs]     = useState([]);
  const [ctxListing, setCtxListing] = useState(listing?.photos!==undefined ? listing : null);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [paidDlg, setPaidDlg] = useState(false);
  const [confirmingPaid, setConfirmingPaid] = useState(false);
  const [paidNote, setPaidNote] = useState("");
  const [input, setInput]   = useState(initialText || "");
  const [showPay, setShowPay] = useState(false);
  const [showDel, setShowDel] = useState(false);
  const [dStep, setDStep]   = useState(1);
  const [zone, setZone]     = useState(null);
  const [rider, setRider]   = useState(null);
  const isBuyer = currentPhone === buyerPhone;
  useEffect(()=>{
    if(isBuyer || !listing?.id || /^(dm|status)-/.test(String(listing.id)) || !buyerPhone) return;
    (async ()=>{
      const { data } = await sb.from("orders").select("*").eq("listing_id",listing.id).eq("buyer_phone",buyerPhone).eq("status","buyer_paid_seller_directly").order("created_at",{ ascending:false }).limit(1);
      setPendingOrder(data?.[0]||null);
    })();
  },[listing?.id, buyerPhone, msgs.length]);
  const otherName = isBuyer ? sellerName : buyerName;
  const otherPhone = isBuyer ? sellerPhone : buyerPhone;
  const [otherAvatar,setOtherAvatar] = useState(null);
  const [sendingImage, setSendingImage] = useState(false);
  const chatImgRef = useRef();
  const [viewingImage, setViewingImage] = useState(null);
  const nearRiders = RIDERS.filter(r=>r.town===listing?.town && r.available);

  useEffect(()=>{
    loadMsgs();
    const interval = setInterval(loadMsgs, 3000);
    return ()=>clearInterval(interval);
  },[]);

  useEffect(()=>{
    if(!onViewListing || ctxListing || !listing?.id || /^(dm|status)-/.test(String(listing.id))) return;
    (async ()=>{
      const { data } = await sb.from("listings").select("*").eq("id", listing.id).single();
      if(data) setCtxListing(data);
    })();
  },[listing?.id]);

  useEffect(()=>{
    if(!otherPhone) return;
    (async ()=>{
      const { data } = await sb.from("users").select("avatar_url").eq("phone",otherPhone).single();
      setOtherAvatar(data?.avatar_url||null);
    })();
  },[otherPhone]);

  async function loadMsgs() {
    const { data } = await sb.from("chats").select("*")
      .eq("listing_id", String(listing?.id||""))
      .eq("buyer_phone", buyerPhone)
      .order("created_at",{ ascending:true });
    setMsgs(data||[]);
    // Mark messages as read for current user
    await sb.from("chats")
      .update({ read:true })
      .eq("listing_id", String(listing?.id||""))
      .eq("buyer_phone", buyerPhone)
      .neq("sender_phone", currentPhone);
  }

  // Checks and consumes 1 of the 10 daily free conversation-starts.
  // Only called for the FIRST message in a thread — replies never count.
  // Verified users and active plan subscribers bypass the limit entirely.
  async function checkAndConsumeChatStart() {
    const { data: u } = await sb.from("users")
      .select("chat_starts_today,chat_starts_reset_at,chat_unlimited_until,is_verified")
      .eq("phone", currentPhone).single();

    if (u?.is_verified) return true;
    if (u?.chat_unlimited_until && new Date(u.chat_unlimited_until) > new Date()) return true;

    const today = new Date().toISOString().slice(0,10);
    let startsToday = u?.chat_starts_today || 0;
    if (u?.chat_starts_reset_at !== today) startsToday = 0; // new day, reset

    if (startsToday >= 10) {
      // Limit hit — notify in-app (bell) and prompt upgrade.
      await sb.from("notifications").insert({
        recipient_phone: currentPhone, icon: "⚡", read: false,
        title: "Daily chat limit reached",
        body: "You've used your 10 free conversation-starts today. Upgrade for unlimited messaging.",
      });
      onNeedUpgrade && onNeedUpgrade();
      return false;
    }

    await sb.from("users").update({
      chat_starts_today: startsToday + 1,
      chat_starts_reset_at: today,
    }).eq("phone", currentPhone);
    return true;
  }

  async function send() {
    if (!input.trim()) return;
    if (msgs.length === 0) {
      const allowed = await checkAndConsumeChatStart();
      if (!allowed) return;
    }
    if (PHONE_RGX.test(input)||CONTACT_RGX.test(input)) {
      await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:"system", sender_name:"KaziApa", message:"⚠️ Phone numbers can't be shared here for safety.", read:false });
      setInput(""); setShowPay(true); loadMsgs(); return;
    }
    await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:currentPhone, sender_name:currentName, message:input, read:false });

    // Notify the OTHER person — push if they have it enabled, SMS fallback otherwise
    const recipientPhone = isBuyer ? sellerPhone : buyerPhone;
    fetch("/api/notify-message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token:getLoginToken(), phone: recipientPhone, senderName: currentName, message: input }),
    }).catch(()=>{});

    setInput("");
    loadMsgs();
  }

  async function sendImage(e) {
    const file = e.target.files?.[0];
    if(!file) return;
    if (msgs.length === 0) {
      const allowed = await checkAndConsumeChatStart();
      if (!allowed) { e.target.value = ""; return; }
    }
    setSendingImage(true);
    try {
      const url = await compressAndUploadChatImage(file);
      await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:currentPhone, sender_name:currentName, message:"📷 Photo", image_url:url, read:false });
      const recipientPhone = isBuyer ? sellerPhone : buyerPhone;
      fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:getLoginToken(), phone:recipientPhone, senderName:currentName, message:"📷 Photo" }) }).catch(()=>{});
      loadMsgs();
    } catch(err) {
      askNotice("Couldn't send that photo — try again.");
    }
    setSendingImage(false);
    e.target.value = "";
  }

  if (showDel) {
    const delCost = zone?.price||rider?.price||250;
    const total   = listingPriceNumber(listing)+delCost;
    return (
      <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:T.surface,minHeight:"100vh",maxWidth:430,margin:"0 auto" }}>
        <BackHeader title="Choose Delivery" onBack={()=>{ if(dStep>1)setDStep(dStep-1); else setShowDel(false); }} right={<span style={{ fontSize:11,color:"rgba(255,255,255,0.6)" }}>{dStep}/3</span>} />
        <div style={{ padding:16 }}>
          <div style={{ display:"flex",gap:4,marginBottom:20 }}>
            {["Zone","Rider","Confirm"].map((s,i)=>(
              <div key={s} style={{ flex:1,height:4,borderRadius:2,background:dStep>i?T.success:dStep===i+1?T.accent:T.border }} />
            ))}
          </div>
          {dStep===1 && (
            <div>
              <div style={{ fontSize:14,fontWeight:800,color:T.text,marginBottom:14 }}>Where is the buyer?</div>
              {DELIVERY_ZONES.map(z=>(
                <div key={z.id} onClick={()=>setZone(z)} style={{ background:T.card,borderRadius:14,padding:16,marginBottom:10,cursor:"pointer",border:zone?.id===z.id?`2px solid ${T.success}`:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                  <div><div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{z.label}</div><div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>⏱ {z.time}</div></div>
                  <div style={{ fontSize:16,fontWeight:800,color:T.primary }}>Ksh {z.price}</div>
                </div>
              ))}
              <Btn onClick={()=>{ if(zone) setDStep(zone.id==="parcel"?3:2); }} disabled={!zone}>Continue →</Btn>
            </div>
          )}
          {dStep===2 && (
            <div>
              <div style={{ fontSize:14,fontWeight:800,color:T.text,marginBottom:14 }}>Select a Rider</div>
              {nearRiders.length===0 && <div style={{ background:T.accentSoft,borderRadius:14,padding:16,marginBottom:14,textAlign:"center",border:`1px solid ${T.accent}` }}><div style={{ fontSize:32 }}>🚌</div><div style={{ fontWeight:700,color:T.text,marginTop:8 }}>No riders available nearby</div></div>}
              {nearRiders.map(r=>(
                <div key={r.id} onClick={()=>setRider(r)} style={{ background:T.card,borderRadius:14,padding:14,marginBottom:10,cursor:"pointer",border:rider?.id===r.id?`2px solid ${T.success}`:`1px solid ${T.border}` }}>
                  <div style={{ display:"flex",alignItems:"center",gap:12 }}>
                    <div style={{ width:44,height:44,borderRadius:"50%",background:T.primary,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22 }}>🏍️</div>
                    <div style={{ flex:1 }}><div style={{ fontWeight:700,color:T.text }}>{r.name}</div><div style={{ fontSize:12,color:T.textMuted }}>📍 {r.stage}</div><Stars rating={r.rating} /></div>
                    <div style={{ textAlign:"right" }}><div style={{ background:T.successSoft,color:T.success,borderRadius:8,padding:"3px 10px",fontSize:11,fontWeight:700 }}>Available</div><div style={{ fontSize:13,fontWeight:800,color:T.primary,marginTop:4 }}>Ksh {zone?.price}</div></div>
                  </div>
                </div>
              ))}
              <div style={{ fontSize:11,fontWeight:700,color:T.textMuted,margin:"14px 0 8px",letterSpacing:0.5 }}>OR USE BUS PARCEL</div>
              {BUS.slice(0,2).map(b=>(
                <div key={b.name} onClick={()=>setRider({ id:b.name, name:b.name, bus:true, price:b.price, time:b.time })}
                  style={{ background:T.card,borderRadius:14,padding:14,marginBottom:8,cursor:"pointer",border:rider?.name===b.name?`2px solid ${T.success}`:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                  <div><div style={{ fontWeight:700,color:T.text }}>🚌 {b.name}</div><div style={{ fontSize:12,color:T.textMuted }}>⏱ {b.time}</div></div>
                  <div style={{ fontSize:14,fontWeight:800,color:T.primary }}>Ksh {b.price}</div>
                </div>
              ))}
              <Btn onClick={()=>{ if(rider) setDStep(3); }} disabled={!rider} style={{ marginTop:12 }}>Continue →</Btn>
            </div>
          )}
          {dStep===3 && (
            <div>
              <div style={{ fontSize:14,fontWeight:800,color:T.text,marginBottom:14 }}>Confirm Order</div>
              <div style={{ background:T.card,borderRadius:14,padding:16,marginBottom:14,border:`1px solid ${T.border}` }}>
                {[["Item",listing?.title],["Seller",sellerName],["Item price",listingPriceNumber(listing)>0 ? `Ksh ${listingPriceNumber(listing).toLocaleString()}` : "To be agreed"],["Delivery",`Ksh ${delCost}`],...(rider&&!rider.bus?[["Rider",rider.name]]:rider?.bus?[["Service",rider.name]]:[])].map(([k,v])=>(
                  <div key={k} style={{ display:"flex",justifyContent:"space-between",marginBottom:10,fontSize:14 }}><span style={{ color:T.textMid }}>{k}</span><span style={{ fontWeight:600 }}>{v}</span></div>
                ))}
                <div style={{ borderTop:`1px solid ${T.border}`,paddingTop:10,display:"flex",justifyContent:"space-between",fontSize:16,fontWeight:900 }}>
                  <span>Total</span><span style={{ color:T.primary }}>Ksh {total.toLocaleString()}</span>
                </div>
              </div>
              <div style={{ background:T.accentSoft,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:T.accentDark }}>💡 Pay the rider/seller directly on delivery or via M-Pesa.</div>
              <Btn onClick={onCheckout}>Continue →</Btn>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",display:"flex",flexDirection:"column",height:"100vh",maxWidth:430,margin:"0 auto",background:T.surface }}>
      <div style={{ background:T.primary,padding:"14px 16px",display:"flex",alignItems:"center",gap:12 }}>
        <div onClick={onBack} style={{ color:"#fff",fontSize:22,cursor:"pointer" }}>←</div>
        <div style={{ width:40,height:40,borderRadius:"50%",background:T.accent,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,color:T.primary,fontSize:18,overflow:"hidden",flexShrink:0 }}>
          {otherAvatar ? <img src={otherAvatar} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} /> : otherName?.[0]}
        </div>
        <div style={{ flex:1 }}>
          <div style={{ color:"#fff",fontWeight:700,fontSize:14 }}>{otherName}</div>
          <div style={{ fontSize:11,color:T.accent }}>{listing?.title}</div>
          <SellerPresence phone={otherPhone} light />
          <KioskLink phone={otherPhone} light />
        </div>
      </div>
      {onViewListing && listing?.title && !/^(dm|status)-/.test(String(listing?.id||"")) && (
        <div onClick={()=>{ if(ctxListing) onViewListing(ctxListing); }} style={{ background:T.card,borderBottom:`1px solid ${T.border}`,padding:"8px 16px",display:"flex",alignItems:"center",gap:10,cursor:ctxListing?"pointer":"default" }}>
          {ctxListing?.photos?.[0]
            ? <img src={ctxListing.photos[0]} alt="" style={{ width:44,height:44,borderRadius:8,objectFit:"cover",flexShrink:0 }} />
            : <div style={{ width:44,height:44,borderRadius:8,background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0 }}>📦</div>}
          <div style={{ flex:1,minWidth:0 }}>
            <div style={{ fontSize:10,color:T.textMuted,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5 }}>About this post</div>
            <div style={{ fontSize:13,fontWeight:700,color:T.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{listing.title}</div>
            {ctxListing && ctxListing.price!=null && <div style={{ fontSize:12,fontWeight:800,color:T.primary }}>{fmtListingPrice(ctxListing)}</div>}
          </div>
          {ctxListing && <div style={{ fontSize:12,color:T.primary,fontWeight:700,flexShrink:0 }}>View ›</div>}
        </div>
      )}
      {paidNote && <div style={{ background:"#E7F6EC",color:"#145A36",padding:"10px 16px",fontSize:13,fontWeight:600 }}>{paidNote}</div>}
      {pendingOrder && !isBuyer && (
        <div style={{ background:"#FFF6E5",borderBottom:`1px solid ${T.border}`,padding:"10px 16px" }}>
          <div style={{ fontSize:13,fontWeight:700,color:T.text }}>💰 {buyerName||"The buyer"} says they paid Ksh {Number(pendingOrder.amount||0).toLocaleString()}</div>
          <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>Check your M-Pesa messages, then confirm here.{pendingOrder.mpesa_code ? ` M-Pesa code: ${pendingOrder.mpesa_code}` : ""}</div>
          <button disabled={confirmingPaid} onClick={()=>setPaidDlg(true)} style={{ marginTop:8,width:"100%",padding:"10px 0",background:T.success||"#16a34a",color:"#fff",border:"none",borderRadius:10,fontSize:13,fontWeight:700,cursor:"pointer" }}>{confirmingPaid ? "Saving..." : "✓ I received the payment"}</button>
        </div>
      )}
      {paidDlg && <ConfirmDialog title="Did you receive the money?" text={"Confirm that you received Ksh "+Number(pendingOrder?.amount||0).toLocaleString()+" in your M-Pesa."} okLabel="Yes, received" onCancel={()=>setPaidDlg(false)} onOk={async()=>{
        setPaidDlg(false); setConfirmingPaid(true);
        const { error } = await markOrderPaid(sb, pendingOrder, currentPhone);
        setConfirmingPaid(false);
        if(error) { setPaidNote("Couldn't confirm. Check your connection and try again."); return; }
        setPendingOrder(null); setPaidNote("✅ Payment confirmed. The buyer has been notified."); loadMsgs();
      }} />}
      <div style={{ flex:1,overflowY:"auto",padding:16,display:"flex",flexDirection:"column",gap:8 }}>
        <div style={{ textAlign:"center",fontSize:11,color:T.textMuted,background:T.surface,borderRadius:8,padding:"6px 12px",alignSelf:"center",border:`1px solid ${T.border}` }}>
          🔒 Phone numbers stay private until you choose to share them.
        </div>
        {msgs.length===0 && <div style={{ textAlign:"center",color:T.textMuted,fontSize:13,marginTop:30 }}>Say hello to start the conversation 👋</div>}
        {msgs.map((msg,i)=>{
          const d = msg.created_at ? new Date(msg.created_at) : null;
          const prevD = i>0 && msgs[i-1].created_at ? new Date(msgs[i-1].created_at) : null;
          const isNewDay = d && (!prevD || d.toDateString()!==prevD.toDateString());
          const dayLabel = d && (()=>{
            const today = new Date(), yest = new Date(); yest.setDate(today.getDate()-1);
            if(d.toDateString()===today.toDateString()) return "Today";
            if(d.toDateString()===yest.toDateString()) return "Yesterday";
            return d.toLocaleDateString([],{ day:"numeric",month:"short",year:d.getFullYear()!==today.getFullYear()?"numeric":undefined });
          })();
          const timeLabel = d ? d.toLocaleTimeString([],{ hour:"2-digit",minute:"2-digit" }) : "";
          return (
          <Fragment key={i}>
            {isNewDay && (
              <div style={{ textAlign:"center",color:T.textMuted,fontSize:11,fontWeight:700,margin:"6px 0" }}>{dayLabel}</div>
            )}
          <div style={{ display:"flex",justifyContent:msg.sender_phone==="system"?"center":msg.sender_phone===currentPhone?"flex-end":"flex-start" }}>
            {msg.sender_phone==="system"
              ? <div style={{ background:T.coralSoft,color:T.coral,borderRadius:10,padding:"8px 14px",maxWidth:"88%",fontSize:12,lineHeight:1.5,border:`1px solid ${T.coral}`,textAlign:"center" }}>{msg.message}</div>
              : <div style={{ background:msg.sender_phone===currentPhone?T.primary:T.card,color:msg.sender_phone===currentPhone?"#fff":T.text,borderRadius:msg.sender_phone===currentPhone?"16px 16px 4px 16px":"16px 16px 16px 4px",padding:msg.image_url?6:"10px 14px",maxWidth:"76%",fontSize:14,lineHeight:1.4,border:msg.sender_phone===currentPhone?"none":`1px solid ${T.border}` }}>
                  {msg.image_url ? (
                    <img src={msg.image_url} alt="" onClick={()=>setViewingImage(msg.image_url)} style={{ maxWidth:220,borderRadius:12,display:"block",cursor:"pointer" }} />
                  ) : msg.message?.includes("maps.google.com") ? (
                    <div>
                      <div>📍 {msg.sender_name} shared their location</div>
                      <a href={msg.message.match(/https:\/\/maps\.google[^\s]*/)?.[0]} target="_blank"
                        style={{ color:msg.sender_phone===currentPhone?"#FFD700":"#0066CC",fontWeight:700,fontSize:12,textDecoration:"underline" }}>
                        Open in Google Maps →
                      </a>
                    </div>
                  ) : msg.message}
                  {timeLabel && (
                    <div style={{ fontSize:10,opacity:0.7,marginTop:4,textAlign:"right",color:msg.sender_phone===currentPhone?"rgba(255,255,255,0.85)":T.textMuted }}>{timeLabel}{msg.sender_phone===currentPhone && (
                      <span style={{ marginLeft:5,fontWeight:800,opacity:1,color:msg.read===true?"#7DF9A8":"rgba(255,255,255,0.85)" }}>{msg.read===true?"✓✓":"✓"}</span>
                    )}</div>
                  )}
                </div>
            }
          </div>
          </Fragment>
          );
        })}
        {isBuyer && showPay && !/^(dm|status)-/.test(String(listing?.id||"")) && (
          <div style={{ background:T.successSoft,borderRadius:14,padding:14,border:`1.5px solid ${T.success}` }}>
            <div style={{ fontWeight:700,color:T.text,fontSize:14,marginBottom:4 }}>Ready to buy?</div>
            <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
              <button onClick={onCheckout} style={{ flex:1,padding:"10px 6px",background:T.success,color:"#fff",border:"none",borderRadius:10,fontSize:12,fontWeight:800,cursor:"pointer",minWidth:100 }}><Icon n="card" s={14} /> Pay Directly</button>
            </div>
          </div>
        )}
      </div>
      <div style={{ padding:"10px 16px 20px",background:T.card,borderTop:`1px solid ${T.border}` }}>
        {isBuyer && msgs.length>=2 && !showPay && (
          <div style={{ display:"flex",gap:6,marginBottom:8,overflowX:"auto" }}>
            {[
              { label:"💳 Pay Now",action:()=>setShowPay(true) },
              { label:"💬 Final price?",action:()=>setInput("What is your final price?") },
              { label:"📍 Share Location",action:()=>{
                if(!navigator.geolocation){ askNotice("Location not available on this device"); return; }
                navigator.geolocation.getCurrentPosition(async(pos)=>{
                  const { latitude:lat, longitude:lng } = pos.coords;
                  const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
                  await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:currentPhone, sender_name:currentName, message:`📍 ${currentName} shared their location: ${mapsUrl}`, read:false });
                  loadMsgs();
                }, ()=>askNotice("Please allow location access and try again."));
              }},
              { label:"📱 Share My Number",action:async()=>{ await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:"system", sender_name:"KaziApa", message:`📱 ${currentName} has shared their number: ${currentPhone}`, read:false }); loadMsgs(); } },
              { label:"💚 WhatsApp Seller",action:()=>{
                const wa = sellerPhone.startsWith("+") ? sellerPhone.replace("+","") : "254"+sellerPhone.replace(/^0/,"");
                const msg = encodeURIComponent(`Hi ${sellerName}, I found your listing "${listing?.title}" on KaziApa. Is it still available?`);
                window.open(`https://wa.me/${wa}?text=${msg}`,"_blank");
              }}
            ].map(q=>(
              <div key={q.label} onClick={q.action} style={{ background:q.label.includes("WhatsApp")?"#E8F8EF":q.label.includes("Location")?"#FFF3E0":T.surface, color:q.label.includes("WhatsApp")?"#25D366":q.label.includes("Location")?"#E65100":T.textMid, borderRadius:20,padding:"4px 12px",fontSize:11,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",border:`1px solid ${q.label.includes("WhatsApp")?"#25D366":q.label.includes("Location")?"#E65100":T.border}`,flexShrink:0 }}>{q.label}</div>
            ))}
          </div>
        )}
        {!isBuyer && msgs.length>=1 && (
          <div style={{ display:"flex",gap:6,marginBottom:8,overflowX:"auto" }}>
            {[
              { label:"📍 Share Location",action:()=>{
                if(!navigator.geolocation){ askNotice("Location not available on this device"); return; }
                navigator.geolocation.getCurrentPosition(async(pos)=>{
                  const { latitude:lat, longitude:lng } = pos.coords;
                  const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
                  await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:currentPhone, sender_name:currentName, message:`📍 ${currentName} shared their location: ${mapsUrl}`, read:false });
                  loadMsgs();
                }, ()=>askNotice("Please allow location access and try again."));
              }},
              { label:"📱 Share My Number",action:async()=>{ await sb.from("chats").insert({ listing_id:String(listing?.id||""), listing_title:listing?.title, buyer_phone:buyerPhone, buyer_name:buyerName, seller_phone:sellerPhone, seller_name:sellerName, sender_phone:"system", sender_name:"KaziApa", message:`📱 ${currentName} has shared their number: ${currentPhone}`, read:false }); loadMsgs(); } },
              { label:"💚 WhatsApp Buyer",action:()=>{
                const wa = buyerPhone.startsWith("+") ? buyerPhone.replace("+","") : "254"+buyerPhone.replace(/^0/,"");
                const msg = encodeURIComponent(`Hi ${buyerName}, thanks for your interest in "${listing?.title}" on KaziApa. How can I help you?`);
                window.open(`https://wa.me/${wa}?text=${msg}`,"_blank");
              }}
            ].map(q=>(
              <div key={q.label} onClick={q.action} style={{ background:q.label.includes("WhatsApp")?"#E8F8EF":q.label.includes("Location")?"#FFF3E0":T.surface, color:q.label.includes("WhatsApp")?"#25D366":q.label.includes("Location")?"#E65100":T.textMid, borderRadius:20,padding:"4px 12px",fontSize:11,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",border:`1px solid ${q.label.includes("WhatsApp")?"#25D366":q.label.includes("Location")?"#E65100":T.border}`,flexShrink:0 }}>{q.label}</div>
            ))}
          </div>
        )}
        <div style={{ display:"flex",gap:8 }}>
          <input type="file" accept="image/*" ref={chatImgRef} onChange={sendImage} style={{ display:"none" }} />
          <button onClick={()=>chatImgRef.current?.click()} disabled={sendingImage} style={{ width:44,height:44,borderRadius:"50%",background:T.surface,border:`1px solid ${T.border}`,color:T.textMid,fontSize:18,cursor:sendingImage?"default":"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
            {sendingImage ? "⏳" : "📷"}
          </button>
          <input value={input} onChange={e=>setInput(e.target.value)} placeholder="Type a message..."
            style={{ flex:1,padding:"11px 15px",borderRadius:24,border:`1px solid ${T.border}`,fontSize:14,outline:"none",background:T.card,color:T.text }}
            onKeyDown={e=>{ if(e.key==="Enter") send(); }} />
          <button onClick={send} style={{ width:44,height:44,borderRadius:"50%",background:T.primary,border:"none",color:"#fff",fontSize:20,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>↑</button>
        </div>
      </div>

      {/* Full-screen in-app photo viewer — replaces window.open() so tapping a
          chat photo never leaves KaziApa or exposes the raw Supabase storage URL */}
      {viewingImage && (
        <div onClick={()=>setViewingImage(null)} style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center" }}>
          <button onClick={()=>setViewingImage(null)} style={{ position:"absolute",top:16,right:16,width:40,height:40,borderRadius:"50%",background:"rgba(255,255,255,0.15)",border:"none",color:"#fff",fontSize:20,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}>✕</button>
          <img src={viewingImage} alt="" onClick={e=>e.stopPropagation()} style={{ maxWidth:"92%",maxHeight:"85%",objectFit:"contain",borderRadius:8 }} />
        </div>
      )}
    </div>
  );
}

// ─── MY CHATS LIST ────────────────────────────────────────────────────────────
function ChatsList({ phone, onOpenChat, onBack }) {
  const cacheKey = "kaziapa_chats_"+phone;
  const cached = (()=>{ try { const c = JSON.parse(localStorage.getItem(cacheKey)||"null"); return Array.isArray(c)&&c.length ? c : null; } catch(e){ return null; } })();
  const [threads, setThreads] = useState(cached||[]);
  const [loading, setLoading] = useState(!cached);
  const [avatarMap, setAvatarMap] = useState({});
  const [loadErr, setLoadErr] = useState(false);

  useEffect(()=>{ load(); },[]);
  useEffect(()=>{ const h=()=>load(); window.addEventListener("kaziapa-refresh",h); return ()=>window.removeEventListener("kaziapa-refresh",h); },[]);

  async function load() {
    if(!threads.length) setLoading(true);
    setLoadErr(false);
    let data = null;
    try {
      const res = await Promise.race([
        sb.from("chats").select("listing_id,listing_title,buyer_phone,buyer_name,seller_phone,seller_name,message,created_at,sender_phone,read").or(`buyer_phone.eq.${phone},seller_phone.eq.${phone}`).order("created_at",{ ascending:false }).limit(300),
        new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),15000))
      ]);
      if(res.error) throw res.error;
      data = res.data;
    } catch(e) {
      if(!threads.length) setLoadErr(true);
      setLoading(false); return;
    }
    const seen = new Set(); const list = []; const unreadBy = {};
    (data||[]).forEach(m=>{
      const key = m.listing_id+"_"+m.buyer_phone;
      if(m.read===false && m.sender_phone!==phone && m.sender_phone!=="system") unreadBy[key] = (unreadBy[key]||0)+1;
    });
    (data||[]).forEach(m=>{
      const key = m.listing_id+"_"+m.buyer_phone;
      if(!seen.has(key)) { seen.add(key); list.push({ ...m, unread: unreadBy[key]||0 }); }
    });
    setThreads(list);
    setLoading(false);
    try { localStorage.setItem(cacheKey, JSON.stringify(list.slice(0,40))); } catch(e) {}
    const others = [...new Set(list.map(t=>t.buyer_phone===phone?t.seller_phone:t.buyer_phone).filter(Boolean))];
    if(others.length) {
      const { data:users } = await sb.from("users").select("phone,avatar_url").in("phone",others);
      const map = {}; (users||[]).forEach(u=>{ if(u.avatar_url) map[u.phone]=u.avatar_url; });
      setAvatarMap(map);
    }
  }

  return (
    <div>
      <BackHeader title="My Chats" onBack={onBack} right={<span role="button" aria-label="Refresh chats" onClick={load} style={{ color:"#fff",fontSize:22,cursor:"pointer",padding:"0 6px",lineHeight:1 }}>↻</span>} />
      <div style={{ padding:16 }}>
        {loading ? <ChatSkeleton count={4} />
        : loadErr ? <StateMessage tone="error" icon="📡" title="Couldn't load your chats." text="Check your connection and try again." actionLabel="Retry" onAction={load} />
        : threads.length===0 ? <StateMessage icon="💬" title="No chats yet." text="When you message a seller or buyer, your chats will show up here." />
        : threads.map((t,i)=>{
            const isBuyer = t.buyer_phone===phone;
            const otherName = isBuyer ? t.seller_name : t.buyer_name;
            const otherPhone = isBuyer ? t.seller_phone : t.buyer_phone;
            const otherAvatar = avatarMap[otherPhone];
            const isUnread = (t.unread||0) > 0;
            return (
              <div key={i} onClick={()=>onOpenChat(t)} style={{ background:isUnread?T.primarySoft:T.card,borderRadius:14,padding:14,marginBottom:10,border:isUnread?`1.5px solid ${T.primary}`:`1px solid ${T.border}`,cursor:"pointer",display:"flex",alignItems:"center",gap:12 }}>
                <div style={{ width:42,height:42,borderRadius:"50%",background:T.primary,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,overflow:"hidden",flexShrink:0 }}>
                  {otherAvatar ? <img src={otherAvatar} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} /> : otherName?.[0]}
                </div>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontWeight:isUnread?900:700,color:T.text,fontSize:14 }}>{otherName}</div>
                  <div style={{ fontSize:12,fontWeight:700,color:T.primary,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>📦 {t.listing_title}</div>
                  <div style={{ fontSize:12,fontWeight:isUnread?800:400,color:isUnread?T.text:T.textMid,marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{t.sender_phone===phone ? "You: " : ""}{t.message}</div>
                </div>
                {isUnread && (
                  <div style={{ minWidth:22,height:22,borderRadius:11,background:T.primary,color:"#fff",fontSize:11,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 6px",flexShrink:0 }}>{t.unread>9?"9+":t.unread}</div>
                )}
              </div>
            );
          })
        }
      </div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function KaziApa() {
  // Stay logged in — check localStorage on first load
  const getSaved = (key, def="") => { try { const s=localStorage.getItem("kaziapa_user"); return s?JSON.parse(s)[key]||def:def; } catch(e){ return def; } };

  const [authStep,setAuthStep]   = useState(()=>{
    try {
      const saved = localStorage.getItem("kaziapa_user");
      if(saved) { const u=JSON.parse(saved); if(u.phone&&u.name) return RELOGIN ? "phone" : "app"; }
      // First time visitor — show splash
      const seen = localStorage.getItem("kaziapa_onboarded");
      if(!seen) return "_splash";
    } catch(e) {}
    return "phone";
  });
  const [phone,setPhone]         = useState(()=>getSaved("phone"));
  const [otp,setOtp]             = useState(["","","","","",""]);
  const [otpLoading,setOtpLoading] = useState(false);
  const [otpError,setOtpError]   = useState("");
  const [userName,setUserName]   = useState(()=>getSaved("name"));
  const [userTown,setUserTown]   = useState(()=>getSaved("town"));
  const [userAvatar,setUserAvatar] = useState(()=>getSaved("avatar"));
  const [avatarUploading,setAvatarUploading] = useState(false);
  const [agreedPrivacy,setAgreedPrivacy] = useState(RELOGIN);
  const [reloginNotice,setReloginNotice] = useState(RELOGIN);
  const [showPrivacy,setShowPrivacy]     = useState(false);
  const [showTerms,setShowTerms]         = useState(false);
  const [unreadCount,setUnreadCount]     = useState(0);
  const [blockedUsers,setBlockedUsers]   = useState([]);
  const [notifications,setNotifications] = useState([]);
  const [showNotifs,setShowNotifs]       = useState(false);
  const [lang,setLang]           = useState(()=>{ try { return localStorage.getItem("kaziapa_lang")||"en"; } catch(e) { return "en"; } });
  useEffect(()=>{ try { localStorage.setItem("kaziapa_lang",lang); } catch(e) {} },[lang]);
  // Token ran out while the app was in the background: ask for a fresh code instead of failing silently.
  useEffect(()=>{
    function onVisible() {
      if(document.visibilityState!=="visible") return;
      if(authStep==="app" && phone && !getLoginToken()) { setReloginNotice(true); setAgreedPrivacy(true); setOtp(["","","","","",""]); setAuthStep("phone"); }
    }
    document.addEventListener("visibilitychange", onVisible);
    return ()=>document.removeEventListener("visibilitychange", onVisible);
  },[authStep, phone]);

  // Keep people logged in: when the login token has under 20 days left, swap it for a fresh one (at most once every 6 hours).
  const lastRefreshRef = useRef(0);
  useEffect(()=>{
    if(authStep!=="app") return;
    async function refreshToken() {
      try {
        const now = Math.floor(Date.now()/1000);
        if(now - lastRefreshRef.current < 6*3600) return;
        const t = JSON.parse(localStorage.getItem("kaziapa_token") || "null");
        if(!t || !t.token || !t.exp || t.exp <= now + 60) return;       // none, or too late: the sign-in screen handles it
        if(t.exp - now > 20*24*3600) return;                              // still plenty of time left
        lastRefreshRef.current = now;
        const res = await fetch("/api/refresh-token", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:t.token }) });
        const d = await res.json();
        if(d.success && d.token) localStorage.setItem("kaziapa_token", JSON.stringify({ token:d.token, exp:d.tokenExpiresAt }));
      } catch(e) {}
    }
    refreshToken();
    function onVis() { if(document.visibilityState==="visible") refreshToken(); }
    document.addEventListener("visibilitychange", onVis);
    return ()=>document.removeEventListener("visibilitychange", onVis);
  },[authStep]);
  const SAFE_SCREENS = ["home","browse","requests","post","profile","chats","kiosk","kiosks","myListings","guidelines","privacy","terms","about","admin","housing","orders","nitume","market","pool","mtumba","baleprices"];
  // Note: "marketProfile" is intentionally NOT in SAFE_SCREENS — it depends on
  // activeMarket, which isn't safe to restore blindly after a raw page refresh.
  // Note: "rentTracker" is intentionally NOT in SAFE_SCREENS — like "chat" and
  // "checkout", it depends on data (tenancies) that isn't safe to restore blindly
  // after a raw page refresh, matching the existing pattern for data-dependent screens.
  const [screen,setScreen]       = useState(()=>{
    try { const s = sessionStorage.getItem("kaziapa_screen"); return (s && SAFE_SCREENS.includes(s)) ? s : "home"; } catch(e) { return "home"; }
  });
  const [town,setTown]           = useState("All");
  const [locatingMe,setLocatingMe] = useState(false);
  const [userCoords,setUserCoords] = useState(null);
  const [nearMeActive,setNearMeActive] = useState(false);
  const [catFilter,setCatFilter] = useState(null);
  const [search,setSearch]       = useState("");
  const [listings,setListings]   = useState(()=>{ try { return JSON.parse(localStorage.getItem("kaziapa_listings_cache")||"[]"); } catch(e) { return []; } });
  const [activeListing,setActiveListing] = useState(null);
  const [browseTab,setBrowseTab] = useState("listings");
  const [checkStep,setCheckStep] = useState(1);
  const [showBoostOptions,setShowBoostOptions] = useState(false);
  const [boosting,setBoosting] = useState(false);
  const [freeBoosts,setFreeBoosts] = useState(0);
  const [showUpgrade,setShowUpgrade] = useState(false);
  const [upgrading,setUpgrading] = useState(false);
  const [userPlan,setUserPlan]   = useState("free");
  const [activeThread,setActiveThread] = useState(null);
  const [activeNav,setActiveNav] = useState(()=>{
    try { return sessionStorage.getItem("kaziapa_nav") || "home"; } catch(e) { return "home"; }
  });
  const [toast,setToast]         = useState(null);
  const [loading,setLoading]     = useState(false);
  const [listingsErr,setListingsErr] = useState(false);
  const [requests,setRequests]   = useState([]);
  const [conciergeTxt,setConciergeTxt] = useState("");
  const conciergeBusy = useRef(false);
  const [conciergeTown,setConciergeTown] = useState("");
  const [conciergeDone,setConciergeDone] = useState(false);

  // Post form
  const [postTitle,setPostTitle]   = useState("");
  const [postPrice,setPostPrice]   = useState("");
  const [postDesc,setPostDesc]     = useState("");
  const [postCat,setPostCat]       = useState("mitumba");
  const [postMarketId,setPostMarketId] = useState(null);
  const [postMarketName,setPostMarketName] = useState("");
  const [postTown,setPostTown]     = useState("");
  const [postLat,setPostLat]       = useState(null);
  const [postLng,setPostLng]       = useState(null);
  const [postLocating,setPostLocating] = useState(false);
  const [postPhotos,setPostPhotos] = useState([]);
  const [postBoost,setPostBoost]   = useState(false);
  // AI helper
  const [aiBusy,setAiBusy]       = useState(false);
  const [aiDraft,setAiDraft]     = useState(null);
  const [aiSearchBusy,setAiSearchBusy] = useState(false);
  const [aiTerms,setAiTerms]     = useState(null);
  const [aiMaxPrice,setAiMaxPrice] = useState(null);
  const [aiLabel,setAiLabel]     = useState("");
  const aiWasOn = useRef(false);
  const [posting,setPosting]       = useState(false);

  function showToast(msg,type="success") { setToast({ msg,type }); setTimeout(()=>setToast(null),2800); }
  const [showExitConfirm,setShowExitConfirm] = useState(false);
  const [showLogoutConfirm,setShowLogoutConfirm] = useState(false);
  const [nitumeAvailable, setNitumeAvailable] = useState(false);
  const [activeMarket, setActiveMarket] = useState(null);
  const [hoodNavState, setHoodNavState] = useState({ view:"root", county:null, town:null, search:"" });
  const [planStatus, setPlanStatus] = useState(null);
  const navHistoryRef = useRef([]);
  const [listingFromChat,setListingFromChat] = useState(false);
  const exitingRef = useRef(false);
  function nav(s,key) {
    if (s !== screen) navHistoryRef.current.push({ s: screen, key: activeNav });
    if (s !== "listing") setListingFromChat(false);
    if (s !== "thread") setChatDraft("");
    setScreen(s); if(key) setActiveNav(key);
  }

  useEffect(()=>{
    try {
      if (SAFE_SCREENS.includes(screen)) sessionStorage.setItem("kaziapa_screen", screen);
      else if (screen==="thread") sessionStorage.setItem("kaziapa_screen", "chats");
      sessionStorage.setItem("kaziapa_nav", activeNav);
    } catch(e) {}
  },[screen,activeNav]);

  // Handle Android back button — returns to the actual previous screen, not always Home
  useEffect(()=>{
    if(authStep!=="app") return;
    window.history.pushState({ kaziapa:true }, "");
    function handlePop(e) {
      if(exitingRef.current) return; // user confirmed exit — let this back-navigation actually close the app
      if(navHistoryRef.current.length > 0) {
        const prev = navHistoryRef.current.pop();
        // Hardware back was leaving activeThread populated after backing out of
        // a chat, since (unlike the in-app Back arrow) this path never ran the
        // screen's own cleanup — leaving My Chats unable to render (it only
        // shows when activeThread is empty) and appearing as a blank screen.
        if (prev.s !== "thread") setActiveThread(null);
        setListingFromChat(false);
        setChatDraft("");
        setScreen(prev.s); setActiveNav(prev.key);
        window.history.pushState({ kaziapa:true }, "");
      } else if(screen !== "home") {
        setActiveThread(null);
        setScreen("home"); setActiveNav("home");
        window.history.pushState({ kaziapa:true }, "");
      } else {
        // window.confirm() is unreliable in installed standalone PWAs on Android —
        // show our own styled confirm modal instead.
        setShowExitConfirm(true);
        window.history.pushState({ kaziapa:true }, "");
      }
    }
    window.addEventListener("popstate", handlePop);
    return ()=>window.removeEventListener("popstate", handlePop);
  },[screen, authStep]);

  // Collapsible bottom nav — hides on scroll-down (more screen room while
  // browsing a long list), reappears on scroll-up or near the very top.
  const [navVisible, setNavVisible] = useState(true);
  useEffect(()=>{
    if(authStep!=="app") return;
    let lastY = window.scrollY;
    function onScroll() {
      const y = window.scrollY;
      if(y < 40) { setNavVisible(true); }
      else if(y > lastY + 4) { setNavVisible(false); }
      else if(y < lastY - 4) { setNavVisible(true); }
      lastY = y;
    }
    window.addEventListener("scroll", onScroll, { passive:true });
    return ()=>window.removeEventListener("scroll", onScroll);
  },[authStep]);

  // Web Push — ask permission once and save the subscription against this
  // phone number, so notify-message.js can reach this device for free
  // instead of falling back to a paid SMS. Safe to run every app load:
  // Notification.requestPermission() only actually prompts the user once
  // (it just returns the existing decision on later calls), and re-saving
  // the same subscription is harmless (upserted by endpoint).
  useEffect(()=>{
    if(authStep!=="app" || !phone) return;
    (async()=>{
      try {
        if(!("serviceWorker" in navigator) || !("PushManager" in window)) return;
        if(Notification.permission === "denied") return;

        const permission = await Notification.requestPermission();
        if(permission !== "granted") return;

        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if(!sub) {
          const VAPID_PUBLIC_KEY = "BJQ5822-glkiTYsjuMcHifyMkY_2jx4T1D5j1H1r0cRIBb2lUJzfRwCxdnH_KhJr5WETl98FZA-p7YaQKN8gAQk";
          const padding = "=".repeat((4 - VAPID_PUBLIC_KEY.length % 4) % 4);
          const base64 = (VAPID_PUBLIC_KEY + padding).replace(/-/g,"+").replace(/_/g,"/");
          const rawData = atob(base64);
          const appServerKey = new Uint8Array(rawData.length);
          for(let i=0;i<rawData.length;i++) appServerKey[i] = rawData.charCodeAt(i);

          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey,
          });
        }

        await fetch("/api/save-push-subscription", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token:getLoginToken(), subscription: sub.toJSON() }),
        }).catch(()=>{});
      } catch(err) {
        // Notification permission dismissed, unsupported browser, etc. — SMS
        // fallback in notify-message.js still covers this user either way.
      }
    })();
  },[authStep, phone]);

  // Load listings from Supabase
  useEffect(()=>{
    if(authStep!=="app") return;
    loadListings();
    loadRequests();
    loadBlockedUsers();
    loadNotifications();
    checkBanned();
  },[authStep,town,catFilter]);

  // Reload the Browse list when a smart search is applied or cleared
  useEffect(()=>{
    if(authStep!=="app" || !aiWasOn.current) return;
    if(!aiTerms) aiWasOn.current = false;
    loadListings();
  },[aiTerms]);

  async function deleteMyAccount() {
    if(!await askConfirm("Delete your KaziApa account? Your profile, listings, statuses, chats and photos will be permanently removed. This cannot be undone.", { okLabel:"Continue" })) return;
    const word = await askPrompt("Type DELETE to confirm", { okLabel:"Delete my account" });
    if(!word || word.trim().toUpperCase() !== "DELETE") { if(word) showToast("Not deleted: you must type DELETE","error"); return; }
    const tok = getLoginToken();
    if(!tok) { askNotice("Please log out, log in again with your SMS code, then try again."); return; }
    showToast("Deleting your account... please wait");
    try {
      const res = await fetch("/api/delete-account", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:tok, confirm:"DELETE" }) });
      const d = await res.json().catch(()=>({}));
      if(!d.success) { askNotice(d.error || "Could not delete your account. Please try again."); return; }
      localStorage.removeItem("kaziapa_user"); localStorage.removeItem("kaziapa_token");
      sessionStorage.removeItem("kaziapa_screen"); sessionStorage.removeItem("kaziapa_nav");
      navHistoryRef.current=[]; setAuthStep("phone"); setUserName(""); setPhone(""); setOtp(["","","","","",""]);
      showToast("Your account has been deleted.");
    } catch(e) { askNotice("No connection. Please try again."); }
  }

  async function checkBanned() {
    if(!phone) return;
    const { data } = await sb.from("users").select("banned").eq("phone",phone).single();
    if(data?.banned) {
      localStorage.removeItem("kaziapa_user"); localStorage.removeItem("kaziapa_token");
      sessionStorage.removeItem("kaziapa_screen"); sessionStorage.removeItem("kaziapa_nav");
      setAuthStep("phone"); setUserName(""); setPhone(""); setOtp(["","","","","",""]);
      showToast("Your account has been suspended. Contact hello@kaziapa.co.ke for help.","error");
    }
  }

  useEffect(()=>{
    if(screen!=="profile" || !phone) return;
    (async ()=>{
      const { data } = await sb.from("users").select("nitume_available,chat_unlimited_until,chat_plan_tier,is_verified,verified_expires_at,free_boosts_remaining,avatar_url,availability,availability_updated_at").eq("phone",phone).single();
      setNitumeAvailable(!!data?.nitume_available);
      setPlanStatus(data||null);
      setMyAvail(data?.availability ? { availability:data.availability, availability_updated_at:data.availability_updated_at } : null);
      if(data?.avatar_url && data.avatar_url!==userAvatar) {
        setUserAvatar(data.avatar_url);
        const saved = JSON.parse(localStorage.getItem("kaziapa_user")||"{}");
        localStorage.setItem("kaziapa_user", JSON.stringify({ ...saved, avatar:data.avatar_url }));
      }
    })();
  },[screen]);

  async function toggleNitumeAvailability() {
    const next = !nitumeAvailable;
    await sb.from("users").update({ nitume_available:next }).eq("phone",phone);
    setNitumeAvailable(next);
    showToast(next ? "You're now listed as available for Nitume jobs! 🛍️" : "Removed from Nitume availability.");
  }

  async function loadBlockedUsers() {
    if(!phone) return;
    const { data } = await sb.from("blocked_users").select("blocked_phone").eq("blocker_phone", phone);
    setBlockedUsers((data||[]).map(b=>b.blocked_phone));
  }

  async function blockUser(targetPhone, targetName) {
    if(await askConfirm(`Block ${targetName}? They won't be able to message you.`)) {
      await sb.from("blocked_users").upsert({ blocker_phone:phone, blocked_phone:targetPhone, blocked_name:targetName });
      setBlockedUsers(prev=>[...prev, targetPhone]);
      showToast(`${targetName} has been blocked.`);
    }
  }

  async function loadNotifications() {
    if(!phone) return;
    const { data } = await sb.from("notifications").select("*").eq("recipient_phone", phone).order("created_at",{ ascending:false }).limit(20);
    setNotifications(data||[]);
  }

  async function markNotifsRead() {
    await sb.from("notifications").update({ read:true }).eq("recipient_phone", phone).eq("read", false);
    setNotifications(prev=>prev.map(n=>({ ...n, read:true })));
  }

  // Poll unread messages every 10 seconds
  useEffect(()=>{
    if(authStep!=="app" || !phone) return;
    async function checkUnread() {
      const { data } = await sb.from("chats").select("id,read,sender_phone")
        .or(`buyer_phone.eq.${phone},seller_phone.eq.${phone}`)
        .eq("read", false)
        .neq("sender_phone", phone)
        .limit(99);
      setUnreadCount((data||[]).length);
    }
    checkUnread();
    const interval = setInterval(checkUnread, 10000);
    // Bell alerts (new order, payment confirmed, ratings...) refresh every 30 seconds too
    const bellInterval = setInterval(loadNotifications, 30000);
    return ()=>{ clearInterval(interval); clearInterval(bellInterval); };
  },[authStep, phone]);

  async function loadListings() {
    setListingsErr(false);
    try {
      await Promise.race([ loadListingsInner(), new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),20000)) ]);
    } catch(e) {
      setListingsErr(true); setLoading(false);
    }
  }
  async function loadListingsInner() {
    setLoading(true);
    if(nearMeActive && userCoords) {
      // True distance sort: pull listings that have coordinates, rank by real distance.
      let q = sb.from("listings").select("*").not("lat","is",null).not("lng","is",null)
        .order("featured",{ ascending:false }).order("created_at",{ ascending:false }).limit(300);
      if(catFilter) q = q.eq("category",catFilter);
      else q = q.not("category","in","(kazi,fundi,usafiri)");
      if(search) q = q.or(`title.ilike.%${search}%,town.ilike.%${search}%`);
      const { data, error } = await q;
      if(error) throw error;
      const withDist = (data||[]).map(l=>({ ...l, _distanceKm: distanceKm(userCoords.lat,userCoords.lng,l.lat,l.lng) }))
        .sort((a,b)=>a._distanceKm-b._distanceKm).slice(0,50);
      setListings(withDist);
      setLoading(false);
      return;
    }
    let q = sb.from("listings").select("*").order("featured",{ ascending:false }).order("created_at",{ ascending:false });
    if(town!=="All") q = q.ilike("town",`%${town}%`);
    if(catFilter) q = q.eq("category",catFilter);
    else q = q.not("category","in","(kazi,fundi,usafiri)");
    if(search) q = q.or(`title.ilike.%${search}%,town.ilike.%${search}%`);
    if(aiTerms && aiTerms.length) {
      const ors = aiTerms.map(cleanKeyword).filter(Boolean).flatMap(k=>[`title.ilike.%${k}%`,`description.ilike.%${k}%`]).join(",");
      if(ors) q = q.or(ors);
    }
    const { data:rawRows, error } = await q.limit(aiTerms ? 100 : 50);
    if(error) throw error;
    let data = rawRows;
    if(aiTerms && aiMaxPrice) data = (rawRows||[]).filter(l=>{ const pn = listingPriceNumber(l); return !(pn>0) || pn<=aiMaxPrice; });
    setListings(data||[]);
    if(data && town==="All" && !catFilter && !search && !aiTerms) {
      try { localStorage.setItem("kaziapa_listings_cache", JSON.stringify(data.slice(0,20))); } catch(e) {}
    }
    setLoading(false);
  }

  // Detects the user's current GPS position and sorts listings by real distance.
  // Falls back to matching the reverse-geocoded town name if too few listings have coordinates yet.
  function findNearMe() {
    if(aiTerms) aiClear();
    if(!navigator.geolocation) { showToast("Location isn't available on this device","error"); return; }
    setLocatingMe(true);
    navigator.geolocation.getCurrentPosition(async(pos)=>{
      const { latitude, longitude } = pos.coords;
      setUserCoords({ lat:latitude, lng:longitude });
      setNearMeActive(true);
      setSearch("");
      try {
        let q = sb.from("listings").select("id,lat,lng").not("lat","is",null).not("lng","is",null).limit(300);
        const { data } = await q;
        if((data||[]).length >= 3) {
          setTown("All");
          await loadListingsNear({ lat:latitude, lng:longitude });
          showToast("Showing listings sorted by distance from you","success");
        } else {
          // Not enough sellers have shared exact location yet — fall back to town name.
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=14&addressdetails=1`);
          const geo = await res.json();
          const addr = geo.address||{};
          const place = addr.town||addr.city||addr.suburb||addr.village||addr.county||addr.state_district||"";
          setNearMeActive(false);
          if(place) {
            setTown(place);
            setTimeout(loadListings,300);
            showToast(`Showing listings near ${place}`,"success");
          } else {
            showToast("Couldn't detect your town — try typing it instead","error");
          }
        }
      } catch(e) {
        showToast("Couldn't detect your location — check your connection","error");
      } finally {
        setLocatingMe(false);
      }
    }, ()=>{ setLocatingMe(false); showToast("Location permission denied","error"); }, { timeout:10000, enableHighAccuracy:true });
  }

  // ── OTP resend cooldown ──────────────────────────────────────────────────
  const [resendLeft,setResendLeft] = useState(0);
  const [resendBusy,setResendBusy] = useState(false);
  useEffect(()=>{
    if(resendLeft<=0) return;
    const t = setTimeout(()=>setResendLeft(l=>l-1),1000);
    return ()=>clearTimeout(t);
  },[resendLeft]);

  // ── Availability, last-active and 24-hour statuses ───────────────────────
  const [statuses,setStatuses] = useState([]);
  const [chatDraft,setChatDraft] = useState("");
  // For listings with a price range ("From 5000-25000") the buyer types the amount agreed in chat
  const [agreedAmount,setAgreedAmount] = useState("");
  useEffect(()=>{ setAgreedAmount(""); },[activeListing?.id]);
  const checkoutAmount = listingPriceNumber(activeListing) > 0 ? listingPriceNumber(activeListing) : (Number(agreedAmount) || 0);
  const [presenceTick,setPresenceTick] = useState(0);
  const [statusOpen,setStatusOpen] = useState(null);   // seller_phone of the group being viewed
  const [showStatusComposer,setShowStatusComposer] = useState(false);
  const [seenStatus,setSeenStatus] = useState(()=>{ try { return JSON.parse(localStorage.getItem("kaziapa_seen_status")||"[]"); } catch(e) { return []; } });
  const [myAvail,setMyAvail] = useState(null);
  const hiddenStatus = () => { try { return JSON.parse(localStorage.getItem("kaziapa_hidden_status")||"[]"); } catch(e) { return []; } };
  async function loadStatuses() {
    try {
      const { data, error } = await sb.from("statuses").select("*").gt("expires_at", new Date().toISOString()).lt("reports",3).order("created_at",{ ascending:false }).limit(80);
      if(error) return;
      const hid = hiddenStatus();
      setStatuses((data||[]).filter(x=>!hid.includes(x.id)));
    } catch(e) {}
  }
  useEffect(()=>{
    if(authStep!=="app" || screen!=="home") return;
    loadStatuses();
    const h = ()=>loadStatuses();
    window.addEventListener("kaziapa-refresh", h);
    return ()=>window.removeEventListener("kaziapa-refresh", h);
  },[authStep, screen]);
  // Availability of the sellers shown in the listing cards
  useEffect(()=>{
    const phones = [...new Set((listings||[]).map(l=>l.seller_phone).filter(Boolean))].slice(0,150);
    if(!phones.length) return;
    let on = true;
    (async ()=>{
      try {
        const { data } = await sb.from("users").select("phone,availability,availability_updated_at").in("phone", phones);
        if(!on || !data) return;
        const m = { ...presenceStore.map };
        data.forEach(u=>{ m[u.phone] = u; });
        presenceStore.map = m;
        setPresenceTick(t=>t+1);
      } catch(e) {}
    })();
    return ()=>{ on = false; };
  },[listings]);
  // "Active X ago": update at most once an hour
  useEffect(()=>{
    if(authStep!=="app" || !phone) return;
    try {
      const last = Number(localStorage.getItem("kaziapa_active_ping")||0);
      if(Date.now()-last < 3600000) return;
      sb.from("users").update({ last_active:new Date().toISOString() }).eq("phone",phone).then(()=>{ try { localStorage.setItem("kaziapa_active_ping", String(Date.now())); } catch(e) {} });
    } catch(e) {}
  },[authStep, phone]);
  async function setAvailability(key) {
    const at = new Date().toISOString();
    const { error } = await sb.from("users").update({ availability:key, availability_updated_at:at }).eq("phone",phone);
    if(error) { showToast("Couldn't update. Try again.","error"); return; }
    setMyAvail({ availability:key, availability_updated_at:at });
    showToast(`${AVAIL[key].dot} ${AVAIL[key].label}`);
  }
  const markSeen = (id) => setSeenStatus(prev=>{
    if(prev.includes(id)) return prev;
    const next = [...prev, id].slice(-300);
    try { localStorage.setItem("kaziapa_seen_status", JSON.stringify(next)); } catch(e) {}
    return next;
  });
  // group statuses by seller, own first, then sellers with unseen items, then newest
  const statusGroups = (()=>{
    const map = new Map();
    for(const st of statuses) {
      if(!map.has(st.seller_phone)) map.set(st.seller_phone, { seller_phone:st.seller_phone, seller_name:st.seller_name, seller_avatar:st.seller_avatar, town:st.town, items:[] });
      map.get(st.seller_phone).items.push(st);
    }
    const arr = [...map.values()].map(g=>({ ...g, items:[...g.items].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)) }));
    const unseen = g => g.items.some(i=>!seenStatus.includes(i.id));
    const sameTown = g => !!(g.town && userTown && g.town===userTown);
    arr.sort((a,b)=> (b.seller_phone===phone)-(a.seller_phone===phone) || (sameTown(b)-sameTown(a)) || (unseen(b)-unseen(a)) || (Date.parse(b.items[b.items.length-1].created_at)-Date.parse(a.items[a.items.length-1].created_at)));
    return arr;
  })();

  // ── Pull-to-refresh (Home, Browse, My Chats) ─────────────────────────────
  const [ptrPull,setPtrPull] = useState(0);
  const [ptrRefreshing,setPtrRefreshing] = useState(false);
  const ptrBusyRef = useRef(false);
  const checkoutBusyRef = useRef(false);
  const [confirmDlg,setConfirmDlg] = useState(null);
  const [reportedIds,setReportedIds] = useState(()=>{ try { return JSON.parse(localStorage.getItem("kaziapa_reported")||"[]"); } catch(e) { return []; } });
  const markReported = (id, title) => setReportedIds(prev=>{
    const next = prev.includes(String(id)) ? prev : [...prev, String(id)];
    try { localStorage.setItem("kaziapa_reported", JSON.stringify(next.slice(-300))); } catch(e) {}
    try {
      const m = JSON.parse(localStorage.getItem("kaziapa_reported_at")||"{}");
      if(!m[String(id)]) m[String(id)] = new Date().toISOString();
      localStorage.setItem("kaziapa_reported_at", JSON.stringify(m));
      if(title) { const t = JSON.parse(localStorage.getItem("kaziapa_reported_titles")||"{}"); t[String(id)] = title; localStorage.setItem("kaziapa_reported_titles", JSON.stringify(t)); }
    } catch(e) {}
    return next;
  });
  // When a listing this user reported no longer exists (admin removed it), tell them the outcome once.
  useEffect(()=>{
    if(authStep!=="app" || !phone) return;
    (async ()=>{
      try {
        const ids = JSON.parse(localStorage.getItem("kaziapa_reported")||"[]").slice(-30);
        if(!ids.length) return;
        const { data, error } = await sb.from("listings").select("id").in("id", ids);
        if(error || !data) return;
        const alive = new Set(data.map(x=>String(x.id)));
        const handled = JSON.parse(localStorage.getItem("kaziapa_reported_gone")||"[]");
        const fresh = ids.filter(i=>!alive.has(String(i)) && !handled.includes(String(i)));
        if(!fresh.length) return;
        localStorage.setItem("kaziapa_reported_gone", JSON.stringify([...handled, ...fresh].slice(-300)));
        const titles = JSON.parse(localStorage.getItem("kaziapa_reported_titles")||"{}");
        for(const id of fresh) {
          const t = titles[String(id)];
          await sb.from("notifications").insert({ recipient_phone:phone, icon:"✅", read:false, title:"Report reviewed — listing removed", body:`The listing you reported${t?` ("${t}")`:""} is no longer on KaziApa. Thank you for helping keep the community safe.` });
        }
        showToast(fresh.length>1 ? `${fresh.length} listings you reported were removed. Thank you!` : "A listing you reported was removed. Thank you!");
      } catch(e) {}
    })();
  },[authStep, phone]);
  // "none" | "pending" | "dismissed" — dismissed once the admin reviewed the listing after this user reported it
  const reportState = (l) => {
    if(!l || !reportedIds.includes(String(l.id))) return "none";
    let at = 0;
    try { at = Date.parse(JSON.parse(localStorage.getItem("kaziapa_reported_at")||"{}")[String(l.id)]) || 0; } catch(e) {}
    const dismissed = l.report_dismissed_at ? Date.parse(l.report_dismissed_at) : 0;
    return dismissed > at ? "dismissed" : "pending";
  };
  useEffect(()=>{
    if(authStep!=="app" || !["home","browse","chats"].includes(screen)) { setPtrPull(0); return; }
    try { document.documentElement.style.overscrollBehaviorY = "none"; } catch(e) {}
    let startY = null, pulling = false, pull = 0;
    const onStart = e => {
      if(window.scrollY>0 || ptrBusyRef.current || e.touches.length!==1) { startY = null; return; }
      startY = e.touches[0].clientY; pulling = false; pull = 0;
    };
    const onMove = e => {
      if(startY==null) return;
      const dy = e.touches[0].clientY - startY;
      if(window.scrollY>0) { startY = null; pulling = false; setPtrPull(0); return; }
      if(dy<=0) { if(pulling) { pulling = false; pull = 0; setPtrPull(0); } return; }
      pulling = true; pull = Math.min(dy*0.5, 90); setPtrPull(pull);
    };
    const onEnd = async () => {
      const trigger = pulling && pull>=60;
      startY = null; pulling = false; pull = 0;
      if(!trigger) { setPtrPull(0); return; }
      ptrBusyRef.current = true; setPtrRefreshing(true); setPtrPull(0);
      window.dispatchEvent(new Event("kaziapa-refresh"));
      try { if(screen==="home" || screen==="browse") await loadListings(); } catch(e) {}
      await new Promise(r=>setTimeout(r,700));
      ptrBusyRef.current = false; setPtrRefreshing(false);
    };
    document.addEventListener("touchstart", onStart, { passive:true });
    document.addEventListener("touchmove", onMove, { passive:true });
    document.addEventListener("touchend", onEnd, { passive:true });
    document.addEventListener("touchcancel", onEnd, { passive:true });
    return ()=>{
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  },[authStep, screen, town, catFilter, search, nearMeActive, userCoords]);

  async function loadListingsNear(coords) {
    setLoading(true);
    let q = sb.from("listings").select("*").not("lat","is",null).not("lng","is",null)
      .order("featured",{ ascending:false }).order("created_at",{ ascending:false }).limit(300);
    if(catFilter) q = q.eq("category",catFilter);
    else q = q.not("category","in","(kazi,fundi,usafiri)");
    if(search) q = q.or(`title.ilike.%${search}%,town.ilike.%${search}%`);
    const { data } = await q;
    const withDist = (data||[]).map(l=>({ ...l, _distanceKm: distanceKm(coords.lat,coords.lng,l.lat,l.lng) }))
      .sort((a,b)=>a._distanceKm-b._distanceKm).slice(0,50);
    setListings(withDist);
    setLoading(false);
  }

  // Lets a seller attach their exact GPS coordinates to a listing at post time.
  function capturePostLocation() {
    if(!navigator.geolocation) { showToast("Location isn't available on this device","error"); return; }
    setPostLocating(true);
    navigator.geolocation.getCurrentPosition((pos)=>{
      setPostLat(pos.coords.latitude);
      setPostLng(pos.coords.longitude);
      setPostLocating(false);
      showToast("Location attached to your listing 📍","success");
    }, ()=>{ setPostLocating(false); showToast("Location permission denied","error"); }, { timeout:10000, enableHighAccuracy:true });
  }

  async function loadRequests() {
    const { data } = await sb.from("requests").select("*").order("created_at",{ ascending:false }).limit(30);
    setRequests(data||[]);
  }

  // ✨ AI: write title + description from a few typed words and/or the first photo
  async function aiWriteListing() {
    if(aiBusy) return;
    const text = `${postTitle} ${postDesc}`.trim();
    if(text.length<2 && postPhotos.length===0) { showToast("Type a few words (like “jeans size 34 used”) or add a photo first","error"); return; }
    setAiBusy(true); setAiDraft(null);
    const j = await callAI("listing", { text, category:postCat, photo:postPhotos[0]||null });
    setAiBusy(false);
    if(!j.ok) { showToast(j.error,"error"); return; }
    if(!j.title && !j.description) { showToast(j.need || "Add a few more words and try again","error"); return; }
    setAiDraft({ title:j.title||"", description:j.description||"" });
  }

  // ✨ AI: understand a search written in English, Kiswahili or Sheng
  async function aiSmartSearch() {
    if(aiSearchBusy) return;
    const text = search.trim();
    if(text.length<3) { showToast("Type what you want first, like “viatu size 40 chini ya 1500”","error"); return; }
    setAiSearchBusy(true);
    const j = await callAI("search", { text });
    setAiSearchBusy(false);
    if(!j.ok) { showToast(j.error,"error"); return; }
    const kws = (j.keywords||[]).map(cleanKeyword).filter(Boolean);
    if(!kws.length) { showToast("Couldn't understand that. Try other words.","error"); return; }
    aiWasOn.current = true;
    setNearMeActive(false);
    setAiLabel(text); setSearch("");
    if(j.category) setCatFilter(j.category);
    if(j.town) setTown(j.town);
    setAiMaxPrice(j.max_price||null);
    setAiTerms(kws);
  }
  function aiClear() { setAiTerms(null); setAiMaxPrice(null); setAiLabel(""); }

  async function postListing() {
    if(!postTitle||!postPrice||!postTown) { showToast("Fill in title, price and town first","error"); return; }
    setPosting(true);
    // Flat anti-spam ceiling — not a real limit for genuine sellers.
    const { count } = await sb.from("listings").select("id",{ count:"exact",head:true }).eq("seller_phone",phone);
    if ((count||0) >= 50) {
      showToast("You've reached the 50-listing limit. Contact support if you need more.", "error");
      setPosting(false);
      return;
    }
    // Parse price — handle ranges like "12000-20000" by taking the first number
    const parsedPrice = parsePriceInput(postPrice);
    if(parsedPrice > HIGH_PRICE_WARN) {
      const okHigh = await askConfirm(`Ksh ${parsedPrice.toLocaleString()} is a very high price. Is that correct?`, { okLabel:"Yes, post it" });
      if(!okHigh) { setPosting(false); return; }
    }
    const { data:newListing, error } = await sb.from("listings").insert({
      title:postTitle, price:parsedPrice, price_label:postPrice,
      description:postDesc, category:postCat, town:postTown,
      seller_name:userName, seller_phone:phone, photos:postPhotos,
      lat:postLat, lng:postLng, seller_avatar_url:userAvatar||null, market_id:postMarketId, market_name:postMarketName||null,
    }).select().single();
    if(error) { showToast("Error posting. Try again.","error"); }
    else {
      showToast("Listing posted and live immediately! 🎉");
      setPostTitle(""); setPostPrice(""); setPostDesc(""); setAiDraft(null); setPostTown(""); setPostPhotos([]); setPostBoost(false); setPostLat(null); setPostLng(null);
      setPostMarketId(null); setPostMarketName("");
      await loadListings();
      if (postBoost && newListing) {
        // Real boost: open the paid boost options (24h to 30 days, or a free boost) for the new listing
        const { data:bu } = await sb.from("users").select("free_boosts_remaining").eq("phone",phone).single();
        setFreeBoosts(bu?.free_boosts_remaining||0);
        setActiveListing(newListing); setShowBoostOptions(true); nav("listing","browse");
        showToast("Listing is live! Choose how long to boost it.");
      } else {
        nav("home","home");
      }
    }
    setPosting(false);
  }

  async function startUpgradePurchase(type, tier, label) {
    setUpgrading(true);
    try {
      const checkField = type === "verified_badge" ? "is_verified" : "chat_unlimited_until";
      const { data: before } = await sb.from("users").select(checkField).eq("phone", phone).single();
      const beforeVal = before?.[checkField] || null;

      const res = await fetch("/api/initiate-purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token:getLoginToken(), userId: phone, type, tier }),
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.error || "Couldn't start payment. Try again.","error");
        setUpgrading(false);
        return;
      }
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts++;
        const { data: fresh } = await sb.from("users").select(checkField).eq("phone", phone).single();
        const freshVal = fresh?.[checkField] || null;
        const changed = freshVal && freshVal !== beforeVal;
        if (changed) {
          clearInterval(poll);
          setUpgrading(false);
          setShowUpgrade(false);
          if (type !== "verified_badge") setUserPlan(tier);
          showToast(`${label} activated! 🎉`);
        } else if (attempts >= 20) {
          clearInterval(poll);
          setUpgrading(false);
          showToast("Payment not confirmed yet. Check your M-Pesa messages, or try again.", "error");
        }
      }, 3000);
    } catch (err) {
      showToast("Something went wrong. Try again.", "error");
      setUpgrading(false);
    }
  }

  async function useFreeBoost() {
    setBoosting(true);
    // The database checks the listing is yours and that you have a free boost left (free boost = 7 days)
    const { error:boostErr } = await sb.rpc("use_free_boost", { p_listing_id:String(activeListing.id) });
    if(boostErr) { setBoosting(false); showToast("Couldn't use the free boost. Try again.", "error"); return; }
    setActiveListing({ ...activeListing, featured:true });
    setFreeBoosts(f=>Math.max(0,f-1));
    setBoosting(false);
    setShowBoostOptions(false);
    showToast("Free boost used! Boosted for 7 days.");
  }

  async function boostListing(tier) {
    setBoosting(true);
    try {
      const res = await fetch("/api/initiate-purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token:getLoginToken(), userId: phone, type: "boost", tier, listingId: activeListing.id }),
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.error || "Couldn't start payment. Try again.","error");
        setBoosting(false);
        return;
      }
      // Poll the listing every 3s (same interval used for chat) until it shows as boosted.
      let attempts = 0;
      const poll = setInterval(async () => {
        attempts++;
        const { data: fresh } = await sb.from("listings").select("featured").eq("id", activeListing.id).single();
        if (fresh?.featured) {
          clearInterval(poll);
          setActiveListing({ ...activeListing, featured: true });
          setBoosting(false);
          setShowBoostOptions(false);
          showToast("Listing boosted! Appears at top of results.");
        } else if (attempts >= 20) { // ~60s timeout
          clearInterval(poll);
          setBoosting(false);
          showToast("Payment not confirmed yet. Check your M-Pesa messages, or try again.", "error");
        }
      }, 3000);
    } catch (err) {
      showToast("Something went wrong. Try again.", "error");
      setBoosting(false);
    }
  }

  async function postConcierge() {
    if(!conciergeTxt.trim() || conciergeBusy.current) return;
    conciergeBusy.current = true;
    const { error:cErr } = await sb.from("requests").insert({ buyer_name:userName,buyer_phone:phone,item:conciergeTxt,budget:0,category:"general",town:conciergeTown||userTown,area:"" });
    conciergeBusy.current = false;
    if(cErr) { showToast("Could not post. Try again.","error"); return; }
    setConciergeDone(true);
    showToast("Request posted! Sellers will respond soon.");
  }

  // ── AUTH ──────────────────────────────────────────────────────────────────
  async function saveUser() {
    if(!userName.trim()||!userTown.trim()) { showToast("Please fill in name and town","error"); return; }
    await sb.from("users").upsert({ phone,name:userName,town:userTown },{ onConflict:"phone" });
    // Save to localStorage so user stays logged in
    localStorage.setItem("kaziapa_user", JSON.stringify({ phone, name:userName, town:userTown, avatar:userAvatar }));
    setAuthStep("app"); setActiveNav("home"); showToast(`Welcome ${userName}! 🤝`);
  }

  // Compress + upload a profile photo, save it to the user's account, and keep localStorage in sync.
  async function uploadAvatar(file) {
    if(!file) return;
    setAvatarUploading(true);
    try {
      const compressed = await new Promise((resolve)=>{
        const reader = new FileReader();
        reader.onload = (e)=>{
          const img = new Image();
          img.onload = ()=>{
            const canvas = document.createElement("canvas");
            const MAX = 300; // avatars are small — no need for the 900px listing-photo size
            let w = img.width, h = img.height;
            if(w > MAX) { h = Math.round(h * MAX / w); w = MAX; }
            if(h > MAX) { w = Math.round(w * MAX / h); h = MAX; }
            canvas.width = w; canvas.height = h;
            canvas.getContext("2d").drawImage(img,0,0,w,h);
            canvas.toBlob((blob)=>resolve(blob),"image/jpeg",0.8);
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      });
      const name = `avatar-${phone}-${Date.now()}.jpg`;
      const { error } = await sb.storage.from("kaziapa-photos").upload(name, compressed, { contentType:"image/jpeg" });
      if(error) { showToast("Upload failed — try again","error"); return; }
      const { data:pub } = sb.storage.from("kaziapa-photos").getPublicUrl(name);
      const url = pub.publicUrl;
      await sb.from("users").update({ avatar_url:url }).eq("phone",phone);
      setUserAvatar(url);
      const saved = JSON.parse(localStorage.getItem("kaziapa_user")||"{}");
      localStorage.setItem("kaziapa_user", JSON.stringify({ ...saved, avatar:url }));
      showToast("Profile photo updated 📸");
    } catch(e) {
      showToast("Upload failed — try again","error");
    } finally {
      setAvatarUploading(false);
    }
  }

  const publicKioskPhone = (()=>{ try { return new URLSearchParams(window.location.search).get("kiosk"); } catch(e) { return null; } })();
  if (publicKioskPhone) return <PublicKiosk sb={sb} phone={publicKioskPhone} onClose={()=>{ try { window.history.replaceState({},"",window.location.pathname); } catch(e){} window.location.reload(); }} />;

  if(authStep==="_splash") return (
    <SplashScreen onDone={()=>setAuthStep("_onboard")} />
  );

  if(authStep==="_onboard") return (
    <OnboardingScreen onDone={()=>setAuthStep("phone")} />
  );

  if(authStep==="phone") return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:T.primary,minHeight:"100vh",maxWidth:430,margin:"0 auto",display:"flex",flexDirection:"column",justifyContent:"space-between",padding:32 }}>
      {showPrivacy && <PrivacyModal setShowPrivacy={setShowPrivacy} />}
      {showTerms && <TermsModal setShowTerms={setShowTerms} />}
      <div style={{ marginTop:40 }}>
        <div style={{ fontSize:42,marginBottom:4 }}>🤝</div>
        <div style={{ fontSize:34,fontWeight:900,color:T.accent,letterSpacing:-1 }}>KaziApa</div>
        <div style={{ fontSize:15,color:"rgba(255,255,255,0.7)",marginTop:6 }}>The solution you're looking for is closer than you think.</div>
        <div style={{ marginTop:36,display:"flex",flexDirection:"column",gap:12 }}>
          {[["✓","Verified sellers — not random strangers."],["📍","Your town's market — fast, local, trusted."],["🤝","One account — buy, sell, find a house, offer services."],["💬","Chat safely — phone numbers stay private until you agree to share."]]
            .map(([ic,tx])=>(
              <div key={tx} style={{ display:"flex",gap:12,alignItems:"flex-start" }}>
                <span style={{ fontSize:20 }}>{ic}</span>
                <span style={{ color:"rgba(255,255,255,0.75)",fontSize:13,lineHeight:1.5 }}>{tx}</span>
              </div>
            ))}
        </div>
      </div>
      <div>
        <div style={{ display:"flex",gap:8,marginBottom:20 }}>
          {["en","sw"].map(l=>(
            <div key={l} onClick={()=>setLang(l)} style={{ flex:1,textAlign:"center",padding:"10px 0",borderRadius:10,background:lang===l?T.accent:"rgba(255,255,255,0.1)",color:lang===l?T.primary:"#fff",fontWeight:700,fontSize:14,cursor:"pointer" }}>
              {l==="en"?"English":"Kiswahili"}
            </div>
          ))}
        </div>
        {reloginNotice && <div style={{ background:"rgba(255,255,255,0.12)",borderRadius:12,padding:"12px 14px",color:"#fff",fontSize:13,lineHeight:1.5,marginBottom:14 }}>🔒 For your security, please confirm your number again with a new code. Your account and chats are safe.</div>}
        <label style={{ fontSize:12,fontWeight:700,color:"rgba(255,255,255,0.7)",display:"block",marginBottom:8 }}>Your phone number</label>
        <input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="07XXXXXXXX" maxLength={10} type="tel"
          style={{ width:"100%",padding:"14px 16px",borderRadius:12,border:"2px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.08)",color:"#fff",fontSize:18,fontWeight:700,boxSizing:"border-box",outline:"none",marginBottom:14 }} />
        <div style={{ display:"flex",alignItems:"flex-start",gap:10,marginBottom:18 }}>
          <div onClick={()=>setAgreedPrivacy(!agreedPrivacy)}
            style={{ width:22,height:22,borderRadius:6,border:`2px solid ${agreedPrivacy?T.accent:"rgba(255,255,255,0.3)"}`,background:agreedPrivacy?T.accent:"transparent",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,marginTop:1 }}>
            {agreedPrivacy && <span style={{ color:T.primary,fontSize:14,fontWeight:900 }}>✓</span>}
          </div>
          <div style={{ fontSize:12,color:"rgba(255,255,255,0.7)",lineHeight:1.5 }}>
            I agree to the <span onClick={()=>setShowPrivacy(true)} style={{ color:T.accent,fontWeight:700,cursor:"pointer",textDecoration:"underline" }}>Privacy Policy</span> and <span onClick={()=>setShowTerms(true)} style={{ color:T.accent,fontWeight:700,cursor:"pointer",textDecoration:"underline" }}>Terms & Conditions</span> of KaziApa.
          </div>
        </div>
        <button disabled={otpLoading} onClick={async()=>{
          if(otpLoading) return;
          if(phone.length>=10&&agreedPrivacy) {
            setOtpLoading(true); setOtpError("");
            try {
              const res = await fetch("/api/send-otp", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ phone }) });
              const data = await res.json();
              if(data.success) {
                setAuthStep("otp"); setOtp(["","","","","",""]); setResendLeft(30);
                if(data.smsDelivered) setOtpError("");
                else setOtpError(`📱 SMS temporarily unavailable. Your code is: ${data.fallbackOtp}`);
              }
              else setOtpError(data.atMessage || data.error || "Failed to send OTP");
            } catch(e) { setOtpError("Network error: "+e.message); }
            setOtpLoading(false);
          } else if(!agreedPrivacy) showToast("Please agree to privacy policy first.","error");
        }}
          style={{ width:"100%",padding:16,background:T.accent,color:T.primary,border:"none",borderRadius:14,fontSize:16,fontWeight:800,cursor:"pointer",opacity:phone.length>=10&&agreedPrivacy?1:0.6 }}>
          {otpLoading ? "Sending..." : "Get Verification Code →"}
        </button>
        {otpError && <div style={{ background:"rgba(232,64,64,0.15)",border:"1px solid #E84040",borderRadius:10,padding:"10px 12px",marginTop:12,fontSize:11,color:"#FFD0D0",wordBreak:"break-word" }}>{otpError}</div>}
      </div>
    </div>
  );

  if(authStep==="otp") return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:T.primary,minHeight:"100vh",maxWidth:430,margin:"0 auto",padding:32,display:"flex",flexDirection:"column" }}>
      <div onClick={()=>setAuthStep("phone")} style={{ color:"rgba(255,255,255,0.6)",fontSize:22,cursor:"pointer",marginBottom:32 }}>←</div>
      <div style={{ fontSize:32 }}>🤝</div>
      <div style={{ fontSize:24,fontWeight:900,color:T.accent,marginTop:8 }}>KaziApa</div>
      <div style={{ fontSize:16,color:"#fff",fontWeight:700,marginTop:24 }}>Enter verification code</div>
      <div style={{ fontSize:13,color:"rgba(255,255,255,0.6)",marginTop:6 }}>Sent to {phone}</div>
      <div style={{ display:"flex",gap:10,marginTop:32,justifyContent:"center" }}>
        {otp.map((v,i)=>(
          <input key={i} id={`otp${i}`} value={v} maxLength={6} type="tel" inputMode="numeric" autoComplete={i===0?"one-time-code":"off"} autoFocus={i===0}
            onFocus={e=>e.target.select()}
            onChange={e=>{
              const digits = e.target.value.replace(/\D/g,"");
              const n=[...otp];
              if(digits.length===0) { n[i]=""; setOtp(n); if(v && i>0) document.getElementById(`otp${i-1}`)?.focus(); return; }
              if(digits.length>2 || (digits.length===2 && !v)) {
                digits.slice(0,6-i).split("").forEach((d,k)=>{ n[i+k]=d; });
                setOtp(n);
                document.getElementById(`otp${Math.min(i+digits.length,5)}`)?.focus();
                return;
              }
              n[i]=digits.slice(-1); setOtp(n);
              if(i<5) document.getElementById(`otp${i+1}`)?.focus();
            }}
            onKeyDown={e=>{ if(e.key==="Backspace" && !otp[i] && i>0) { e.preventDefault(); const n=[...otp]; n[i-1]=""; setOtp(n); document.getElementById(`otp${i-1}`)?.focus(); } }}
            style={{ width:46,height:56,textAlign:"center",fontSize:22,fontWeight:800,borderRadius:12,border:`2px solid ${v?T.accent:"rgba(255,255,255,0.2)"}`,background:"rgba(255,255,255,0.08)",color:"#fff",outline:"none" }} />
        ))}
      </div>
      {otpError && <div style={{ background:otpError.includes("code is")?"rgba(30,155,90,0.15)":"rgba(232,64,64,0.15)", border:`1px solid ${otpError.includes("code is")?"#1E9B5A":"#E84040"}`, borderRadius:10, padding:"12px 14px", textAlign:"center", marginTop:16, fontSize:14, fontWeight:otpError.includes("code is")?700:400, color:otpError.includes("code is")?"#fff":"#FFD0D0" }}>{otpError}</div>}
      <button onClick={async()=>{
        if(otpLoading) return;
        const code = otp.join("");
        if(code.length < 6) { setOtpError("Enter all 6 digits"); return; }
        setOtpLoading(true); setOtpError("");
        try {
          const res = await fetch("/api/verify-otp", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ phone, otp:code }) });
          const data = await res.json();
          if(data.success) {
            try { if(data.token) localStorage.setItem("kaziapa_token", JSON.stringify({ token:data.token, exp:data.tokenExpiresAt })); } catch(e) {}
            setReloginNotice(false);
            // Returning user (new phone, reinstall, cleared data): restore their account instead of asking name/town again
            try {
              const { data:ex } = await sb.from("users").select("name,town,avatar_url").eq("phone",phone).single();
              if(ex?.name && ex?.town) {
                setUserName(ex.name); setUserTown(ex.town); if(ex.avatar_url) setUserAvatar(ex.avatar_url);
                localStorage.setItem("kaziapa_user", JSON.stringify({ phone, name:ex.name, town:ex.town, avatar:ex.avatar_url||"" }));
                setAuthStep("app"); setActiveNav("home"); showToast(`Welcome back ${ex.name}! 🤝`);
              } else { setAuthStep("profile"); }
            } catch(e2) { setAuthStep("profile"); }
          }
          else { setOtpError(data.error || "Wrong code. Try again."); setOtp(["","","","","",""]); }
        } catch(e) { setOtpError("Network error. Try again."); }
        setOtpLoading(false);
      }} style={{ width:"100%",padding:16,background:T.accent,color:T.primary,border:"none",borderRadius:14,fontSize:16,fontWeight:800,cursor:"pointer",marginTop:32,opacity:otpLoading?0.7:1 }}>
        {otpLoading ? "Verifying..." : "Verify →"}
      </button>
      <div onClick={async()=>{
        if(resendBusy || resendLeft>0) return;
        setResendBusy(true); setOtpError("");
        try {
          const res = await fetch("/api/send-otp", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ phone }) });
          const data = await res.json();
          if(data.success) {
            setResendLeft(30); setOtp(["","","","","",""]);
            if(data.smsDelivered) showToast("New code sent! Use the newest code.");
            else setOtpError(`📱 SMS temporarily unavailable. Your code is: ${data.fallbackOtp}`);
          }
          else setOtpError(data.atMessage || data.error || "Couldn't send a new code. Wait a minute and try again.");
        } catch(e) { setOtpError("Network error. Check your connection and try again."); }
        setResendBusy(false);
      }} style={{ textAlign:"center",marginTop:20,color:T.accent,fontSize:13,fontWeight:600,cursor:(resendBusy||resendLeft>0)?"default":"pointer",opacity:(resendBusy||resendLeft>0)?0.6:1 }}>{resendBusy ? "Sending..." : resendLeft>0 ? `Resend code in ${resendLeft}s` : "Resend code"}</div>
      <div style={{ textAlign:"center",marginTop:8,fontSize:11,color:"rgba(255,255,255,0.5)" }}>SMS can take up to a minute. If you request another code, use the newest one.</div>
    </div>
  );

  if(authStep==="profile") return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:T.primary,minHeight:"100vh",maxWidth:430,margin:"0 auto",padding:32,display:"flex",flexDirection:"column" }}>
      <div style={{ fontSize:32,marginBottom:4 }}>🤝</div>
      <div style={{ fontSize:24,fontWeight:900,color:T.accent }}>KaziApa</div>
      <div style={{ fontSize:18,color:"#fff",fontWeight:700,marginTop:20,marginBottom:4 }}>Welcome! One last step.</div>
      <div style={{ fontSize:13,color:"rgba(255,255,255,0.6)",marginBottom:32 }}>You can buy, sell, find a house, and offer services — all with one account.</div>
      <div style={{ marginBottom:18 }}>
        <label style={{ fontSize:12,fontWeight:700,color:"rgba(255,255,255,0.7)",display:"block",marginBottom:8 }}>Your name</label>
        <input value={userName} onChange={e=>setUserName(e.target.value)} placeholder="e.g. John Kamau"
          style={{ width:"100%",padding:"14px 16px",borderRadius:12,border:"2px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.08)",color:"#fff",fontSize:16,fontWeight:600,boxSizing:"border-box",outline:"none" }} />
      </div>
      <div style={{ marginBottom:24 }}>
        <label style={{ fontSize:12,fontWeight:700,color:"rgba(255,255,255,0.7)",display:"block",marginBottom:8 }}>Your town or area</label>
        <input value={userTown} onChange={e=>setUserTown(e.target.value)} placeholder="e.g. Butula, Nakuru CBD, Kondele..."
          style={{ width:"100%",padding:"14px 16px",borderRadius:12,border:"2px solid rgba(255,255,255,0.2)",background:"rgba(255,255,255,0.08)",color:"#fff",fontSize:16,fontWeight:600,boxSizing:"border-box",outline:"none" }} />
        <div style={{ fontSize:11,color:"rgba(255,255,255,0.5)",marginTop:6 }}>Any town, market or estate in Kenya</div>
      </div>

      {/* WhatsApp notifications - automatic now, no opt-in needed */}
      <div style={{ background:"rgba(255,255,255,0.08)",borderRadius:14,padding:16,marginBottom:24,border:"1px solid rgba(255,255,255,0.15)" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10 }}>
          <span style={{ fontSize:24 }}>💚</span>
          <div>
            <div style={{ color:"#fff",fontWeight:700,fontSize:14 }}>WhatsApp notifications</div>
            <div style={{ color:"rgba(255,255,255,0.6)",fontSize:11,marginTop:2 }}>You'll automatically get a WhatsApp message whenever someone messages you on KaziApa.</div>
          </div>
        </div>
      </div>

      <button onClick={saveUser} style={{ width:"100%",padding:16,background:T.accent,color:T.primary,border:"none",borderRadius:14,fontSize:16,fontWeight:800,cursor:"pointer",opacity:userName.trim()&&userTown.trim()?1:0.6 }}>
        Start Using KaziApa →
      </button>
    </div>
  );

  // ── MAIN APP ──────────────────────────────────────────────────────────────
  const filtered = listings.filter(l=>{
    const mS = search?l.title?.toLowerCase().includes(search.toLowerCase())||l.town?.toLowerCase().includes(search.toLowerCase()):true;
    return mS;
  });

  return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:T.surface,minHeight:"100vh",maxWidth:430,margin:"0 auto",position:"relative",paddingBottom:72 }}>

      {confirmDlg && <ConfirmDialog {...confirmDlg} onCancel={()=>setConfirmDlg(null)} />}
      <DialogHost />
      {showStatusComposer && <StatusComposer phone={phone} name={userName} town={userTown} avatar={userAvatar} showToast={showToast}
        onClose={()=>setShowStatusComposer(false)} onPosted={()=>{ setShowStatusComposer(false); loadStatuses(); }} />}
      {statusOpen && statusGroups.find(g=>g.seller_phone===statusOpen) && (
        <StatusViewer group={statusGroups.find(g=>g.seller_phone===statusOpen)} phone={phone}
          onClose={()=>setStatusOpen(null)} onSeen={markSeen}
          onReply={(it,text)=>{ setStatusOpen(null); setChatDraft(text); setActiveThread({ listing_id:`status-${it.id}`, listing_title:`Status: ${(it.caption||"Photo").slice(0,40)}`, buyer_phone:phone, buyer_name:userName, seller_phone:it.seller_phone, seller_name:it.seller_name }); nav("thread","profile"); }}
          onChat={(it)=>{ setStatusOpen(null); setActiveThread({ listing_id:`status-${it.id}`, listing_title:`Status: ${(it.caption||"Photo").slice(0,40)}`, buyer_phone:phone, buyer_name:userName, seller_phone:it.seller_phone, seller_name:it.seller_name }); nav("thread","profile"); }}
          onDelete={async(it)=>{ await sb.from("statuses").delete().eq("id",it.id).eq("seller_phone",phone); setStatusOpen(null); showToast("Status deleted"); loadStatuses(); }}
          onReport={async(it)=>{
            try {
              const { data:cur } = await sb.from("statuses").select("reports").eq("id",it.id).single();
              await sb.from("statuses").update({ reports:((cur?.reports)||0)+1 }).eq("id",it.id);
            } catch(e) {}
            try { localStorage.setItem("kaziapa_hidden_status", JSON.stringify([...hiddenStatus(), it.id].slice(-300))); } catch(e) {}
            setStatusOpen(null); showToast("Reported. Thank you — we'll review it."); loadStatuses();
          }} />
      )}
      {(ptrPull>0 || ptrRefreshing) && (
        <div style={{ position:"fixed",top:0,left:0,right:0,zIndex:9999,display:"flex",justifyContent:"center",pointerEvents:"none" }}>
          <style>{"@keyframes kzspin{to{transform:rotate(360deg)}}"}</style>
          <div style={{ marginTop:ptrRefreshing?56:Math.max(ptrPull-10,0)+8,width:38,height:38,borderRadius:"50%",background:"#fff",boxShadow:"0 2px 10px rgba(0,0,0,0.25)",display:"flex",alignItems:"center",justifyContent:"center",color:T.primary,fontSize:22,fontWeight:800,transform:ptrRefreshing?undefined:`rotate(${ptrPull*4}deg)`,animation:ptrRefreshing?"kzspin 0.8s linear infinite":"none" }}>↻</div>
        </div>
      )}
      {showPrivacy && <PrivacyModal setShowPrivacy={setShowPrivacy} />}
      {showTerms && <TermsModal setShowTerms={setShowTerms} />}
      {showNotifs && (
        <NotificationsPanel
          notifications={notifications}
          onClose={()=>setShowNotifs(false)}
          onClear={async()=>{ await sb.from("notifications").delete().eq("recipient_phone",phone); setNotifications([]); }}
          onOpen={(dest)=>{ setShowNotifs(false); setActiveThread(null); nav(dest,"profile"); }}
        />
      )}
      {screen==="guidelines" && <GuidelinesScreen onBack={()=>nav("profile","profile")} />}
      {screen==="admin" && ADMIN_PHONES.includes(phone) && <AdminPanel sb={sb} onBack={()=>nav("profile","profile")} showToast={showToast} />}
      {screen==="orders" && <OrdersScreen sb={sb} phone={phone} onBack={()=>nav("profile","profile")} />}

      {toast && (
        <div style={{ position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",zIndex:300,background:toast.type==="success"?T.success:T.coral,color:"#fff",borderRadius:10,padding:"10px 20px",fontSize:13,fontWeight:600,boxShadow:"0 4px 16px rgba(0,0,0,0.18)",whiteSpace:"nowrap" }}>
          {toast.msg}
        </div>
      )}

      {showUpgrade && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:150,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>{ if(!upgrading) setShowUpgrade(false); }}>
          <div style={{ background:T.card,borderRadius:"22px 22px 0 0",padding:"28px 20px 36px",width:"100%",maxWidth:430 }} onClick={e=>e.stopPropagation()}>
            <div style={{ textAlign:"center",marginBottom:22 }}><div style={{ fontSize:40,color:T.accentDark }}><Icon n="zap" s={40} /></div><div style={{ fontSize:18,fontWeight:800,color:T.text,marginTop:8 }}>Unlock More on KaziApa</div><div style={{ fontSize:13,color:T.textMuted,marginTop:4 }}>Free plan: 10 new conversations/day.</div></div>
            {upgrading && (
              <div style={{ textAlign:"center",padding:"20px 0",fontSize:13,color:T.textMuted,fontWeight:600 }}><Icon n="phone" /> Check your phone for the M-Pesa prompt...</div>
            )}
            {!upgrading && (
              <>
                {[{ plan:"daily",tier:"daily",type:"chat_pass",label:"Daily Pass",price:"Ksh 20 / day",perks:["Unlimited messages"],color:T.primaryLight },
                  { plan:"weekly",tier:"week",type:"chat_pass",label:"Weekly Plan",price:"Ksh 50 / week",perks:["Unlimited messages","1 free boost"],color:T.primary },
                  { plan:"monthly",tier:"month",type:"chat_pass",label:"Monthly Plan",price:"Ksh 250 / month",perks:["Unlimited messages","Best value — save vs weekly"],color:T.primaryMid }
                ].map(p=>(
                  <div key={p.plan} onClick={()=>startUpgradePurchase(p.type,p.tier,p.label)}
                    style={{ background:p.color,borderRadius:14,padding:"14px 18px",marginBottom:12,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                    <div><div style={{ color:"#fff",fontWeight:700,fontSize:15 }}>{p.label}</div>{p.perks.map(pk=><div key={pk} style={{ color:"rgba(255,255,255,0.75)",fontSize:12 }}><Icon n="check" s={12} /> {pk}</div>)}</div>
                    <div style={{ color:T.accent,fontWeight:800,fontSize:16 }}>{p.price}</div>
                  </div>
                ))}
                <div style={{ background:T.accentSoft,borderRadius:14,padding:"14px 18px",marginBottom:16,border:`1px solid ${T.accent}`,cursor:"pointer" }} onClick={()=>startUpgradePurchase("verified_badge","individual","Verified Badge")}>
                  <div style={{ fontWeight:700,color:T.text,fontSize:14 }}><Icon n="check" s={15} /> Get Verified Seller Badge</div>
                  <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>Show ✓ on all your listings. Build buyer trust.</div>
                  <div style={{ color:T.accentDark,fontWeight:800,marginTop:6 }}>Ksh 500 / year</div>
                </div>
                <button onClick={()=>setShowUpgrade(false)} style={{ width:"100%",padding:13,borderRadius:12,border:`1px solid ${T.border}`,background:T.card,color:T.textMuted,fontSize:14,cursor:"pointer" }}>Maybe Later</button>
              </>
            )}
          </div>
        </div>
      )}

      {showExitConfirm && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
          <div style={{ background:T.card,borderRadius:18,padding:24,width:"100%",maxWidth:320,textAlign:"center" }}>
            <div style={{ fontSize:34,marginBottom:8 }}>👋</div>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:6 }}>Exit KaziApa?</div>
            <div style={{ fontSize:13,color:T.textMuted,marginBottom:20 }}>You'll need to reopen the app to continue browsing.</div>
            <div style={{ display:"flex",gap:10 }}>
              <button onClick={()=>setShowExitConfirm(false)} style={{ flex:1,padding:12,borderRadius:11,border:`1px solid ${T.border}`,background:"transparent",color:T.text,fontWeight:700,fontSize:14,cursor:"pointer" }}>Cancel</button>
              <button onClick={()=>{ exitingRef.current=true; setShowExitConfirm(false); window.history.back(); }} style={{ flex:1,padding:12,borderRadius:11,border:"none",background:T.coral,color:"#fff",fontWeight:700,fontSize:14,cursor:"pointer" }}>Exit</button>
            </div>
          </div>
        </div>
      )}

      {showLogoutConfirm && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
          <div style={{ background:T.card,borderRadius:18,padding:24,width:"100%",maxWidth:320,textAlign:"center" }}>
            <div style={{ fontSize:34,marginBottom:8 }}>🚪</div>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:6 }}>Log out of KaziApa?</div>
            <div style={{ fontSize:13,color:T.textMuted,marginBottom:20 }}>You'll need to enter your phone number and OTP again to log back in.</div>
            <div style={{ display:"flex",gap:10 }}>
              <button onClick={()=>setShowLogoutConfirm(false)} style={{ flex:1,padding:12,borderRadius:11,border:`1px solid ${T.border}`,background:"transparent",color:T.text,fontWeight:700,fontSize:14,cursor:"pointer" }}>Cancel</button>
              <button onClick={()=>{ setShowLogoutConfirm(false); localStorage.removeItem("kaziapa_user"); localStorage.removeItem("kaziapa_token"); sessionStorage.removeItem("kaziapa_screen"); sessionStorage.removeItem("kaziapa_nav"); navHistoryRef.current=[]; setAuthStep("phone"); setUserName(""); setPhone(""); setOtp(["","","","","",""]); }} style={{ flex:1,padding:12,borderRadius:11,border:"none",background:T.coral,color:"#fff",fontWeight:700,fontSize:14,cursor:"pointer" }}>Log Out</button>
            </div>
          </div>
        </div>
      )}

      {/* HOME */}
      {screen==="home" && (
        <div>
          <div style={{ background:T.primary,padding:"20px 16px 18px",borderRadius:"0 0 22px 22px" }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14 }}>
              <div>
                <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                  <span style={{ fontSize:22 }}>🤝</span>
                  <span style={{ color:T.accent,fontSize:21,fontWeight:900,letterSpacing:-0.5 }}>KaziApa</span>
                </div>
              </div>
              <div style={{ display:"flex",gap:6,flexShrink:0 }}>
                {/* Notifications bell */}
                <div onClick={async()=>{ setShowNotifs(true); await loadNotifications(); markNotifsRead(); }} style={{ position:"relative",background:"rgba(255,255,255,0.12)",borderRadius:20,padding:"5px 8px",cursor:"pointer",display:"flex",alignItems:"center" }}>
                  <span aria-label="Notifications" style={{ color:"#fff",display:"flex" }}><Icon n="bell" s={18} /></span>
                  {notifications.filter(n=>!n.read).length > 0 && (
                    <div style={{ position:"absolute",top:-4,right:-4,background:T.coral,color:"#fff",borderRadius:"50%",width:18,height:18,fontSize:10,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center" }}>
                      {notifications.filter(n=>!n.read).length > 9 ? "9+" : notifications.filter(n=>!n.read).length}
                    </div>
                  )}
                </div>
                {/* Chat button */}
                <div onClick={()=>nav("chats","profile")} style={{ position:"relative",background:"rgba(255,255,255,0.12)",borderRadius:20,padding:"5px 9px",cursor:"pointer",display:"flex",alignItems:"center",gap:5 }}>
                  <span aria-label="Chats" style={{ color:"#fff",display:"flex" }}><Icon n="chat" s={18} /></span>
                  {unreadCount > 0 && (
                    <div style={{ position:"absolute",top:-4,right:-4,background:T.coral,color:"#fff",borderRadius:"50%",width:18,height:18,fontSize:10,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center" }}>
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </div>
                  )}
                </div>
                <div onClick={()=>setShowUpgrade(true)} style={{ background:T.accent,borderRadius:20,padding:"5px 10px",fontSize:12,fontWeight:700,color:T.primary,cursor:"pointer",display:"flex",alignItems:"center",gap:4,whiteSpace:"nowrap" }}><Icon n="zap" s={13} /> {tr(lang,"Upgrade")}</div>
                <div onClick={()=>setLang(lang==="en"?"sw":"en")} style={{ background:"rgba(255,255,255,0.12)",borderRadius:20,padding:"5px 9px",fontSize:11,color:"#fff",cursor:"pointer",fontWeight:600 }}>{lang==="en"?"SW":"EN"}</div>
              </div>
            </div>
            <div style={{ color:"rgba(255,255,255,0.75)",fontSize:12,marginTop:-4 }}>{lang==="sw"?"Karibu tena":"Welcome back"}, {userName}!</div>
          </div>
          <div style={{ padding:"14px 16px 4px" }}>
            <div style={{ background:T.card,borderRadius:13,padding:"11px 14px",display:"flex",alignItems:"center",gap:8,border:`1px solid ${T.border}` }}>
              <span style={{ color:T.textMuted,display:"flex" }}><Icon n="search" s={18} /></span>
              <input value={search} onChange={e=>{ setSearch(e.target.value); setNearMeActive(false); setTimeout(loadListings,500); }} placeholder={tr(lang,"Search item or town...")}
                style={{ border:"none",outline:"none",flex:1,fontSize:14,color:T.text,background:"transparent" }} />
              {search && <span onClick={()=>{ setSearch(""); loadListings(); }} style={{ color:T.textMuted,cursor:"pointer",fontSize:20 }}>×</span>}
              <span role="button" aria-label="Near me" onClick={()=>{ nav("browse","browse"); setBrowseTab("listings"); setCatFilter(null); findNearMe(); }} style={{ color:T.primary,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",width:36,height:36,margin:"-8px -6px -8px 0" }}><Icon n="pin" s={19} /></span>
            </div>
          </div>
          {/* 24-hour statuses */}
          <div style={{ padding:"6px 16px 2px" }}>
            <div style={{ display:"flex",gap:12,overflowX:"auto",paddingBottom:6 }}>
              <div onClick={()=>setShowStatusComposer(true)} style={{ flexShrink:0,width:64,textAlign:"center",cursor:"pointer" }}>
                <div style={{ position:"relative",width:58,height:58,margin:"0 auto" }}>
                  <div style={{ width:58,height:58,borderRadius:"50%",border:`2px dashed ${T.accent}`,padding:2,boxSizing:"border-box" }}>
                    <div style={{ width:"100%",height:"100%",borderRadius:"50%",background:T.surface,display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden" }}>
                      {userAvatar ? <img src={userAvatar} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} /> : <span style={{ fontWeight:800,color:T.primary,fontSize:22 }}>{userName?.[0]?.toUpperCase()}</span>}
                    </div>
                  </div>
                  <span aria-hidden="true" style={{ position:"absolute",left:"50%",bottom:-8,transform:"translateX(-50%)",background:T.accent,color:"#3B2300",border:"2px solid #fff",fontSize:11,fontWeight:800,padding:"0 9px",borderRadius:11,lineHeight:"16px",whiteSpace:"nowrap" }}>Add</span>
                </div>
                <div style={{ fontSize:11,color:T.textMid,marginTop:12,fontWeight:600 }}>Status</div>
              </div>
              {statusGroups.map(g=>{
                const unseen = g.items.some(i=>!seenStatus.includes(i.id));
                const own = g.seller_phone===phone;
                return (
                  <div key={g.seller_phone} onClick={()=>setStatusOpen(g.seller_phone)} style={{ flexShrink:0,width:64,textAlign:"center",cursor:"pointer" }}>
                    <div style={{ width:58,height:58,margin:"0 auto",borderRadius:"50%",padding:2,background:unseen?`linear-gradient(135deg,${T.accent},${T.primary})`:T.border,boxSizing:"border-box" }}>
                      <div style={{ width:"100%",height:"100%",borderRadius:"50%",background:"#fff",padding:2,boxSizing:"border-box" }}>
                        <div style={{ width:"100%",height:"100%",borderRadius:"50%",background:T.accent,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,color:"#fff",overflow:"hidden" }}>
                          {g.items[g.items.length-1].image_url
                            ? <img src={g.items[g.items.length-1].image_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} />
                            : (g.seller_avatar ? <img src={g.seller_avatar} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} /> : (g.seller_name||"?")[0]?.toUpperCase())}
                        </div>
                      </div>
                    </div>
                    <div style={{ fontSize:11,color:T.textMid,marginTop:4,fontWeight:unseen?700:500,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{own ? "Your status" : g.seller_name?.split(" ")[0]}</div>
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ margin:"14px 16px 4px",background:`linear-gradient(130deg,${T.primary},${T.primaryMid})`,borderRadius:16,padding:"16px 18px",cursor:"pointer" }}
            onClick={()=>{ nav("browse","browse"); setBrowseTab("concierge"); }}>
            <div style={{ color:T.accent,fontSize:10,fontWeight:700,letterSpacing:1.2,marginBottom:5 }}>{tr(lang,"CONCIERGE SERVICE")}</div>
            <div style={{ color:"#fff",fontWeight:800,fontSize:15 }}>{tr(lang,"Can't find what you need?")}</div>
            <div style={{ color:"rgba(255,255,255,0.65)",fontSize:12,marginTop:3 }}>{tr(lang,"Tell us — we'll find it within 3–6 hours. →")}</div>
          </div>
          <div style={{ margin:"10px 16px 4px",background:`linear-gradient(130deg,#0A1628,#1F3A5C)`,borderRadius:16,padding:"16px 18px",cursor:"pointer" }}
            onClick={()=>nav("nitume","browse")}>
            <div style={{ color:T.accent,fontSize:10,fontWeight:700,letterSpacing:1.2,marginBottom:5 }}>NITUME</div>
            <div style={{ color:"#fff",fontWeight:800,fontSize:15 }}>{tr(lang,"Need something sourced or done?")}</div>
            <div style={{ color:"rgba(255,255,255,0.65)",fontSize:12,marginTop:3 }}>{tr(lang,"Shopping, fashion sourcing, event photography & more. →")}</div>
          </div>
          <div role="button" tabIndex={0} className="ka-press" style={{ margin:"10px 16px 4px",background:`linear-gradient(130deg,#F5A623,#E8590C)`,borderRadius:18,padding:"16px 18px",cursor:"pointer" }}
            onClick={()=>nav("kiosks","home")} onKeyDown={e=>{ if(e.key==="Enter") nav("kiosks","home"); }}>
            <div style={{ color:"#fff",fontSize:10,fontWeight:700,letterSpacing:1.2,marginBottom:5,opacity:0.95 }}>FIND A PRO</div>
            <div style={{ color:"#fff",fontWeight:800,fontSize:16 }}>Fundis, transport, shops & services</div>
            <div style={{ color:"rgba(255,255,255,0.92)",fontSize:12,marginTop:3 }}>See their work, ratings and reviews before you call →</div>
          </div>
          <div role="button" tabIndex={0} className="ka-press" style={{ margin:"10px 16px 4px",background:`linear-gradient(130deg,#12A05F,#0B6E7A)`,borderRadius:18,padding:"16px 18px",cursor:"pointer",display:"flex",alignItems:"center",gap:12 }}
            onClick={()=>nav("market","home")} onKeyDown={e=>{ if(e.key==="Enter") nav("market","home"); }}>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ color:"#fff",fontSize:10,fontWeight:700,letterSpacing:1.2,marginBottom:5,opacity:0.9 }}>{tr(lang,"MY MARKET")}</div>
              <div style={{ color:"#fff",fontWeight:800,fontSize:16 }}>{tr(lang,"Find your local market")}</div>
              <div style={{ color:"rgba(255,255,255,0.88)",fontSize:12,marginTop:3 }}>{tr(lang,"Gikomba, Kibuye, and 60+ markets across Kenya")}</div>
            </div>
            <BannerArt name="market" size={64} />
            <span style={{ color:"#fff",display:"flex" }}><Icon n="chevron" s={20} /></span>
          </div>
          <div role="button" tabIndex={0} className="ka-press" style={{ margin:"10px 16px 4px",background:`linear-gradient(130deg,#C2185B,#E5484D)`,borderRadius:18,padding:"16px 18px",cursor:"pointer",display:"flex",alignItems:"center",gap:12 }}
            onClick={()=>nav("pool","home")} onKeyDown={e=>{ if(e.key==="Enter") nav("pool","home"); }}>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ color:"#fff",fontSize:10,fontWeight:700,letterSpacing:1.2,marginBottom:5,opacity:0.9 }}>MTUMBA POOL</div>
              <div style={{ color:"#fff",fontWeight:800,fontSize:16 }}>Buy bales together, pay less</div>
              <div style={{ color:"rgba(255,255,255,0.9)",fontSize:12,marginTop:3 }}>Join a pool and share the wholesale price. You pay the organizer directly.</div>
            </div>
            <span style={{ fontSize:38 }}>🧺</span>
            <span style={{ color:"#fff",display:"flex" }}><Icon n="chevron" s={20} /></span>
          </div>
          <div role="button" tabIndex={0} className="ka-press" style={{ margin:"10px 16px 4px",background:`linear-gradient(130deg,#6B4EFF,#2F6BD8)`,borderRadius:18,padding:"16px 18px",cursor:"pointer",display:"flex",alignItems:"center",gap:12 }}
            onClick={()=>nav("hood","home")} onKeyDown={e=>{ if(e.key==="Enter") nav("hood","home"); }}>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ color:"#fff",fontSize:10,fontWeight:700,letterSpacing:1.2,marginBottom:5,opacity:0.9 }}>{tr(lang,"MY HOOD")}</div>
              <div style={{ color:"#fff",fontWeight:800,fontSize:16 }}>{tr(lang,"Find your estate or area")}</div>
              <div style={{ color:"rgba(255,255,255,0.88)",fontSize:12,marginTop:3 }}>{tr(lang,"Notices, jobs & requests just for your hood")}</div>
            </div>
            <BannerArt name="hood" size={64} />
            <span style={{ color:"#fff",display:"flex" }}><Icon n="chevron" s={20} /></span>
          </div>
          <div style={{ padding:"16px 16px 4px" }}>
            <style>{`.ka-press{transition:transform .18s ease,box-shadow .18s ease}.ka-press:active{transform:scale(.975)}.ka-press:focus-visible{outline:3px solid #0066CC;outline-offset:3px}.ka-category-3d{isolation:isolate;transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s ease,border-color .22s ease}.ka-category-3d>*{position:relative;z-index:1}.ka-category-3d:before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(125deg,rgba(255,255,255,.75),transparent 38%,rgba(255,255,255,.12) 70%,transparent);opacity:.85}.ka-category-3d:after{content:"";position:absolute;left:14%;right:14%;bottom:5px;height:10px;border-radius:50%;background:rgba(16,42,72,.09);filter:blur(7px);z-index:0;pointer-events:none}.ka-category-3d:hover{transform:translateY(-4px) rotateX(2deg);box-shadow:0 4px 0 rgba(14,39,70,.035),0 15px 27px rgba(18,47,82,.14),inset 0 1px 0 #fff!important;border-color:rgba(0,102,204,.22)}.ka-category-3d:active{transform:translateY(1px) scale(.98);box-shadow:0 2px 6px rgba(18,47,82,.1)!important}.ka-category-3d img{transition:transform .22s ease,filter .22s ease}.ka-category-3d:hover img{transform:translateY(-2px) scale(1.045);filter:drop-shadow(0 10px 6px rgba(15,35,60,.24)) saturate(1.14)}@media (hover:none){.ka-category-3d:hover{transform:none}.ka-category-3d:active{transform:scale(.975)}}@media (prefers-reduced-motion:reduce){.ka-press,.ka-category-3d,.ka-category-3d img{transition:none}.ka-press:active,.ka-category-3d:hover,.ka-category-3d:active{transform:none}}`}</style>
            <div style={{ display:"flex",alignItems:"flex-end",justifyContent:"space-between",gap:8,marginBottom:12 }}>
              <div>
                <div style={{ fontSize:16,fontWeight:900,color:T.text,letterSpacing:-0.35 }}>{tr(lang,"Explore KaziApa")}</div>
                <div style={{ fontSize:11,color:T.textMuted,marginTop:3 }}>{tr(lang,"Find what you need, closer to home.")}</div>
              </div>
              <span style={{ fontSize:10,fontWeight:800,color:T.primary,background:T.primarySoft,borderRadius:20,padding:"5px 8px",whiteSpace:"nowrap" }}>{tr(lang,"7 categories")}</span>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:10 }}>
              {CATEGORIES.map(cat=>(
                <CatCard key={cat.id} cat={cat} label={lang==="sw"?cat.sw:cat.en} sub={lang==="sw"?cat.subSw:cat.sub} onClick={()=>{
                  if(cat.id==="kazi") { nav("jobs","browse"); }
                  else if(cat.id==="nyumba") { nav("housing","browse"); }
                  else if(cat.id==="fundi") { nav("fundi","browse"); }
                  else if(cat.id==="shamba") { nav("shamba","browse"); }
                  else if(cat.id==="usafiri") { nav("usafiri","browse"); }
                  else if(cat.id==="mitumba") { nav("mtumba","browse"); }
                  else { setCatFilter(cat.id); nav("browse","browse"); setBrowseTab("listings"); }
                }} />
              ))}
            </div>
          </div>
          <div style={{ padding:"16px 16px 0" }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontSize:13,fontWeight:800,color:T.text }}>{tr(lang,"Latest Listings")}</div>
              <div onClick={()=>{ setCatFilter(null); nav("browse","browse"); }} style={{ fontSize:12,color:T.primaryLight,cursor:"pointer",fontWeight:600 }}>{tr(lang,"See All →")}</div>
            </div>
            {loading && filtered.length===0 ? <ListingSkeleton count={4} />
              : filtered.length===0
                ? (listingsErr
                    ? <StateMessage tone="error" icon="📡" title="Couldn't load listings" text="Check your connection and try again." actionLabel="Retry" onAction={loadListings} />
                    : <StateMessage icon="📦" title={tr(lang,"No listings yet.")} text={tr(lang,"No opportunities posted here yet. Be the first to help your community.")} />)
                : filtered.slice(0,5).map(l=>(
                  <ListingCard key={l.id} listing={l} onClick={()=>{ setActiveListing(l); nav("listing","browse"); }} />
                ))
            }
          </div>
        </div>
      )}

      {/* BROWSE */}
      {screen==="browse" && (
        <div>
          <div style={{ background:T.primary,padding:"16px 16px 0",borderRadius:"0 0 18px 18px" }}>
            <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:12 }}>
              <div onClick={()=>{ nav("home","home"); setCatFilter(null); }} style={{ color:"#fff",fontSize:22,cursor:"pointer" }}>←</div>
              <div style={{ color:"#fff",fontWeight:800,fontSize:16,flex:1 }}>
                {catFilter?(CATEGORIES.find(c=>c.id===catFilter)?.[lang==="sw"?"sw":"en"]):tr(lang,"All Listings")}
              </div>
            </div>
            <div style={{ display:"flex",gap:6,paddingBottom:14 }}>
              {[["listings",tr(lang,"Listings")],["concierge",tr(lang,"Special Request")]].map(([tab,label])=>(
                <div key={tab} onClick={()=>setBrowseTab(tab)} style={{ background:browseTab===tab?T.accent:"rgba(255,255,255,0.12)",color:browseTab===tab?T.primary:"#fff",borderRadius:20,padding:"5px 16px",fontSize:12,fontWeight:700,cursor:"pointer" }}>{label}</div>
              ))}
            </div>
          </div>
          {browseTab==="listings" && (
            <div style={{ padding:"14px 16px" }}>
              <div style={{ display:"flex",gap:8,marginBottom:8 }}>
                <div style={{ flex:1,background:T.card,borderRadius:11,padding:"9px 12px",display:"flex",alignItems:"center",gap:6,border:`1px solid ${T.border}` }}>
                  <span>🔍</span>
                  <input value={search} onChange={e=>{ setSearch(e.target.value); setNearMeActive(false); if(aiTerms) aiClear(); setTimeout(loadListings,500); }} placeholder={tr(lang,"Search item or town...")}
                    style={{ border:"none",outline:"none",flex:1,fontSize:13,background:"transparent",color:T.text }} />
                  {search.trim().length>=3 && <span onClick={aiSmartSearch} style={{ background:T.primarySoft,color:T.primary,borderRadius:14,padding:"4px 10px",fontSize:11,fontWeight:800,cursor:aiSearchBusy?"default":"pointer",whiteSpace:"nowrap",opacity:aiSearchBusy?0.6:1 }}>{aiSearchBusy?"...":"✨ Smart"}</span>}
                </div>
              </div>
              {aiTerms && (
                <div style={{ display:"flex",alignItems:"center",gap:8,background:T.primarySoft,borderRadius:11,padding:"8px 12px",marginBottom:10,fontSize:12,color:T.text }}>
                  <div style={{ flex:1,lineHeight:1.4 }}>✨ <b>{aiLabel}</b><br /><span style={{ color:T.textMuted }}>Looking for: {aiTerms.join(", ")}{aiMaxPrice?` · up to Ksh ${aiMaxPrice.toLocaleString()}`:""}</span></div>
                  <span onClick={aiClear} style={{ color:T.primary,fontWeight:800,cursor:"pointer",whiteSpace:"nowrap" }}>✕ Clear</span>
                </div>
              )}
              <div style={{ display:"flex",gap:8,marginBottom:12 }}>
                <input value={town==="All"?"":town} onChange={e=>{ setTown(e.target.value||"All"); setNearMeActive(false); setTimeout(loadListings,500); }} placeholder={tr(lang,"Town...")}
                  style={{ flex:1,padding:"9px 10px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:12,color:T.text,background:T.card }} />
                <div onClick={()=>{ if(nearMeActive){ setNearMeActive(false); setTown("All"); setTimeout(loadListings,50); } else { findNearMe(); } }} style={{ display:"flex",alignItems:"center",gap:5,padding:"9px 12px",borderRadius:11,border:nearMeActive?`1px solid ${T.primary}`:`1px solid ${T.border}`,fontSize:12,fontWeight:700,color:nearMeActive?"#fff":T.primary,background:nearMeActive?T.primary:T.card,cursor:"pointer",whiteSpace:"nowrap" }}>
                  {locatingMe ? tr(lang,"📍 Locating...") : nearMeActive ? tr(lang,"✕ Nearest") : tr(lang,"📍 Near Me")}
                </div>
              </div>
              <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:10,marginBottom:4 }}>
                <div onClick={()=>setCatFilter(null)} style={{ background:!catFilter?T.primary:T.card,color:!catFilter?"#fff":T.textMuted,borderRadius:20,padding:"5px 14px",fontSize:12,fontWeight:600,whiteSpace:"nowrap",cursor:"pointer",border:`1px solid ${T.border}`,flexShrink:0 }}>{tr(lang,"All")}</div>
                {CATEGORIES.map(cat=>(
                  <div key={cat.id} onClick={()=>setCatFilter(catFilter===cat.id?null:cat.id)}
                    style={{ background:catFilter===cat.id?cat.color:T.card,color:catFilter===cat.id?"#fff":T.textMuted,borderRadius:20,padding:"5px 14px",fontSize:12,fontWeight:600,whiteSpace:"nowrap",cursor:"pointer",border:`1px solid ${T.border}`,flexShrink:0 }}>
                    {cat.icon} {lang==="sw"?cat.sw:cat.en}
                  </div>
                ))}
              </div>
              {loading && filtered.length===0 ? <ListingSkeleton count={5} />
                : filtered.length===0
                  ? (listingsErr
                      ? <StateMessage tone="error" icon="📡" title="Couldn't load listings" text="Check your connection and try again." actionLabel="Retry" onAction={loadListings} />
                      : (search || catFilter || town!=="All" || nearMeActive || aiTerms)
                        ? <StateMessage icon="🔍" title="No results found" text="Try a different word, town or category." actionLabel="Clear filters" onAction={()=>{ setSearch(""); setCatFilter(null); setTown("All"); setNearMeActive(false); aiClear(); }} />
                        : <StateMessage icon="🔍" title={tr(lang,"Nothing here yet.")} actionLabel={tr(lang,"Make a Request")} onAction={()=>setBrowseTab("concierge")} />)
                  : filtered.map(l=><ListingCard key={l.id} listing={l} onClick={()=>{ setActiveListing(l); nav("listing","browse"); }} />)
              }
            </div>
          )}
          {browseTab==="concierge" && (
            <div style={{ padding:"20px 16px" }}>
              <div style={{ background:T.accentSoft,borderRadius:14,padding:16,marginBottom:18,border:`1px solid ${T.accent}` }}>
                <div style={{ fontWeight:800,color:T.text,fontSize:15,marginBottom:4 }}>Special Request</div>
                <div style={{ fontSize:13,color:T.textMuted,lineHeight:1.5 }}>Tell us what you need — we'll find it within 3–6 hours.</div>
              </div>
              {conciergeDone
                ? <div style={{ textAlign:"center",padding:"30px 0" }}>
                    <div style={{ fontSize:56 }}>✅</div>
                    <div style={{ fontSize:18,fontWeight:800,color:T.text,marginTop:14 }}>Request Received!</div>
                    <div style={{ fontSize:14,color:T.textMuted,marginTop:8 }}>We'll contact you within 3–6 hours.</div>
                    <button onClick={()=>{ setConciergeDone(false); setConciergeTxt(""); }} style={{ marginTop:22,background:T.primary,color:"#fff",border:"none",borderRadius:12,padding:"12px 28px",fontSize:14,fontWeight:700,cursor:"pointer" }}>Make Another Request</button>
                  </div>
                : <>
                    <Field label="Your Town" value={conciergeTown} onChange={setConciergeTown} placeholder="e.g. Nakuru CBD, Kondele..." />
                    <Field label="What do you need?" value={conciergeTxt} onChange={setConciergeTxt} placeholder="e.g. Newborn socks size 0-3 months, budget Ksh 300..." rows={5} />
                    <Btn onClick={postConcierge}>Send Request →</Btn>
                  </>
              }
            </div>
          )}
        </div>
      )}

      {/* LISTING DETAIL */}
      {screen==="listing" && activeListing && (
        <div>
          <BackHeader title={activeListing.title} onBack={()=>{ if(listingFromChat && activeThread) { nav("thread","profile"); } else { nav("browse","browse"); } }} />
          <div style={{ padding:16 }}>
            {/* Photos */}
            {activeListing.photos?.length>0
              ? <div style={{ display:"flex",gap:8,overflowX:"auto",marginBottom:16 }}>
                  {activeListing.photos.map((url,i)=>(
                    <img key={i} src={url} alt="" style={{ width:i===0?280:160,height:200,objectFit:"cover",borderRadius:14,flexShrink:0 }} />
                  ))}
                </div>
              : <div style={{ background:T.border,borderRadius:18,height:180,display:"flex",alignItems:"center",justifyContent:"center",fontSize:80,marginBottom:16 }}>
                  {CAT_ICON[activeListing.category]||"📦"}
                </div>
            }
            <div style={{ background:T.card,borderRadius:16,padding:16,marginBottom:12,border:`1px solid ${T.border}` }}>
              <div style={{ display:"flex",justifyContent:"space-between",gap:8 }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:18,fontWeight:800,color:T.text }}>{activeListing.title}</div>
                  <div style={{ fontSize:12,color:T.textMuted,marginTop:3 }}>📍 {activeListing.town}</div>
                  <Stars rating={activeListing.rating} />
                </div>
                <div style={{ fontSize:22,fontWeight:900,color:T.primary }}>{fmtListingPrice(activeListing)}</div>
              </div>
              {activeListing.description && <div style={{ marginTop:12,fontSize:13,color:T.textMid,lineHeight:1.6 }}>{activeListing.description}</div>}
            </div>
            {activeListing.location && (
              <div style={{ background:T.successSoft,borderRadius:14,padding:14,marginBottom:12,border:`1px solid ${T.success}` }}>
                <div style={{ fontWeight:700,color:T.text,fontSize:13,marginBottom:4 }}>📍 Seller Location</div>
                <div style={{ fontSize:13,color:T.textMid }}>{activeListing.location}</div>
                <div style={{ fontSize:11,color:T.textMuted,marginTop:4 }}>Visit in person to pick & choose, or request delivery.</div>
              </div>
            )}
            <div style={{ background:T.card,borderRadius:16,padding:14,marginBottom:14,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:12 }}>
              <div style={{ width:46,height:46,borderRadius:"50%",background:T.primary,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,fontSize:20 }}>{activeListing.seller_name?.[0]}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{activeListing.seller_name}</div>
                <SellerPresence phone={activeListing.seller_phone} />
                {activeListing.verified && <div style={{ fontSize:11,color:T.success,fontWeight:600 }}>✓ Verified Seller</div>}
                <KioskLink phone={activeListing.seller_phone} full />
              </div>
              <button onClick={()=>{ nav("chat","browse"); }}
                style={{ background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"8px 14px",fontSize:13,fontWeight:700,color:T.primary,cursor:"pointer" }}>
                💬 Chat
              </button>
            </div>
            <div style={{ background:T.primarySoft,borderRadius:13,padding:13,marginBottom:16,fontSize:12,color:T.primary,lineHeight:1.5 }}>
              💡 Chat with the seller first to confirm details, then pay directly. Only deal with verified sellers and report any issue to us.
            </div>
            {/* Show Buy Now only if listing is available and user is not the seller */}
            {activeListing.seller_phone !== phone && !activeListing.sold && (
              <Btn onClick={()=>{ setCheckStep(1); nav("checkout","browse"); }}>
                Buy Now — {listingPriceNumber(activeListing) > 0 ? `Ksh ${listingPriceNumber(activeListing).toLocaleString()}` : "agree the price"}
              </Btn>
            )}
            {activeListing.sold && (
              <div style={{ background:T.coralSoft,borderRadius:13,padding:14,textAlign:"center",fontWeight:800,color:T.coral,fontSize:15,marginBottom:10 }}>
                ✅ This item has been sold
              </div>
            )}
            {/* Seller controls */}
            {activeListing.seller_phone === phone && (
              <div style={{ display:"flex",gap:8,marginBottom:10,flexWrap:"wrap" }}>
                {!activeListing.sold && (
                  <button onClick={async()=>{
                    await sb.from("listings").update({ sold:true }).eq("id",activeListing.id);
                    setActiveListing({ ...activeListing, sold:true });
                    showToast("Marked as sold! ✅");
                  }} style={{ flex:1,padding:12,background:T.success,color:"#fff",border:"none",borderRadius:12,fontSize:13,fontWeight:700,cursor:"pointer",minWidth:100 }}>
                    ✅ Mark as Sold
                  </button>
                )}
                {!activeListing.featured && !showBoostOptions && (
                  <button onClick={async()=>{
                    const { data } = await sb.from("users").select("free_boosts_remaining").eq("phone",phone).single();
                    setFreeBoosts(data?.free_boosts_remaining||0);
                    setShowBoostOptions(true);
                  }} style={{ flex:1,padding:12,background:T.accent,color:T.primary,border:"none",borderRadius:12,fontSize:13,fontWeight:700,cursor:"pointer",minWidth:100 }}>
                    <Icon n="boost" /> Boost Listing
                  </button>
                )}
                {!activeListing.featured && showBoostOptions && (
                  <div style={{ flex:"1 1 100%",background:T.accentSoft,borderRadius:12,padding:12,border:`1px solid ${T.accent}` }}>
                    <div style={{ fontWeight:700,color:T.text,fontSize:13,marginBottom:10 }}>
                      {boosting ? <><Icon n="phone" /> Check your phone for the M-Pesa prompt...</> : "Choose boost duration"}
                    </div>
                    {!boosting && (
                      <>
                        {freeBoosts>0 && (
                          <button onClick={useFreeBoost} style={{ width:"100%",padding:"10px 6px",marginBottom:8,background:T.success,color:"#fff",border:"none",borderRadius:10,fontSize:13,fontWeight:800,cursor:"pointer" }}>
                            <Icon n="gift" /> Use Free Boost ({freeBoosts} left) — 7 days
                          </button>
                        )}
                        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10 }}>
                          {[["24h","24 Hours",30],["3d","3 Days",80],["7d","7 Days",150],["30d","30 Days",400]].map(([tier,label,amt])=>(
                            <button key={tier} onClick={()=>boostListing(tier)}
                              style={{ padding:"10px 6px",background:T.card,border:`1px solid ${T.border}`,borderRadius:10,fontSize:12,fontWeight:700,color:T.text,cursor:"pointer" }}>
                              {label}<br/><span style={{ color:T.primary }}>Ksh {amt}</span>
                            </button>
                          ))}
                        </div>
                        <button onClick={()=>setShowBoostOptions(false)} style={{ width:"100%",padding:8,background:"transparent",border:"none",fontSize:12,color:T.textMuted,cursor:"pointer" }}>Cancel</button>
                      </>
                    )}
                  </div>
                )}
                {activeListing.featured && (
                  <div style={{ flex:1,padding:12,background:T.accentSoft,color:T.accentDark,borderRadius:12,fontSize:13,fontWeight:700,textAlign:"center",minWidth:100 }}>
                    <Icon n="boost" /> Boosted
                  </div>
                )}
                <button onClick={async()=>{
                  if(await askConfirm("Delete this listing?")) {
                    const { error } = await sb.from("listings").delete().eq("id",activeListing.id);
                    if(error) { showToast("Couldn't delete: " + error.message,"error"); return; }
                    showToast("Listing deleted.");
                    await loadListings();
                    nav("browse","browse");
                  }
                }} style={{ flex:1,padding:12,background:T.coral,color:"#fff",border:"none",borderRadius:12,fontSize:13,fontWeight:700,cursor:"pointer",minWidth:100 }}>
                  🗑️ Delete
                </button>
              </div>
            )}
            {/* Report and Block buttons for non-sellers */}
            {activeListing.seller_phone !== phone && (
              <div style={{ display:"flex",gap:8,marginTop:6 }}>
                {reportState(activeListing)==="dismissed" ? (
                  <div style={{ flex:1,padding:11,background:"#E7F6EC",color:"#145A36",border:"1px solid #BFE5CC",borderRadius:12,fontSize:12,fontWeight:700,textAlign:"center" }}>
                    ✅ Reviewed · No violation found
                  </div>
                ) : reportState(activeListing)==="pending" ? (
                  <div style={{ flex:1,padding:11,background:"#FFF6E5",color:"#B7791F",border:"1px solid #F3D9A4",borderRadius:12,fontSize:12,fontWeight:700,textAlign:"center" }}>
                    ⏳ Reported · Under review
                  </div>
                ) : (
                <button onClick={()=>{
                  setConfirmDlg({ title:"Report this listing?", text:"Our team will review it. Only report listings that are fake, a scam, or break the rules.", okLabel:"Report", onOk: async()=>{
                    setConfirmDlg(null);
                    const id = String(activeListing.id);
                    const { error } = await sb.from("listing_reports").insert({ listing_id:id, reporter_phone:phone });
                    if(error && error.code==="23505") { markReported(id, activeListing.title); showToast("You already reported this listing. We're reviewing it."); return; }
                    // The database adds this report to the listing count for the admin Reports tab
                    markReported(id, activeListing.title);
                    showToast("Reported. Our team will review this listing. Thank you.");
                  } });
                }} style={{ flex:1,padding:11,background:"transparent",color:T.textMuted,border:`1px solid ${T.border}`,borderRadius:12,fontSize:12,fontWeight:600,cursor:"pointer" }}>
                  🚩 Report Listing
                </button>
                )}
                <button onClick={()=>blockUser(activeListing.seller_phone, activeListing.seller_name)}
                  style={{ flex:1,padding:11,background:"transparent",color:T.coral,border:`1px solid ${T.coral}`,borderRadius:12,fontSize:12,fontWeight:600,cursor:"pointer" }}>
                  🚫 Block Seller
                </button>
              </div>
            )}
            {activeListing.seller_phone !== phone && reportState(activeListing)==="pending" && (
              <div style={{ fontSize:11,color:T.textMuted,textAlign:"center",marginTop:6 }}>Thanks for reporting. Our team is reviewing this listing.</div>
            )}
            {activeListing.seller_phone !== phone && reportState(activeListing)==="dismissed" && (
              <div style={{ fontSize:11,color:T.textMuted,textAlign:"center",marginTop:6 }}>We reviewed your report and no action was needed. Thank you for helping keep KaziApa safe.</div>
            )}
          </div>
        </div>
      )}

      {/* LEGAL PAGES */}
      {screen==="privacy" && <LegalScreen title="🔒 Privacy Policy" onBack={()=>nav("profile","profile")} sections={PRIVACY_SECTIONS} />}
      {screen==="terms" && <LegalScreen title="📋 Terms & Conditions" onBack={()=>nav("profile","profile")} sections={TERMS_SECTIONS} />}
      {screen==="about" && <AboutUs onBack={()=>nav("profile","profile")} onWhyKaziApa={()=>nav("whykaziapa","profile")} />}
      {screen==="whykaziapa" && <WhyKaziApa onBack={()=>nav("about","profile")} />}
      {screen==="contact" && <ContactScreen onBack={()=>nav("profile","profile")} />}

      {/* KIOSK */}
      {screen==="kiosks" && (
        <KioskDirectoryScreen onBack={()=>nav("home","home")} />
      )}

      {/* MTUMBA POOL */}
      {screen==="pool" && (
        <MtumbaPoolScreen phone={phone} userName={userName} showToast={showToast}
          onBack={()=>nav("mtumba","browse")}
          onChat={(t)=>{ setActiveThread(t); nav("thread","profile"); }} />
      )}

      {/* MTUMBA HUB + BALE PRICES */}
      {screen==="mtumba" && (
        <MtumbaHubScreen nav={nav} setCatFilter={setCatFilter} setBrowseTab={setBrowseTab} onBack={()=>nav("home","home")} />
      )}
      {screen==="baleprices" && (
        <BaleOffersScreen phone={phone} userName={userName} showToast={showToast}
          onBack={()=>nav("mtumba","browse")} onOpenKiosk={()=>nav("kiosk","profile")}
          onChat={(t)=>{ setActiveThread(t); nav("thread","profile"); }} />
      )}

      {screen==="kiosk" && (
        <KioskScreen phone={phone} userName={userName} town={userTown} showToast={showToast} onBack={()=>nav("profile","profile")} onAddItem={()=>nav("post","post")} onOpenOrders={()=>nav("orders","profile")} />
      )}

      {screen==="myListings" && (
        <MyListingsScreen phone={phone} showToast={showToast} onBack={()=>nav("profile","profile")}
          onBoost={(l)=>{ setActiveListing(l); setShowBoostOptions(true); nav("listing","browse"); }}
          onViewListing={(l)=>{ setActiveListing(l); nav("listing","browse"); }}
        />
      )}

      {/* CHAT */}
      {screen==="chats" && (
        <ChatsList phone={phone} onBack={()=>nav("profile","profile")}
          onOpenChat={t=>{ setActiveThread(t); nav("thread","profile"); }} />
      )}
      {screen==="thread" && activeThread && (
        <SmartChat
          listing={{ id:activeThread.listing_id, title:activeThread.listing_title, seller_phone:activeThread.seller_phone, seller_name:activeThread.seller_name, town:"" }}
          currentPhone={phone} currentName={userName}
          buyerPhone={activeThread.buyer_phone} buyerName={activeThread.buyer_name}
          sellerPhone={activeThread.seller_phone} sellerName={activeThread.seller_name}
          onBack={()=>{ setActiveThread(null); nav("chats","profile"); }}
          onCheckout={async()=>{
            const { data: fullListing } = await sb.from("listings").select("*").eq("id", activeThread.listing_id).single();
            if(!fullListing) {
              askNotice("This chat isn't linked to a listing, so there is nothing to pay for here. Ask the seller to share the listing, or open it from Browse.");
              return;
            }
            setActiveListing(fullListing);
            setCheckStep(1); nav("checkout","browse");
          }}
          initialText={chatDraft}
          onViewListing={(l)=>{ setActiveListing(l); setListingFromChat(true); nav("listing","browse"); }}
          onNeedUpgrade={()=>setShowUpgrade(true)} />
      )}
      {screen==="chat" && activeListing && (
        <SmartChat listing={activeListing}
          currentPhone={phone} currentName={userName}
          buyerPhone={phone} buyerName={userName}
          sellerPhone={activeListing?.seller_phone} sellerName={activeListing?.seller_name}
          onBack={()=>nav("listing","browse")}
          onCheckout={()=>{ setCheckStep(1); nav("checkout","browse"); }}
          onNeedUpgrade={()=>setShowUpgrade(true)} />
      )}

      {/* CHECKOUT */}
      {screen==="checkout" && activeListing && (
        <div>
          <BackHeader title="Secure Checkout" onBack={()=>nav("listing","browse")} />
          <div style={{ padding:16 }}>
            <div style={{ display:"flex",alignItems:"center",marginBottom:24 }}>
              {["Review","Pay","Confirm"].map((s,i)=>(
                <div key={s} style={{ display:"flex",alignItems:"center",flex:1 }}>
                  <div style={{ display:"flex",flexDirection:"column",alignItems:"center",flex:1 }}>
                    <div style={{ width:30,height:30,borderRadius:"50%",background:checkStep>i?T.success:checkStep===i+1?T.primary:T.border,color:checkStep>=i+1?"#fff":T.textMuted,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:800 }}>{checkStep>i?"✓":i+1}</div>
                    <div style={{ fontSize:10,color:checkStep===i+1?T.primary:T.textMuted,marginTop:4,fontWeight:checkStep===i+1?700:400 }}>{s}</div>
                  </div>
                  {i<2 && <div style={{ width:30,height:2,background:checkStep>i+1?T.success:T.border,marginBottom:14,flexShrink:0 }} />}
                </div>
              ))}
            </div>
            {checkStep===1 && (
              <div>
                <div style={{ background:T.card,borderRadius:14,padding:16,marginBottom:14,border:`1px solid ${T.border}` }}>
                  <div style={{ fontWeight:800,color:T.text,marginBottom:14 }}>Order Summary</div>
                  {[["Item",fmtListingPrice(activeListing)==="Price on request" ? "Price agreed in chat" : fmtListingPrice(activeListing)],["Seller",activeListing.seller_name]].map(([k,v])=>(
                    <div key={k} style={{ display:"flex",justifyContent:"space-between",marginBottom:10,fontSize:14 }}><span style={{ color:T.textMid }}>{k}</span><span style={{ fontWeight:600 }}>{v}</span></div>
                  ))}
                  {!(listingPriceNumber(activeListing) > 0) && (
                    <div style={{ marginBottom:12 }}>
                      <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:6 }}>Amount you agreed with the seller (Ksh)</label>
                      <input type="tel" inputMode="numeric" value={agreedAmount} onChange={e=>setAgreedAmount(e.target.value.replace(/\D/g,"").slice(0,8))} placeholder="e.g. 12000"
                        style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:15,boxSizing:"border-box" }} />
                      <div style={{ fontSize:11,color:T.textMuted,marginTop:5 }}>{activeListing.price_label ? `Listed price: Ksh ${activeListing.price_label}. ` : ""}Agree the exact amount in chat before you pay.</div>
                    </div>
                  )}
                  <div style={{ borderTop:`1px solid ${T.border}`,paddingTop:10,display:"flex",justifyContent:"space-between",fontSize:16,fontWeight:900 }}>
                    <span>Total</span><span style={{ color:T.primary }}>Ksh {checkoutAmount.toLocaleString()}</span>
                  </div>
                </div>
                <div style={{ background:T.accentSoft,borderRadius:12,padding:13,marginBottom:16,fontSize:12,color:T.accentDark,lineHeight:1.5 }}><Icon n="alert" s={13} /> KaziApa does not yet hold payments automatically. You pay the seller directly — only deal with verified sellers and report any issue to us immediately.</div>
                <Btn onClick={()=>{ if(!(checkoutAmount>0)) { showToast("Enter the amount you agreed with the seller","error"); return; } setCheckStep(2); }}>Continue →</Btn>
              </div>
            )}
            {checkStep===2 && (
              <div>
                <div style={{ background:T.card,borderRadius:14,padding:16,marginBottom:14,border:`1px solid ${T.border}` }}>
                  <div style={{ fontWeight:800,color:T.text,marginBottom:14 }}>Pay the Seller Directly</div>
                  <div style={{ background:T.surface,borderRadius:11,padding:14,marginBottom:14,fontSize:13,color:T.textMid,lineHeight:2 }}>
                    <div>1. M-Pesa → <strong>Send Money</strong></div>
                    <div>2. Enter seller's number: <strong style={{ color:T.primary }}>{activeListing.seller_phone}</strong></div>
                    <div>3. Amount: <strong style={{ color:T.primary }}>Ksh {checkoutAmount.toLocaleString()}</strong></div>
                    <div>4. Confirm with seller in chat once sent</div>
                  </div>
                  <div style={{ background:T.coralSoft,borderRadius:10,padding:12,marginBottom:12,fontSize:11,color:T.coral,lineHeight:1.5 }}>
                    <Icon n="lock" s={12} /> Always meet in a safe public place or use delivery. Never send money before agreeing on terms in chat. Report any seller who behaves suspiciously.
                  </div>
                  <div style={{ marginBottom:12 }}>
                    <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:6 }}>M-Pesa confirmation code (optional, for your records)</label>
                    <input id="mpesaCodeInput" placeholder="QHX1234ABC" style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,boxSizing:"border-box",color:T.text }} />
                  </div>
                </div>
                <Btn onClick={()=>{
                  if(checkoutBusyRef.current) return;
                  if(!(checkoutAmount > 0)) { showToast("Enter the amount you agreed with the seller first.","error"); return; }
                  setConfirmDlg({ title:"Have you sent the money?", text:"Only continue if you have already sent the money to the seller on M-Pesa.", okLabel:"Yes, I've sent it", onOk: async()=>{
                  setConfirmDlg(null);
                  checkoutBusyRef.current = true;
                  try {
                  const code = document.getElementById("mpesaCodeInput")?.value || "";
                  const { error } = await sb.from("orders").insert({ listing_id:activeListing.id,buyer_phone:phone,buyer_name:userName,seller_phone:activeListing.seller_phone,amount:checkoutAmount,status:"buyer_paid_seller_directly",mpesa_code:code });
                  checkoutBusyRef.current = false;
                  if(error) { showToast("Couldn't record the order. Try again.","error"); return; }
                  // Tell the seller (chat message + bell + push/SMS). Best effort: never blocks the order.
                  try {
                    const amt = checkoutAmount.toLocaleString();
                    const short = `${userName} says they sent Ksh ${amt} for "${activeListing.title}".`;
                    await sb.from("chats").insert({ listing_id:String(activeListing.id||""), listing_title:activeListing.title, buyer_phone:phone, buyer_name:userName, seller_phone:activeListing.seller_phone, seller_name:activeListing.seller_name, sender_phone:phone, sender_name:userName, message:`💰 New order: ${short}${code?` M-Pesa code: ${code.toUpperCase()}.`:""} Please check your M-Pesa, then confirm in Profile → My Orders → Sales.`, read:false });
                    await sb.from("notifications").insert({ recipient_phone:activeListing.seller_phone, icon:"💰", read:false, title:"New order — please confirm payment", body:`${short} Check your M-Pesa, then confirm in My Orders → Sales.` });
                    fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:getLoginToken(), phone:activeListing.seller_phone, senderName:userName, message:`💰 New order for "${activeListing.title}" — please check M-Pesa and confirm.` }) }).catch(()=>{});
                  } catch(e) {}
                  setCheckStep(3); showToast("Order recorded — seller notified");
                  } finally { checkoutBusyRef.current = false; }
                  } });
                }} color={T.success}>I Have Sent the Money <Icon n="check" s={15} /></Btn>
              </div>
            )}
            {checkStep===3 && (
              <div style={{ textAlign:"center",padding:"20px 0" }}>
                <div style={{ color:T.success }}><Icon n="checkCircle" s={68} /></div>
                <div style={{ fontSize:22,fontWeight:900,color:T.text,marginTop:16 }}>Order Recorded</div>
                <div style={{ fontSize:14,color:T.textMid,marginTop:10,lineHeight:1.6,padding:"0 10px" }}>You said you sent the money to the seller. KaziApa cannot check M-Pesa payments, so the seller must confirm they received it. Message the seller to let them know.</div>
                <div style={{ background:T.card,borderRadius:14,padding:16,margin:"20px 0",border:`1px solid ${T.border}`,fontSize:12,color:T.textMuted,lineHeight:1.6 }}>
                  ⏳ Status: <strong style={{ color:"#B7791F" }}>Awaiting seller confirmation</strong><br/>After the seller confirms, you can rate them from <strong>My Orders</strong> in your Profile.
                </div>
                <Btn onClick={()=>{ nav("orders","profile"); setCheckStep(1); }}>View My Orders</Btn>
                <div style={{ height:10 }} />
                <Btn onClick={()=>{ nav("home","home"); setCheckStep(1); }}>Back to Home</Btn>
              </div>
            )}
          </div>
        </div>
      )}

      {/* POST */}
      {screen==="post" && (
        <div>
          <BackHeader title={tr(lang,"Post a Listing")} onBack={()=>nav("home","home")} />
          <div style={{ padding:16 }}>
            <PhotoUploader photos={postPhotos} setPhotos={setPostPhotos} maxPhotos={6} />
            <Field label={tr(lang,"Title")} value={postTitle} onChange={setPostTitle} placeholder="e.g. Levi's Jeans Waist 34 Grade A" />
            <Field label={tr(lang,"Price (Ksh)")} value={postPrice} onChange={setPostPrice} placeholder="e.g. 850 or 12000-20000" />
            <Field label={tr(lang,"Description")} value={postDesc} onChange={setPostDesc} placeholder="Describe clearly — condition, size, colour, defects if any..." rows={4} />
            <div style={{ marginTop:-6,marginBottom:14 }}>
              <div onClick={aiWriteListing} style={{ display:"inline-flex",alignItems:"center",gap:6,padding:"8px 14px",borderRadius:20,background:T.primarySoft,color:T.primary,fontSize:12,fontWeight:800,cursor:aiBusy?"default":"pointer",opacity:aiBusy?0.6:1 }}>
                ✨ {aiBusy ? "Writing..." : "Help me write this"}
              </div>
              <div style={{ fontSize:11,color:T.textMuted,marginTop:5,lineHeight:1.4 }}>Type a few words (like “jeans size 34 used”) and/or add a photo. You can change the words before you post. Set your own price.</div>
              {aiDraft && (
                <div style={{ marginTop:10,background:T.card,border:`1px solid ${T.primary}`,borderRadius:12,padding:12 }}>
                  <div style={{ fontSize:11,fontWeight:800,color:T.primary,marginBottom:6 }}>✨ Suggested words</div>
                  {aiDraft.title && <div style={{ fontSize:14,fontWeight:800,color:T.text }}>{aiDraft.title}</div>}
                  {aiDraft.description && <div style={{ fontSize:13,color:T.textMid,marginTop:4,lineHeight:1.5 }}>{aiDraft.description}</div>}
                  <div style={{ display:"flex",gap:8,marginTop:10 }}>
                    <div onClick={()=>{ if(aiDraft.title) setPostTitle(aiDraft.title); if(aiDraft.description) setPostDesc(aiDraft.description); setAiDraft(null); }} style={{ flex:1,textAlign:"center",padding:"9px 0",borderRadius:10,background:T.primary,color:"#fff",fontSize:13,fontWeight:800,cursor:"pointer" }}>Use this</div>
                    <div onClick={()=>setAiDraft(null)} style={{ padding:"9px 16px",borderRadius:10,border:`1px solid ${T.border}`,color:T.textMuted,fontSize:13,fontWeight:700,cursor:"pointer" }}>Close</div>
                  </div>
                </div>
              )}
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>{tr(lang,"Category")}</label>
              <select value={postCat} onChange={e=>setPostCat(e.target.value)} style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,color:T.text,background:T.card }}>
                {CATEGORIES.filter(c=>c.id!=="nyumba").map(c=><option key={c.id} value={c.id}>{c.icon} {lang==="sw"?c.sw:c.en} — {c.sub}</option>)}
              </select>
            </div>
            <Field label={tr(lang,"Your Town / Area")} value={postTown} onChange={setPostTown} placeholder="e.g. Butula, Kondele, Gikomba, Nakuru CBD..." />
            <div onClick={capturePostLocation} style={{ display:"flex",alignItems:"center",gap:6,marginTop:-8,marginBottom:14,fontSize:12,fontWeight:700,color:postLat?T.success:T.primary,cursor:"pointer" }}>
              📍 {postLocating ? "Getting your location..." : postLat ? "Location attached — buyers can find you with Near Me" : "Attach my exact location (helps buyers find you nearby)"}
            </div>
            <MarketPicker marketId={postMarketId} marketName={postMarketName} onPick={(id,name)=>{ setPostMarketId(id); setPostMarketName(name); }} />
            <div style={{ background:T.accentSoft,borderRadius:14,padding:16,marginBottom:18,border:`1px solid ${T.accent}` }}>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                <div><div style={{ fontWeight:700,color:T.text,fontSize:14 }}><Icon n="zap" s={15} /> Boost this Listing</div><div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>Appear at the top — pick 24 hours to 30 days after publishing (from Ksh 30)</div></div>
                <div onClick={()=>setPostBoost(!postBoost)} style={{ width:48,height:26,borderRadius:13,background:postBoost?T.accent:T.border,position:"relative",cursor:"pointer",flexShrink:0 }}>
                  <div style={{ width:20,height:20,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:postBoost?25:3,transition:"left 0.2s",boxShadow:"0 1px 3px rgba(0,0,0,0.2)" }} />
                </div>
              </div>
            </div>
            <Btn onClick={postListing} disabled={posting}>{posting?"Posting...":postBoost?"Publish, then choose boost":tr(lang,"Publish — Free")}</Btn>
            <div style={{ textAlign:"center",fontSize:11,color:T.textMuted,marginTop:8 }}>{tr(lang,"Listings go live immediately on KaziApa.")}</div>
          </div>
        </div>
      )}

      {/* REQUESTS */}
      {screen==="requests" && (
        <RequestBoard userName={userName} phone={phone} town={town} requests={requests} setRequests={setRequests} showToast={showToast} />
      )}

      {/* PROFILE */}
      {screen==="profile" && (
        <div>
          <div style={{ background:T.primary,padding:"22px 16px 18px" }}>
            <div style={{ display:"flex",alignItems:"center",gap:14 }}>
              <label style={{ position:"relative",width:58,height:58,borderRadius:"50%",background:T.accent,display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,fontWeight:800,color:T.primary,cursor:"pointer",flexShrink:0,overflow:"hidden" }}>
                {userAvatar
                  ? <img src={userAvatar} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} />
                  : userName[0]?.toUpperCase()
                }
                {avatarUploading && <div style={{ position:"absolute",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,color:"#fff" }}>...</div>}
                <input type="file" accept="image/*" onChange={e=>uploadAvatar(e.target.files?.[0])} style={{ display:"none" }} />
              </label>
              <div>
                <div style={{ color:"#fff",fontWeight:800,fontSize:18 }}>{userName}</div>
                <div style={{ color:"rgba(255,255,255,0.6)",fontSize:12 }}>{userTown} · {phone}</div>
              </div>
            </div>
          </div>
          <div style={{ padding:16 }}>
            <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:14,marginBottom:14 }}>
              <div style={{ fontSize:14,fontWeight:700,color:T.text }}>Your availability today</div>
              <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Buyers see this on your listings and in chats. It resets after 24 hours.</div>
              <div style={{ display:"flex",gap:8,marginTop:10 }}>
                {Object.entries(AVAIL).map(([k,v])=>{
                  const on = availabilityOf(myAvail)?.key===k;
                  return <button key={k} onClick={()=>setAvailability(k)} style={{ flex:1,padding:"9px 4px",borderRadius:10,border:`1.5px solid ${on?v.color:T.border}`,background:on?"#fff":T.surface,color:on?v.color:T.textMid,fontSize:12,fontWeight:700,cursor:"pointer" }}>{v.dot} {v.label}</button>;
                })}
              </div>
            </div>
            {planStatus && (() => {
              const now = new Date();
              const chatActive = planStatus.chat_unlimited_until && new Date(planStatus.chat_unlimited_until) > now;
              const badgeActive = planStatus.is_verified && planStatus.verified_expires_at && new Date(planStatus.verified_expires_at) > now;
              if (!chatActive && !badgeActive) {
                return (
                  <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:14,marginBottom:14 }}>
                    <div style={{ fontSize:14,fontWeight:700,color:T.text }}>Free Plan</div>
                    <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>10 free conversation-starts/day · No active plan</div>
                  </div>
                );
              }
              const fmtRemaining = (until) => {
                const ms = new Date(until) - now;
                const hrs = Math.floor(ms/3600000);
                if (hrs < 1) return `${Math.max(1,Math.floor(ms/60000))} min left`;
                if (hrs < 24) return `${hrs}h left`;
                return `${Math.floor(hrs/24)}d left`;
              };
              return (
                <div style={{ background:T.successSoft,border:`1px solid ${T.success}`,borderRadius:14,padding:14,marginBottom:14 }}>
                  {chatActive && (
                    <div style={{ marginBottom:badgeActive?8:0 }}>
                      <div style={{ fontSize:14,fontWeight:800,color:"#145A36" }}>
                        ⚡ {planStatus.chat_plan_tier==="daily"?"Daily Pass":planStatus.chat_plan_tier==="week"?"Weekly Plan":"Monthly Plan"} Active
                      </div>
                      <div style={{ fontSize:11,color:"#145A36",marginTop:2 }}>Unlimited messages · {fmtRemaining(planStatus.chat_unlimited_until)}</div>
                    </div>
                  )}
                  {badgeActive && (
                    <div>
                      <div style={{ fontSize:14,fontWeight:800,color:"#145A36" }}>✓ Verified Seller Badge</div>
                      <div style={{ fontSize:11,color:"#145A36",marginTop:2 }}>{fmtRemaining(planStatus.verified_expires_at)}</div>
                    </div>
                  )}
                  {(planStatus.free_boosts_remaining||0) > 0 && (
                    <div style={{ fontSize:11,color:"#145A36",marginTop:6,fontWeight:700 }}>✨ {planStatus.free_boosts_remaining} free boost{planStatus.free_boosts_remaining>1?"s":""} available</div>
                  )}
                </div>
              );
            })()}
            <div onClick={toggleNitumeAvailability} style={{ display:"flex",alignItems:"center",justifyContent:"space-between",background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:14,marginBottom:14,cursor:"pointer" }}>
              <div>
                <div style={{ fontSize:14,fontWeight:700,color:T.text }}>🛍️ Available for Nitume Jobs</div>
                <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Show up as an available shopper/errand-runner for nearby Nitume requests</div>
              </div>
              <div style={{ width:44,height:26,borderRadius:20,background:nitumeAvailable?T.primary:T.border,position:"relative",flexShrink:0 }}>
                <div style={{ width:20,height:20,borderRadius:"50%",background:"#fff",position:"absolute",top:3,left:nitumeAvailable?21:3,transition:"left 0.15s" }} />
              </div>
            </div>
            {[
              { icon:"💚",label:"WhatsApp Notifications", action:()=>showToast("WhatsApp notifications are automatic — no setup needed! 💚") },
              { icon:"🏪",label:"My Kiosk",           action:()=>nav("kiosk","profile") },
              { icon:"🔎",label:"Find a Pro",         action:()=>nav("kiosks","home") },
              { icon:"💬",label:"My Chats",           action:()=>nav("chats","profile") },
              { icon:"📦",label:"My Listings",       action:()=>nav("myListings","profile") },
              { icon:"🛒",label:"My Orders",          action:()=>nav("orders","profile") },
              { icon:"🏠",label:"Housing & Rentals",  action:()=>nav("housing","browse"), highlight:true },
              { icon:"⚡",label:"Upgrade Plan",       action:()=>setShowUpgrade(true), accent:true },
              { icon:"✓", label:"Get Verified Badge", action:()=>setShowUpgrade(true), accent:true },
              { icon:"🌍",label:"Language",           action:()=>setLang(lang==="en"?"sw":"en"), sub:lang==="en"?"Switch to Kiswahili":"Switch to English" },
              { icon:"📜",label:"Community Guidelines", action:()=>nav("guidelines","profile") },
              { icon:"🔒",label:"Privacy Policy",     action:()=>nav("privacy","profile") },
              { icon:"📋",label:"Terms & Conditions", action:()=>nav("terms","profile") },
              { icon:"ℹ️",label:"About KaziApa",      action:()=>nav("about","profile") },
              ...(ADMIN_PHONES.includes(phone) ? [{ icon:"🛠️",label:"Admin Panel", action:()=>nav("admin","profile"), accent:true }] : []),
              { icon:"💡",label:"Why KaziApa",         action:()=>nav("whykaziapa","profile") },
              { icon:"📧",label:"Contact Us",          action:()=>nav("contact","profile") },
              { icon:"🗑️",label:"Delete my account",  action:deleteMyAccount },
              { icon:"🚪",label:"Log Out",            action:()=>setShowLogoutConfirm(true) },
            ].map((item,i)=>(
              <div key={i} onClick={item.action} style={{ background:T.card,borderRadius:13,padding:"14px 16px",marginBottom:8,display:"flex",alignItems:"center",gap:13,cursor:"pointer",border:item.accent?`1px solid ${T.accent}`:item.highlight?`1px solid ${T.primary}`:`1px solid ${T.border}` }}>
                <span style={{ fontSize:20 }}>{item.icon}</span>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:14,fontWeight:item.accent||item.highlight?700:500,color:item.accent?T.accentDark:item.highlight?T.primary:T.text }}>{tr(lang,item.label)}</div>
                  {item.sub && <div style={{ fontSize:11,color:T.textMuted,marginTop:1 }}>{item.sub}</div>}
                </div>
                <span style={{ color:T.textMuted,fontSize:16 }}>›</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* USAFIRI */}
      {screen==="usafiri" && (
        <UsafiriScreen userName={userName} phone={phone} town={town} showToast={showToast} onBack={()=>nav("home","home")} lang={lang} />
      )}

      {/* SHAMBA */}
      {screen==="shamba" && (
        <ShambaScreen userName={userName} phone={phone} town={town} showToast={showToast} onBack={()=>nav("home","home")} lang={lang} />
      )}

      {/* FUNDI */}
      {screen==="fundi" && (
        <FundiScreen userName={userName} phone={phone} town={town} showToast={showToast} onBack={()=>nav("home","home")} lang={lang} />
      )}

      {/* JOBS */}
      {screen==="jobs" && (
        <JobsScreen userName={userName} phone={phone} town={town} showToast={showToast} onBack={()=>nav("home","home")} lang={lang} />
      )}

      {/* HOUSING */}
      {screen==="housing" && (
        <HousingScreen lang={lang} town={town} showToast={showToast} onBack={()=>nav("home","home")} userName={userName} phone={phone} onOpenRentTracker={()=>nav("rentTracker","housing")} />
      )}

      {/* RENT TRACKER */}
      {screen==="rentTracker" && (
        <RentTrackerScreen town={town} showToast={showToast} onBack={()=>nav("housing","home")} userName={userName} phone={phone} />
      )}

      {/* NITUME */}
      {screen==="nitume" && (
        <NitumeScreen town={town} showToast={showToast} onBack={()=>nav("home","home")} userName={userName} phone={phone} />
      )}

      {/* MY MARKET */}
      {screen==="market" && (
        <MarketListScreen phone={phone} userName={userName} town={userTown} showToast={showToast}
          onBack={()=>nav("home","home")}
          onOpenMarket={(m)=>{ setActiveMarket(m); nav("marketProfile","home"); }} />
      )}
      {screen==="marketProfile" && activeMarket && (
        <MarketProfileScreen key={activeMarket.id} onOpenPlace={(m)=>setActiveMarket(m)} market={activeMarket} phone={phone} userName={userName} showToast={showToast}
          onBack={()=>nav(activeMarket.type==="hood" ? "hood" : "market","home")}
          onAddBusiness={()=>{ nav("kiosk","profile"); }}
          onRequestGuide={()=>{
            try { sessionStorage.setItem("kaziapa_pending_guide_request", JSON.stringify({ marketName:activeMarket.name })); } catch(e) {}
            nav("nitume","home");
          }} />
      )}

      {/* MY HOOD */}
      {screen==="hood" && (
        <HoodListScreen phone={phone} userName={userName} showToast={showToast}
          onBack={()=>nav("home","home")}
          onOpenMarket={(h)=>{ setActiveMarket(h); nav("marketProfile","home"); }}
          navState={hoodNavState} setNavState={setHoodNavState} />
      )}

      {/* BOTTOM NAV */}
      {screen!=="chat" && (
        <div style={{ position:"fixed",bottom:0,left:"50%",transform:`translate(-50%, ${navVisible?"0":"100%"})`,transition:"transform 0.25s ease",width:"100%",maxWidth:430,background:T.card,borderTop:`1px solid ${T.border}`,display:"flex",zIndex:50,boxShadow:"0 -2px 12px rgba(0,102,204,0.08)" }}>
          {[
            { ic:"home",en:"Home",    s:"home",     key:"home" },
            { ic:"search",en:"Browse",  s:"browse",   key:"browse" },
            { ic:"clipboard",en:"Requests",s:"requests", key:"requests" },
            { ic:"plus",en:"Post",    s:"post",      key:"post" },
            { ic:"user",en:"Profile", s:"profile",  key:"profile" },
          ].map(n=>(
            <div key={n.key} role="button" aria-label={n.en} onClick={()=>{ nav(n.s,n.key); if(n.s==="browse"){ setCatFilter(null); setBrowseTab("listings"); } }}
              style={{ flex:1,padding:"10px 0 8px",textAlign:"center",cursor:"pointer",position:"relative" }}>
              {n.key==="post"
                ? <div style={{ width:34,height:34,borderRadius:"50%",background:T.primary,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto",boxShadow:"0 2px 8px rgba(0,102,204,0.35)" }}><Icon n="plus" s={20} /></div>
                : <div style={{ color:activeNav===n.key?T.primary:T.textMuted,display:"flex",justifyContent:"center",height:34,alignItems:"center" }}><Icon n={n.ic} s={22} /></div>}
              {n.key==="profile" && unreadCount > 0 && (
                <div style={{ position:"absolute",top:6,right:"50%",transform:"translateX(160%)",background:T.coral,color:"#fff",borderRadius:"50%",width:16,height:16,fontSize:9,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center" }}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </div>
              )}
              <div style={{ fontSize:9,color:activeNav===n.key?T.primary:T.textMuted,fontWeight:activeNav===n.key?800:400,marginTop:2 }}>{tr(lang,n.en)}</div>
              {activeNav===n.key && <div style={{ width:16,height:3,background:T.primary,borderRadius:2,margin:"3px auto 0" }} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── JOBS SCREEN ─────────────────────────────────────────────────────────────
function SimpleChatThread({ chatKey, title, otherName, otherPhone, currentPhone, currentName, themeColor, onClose, banner }) {
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendingImage, setSendingImage] = useState(false);
  const imgRef = useRef();

  useEffect(()=>{
    load();
    const interval = setInterval(load, 3000);
    return ()=>clearInterval(interval);
  },[]);

  async function load() {
    const { data } = await sb.from("chats").select("*").eq("listing_id",chatKey).order("created_at",{ ascending:true });
    setMsgs(data||[]);
    await sb.from("chats").update({ read:true }).eq("listing_id",chatKey).neq("sender_phone",currentPhone);
  }

  async function send() {
    if(!input.trim()) return;
    setSending(true);
    await sb.from("chats").insert({
      listing_id: chatKey, listing_title: title,
      buyer_phone: currentPhone, buyer_name: currentName,
      seller_phone: otherPhone, seller_name: otherName,
      sender_phone: currentPhone, sender_name: currentName,
      message: input, read:false,
    });
    setInput("");
    setSending(false);
    load();
  }

  async function sendImage(e) {
    const file = e.target.files?.[0];
    if(!file) return;
    setSendingImage(true);
    try {
      const url = await compressAndUploadChatImage(file);
      await sb.from("chats").insert({
        listing_id: chatKey, listing_title: title,
        buyer_phone: currentPhone, buyer_name: currentName,
        seller_phone: otherPhone, seller_name: otherName,
        sender_phone: currentPhone, sender_name: currentName,
        message: "📷 Photo", image_url: url, read:false,
      });
      load();
    } catch(err) { askNotice("Couldn't send that photo — try again."); }
    setSendingImage(false);
    e.target.value = "";
  }

  return (
    <div style={{ position:"fixed", inset:0, background:"#fff", zIndex:200, display:"flex", flexDirection:"column" }}>
      <div style={{ background:themeColor||T.primary, padding:"16px 16px 14px", color:"#fff", display:"flex", alignItems:"center", gap:10 }}>
        <span onClick={onClose} style={{ cursor:"pointer", fontSize:20 }}>←</span>
        <div>
          <div style={{ fontWeight:800, fontSize:15 }}>{otherName}</div>
          <div style={{ fontSize:11, opacity:0.85 }}>{title}</div>
        </div>
      </div>
      {banner}
      <div style={{ flex:1, overflowY:"auto", padding:14, background:T.bg }}>
        {msgs.length===0 && <div style={{ textAlign:"center", color:T.textMuted, fontSize:12, marginTop:20 }}>No messages yet — say hello 👋</div>}
        {msgs.map(m=>(
          <div key={m.id} style={{ display:"flex", justifyContent:m.sender_phone===currentPhone?"flex-end":"flex-start", marginBottom:8 }}>
            <div style={{ maxWidth:"75%", padding:m.image_url?6:"9px 13px", borderRadius:14, fontSize:13, background:m.sender_phone===currentPhone?(themeColor||T.primary):T.card, color:m.sender_phone===currentPhone?"#fff":T.text, border:m.sender_phone===currentPhone?"none":`1px solid ${T.border}` }}>
              {m.image_url ? <img src={m.image_url} alt="" onClick={()=>window.open(m.image_url,"_blank")} style={{ maxWidth:200,borderRadius:10,display:"block",cursor:"pointer" }} /> : m.message}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:8, padding:12, borderTop:`1px solid ${T.border}`, background:"#fff" }}>
        <input type="file" accept="image/*" ref={imgRef} onChange={sendImage} style={{ display:"none" }} />
        <button onClick={()=>imgRef.current?.click()} disabled={sendingImage} style={{ width:44,height:44,borderRadius:"50%",background:T.surface,border:`1px solid ${T.border}`,color:T.textMid,fontSize:16,cursor:sendingImage?"default":"pointer",flexShrink:0 }}>{sendingImage?"⏳":"📷"}</button>
        <input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter") send(); }} placeholder="Type a message..."
          style={{ flex:1, padding:12, borderRadius:20, border:`1px solid ${T.border}`, fontSize:14 }} />
        <button onClick={send} disabled={sending||!input.trim()} style={{ padding:"0 18px", background:themeColor||T.primary, color:"#fff", border:"none", borderRadius:20, fontWeight:700, cursor:"pointer" }}>Send</button>
      </div>
    </div>
  );
}

function JobsScreen({ userName, phone, town, showToast, onBack, lang }) {
  const [tab, setTab]           = useState("need"); // need | offer
  const [jobs, setJobs]         = useState([]);
  const [seekers, setSeekers]   = useState([]);
  const [loading, setLoading]   = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [activeItem, setActiveItem] = useState(null);
  const [jobChat, setJobChat] = useState(null);

  // Job form
  const [title, setTitle]         = useState("");
  const [pay, setPay]             = useState("");
  const [jobTown, setJobTown]     = useState(town !== "All" ? town : "");
  const [desc, setDesc]           = useState("");
  const [jobType, setJobType]     = useState("Full Time");
  const [skills, setSkills]       = useState("");
  const [posting, setPosting]     = useState(false);
  const [jobMarketId, setJobMarketId] = useState(null);
  const [jobMarketName, setJobMarketName] = useState("");

  const JOB_TYPES = ["Full Time", "Part Time", "Contract", "Daily Pay", "Weekend Only", "One-off Job"];
  // Pay unit shown next to the amount, based on the job type chosen when posting
  const payUnit = (t) => t==="Daily Pay" || t==="Weekend Only" ? "per day" : t==="One-off Job" ? "per job" : t==="Contract" ? "per contract" : "per month";
  const JOB_CATS  = ["Shop Attendant","Driver","House Help","Security Guard","Fundi/Artisan","Farm Worker","Cook","Delivery Rider","Cashier","Teacher","Nurse/Health","IT/Tech","Sales","Other"];

  useEffect(() => { loadJobs(); }, [tab]);

  async function loadJobs() {
    setLoading(true);
    if (tab === "need") {
      const { data } = await sb.from("listings").select("*").eq("category","kazi").eq("job_mode","need").order("created_at",{ ascending:false }).limit(30);
      setJobs(data || []);
    } else {
      const { data } = await sb.from("listings").select("*").eq("category","kazi").eq("job_mode","offer").order("created_at",{ ascending:false }).limit(30);
      setSeekers(data || []);
    }
    setLoading(false);
  }

  async function postJob() {
    if (!title || !pay || !jobTown) { showToast("Fill in title, pay and town","error"); return; }
    setPosting(true);
    const { error } = await sb.from("listings").insert({
      title, price: parseInt(pay), description: desc,
      category: "kazi", town: jobTown,
      seller_name: userName, seller_phone: phone,
      job_mode: tab, job_type: jobType,
      skills_required: tab === "need" ? desc : skills,
      market_id: jobMarketId, market_name: jobMarketName||null,
    });
    if (error) { showToast("Error posting. Try again.","error"); }
    else {
      showToast(tab === "need" ? "Job posted! People looking for work can apply now. 🎉" : "Posted! People who need help can find you. 🎉");
      setTitle(""); setPay(""); setDesc(""); setJobTown(""); setSkills("");
      setJobMarketId(null); setJobMarketName("");
      setShowForm(false);
      await loadJobs();
    }
    setPosting(false);
  }

  const items = tab === "need" ? jobs : seekers;

  if (activeItem) return (
    <div>
      <BackHeader title={activeItem.title} onBack={() => setActiveItem(null)} />
      <div style={{ padding: 16 }}>
        <div style={{ background: T.card, borderRadius: 16, padding: 16, marginBottom: 12, border: `1px solid ${T.border}` }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8 }}>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:18, fontWeight:800, color:T.text }}>{activeItem.title}</div>
              <div style={{ fontSize:12, color:T.textMuted, marginTop:3 }}>📍 {activeItem.town}</div>
              <div style={{ marginTop:6, display:"flex", gap:6, flexWrap:"wrap" }}>
                {activeItem.job_type && <Pill color={T.primary} bg={T.primarySoft}>{activeItem.job_type}</Pill>}
                {tab === "need" ? <Pill color="#B7410E" bg="#FFF0E8">Hiring</Pill> : <Pill color={T.success} bg={T.successSoft}>Available</Pill>}
              </div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:20, fontWeight:900, color:T.primary }}>Ksh {activeItem.price?.toLocaleString()}</div>
              <div style={{ fontSize:11, color:T.textMuted }}>{tab === "need" ? payUnit(activeItem.job_type) : "expected"}</div>
            </div>
          </div>
          {activeItem.description && <div style={{ marginTop:12, fontSize:13, color:T.textMid, lineHeight:1.6 }}>{activeItem.description}</div>}
        </div>
        <div style={{ background:T.card, borderRadius:14, padding:14, marginBottom:14, border:`1px solid ${T.border}`, display:"flex", alignItems:"center", gap:12 }}>
          <div style={{ width:46, height:46, borderRadius:"50%", background:T.primary, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:800, fontSize:20 }}>{activeItem.seller_name?.[0]}</div>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:700, color:T.text }}>{activeItem.seller_name}</div>
            <div style={{ fontSize:11, color:T.textMuted }}>{tab === "need" ? "Hiring" : "Looking for work"}</div>
          </div>
        </div>
        <div style={{ background:T.successSoft, borderRadius:13, padding:13, marginBottom:16, fontSize:12, color:"#145A36", lineHeight:1.5 }}>
          💬 Chat safely inside KaziApa — phone numbers stay private until you both agree to share.
        </div>
        {activeItem.seller_phone !== phone && (
          <>
            <button style={{ width:"100%", padding:16, background:T.primary, color:"#fff", border:"none", borderRadius:14, fontSize:16, fontWeight:800, cursor:"pointer", marginBottom:10 }}
              onClick={() => setJobChat(activeItem)}>
              💬 {tab === "need" ? "Apply for this Job" : "Contact this Person"}
            </button>
            <a href={`tel:${activeItem.seller_phone}`} style={{ textDecoration:"none" }}>
              <button style={{ width:"100%", padding:14, background:T.successSoft, color:T.success, border:"none", borderRadius:14, fontSize:14, fontWeight:800, cursor:"pointer" }}>
                📞 Call {activeItem.seller_name}
              </button>
            </a>
          </>
        )}
        {activeItem.seller_phone === phone && (
          <button onClick={async()=>{
            if(await askConfirm("Delete this listing?")) {
              const { error } = await sb.from("listings").delete().eq("id",activeItem.id);
              if (error) { showToast("Delete failed: " + error.message, "error"); return; }
              showToast("Listing deleted."); setActiveItem(null); await loadJobs();
            }
          }} style={{ width:"100%", padding:14, background:T.coral, color:"#fff", border:"none", borderRadius:14, fontSize:14, fontWeight:800, cursor:"pointer" }}>
            🗑️ Delete This Listing
          </button>
        )}
      </div>
      {jobChat && (
        <SimpleChatThread chatKey={`jobs-${activeItem.id}`} title={activeItem.title} otherName={activeItem.seller_name} otherPhone={activeItem.seller_phone}
          currentPhone={phone} currentName={userName} themeColor={T.primary} onClose={()=>setJobChat(null)} />
      )}
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div style={{ background:"#B7410E", padding:"16px 16px 0", borderRadius:"0 0 18px 18px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
          <div onClick={onBack} style={{ color:"#fff", fontSize:22, cursor:"pointer" }}>←</div>
          <div style={{ color:"#fff", fontWeight:800, fontSize:18, flex:1 }}>💼 Jobs & Gigs</div>
          <button onClick={() => setShowForm(true)}
            style={{ background:T.accent, border:"none", borderRadius:20, padding:"6px 14px", fontSize:12, fontWeight:800, color:"#B7410E", cursor:"pointer" }}>
            + Post
          </button>
        </div>
        {/* Two main buttons */}
        <div style={{ display:"flex", gap:8, paddingBottom:16 }}>
          <div onClick={() => setTab("need")}
            style={{ flex:1, background:tab==="need"?"#fff":"rgba(255,255,255,0.15)", color:tab==="need"?"#B7410E":"#fff", borderRadius:12, padding:"12px 0", textAlign:"center", cursor:"pointer", fontWeight:800, fontSize:14 }}>
            🧑‍🔧 I need a worker<div style={{ fontSize:10, fontWeight:400, marginTop:2, opacity:0.8 }}>Post a job or gig</div>
          </div>
          <div onClick={() => setTab("offer")}
            style={{ flex:1, background:tab==="offer"?"#fff":"rgba(255,255,255,0.15)", color:tab==="offer"?"#B7410E":"#fff", borderRadius:12, padding:"12px 0", textAlign:"center", cursor:"pointer", fontWeight:800, fontSize:14 }}>
            🙋 I need work<div style={{ fontSize:10, fontWeight:400, marginTop:2, opacity:0.8 }}>Show what you can do</div>
          </div>
        </div>
      </div>

      {/* Post form modal */}
      {showForm && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={() => setShowForm(false)}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e => e.stopPropagation()}>
            <div style={{ fontWeight:800, color:T.text, fontSize:17, marginBottom:4 }}>
              {tab === "need" ? "🧑‍🔧 Post a Job or Gig" : "🙋 Show What Work You Can Do"}
            </div>
            <div style={{ fontSize:12, color:T.textMuted, marginBottom:16 }}>
              {tab === "need" ? "Shop, home, shamba, fundi, mama fua — any work you need done" : "No CV needed. Just tell people what you can do."}
            </div>
            <Field label={tab === "need" ? "Job Title" : "Your Name / Role"} value={title} onChange={setTitle}
              placeholder={tab === "need" ? "e.g. Shop attendant, Mama fua needed" : "e.g. Mary — Mama fua, John — Driver"} />
            <Field label={(tab === "need" ? "Pay (Ksh) " : "Expected Pay (Ksh) ") + payUnit(jobType)} value={pay} onChange={setPay} placeholder="15000" type="number" />
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:7 }}>Job Type</label>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                {JOB_TYPES.map(t => (
                  <div key={t} onClick={() => setJobType(t)}
                    style={{ background:jobType===t?"#B7410E":T.surface, color:jobType===t?"#fff":T.textMid, borderRadius:20, padding:"5px 12px", fontSize:12, fontWeight:600, cursor:"pointer", border:`1px solid ${jobType===t?"#B7410E":T.border}` }}>
                    {t}
                  </div>
                ))}
              </div>
            </div>
            <Field label="Your Town / Area" value={jobTown} onChange={setJobTown} placeholder="e.g. Nakuru CBD, Kondele..." />
            <Field label={tab === "need" ? "Job Description & Requirements" : "Your Skills & Experience"}
              value={tab === "need" ? desc : skills} onChange={tab === "need" ? setDesc : setSkills}
              placeholder={tab === "need" ? "Describe the job, working hours, requirements..." : "Describe your skills, experience, what you can do..."} rows={4} />
            <MarketPicker marketId={jobMarketId} marketName={jobMarketName} onPick={(id,name)=>{ setJobMarketId(id); setJobMarketName(name); }} />
            <button onClick={postJob} disabled={posting}
              style={{ width:"100%", padding:15, background:posting?"#ccc":"#B7410E", color:"#fff", border:"none", borderRadius:13, fontSize:15, fontWeight:800, cursor:posting?"default":"pointer" }}>
              {posting ? "Posting..." : tab === "need" ? "Post Job →" : "Post My Skills →"}
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div style={{ padding:16 }}>
        <div style={{ background:tab==="need"?"#FFF0E8":T.successSoft, borderRadius:12, padding:"10px 14px", marginBottom:14, fontSize:12, color:tab==="need"?"#B7410E":"#145A36" }}>
          {tab === "need"
            ? "🧑‍🔧 Jobs and gigs from people who need help. Tap any to apply."
            : "🙋 People looking for work. Tap any to contact them."}
        </div>
        {loading
          ? <div style={{ textAlign:"center", padding:30, color:T.textMuted }}>Loading...</div>
          : items.length === 0
            ? <div style={{ textAlign:"center", padding:"40px 0", color:T.textMuted }}>
                <div style={{ fontSize:44 }}>💼</div>
                <div style={{ fontWeight:700, color:T.text, fontSize:15, marginTop:12 }}>
                  {tab === "need" ? "No job vacancies yet." : "No job seekers yet."}
                </div>
                <div style={{ fontSize:13, marginTop:6 }}>No opportunities posted here yet. Be the first to share one.</div>
                <button onClick={() => setShowForm(true)}
                  style={{ marginTop:16, background:"#B7410E", color:"#fff", border:"none", borderRadius:11, padding:"11px 24px", fontSize:14, fontWeight:700, cursor:"pointer" }}>
                  + {tab === "need" ? "Post a Job" : "Post Your Skills"}
                </button>
              </div>
            : items.map(item => (
              <div key={item.id} onClick={() => setActiveItem(item)}
                style={{ background:T.card, borderRadius:14, marginBottom:10, cursor:"pointer", border:`1px solid ${T.border}`, overflow:"hidden", display:"flex" }}>
                <div style={{ width:5, flexShrink:0, background:"#B7410E" }} />
                <div style={{ padding:"12px 14px", flex:1 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", gap:8 }}>
                    <div style={{ flex:1 }}>
                      <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{item.title}</div>
                      <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>📍 {item.town} · {item.seller_name}</div>
                      <div style={{ display:"flex", gap:6, marginTop:6, flexWrap:"wrap" }}>
                        {item.job_type && <Pill color="#B7410E" bg="#FFF0E8">{item.job_type}</Pill>}
                        {tab === "need" ? <Pill color={T.success} bg={T.successSoft}>Hiring</Pill> : <Pill color={T.primary} bg={T.primarySoft}>Available</Pill>}
                      </div>
                    </div>
                    <div style={{ textAlign:"right", flexShrink:0 }}>
                      <div style={{ fontSize:15, fontWeight:800, color:"#B7410E" }}>Ksh {item.price?.toLocaleString()}</div>
                      <div style={{ fontSize:10, color:T.textMuted }}>{tab === "need" ? payUnit(item.job_type) : "expected"}</div>
                    </div>
                  </div>
                  {item.description && <div style={{ fontSize:12, color:T.textMid, marginTop:8, lineHeight:1.5, overflow:"hidden", display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical" }}>{item.description}</div>}
                </div>
              </div>
            ))
        }
      </div>
    </div>
  );
}

// ─── HOUSING SCREEN ──────────────────────────────────────────────────────────
function HousingScreen({ lang, town, showToast, onBack, userName, phone, onOpenRentTracker }) {
  const [tab, setTab]           = useState("browse");
  const [properties, setProperties] = useState([]);
  const [loading, setLoading]   = useState(false);
  const [selected, setSelected] = useState(null);
  const [showPost, setShowPost] = useState(false);
  const [bookStep, setBookStep] = useState(1);
  const [viewingDone, setViewingDone] = useState(false);
  const [tenantRating, setTenantRating] = useState(null);
  const [showTip, setShowTip]   = useState(false);
  const [tipAmount, setTipAmount] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [contactPhone, setContactPhone] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [posting, setPosting]   = useState(false);
  const [photos, setPhotos]     = useState([]);

  // Post form
  const [pTitle, setPTitle]     = useState("");
  const [pRent, setPRent]       = useState("");
  const [pType, setPType]       = useState("Bedsitter");
  const [pTown, setPTown]       = useState(town !== "All" ? town : "");
  const [pArea, setPArea]       = useState("");
  const [pDesc, setPDesc]       = useState("");
  const [pBeds, setPBeds]       = useState("0");
  const [pBaths, setPBaths]     = useState("1");

  const TYPES = ["Bedsitter","Single Room","1 Bedroom","2 Bedrooms","3 Bedrooms","House","Maisonette"];

  useEffect(() => { loadProperties(); }, [town]);

  async function loadProperties() {
    setLoading(true);
    let q = sb.from("properties").select("id,created_at,title,description,rent,type,town,area,bedrooms,bathrooms,agent_name,agent_rating,agent_viewings,verified,available,strikes,photos").order("created_at", { ascending:false });
    if (town !== "All") q = q.eq("town", town);
    const { data } = await q.limit(30);
    setProperties(data || []);
    setLoading(false);
  }

  async function postProperty() {
    if (!pTitle || !pRent || !pTown) { showToast("Fill in title, rent and town","error"); return; }
    setPosting(true);
    const { error } = await sb.from("properties").insert({
      title:pTitle, rent:parseInt(pRent), type:pType, town:pTown,
      area:pArea, description:pDesc, bedrooms:parseInt(pBeds),
      bathrooms:parseInt(pBaths), agent_name:userName,
      agent_phone:phone, photos, available:true,
      verified:false, strikes:0, agent_rating:0, agent_viewings:0,
    });
    if (error) { showToast("Error posting. Try again.","error"); }
    else {
      showToast("Property listed! Goes live immediately. 🎉");
      setPTitle(""); setPRent(""); setPArea(""); setPDesc(""); setPhotos([]);
      setShowPost(false);
      await loadProperties();
      setTab("browse");
    }
    setPosting(false);
  }

  async function bookViewing(prop) {
    await sb.from("viewings").insert({
      property_id: prop.id, tenant_name:userName,
      tenant_phone:phone, agent_name:prop.agent_name,
      agent_phone:contactPhone, amount:150, status:"booked",
    });
    // Update agent viewings count
    await sb.from("properties").update({ agent_viewings: (prop.agent_viewings||0)+1 }).eq("id", prop.id);
  }

  // The server gives the agent's number only to the owner, the admin, or a tenant who paid the unlock
  async function fetchContact(id) {
    const { data, error } = await sb.rpc("housing_contact", { p_id:id });
    return (!error && data) ? String(data) : "";
  }
  useEffect(()=>{
    setContactPhone("");
    if (!selected) { setUnlocked(false); return; }
    setUnlocked(false);
    let alive = true;
    (async ()=>{
      const p = await fetchContact(selected.id);
      if (!alive) return;
      setContactPhone(p);
      setUnlocked(!!p);
    })();
    return ()=>{ alive = false; };
  },[selected]);

  async function unlockContact() {
    setUnlocking(true);
    try {
      const res = await fetch("/api/initiate-purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token:getLoginToken(), userId:phone, type:"contact_unlock", tier:"standard", listingId:selected.id }),
      });
      const data = await res.json();
      if (!data.success) { showToast(data.error || "Couldn't start payment. Try again.","error"); setUnlocking(false); return; }
      let attempts = 0;
      const poll = setInterval(async ()=>{
        attempts++;
        const p = await fetchContact(selected.id);
        if (p) {
          clearInterval(poll); setContactPhone(p); setUnlocked(true); setUnlocking(false);
          showToast("Contact unlocked!");
        } else if (attempts >= 20) {
          clearInterval(poll); setUnlocking(false);
          showToast("Payment not confirmed yet. Check your M-Pesa messages, or try again.","error");
        }
      },3000);
    } catch(err) {
      showToast("Something went wrong. Try again.","error");
      setUnlocking(false);
    }
  }

  // Property detail view
  if (selected) {
    return (
      <div>
        <BackHeader title={selected.title} onBack={()=>{ setSelected(null); setBookStep(1); setViewingDone(false); setTenantRating(null); }} />
        <div style={{ padding:16 }}>
          {/* Photos */}
          {selected.photos?.length > 0
            ? <div style={{ display:"flex", gap:8, overflowX:"auto", marginBottom:16 }}>
                {selected.photos.map((url,i)=>(
                  <img key={i} src={url} alt="" style={{ width:i===0?280:160, height:180, objectFit:"cover", borderRadius:14, flexShrink:0 }} />
                ))}
              </div>
            : <div style={{ background:T.border, borderRadius:16, height:160, display:"flex", alignItems:"center", justifyContent:"center", fontSize:80, marginBottom:16 }}>🏠</div>
          }
          {/* Details */}
          <div style={{ background:T.card, borderRadius:16, padding:16, marginBottom:12, border:`1px solid ${T.border}` }}>
            <div style={{ display:"flex", justifyContent:"space-between", gap:8 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:18, fontWeight:800, color:T.text }}>{selected.title}</div>
                <div style={{ fontSize:12, color:T.textMuted, marginTop:3 }}>📍 {selected.area && selected.area+", "}{selected.town}</div>
                <div style={{ display:"flex", gap:6, marginTop:6, flexWrap:"wrap" }}>
                  <Pill color={T.primary} bg={T.primarySoft}>{selected.type}</Pill>
                  {selected.bedrooms > 0 && <Pill color={T.success} bg={T.successSoft}>🛏 {selected.bedrooms}BR</Pill>}
                  {selected.available ? <Pill color={T.success} bg={T.successSoft}>✓ Available</Pill> : <Pill color={T.coral} bg={T.coralSoft}>Taken</Pill>}
                </div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:22, fontWeight:900, color:T.primary }}>Ksh {selected.rent?.toLocaleString()}</div>
                <div style={{ fontSize:11, color:T.textMuted }}>per month</div>
              </div>
            </div>
            {selected.description && <div style={{ marginTop:12, fontSize:13, color:T.textMid, lineHeight:1.6 }}>{selected.description}</div>}
          </div>
          {/* Agent card */}
          <div style={{ background:T.card, borderRadius:14, padding:14, marginBottom:12, border:`1px solid ${T.border}` }}>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              <div style={{ width:46, height:46, borderRadius:"50%", background:T.primary, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:800, fontSize:20 }}>{selected.agent_name?.[0]}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700, color:T.text }}>{selected.agent_name}</div>
                <div style={{ fontSize:11, color:T.textMuted }}>Agent · {selected.agent_viewings||0} viewings</div>
              </div>
            </div>
            {/* Trust line */}
            <div style={{ fontSize:12, color:T.textMuted, marginTop:10 }}>
              {selected.agent_verified ? "✅ Verified" : "Not yet verified"}
              {" · ⭐ "}{(selected.agent_rating||0).toFixed(1)}{" ("}{selected.agent_completed_count||0}{" completed)"}
              {" · "}{selected.agent_reports_count||0}{" reports"}
            </div>
            {/* Contact — blurred until unlocked */}
            <div style={{ marginTop:12, paddingTop:12, borderTop:`1px solid ${T.border}` }}>
              {unlocked ? (
                <>
                  <div style={{ fontSize:14, fontWeight:700, color:T.primary, marginBottom:2 }}>📞 {contactPhone}</div>
                  <div style={{ fontSize:12, color:T.textMuted, marginBottom:10 }}>📍 {selected.area && selected.area+", "}{selected.town}</div>
                  <div style={{ display:"flex", gap:8 }}>
                    <a href={`tel:${contactPhone}`} style={{ flex:1, textDecoration:"none" }}>
                      <button style={{ width:"100%", padding:11, background:T.card, color:T.primary, border:`1px solid ${T.primary}`, borderRadius:11, fontSize:13, fontWeight:700, cursor:"pointer" }}>📞 Call</button>
                    </a>
                    <a href={`https://wa.me/${contactPhone.replace(/^0/,"254").replace("+","")}?text=${encodeURIComponent(`Hi ${selected.agent_name}, I found your listing "${selected.title}" on KaziApa. Is it still available?`)}`} target="_blank" style={{ flex:1, textDecoration:"none" }}>
                      <button style={{ width:"100%", padding:11, background:"#25D366", color:"#fff", border:"none", borderRadius:11, fontSize:13, fontWeight:700, cursor:"pointer" }}>💬 Message Agent</button>
                    </a>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ fontSize:14, fontWeight:700, color:T.textMuted, filter:"blur(4px)", userSelect:"none", marginBottom:2 }}>📞 07•• ••• •••</div>
                  <div style={{ fontSize:12, color:T.textMuted, filter:"blur(3px)", userSelect:"none", marginBottom:10 }}>📍 •••••••••, •••••</div>
                  <button onClick={unlockContact} disabled={unlocking}
                    style={{ width:"100%", padding:12, background:unlocking?T.border:T.accent, color:T.primary, border:"none", borderRadius:12, fontSize:13, fontWeight:800, cursor:unlocking?"default":"pointer" }}>
                    {unlocking ? <><Icon n="phone" /> Check your phone for the M-Pesa prompt...</> : <><Icon n="unlock" /> Unlock Verified Contact — Ksh50</>}
                  </button>
                  <div style={{ fontSize:11, color:T.textMuted, textAlign:"center", marginTop:8 }}>
                    One-time unlock. Cheaper than a wasted trip to a fake listing.
                  </div>
                </>
              )}
            </div>
          </div>
          {/* Viewing booking flow */}
          {!unlocked && (
            <div style={{ background:T.primarySoft, borderRadius:12, padding:14, fontSize:12, color:T.primary, lineHeight:1.6, textAlign:"center" }}>
              🔒 Unlock the verified contact above to book a viewing.
            </div>
          )}
          {unlocked && !viewingDone && bookStep === 1 && (
            <>
              <div style={{ background:T.primarySoft, borderRadius:12, padding:12, marginBottom:16, fontSize:12, color:T.primary, lineHeight:1.5 }}>
                💡 <strong>How viewing works:</strong> Pay Ksh 150 directly to the agent once they confirm a time. Rate the viewing afterward — fake listings get reported and the agent receives a strike.
              </div>
              <Btn onClick={()=>setBookStep(2)}>📅 Book Viewing — Ksh 150</Btn>
              <button onClick={async()=>{
                const commission = Math.round((selected.rent||0) * 0.1);
                showToast(`Commission notice: Ksh ${commission.toLocaleString()} due to ${selected.agent_name}`);
              }} style={{ width:"100%", padding:13, background:T.card, color:T.primary, border:`1px solid ${T.primary}`, borderRadius:14, fontSize:14, fontWeight:700, cursor:"pointer", marginTop:10 }}>
                🏠 I Have Taken This House
              </button>
            </>
          )}
          {bookStep === 2 && !viewingDone && (
            <div>
              <div style={{ background:T.card, borderRadius:14, padding:16, marginBottom:14, border:`1px solid ${T.border}` }}>
                <div style={{ fontWeight:800, color:T.text, marginBottom:12 }}>Pay Ksh 150 Viewing Fee to Agent</div>
                <div style={{ background:T.surface, borderRadius:11, padding:14, fontSize:13, color:T.textMid, lineHeight:2 }}>
                  <div>1. M-Pesa → <strong>Send Money</strong></div>
                  <div>2. Agent's number: <strong style={{ color:T.primary }}>{contactPhone}</strong></div>
                  <div>3. Amount: <strong style={{ color:T.primary }}>Ksh 150</strong></div>
                </div>
                <div style={{ background:T.accentSoft, borderRadius:10, padding:12, marginTop:12, fontSize:11, color:T.accentDark, lineHeight:1.5 }}>
                  ⚠️ KaziApa does not yet hold this fee automatically. Pay only once the agent confirms a viewing time with you. If the house turns out to be fake, report it to us immediately.
                </div>
              </div>
              <Btn color={T.success} onClick={async()=>{ await bookViewing(selected); setViewingDone(false); setBookStep(3); showToast("Viewing booked! Agent notified."); }}>I Have Paid the Agent ✓</Btn>
            </div>
          )}
          {bookStep === 3 && !viewingDone && (
            <div style={{ textAlign:"center", padding:"20px 0" }}>
              <div style={{ fontSize:56 }}>📅</div>
              <div style={{ fontSize:18, fontWeight:800, color:T.text, marginTop:12 }}>Viewing Booked!</div>
              <div style={{ fontSize:13, color:T.textMuted, marginTop:8, lineHeight:1.6 }}>{selected.agent_name} has been notified and will contact you to confirm viewing time.</div>
              <div style={{ background:T.successSoft, borderRadius:12, padding:12, margin:"16px 0", fontSize:12, color:"#145A36" }}>
                💡 You paid this directly to the agent. Rate the house after viewing — it helps other tenants trust real listings.
              </div>
              <Btn onClick={()=>setViewingDone(true)}>✓ I Have Done the Viewing</Btn>
            </div>
          )}
          {viewingDone && tenantRating === null && (
            <div style={{ padding:"10px 0" }}>
              <div style={{ fontSize:16, fontWeight:800, color:T.text, textAlign:"center", marginBottom:16 }}>Was the house as described?</div>
              <Btn color={T.success} onClick={async()=>{
                await sb.from("viewings").update({ status:"completed", rating:"genuine" }).eq("property_id", selected.id).eq("tenant_phone", phone);
                setTenantRating("genuine"); showToast("Thanks for confirming! Agent's rating updated.");
              }}>✅ Yes — House is Genuine</Btn>
              <button onClick={async()=>{
                const { error:strikeErr } = await sb.from("properties").update({ strikes:(selected.strikes||0)+1 }).eq("id", selected.id);
                if (strikeErr) { showToast("Couldn't send the report. Try again.","error"); return; }
                await sb.from("viewings").update({ status:"reported" }).eq("property_id", selected.id).eq("tenant_phone", phone);
                setTenantRating("fake"); showToast("Reported. Agent received a strike — repeated reports get agents suspended.","error");
              }} style={{ width:"100%", padding:14, background:T.coral, color:"#fff", border:"none", borderRadius:13, fontSize:15, fontWeight:800, cursor:"pointer", marginTop:10 }}>
                ❌ No — House Not as Described
              </button>
            </div>
          )}
          {tenantRating === "genuine" && (
            <div style={{ textAlign:"center", padding:"20px 0" }}>
              <div style={{ fontSize:56 }}>🎉</div>
              <div style={{ fontSize:18, fontWeight:800, color:T.text, marginTop:12 }}>Viewing Complete!</div>
              {!showTip ? (
                <button onClick={()=>setShowTip(true)} style={{ width:"100%", padding:13, background:T.accentSoft, color:T.accentDark, border:`1px solid ${T.accent}`, borderRadius:12, fontSize:14, fontWeight:700, cursor:"pointer", marginTop:16 }}>
                  💝 Tip the Agent (up to Ksh 500)
                </button>
              ) : (
                <div style={{ background:T.card, borderRadius:14, padding:16, marginTop:16, border:`1px solid ${T.accent}` }}>
                  <div style={{ fontSize:13, fontWeight:700, color:T.text, marginBottom:10 }}>Send tip directly to {selected.agent_name} via M-Pesa</div>
                  <div style={{ fontSize:12, color:T.textMuted, marginBottom:10 }}>Agent number: {contactPhone}</div>
                  <div style={{ display:"flex", gap:8, marginBottom:10 }}>
                    {[100,200,300,500].map(amt=>(
                      <div key={amt} onClick={()=>setTipAmount(amt.toString())} style={{ flex:1, padding:"8px 0", textAlign:"center", background:tipAmount===amt.toString()?T.accent:T.surface, color:tipAmount===amt.toString()?T.primary:T.textMid, borderRadius:10, fontWeight:700, fontSize:13, cursor:"pointer", border:`1px solid ${tipAmount===amt.toString()?T.accent:T.border}` }}>
                        {amt}
                      </div>
                    ))}
                  </div>
                  <Btn color={T.accent} text={T.primary} onClick={()=>{ if(tipAmount){ showToast(`Send Ksh ${tipAmount} to ${selected.agent_name} via M-Pesa`); setShowTip(false); } }}>
                    I've Sent Ksh {tipAmount||"..."} Tip
                  </Btn>
                </div>
              )}
            </div>
          )}
          {tenantRating === "fake" && (
            <div style={{ textAlign:"center", padding:"20px 0" }}>
              <div style={{ fontSize:56 }}>⚠️</div>
              <div style={{ fontSize:18, fontWeight:800, color:T.text, marginTop:12 }}>Reported</div>
              <div style={{ fontSize:13, color:T.textMuted, marginTop:8, lineHeight:1.6 }}>The agent has received a strike and the listing is flagged. 3 strikes = suspension. Contact KaziApa support if you need help recovering your Ksh 150.</div>
              <Btn onClick={()=>setSelected(null)} style={{ marginTop:20 }}>Back to Properties</Btn>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ background:T.primary, padding:"16px 16px 0", borderRadius:"0 0 18px 18px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <div onClick={onBack} style={{ color:"#fff", fontSize:22, cursor:"pointer" }}>←</div>
            <div style={{ color:"#fff", fontWeight:800, fontSize:16 }}>🏠 Housing & Rentals</div>
          </div>
          <button onClick={()=>setShowPost(true)} style={{ background:T.accent, border:"none", borderRadius:20, padding:"6px 14px", fontSize:12, fontWeight:800, color:T.primary, cursor:"pointer" }}>+ Post</button>
        </div>
        <div style={{ display:"flex", gap:6, paddingBottom:14, flexWrap:"wrap" }}>
          {[["browse","Browse"],["agents","Become Agent"]].map(([t,l])=>(
            <div key={t} onClick={()=>setTab(t)} style={{ background:tab===t?T.accent:"rgba(255,255,255,0.12)", color:tab===t?T.primary:"#fff", borderRadius:20, padding:"5px 16px", fontSize:12, fontWeight:700, cursor:"pointer" }}>{l}</div>
          ))}
          <div onClick={onOpenRentTracker} style={{ background:"rgba(255,255,255,0.12)", color:"#fff", borderRadius:20, padding:"5px 16px", fontSize:12, fontWeight:700, cursor:"pointer" }}>📒 Rent Tracker</div>
        </div>
      </div>

      {/* Post property modal */}
      {showPost && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>setShowPost(false)}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, color:T.text, fontSize:17, marginBottom:16 }}>Post a Property</div>
            <PhotoUploader photos={photos} setPhotos={setPhotos} maxPhotos={6} />
            <Field label="Property Title" value={pTitle} onChange={setPTitle} placeholder="e.g. Modern 1BR in Milimani" />
            <Field label="Monthly Rent (Ksh)" value={pRent} onChange={setPRent} placeholder="12000" type="number" />
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:7 }}>Property Type</label>
              <select value={pType} onChange={e=>setPType(e.target.value)} style={{ width:"100%", padding:"11px 13px", borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, color:T.text, background:T.card }}>
                {TYPES.map(t=><option key={t}>{t}</option>)}
              </select>
            </div>
            <Field label="Town" value={pTown} onChange={setPTown} placeholder="e.g. Nakuru, Kisumu..." />
            <Field label="Area / Estate" value={pArea} onChange={setPArea} placeholder="e.g. Milimani, Kondele..." />
            <Field label="Description" value={pDesc} onChange={setPDesc} placeholder="Describe the property — size, amenities, what's included..." rows={4} />
            <div style={{ display:"flex", gap:10, marginBottom:14 }}>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:7 }}>Bedrooms</label>
                <select value={pBeds} onChange={e=>setPBeds(e.target.value)} style={{ width:"100%", padding:"11px 10px", borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, color:T.text, background:T.card }}>
                  {["0","1","2","3","4","5+"].map(n=><option key={n} value={n}>{n===0?"Bedsitter/Single":n}</option>)}
                </select>
              </div>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:7 }}>Bathrooms</label>
                <select value={pBaths} onChange={e=>setPBaths(e.target.value)} style={{ width:"100%", padding:"11px 10px", borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, color:T.text, background:T.card }}>
                  {["1","2","3","Shared"].map(n=><option key={n}>{n}</option>)}
                </select>
              </div>
            </div>
            <div style={{ background:T.accentSoft, borderRadius:12, padding:12, marginBottom:16, fontSize:12, color:T.accentDark }}>
              ⚡ Listings go live immediately. Build trust through genuine viewings and good ratings.
            </div>
            <Btn onClick={postProperty} disabled={posting}>{posting?"Posting...":"Post Property →"}</Btn>
          </div>
        </div>
      )}

      {tab === "browse" && (
        <div style={{ padding:16 }}>
          <div style={{ background:T.primarySoft, borderRadius:12, padding:"10px 14px", marginBottom:14, fontSize:12, color:T.primary }}>
            🔓 Unlock a verified agent's contact for Ksh50. Anyone can become an agent.
          </div>
          {loading
            ? <div style={{ textAlign:"center", padding:30, color:T.textMuted }}>Loading...</div>
            : properties.length === 0
              ? <div style={{ textAlign:"center", padding:"40px 0", color:T.textMuted }}>
                  <div style={{ fontSize:44 }}>🏠</div>
                  <div style={{ fontWeight:700, color:T.text, fontSize:15, marginTop:12 }}>No properties yet.</div>
                  <div style={{ fontSize:13, marginTop:6 }}>Be the first agent to post!</div>
                  <button onClick={()=>setShowPost(true)} style={{ marginTop:16, background:T.primary, color:"#fff", border:"none", borderRadius:11, padding:"11px 24px", fontSize:14, fontWeight:700, cursor:"pointer" }}>Post a Property</button>
                </div>
              : properties.map(prop=>(
                <div key={prop.id} onClick={()=>setSelected(prop)}
                  style={{ background:T.card, borderRadius:14, marginBottom:12, cursor:"pointer", border:`1px solid ${T.border}`, overflow:"hidden" }}>
                  <div style={{ height:5, background:prop.verified?T.success:T.primary }} />
                  {prop.photos?.[0] && <img src={prop.photos[0]} alt="" style={{ width:"100%", height:140, objectFit:"cover" }} />}
                  <div style={{ padding:"12px 14px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", gap:8 }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{prop.title}</div>
                        <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>📍 {prop.area&&prop.area+", "}{prop.town} · {prop.type}</div>
                        <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>Agent: {prop.agent_name} · {prop.agent_viewings||0} viewings</div>
                      </div>
                      <div style={{ textAlign:"right" }}>
                        <div style={{ fontSize:16, fontWeight:800, color:T.primary }}>Ksh {prop.rent?.toLocaleString()}</div>
                        <div style={{ fontSize:10, color:T.textMuted }}>per month</div>
                      </div>
                    </div>
                    <div style={{ display:"flex", gap:6, marginTop:8 }}>
                      {prop.bedrooms > 0 && <Pill color={T.primary} bg={T.primarySoft}>🛏 {prop.bedrooms}BR</Pill>}
                      {prop.strikes > 0 && <Pill color={T.coral} bg={T.coralSoft}>⚠ {prop.strikes} strike{prop.strikes>1?"s":""}</Pill>}
                    </div>
                  </div>
                </div>
              ))
          }
        </div>
      )}

      {tab === "agents" && (
        <div style={{ padding:16 }}>
          <div style={{ background:T.primarySoft, borderRadius:14, padding:16, marginBottom:16, border:`1px solid ${T.primary}` }}>
            <div style={{ fontWeight:800, color:T.text, fontSize:16, marginBottom:10 }}>🤝 List as a KaziApa Housing Agent</div>
            {[["📢 Listing your properties","Free, unlimited"],["🔓 Serious tenant leads","Ksh 50 contact unlock filters out time-wasters"],["💝 Tenant tip (optional)","Up to Ksh 500, paid directly to you"],["📋 No ID required","Build trust through ratings"]].map(([k,v])=>(
              <div key={k} style={{ display:"flex", justifyContent:"space-between", marginBottom:8, fontSize:13, gap:10 }}>
                <span style={{ color:T.textMid }}>{k}</span><span style={{ fontWeight:700, color:T.primary, textAlign:"right" }}>{v}</span>
              </div>
            ))}
          </div>
          <div style={{ background:T.accentSoft, borderRadius:12, padding:12, marginBottom:16, fontSize:12, color:T.accentDark, lineHeight:1.5 }}>
            ℹ️ The Ksh50 Contact Unlock fee is paid by the tenant to KaziApa, not to you — it filters out casual browsers so you only hear from serious tenants. Any viewing fee or commission you agree with a tenant or landlord is a private arrangement between you — KaziApa doesn't process or forward that money.
          </div>
          <div style={{ background:T.successSoft, borderRadius:12, padding:12, marginBottom:16, fontSize:12, color:"#145A36", lineHeight:1.5 }}>
            ✅ Anyone can become an agent. Sign up, post properties, and start getting genuine leads through KaziApa.
          </div>
          <Btn onClick={()=>{ setTab("browse"); setShowPost(true); }}>Start Posting Properties →</Btn>
        </div>
      )}
    </div>
  );
}

// ─── USAFIRI SCREEN ───────────────────────────────────────────────────────────
const VEHICLE_TYPES = [
  { id:"boda",   icon:"🏍️", label:"Bodaboda",    sub:"Motorcycle taxi" },
  { id:"taxi",   icon:"🚖", label:"Taxi/Cab",     sub:"Car hire & rides" },
  { id:"tuktuk", icon:"🛺", label:"Tuk-tuk",      sub:"3-wheeler taxi" },
  { id:"probox", icon:"🚐", label:"Probox/Matatu",sub:"Shared transport" },
  { id:"lorry",  icon:"🚛", label:"Lorry/Pickup", sub:"Goods transport" },
  { id:"other",  icon:"🚗", label:"Other",         sub:"Any other vehicle" },
];

function UsafiriChatThread({ listing, currentPhone, currentName, onClose }) {
  const chatKey = `usafiri-${listing.id}`;
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendingImage, setSendingImage] = useState(false);
  const imgRef = useRef();

  useEffect(()=>{
    load();
    const interval = setInterval(load, 3000);
    return ()=>clearInterval(interval);
  },[]);

  async function load() {
    const { data } = await sb.from("chats").select("*").eq("listing_id",chatKey).order("created_at",{ ascending:true });
    setMsgs(data||[]);
    await sb.from("chats").update({ read:true }).eq("listing_id",chatKey).neq("sender_phone",currentPhone);
  }

  async function send() {
    if(!input.trim()) return;
    setSending(true);
    await sb.from("chats").insert({
      listing_id: chatKey, listing_title: listing.title,
      buyer_phone: currentPhone, buyer_name: currentName,
      seller_phone: listing.seller_phone, seller_name: listing.seller_name,
      sender_phone: currentPhone, sender_name: currentName,
      message: input, read:false,
    });
    setInput("");
    setSending(false);
    load();
  }

  async function sendImage(e) {
    const file = e.target.files?.[0];
    if(!file) return;
    setSendingImage(true);
    try {
      const url = await compressAndUploadChatImage(file);
      await sb.from("chats").insert({
        listing_id: chatKey, listing_title: listing.title,
        buyer_phone: currentPhone, buyer_name: currentName,
        seller_phone: listing.seller_phone, seller_name: listing.seller_name,
        sender_phone: currentPhone, sender_name: currentName,
        message: "📷 Photo", image_url: url, read:false,
      });
      load();
    } catch(err) { askNotice("Couldn't send that photo — try again."); }
    setSendingImage(false);
    e.target.value = "";
  }

  return (
    <div style={{ position:"fixed", inset:0, background:"#fff", zIndex:200, display:"flex", flexDirection:"column" }}>
      <div style={{ background:"#7D3C98", padding:"16px 16px 14px", color:"#fff", display:"flex", alignItems:"center", gap:10 }}>
        <span onClick={onClose} style={{ cursor:"pointer", fontSize:20 }}>←</span>
        <div>
          <div style={{ fontWeight:800, fontSize:15 }}>{listing.seller_name}</div>
          <div style={{ fontSize:11, opacity:0.85 }}>{listing.title}</div>
        </div>
      </div>
      <div style={{ flex:1, overflowY:"auto", padding:14, background:T.bg }}>
        {msgs.length===0 && <div style={{ textAlign:"center", color:T.textMuted, fontSize:12, marginTop:20 }}>No messages yet — say hello 👋</div>}
        {msgs.map(m=>(
          <div key={m.id} style={{ display:"flex", justifyContent:m.sender_phone===currentPhone?"flex-end":"flex-start", marginBottom:8 }}>
            <div style={{ maxWidth:"75%", padding:m.image_url?6:"9px 13px", borderRadius:14, fontSize:13, background:m.sender_phone===currentPhone?"#7D3C98":T.card, color:m.sender_phone===currentPhone?"#fff":T.text, border:m.sender_phone===currentPhone?"none":`1px solid ${T.border}` }}>
              {m.image_url ? <img src={m.image_url} alt="" onClick={()=>window.open(m.image_url,"_blank")} style={{ maxWidth:200,borderRadius:10,display:"block",cursor:"pointer" }} /> : m.message}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:8, padding:12, borderTop:`1px solid ${T.border}`, background:"#fff" }}>
        <input type="file" accept="image/*" ref={imgRef} onChange={sendImage} style={{ display:"none" }} />
        <button onClick={()=>imgRef.current?.click()} disabled={sendingImage} style={{ width:44,height:44,borderRadius:"50%",background:T.surface,border:`1px solid ${T.border}`,color:T.textMid,fontSize:16,cursor:sendingImage?"default":"pointer",flexShrink:0 }}>{sendingImage?"⏳":"📷"}</button>
        <input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter") send(); }} placeholder="Type a message..."
          style={{ flex:1, padding:12, borderRadius:20, border:`1px solid ${T.border}`, fontSize:14 }} />
        <button onClick={send} disabled={sending||!input.trim()} style={{ padding:"0 18px", background:"#7D3C98", color:"#fff", border:"none", borderRadius:20, fontWeight:700, cursor:"pointer" }}>Send</button>
      </div>
    </div>
  );
}

function UsafiriScreen({ userName, phone, town, showToast, onBack, lang }) {
  const [riders, setRiders]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [selected, setSelected]   = useState(null);
  const [showForm, setShowForm]   = useState(false);
  const [filterType, setFilterType] = useState(null);
  const [posting, setPosting]     = useState(false);

  // Form state
  const [vType, setVType]         = useState("");
  const [vName, setVName]         = useState("");
  const [vStage, setVStage]       = useState("");
  const [vTown, setVTown]         = useState(town!=="All"?town:"");
  const [vArea, setVArea]         = useState("");
  const [vPhone, setVPhone]       = useState(phone);
  const [vAvail, setVAvail]       = useState(true);
  const [vDesc, setVDesc]         = useState("");
  const [vPhotos, setVPhotos]     = useState([]);
  const [vMarketId, setVMarketId] = useState(null);
  const [vMarketName, setVMarketName] = useState("");
  const [chatListing, setChatListing] = useState(null);

  useEffect(()=>{ load(); },[filterType]);

  async function load() {
    setLoading(true);
    let q = sb.from("listings").select("*").eq("category","usafiri")
      .order("usafiri_available",{ ascending:false })
      .order("featured",{ ascending:false })
      .order("created_at",{ ascending:false });
    if(filterType) q = q.eq("usafiri_type", filterType);
    const { data } = await q.limit(50);
    setRiders(data||[]);
    setLoading(false);
  }

  async function post() {
    if(!vType||!vName||!vStage||!vTown) { showToast("Fill in vehicle type, name, stage and town","error"); return; }
    setPosting(true);
    const vt = VEHICLE_TYPES.find(v=>v.id===vType);
    const { error } = await sb.from("listings").insert({
      title:`${vt?.icon} ${vName} — ${vStage}`,
      description: vDesc,
      price: 0,
      category: "usafiri",
      town: vTown,
      seller_name: vName,
      seller_phone: phone,
      usafiri_type: vType,
      usafiri_stage: vStage,
      usafiri_area: vArea,
      usafiri_available: vAvail,
      photos: vPhotos,
      market_id: vMarketId, market_name: vMarketName||null,
      created_by_phone: phone,
    });
    if(error) showToast("Error posting. Try again.","error");
    else {
      showToast("Profile posted! Clients can find and call you now. 🎉");
      setShowForm(false);
      setVType(""); setVName(""); setVStage(""); setVArea(""); setVDesc(""); setVPhotos([]);
      setVMarketId(null); setVMarketName("");
      await load();
    }
    setPosting(false);
  }

  // Toggle availability
  async function toggleAvailability(rider) {
    const newVal = !rider.usafiri_available;
    await sb.from("listings").update({ usafiri_available:newVal }).eq("id",rider.id);
    showToast(newVal ? "You are now Available ✅" : "You are now Off Duty");
    await load();
  }

  // Detail view
  if(selected) {
    const vt = VEHICLE_TYPES.find(v=>v.id===selected.usafiri_type);
    return (
      <div>
        <BackHeader title={selected.seller_name} onBack={()=>setSelected(null)} />
        <div style={{ padding:16 }}>
          {selected.photos?.[0] && (
            <div style={{ display:"flex",gap:8,overflowX:"auto",marginBottom:16 }}>
              {selected.photos.map((url,i)=>(
                <img key={i} src={url} alt="" style={{ width:i===0?260:140,height:160,objectFit:"cover",borderRadius:14,flexShrink:0 }} />
              ))}
            </div>
          )}
          <div style={{ background:T.card,borderRadius:16,padding:16,marginBottom:12,border:`1px solid ${T.border}` }}>
            <div style={{ display:"flex",alignItems:"center",gap:14,marginBottom:12 }}>
              <div style={{ width:64,height:64,borderRadius:14,background:"#EDE7F6",display:"flex",alignItems:"center",justifyContent:"center",fontSize:36,flexShrink:0 }}>{vt?.icon||"🚗"}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:18,fontWeight:800,color:T.text }}>{selected.seller_name}</div>
                <div style={{ fontSize:13,color:"#7D3C98",fontWeight:600 }}>{vt?.label}</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>📍 {selected.usafiri_stage} · {selected.town}</div>
              </div>
              <div style={{ background:selected.usafiri_available?T.successSoft:T.coralSoft,color:selected.usafiri_available?T.success:T.coral,borderRadius:20,padding:"6px 12px",fontSize:12,fontWeight:700 }}>
                {selected.usafiri_available?"✅ Available":"⛔ Off Duty"}
              </div>
            </div>
            {selected.usafiri_area && (
              <div style={{ background:T.surface,borderRadius:10,padding:"10px 14px",marginBottom:10,fontSize:13,color:T.textMid }}>
                🗺️ <strong>Coverage area:</strong> {selected.usafiri_area}
              </div>
            )}
            {selected.market_id ? (
              <div style={{ background:T.successSoft,borderRadius:10,padding:"8px 14px",marginBottom:10,fontSize:12,color:T.success,fontWeight:700 }}>
                🏬 Tagged to {selected.market_name||"a market"}
              </div>
            ) : (
              <div style={{ background:T.surface,borderRadius:10,padding:"8px 14px",marginBottom:10,fontSize:12,color:T.textMuted }}>
                🏬 Not tagged to any My Market page — won't appear there
              </div>
            )}
            {selected.description && <div style={{ fontSize:13,color:T.textMid,lineHeight:1.7 }}>{selected.description}</div>}
          </div>

          {selected.usafiri_available ? (
            <>
              {selected.seller_phone !== phone ? (
                <>
                  <div style={{ background:T.successSoft,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:"#145A36",lineHeight:1.5 }}>
                    📞 This rider is available now. Chat, call, or WhatsApp directly.
                  </div>
                  <button onClick={()=>setChatListing(selected)} style={{ width:"100%",padding:15,background:T.primary,color:"#fff",border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:"pointer",marginBottom:10 }}>
                    💬 Chat with {selected.seller_name}
                  </button>
                  <a href={`tel:${selected.seller_phone}`} style={{ textDecoration:"none" }}>
                    <button style={{ width:"100%",padding:15,background:"#7D3C98",color:"#fff",border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:"pointer",marginBottom:10 }}>
                      📞 Call {selected.seller_name}
                    </button>
                  </a>
                  <a href={`https://wa.me/${selected.seller_phone.replace(/^0/,"254").replace("+","")}?text=${encodeURIComponent(`Hi ${selected.seller_name}, I found you on KaziApa. Are you available for a ride?`)}`} target="_blank" style={{ textDecoration:"none" }}>
                    <button style={{ width:"100%",padding:14,background:"#25D366",color:"#fff",border:"none",borderRadius:13,fontSize:14,fontWeight:800,cursor:"pointer" }}>
                      💚 WhatsApp {selected.seller_name}
                    </button>
                  </a>
                </>
              ) : (
                <div style={{ background:T.successSoft,borderRadius:12,padding:12,marginBottom:6,fontSize:12,color:"#145A36",lineHeight:1.5,textAlign:"center" }}>
                  ✅ Your profile is live and showing as available.
                </div>
              )}
            </>
          ) : (
            <div style={{ background:T.coralSoft,borderRadius:12,padding:14,textAlign:"center",color:T.coral,fontWeight:700,marginBottom:selected.seller_phone!==phone?10:0 }}>
              ⛔ This rider is currently off duty. Try another one.
            </div>
          )}

          {!selected.usafiri_available && selected.seller_phone !== phone && (
            <button onClick={()=>setChatListing(selected)} style={{ width:"100%",padding:14,background:T.primary,color:"#fff",border:"none",borderRadius:13,fontSize:14,fontWeight:800,cursor:"pointer" }}>
              💬 Chat with {selected.seller_name}
            </button>
          )}

          {/* Own listing controls — toggle only, no delete for registered transport profiles */}
          {(selected.seller_phone === phone || selected.created_by_phone === phone) && (
            <div style={{ marginTop:16 }}>
              <button onClick={()=>toggleAvailability(selected)}
                style={{ width:"100%",padding:12,background:selected.usafiri_available?T.coral:T.success,color:"#fff",border:"none",borderRadius:12,fontSize:13,fontWeight:700,cursor:"pointer" }}>
                {selected.usafiri_available ? "⛔ Go Off Duty" : "✅ Go Available"}
              </button>
            </div>
          )}
        </div>
        {chatListing && (
          <UsafiriChatThread listing={chatListing} currentPhone={phone} currentName={userName} onClose={()=>setChatListing(null)} />
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ background:"#7D3C98",padding:"16px 16px 0",borderRadius:"0 0 18px 18px" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:12 }}>
          <div onClick={onBack} style={{ color:"#fff",fontSize:22,cursor:"pointer" }}>←</div>
          <div style={{ color:"#fff",fontWeight:800,fontSize:18,flex:1 }}>🏍️ Usafiri — Transport</div>
          <button onClick={()=>setShowForm(true)} style={{ background:T.accent,border:"none",borderRadius:20,padding:"6px 14px",fontSize:12,fontWeight:800,color:"#7D3C98",cursor:"pointer" }}>+ Register</button>
        </div>
        {/* Filter chips */}
        <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:14 }}>
          <div onClick={()=>setFilterType(null)} style={{ background:!filterType?"#fff":"rgba(255,255,255,0.15)",color:!filterType?"#7D3C98":"#fff",borderRadius:20,padding:"5px 14px",fontSize:11,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",flexShrink:0 }}>All</div>
          {VEHICLE_TYPES.map(v=>(
            <div key={v.id} onClick={()=>setFilterType(filterType===v.id?null:v.id)}
              style={{ background:filterType===v.id?"#fff":"rgba(255,255,255,0.15)",color:filterType===v.id?"#7D3C98":"#fff",borderRadius:20,padding:"5px 14px",fontSize:11,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",flexShrink:0 }}>
              {v.icon} {v.label}
            </div>
          ))}
        </div>
      </div>

      {/* Post form */}
      {showForm && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:150,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>setShowForm(false)}>
          <div style={{ background:T.card,borderRadius:"22px 22px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:430,maxHeight:"88vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,color:T.text,fontSize:17,marginBottom:4 }}>🏍️ Register Your Ride</div>
            <div style={{ fontSize:12,color:T.textMuted,marginBottom:16 }}>Clients in your town will find and call you directly.</div>

            {/* Vehicle type grid */}
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Vehicle Type</label>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8 }}>
                {VEHICLE_TYPES.map(v=>(
                  <div key={v.id} onClick={()=>setVType(v.id)}
                    style={{ background:vType===v.id?"#7D3C98":T.surface,color:vType===v.id?"#fff":T.text,borderRadius:12,padding:"10px 8px",cursor:"pointer",border:`1px solid ${vType===v.id?"#7D3C98":T.border}`,textAlign:"center" }}>
                    <div style={{ fontSize:24 }}>{v.icon}</div>
                    <div style={{ fontSize:11,fontWeight:700,marginTop:4 }}>{v.label}</div>
                    <div style={{ fontSize:9,opacity:0.7,marginTop:2 }}>{v.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            <Field label="Your Name" value={vName} onChange={setVName} placeholder="e.g. John Kamau" />
            <Field label="Your Stage / Base Location" value={vStage} onChange={setVStage} placeholder="e.g. Kondele Stage, Nakuru CBD Stage..." />
            <Field label="Your Town" value={vTown} onChange={setVTown} placeholder="e.g. Nakuru, Kisumu..." />
            <Field label="Area You Cover" value={vArea} onChange={setVArea} placeholder="e.g. Kondele to Town, Nakuru all areas..." />
            <Field label="About You (optional)" value={vDesc} onChange={setVDesc} placeholder="Years of experience, type of trips, anything clients should know..." rows={3} />

            <div style={{ display:"flex",alignItems:"center",gap:10,background:T.surface,borderRadius:12,padding:12,marginBottom:16,cursor:"pointer" }} onClick={()=>setVAvail(!vAvail)}>
              <div style={{ width:22,height:22,borderRadius:6,background:vAvail?T.success:T.border,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:14,flexShrink:0 }}>{vAvail?"✓":""}</div>
              <div style={{ fontSize:13,fontWeight:600,color:T.text }}>I am currently available for rides</div>
            </div>

            <PhotoUploader photos={vPhotos} setPhotos={setVPhotos} maxPhotos={3} />

            <MarketPicker marketId={vMarketId} marketName={vMarketName} onPick={(id,name)=>{ setVMarketId(id); setVMarketName(name); }} />

            <button onClick={post} disabled={posting}
              style={{ width:"100%",padding:15,background:posting?"#ccc":"#7D3C98",color:"#fff",border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:posting?"default":"pointer" }}>
              {posting ? "Posting..." : "Register My Ride →"}
            </button>
          </div>
        </div>
      )}

      {/* Listings */}
      <div style={{ padding:16 }}>
        <div style={{ background:"#EDE7F6",borderRadius:12,padding:"10px 14px",marginBottom:14,fontSize:12,color:"#7D3C98" }}>
          🏍️ Find bodaboda, taxis and transport in your town. Call or WhatsApp directly — no booking fee.
        </div>
        {loading
          ? <div style={{ textAlign:"center",padding:30,color:T.textMuted }}>Loading...</div>
          : riders.length === 0
            ? <div style={{ textAlign:"center",padding:"40px 0",color:T.textMuted }}>
                <div style={{ fontSize:44 }}>🏍️</div>
                <div style={{ fontWeight:700,color:T.text,fontSize:15,marginTop:12 }}>No riders registered yet.</div>
                <div style={{ fontSize:13,marginTop:6 }}>Be the first to register your ride!</div>
                <button onClick={()=>setShowForm(true)} style={{ marginTop:16,background:"#7D3C98",color:"#fff",border:"none",borderRadius:11,padding:"11px 24px",fontSize:14,fontWeight:700,cursor:"pointer" }}>
                  + Register My Ride
                </button>
              </div>
            : riders.map(r=>{
                const vt = VEHICLE_TYPES.find(v=>v.id===r.usafiri_type);
                return (
                  <div key={r.id} onClick={()=>setSelected(r)}
                    style={{ background:T.card,borderRadius:14,marginBottom:10,cursor:"pointer",border:`1px solid ${r.usafiri_available?T.success:T.border}`,overflow:"hidden" }}>
                    <div style={{ height:4,background:r.usafiri_available?"#25D366":"#7D3C98" }} />
                    <div style={{ padding:"12px 14px",display:"flex",gap:12,alignItems:"center" }}>
                      {r.photos?.[0]
                        ? <img src={r.photos[0]} alt="" style={{ width:56,height:56,borderRadius:12,objectFit:"cover",flexShrink:0 }} />
                        : <div style={{ width:56,height:56,borderRadius:12,background:"#EDE7F6",display:"flex",alignItems:"center",justifyContent:"center",fontSize:30,flexShrink:0 }}>{vt?.icon||"🚗"}</div>
                      }
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{r.seller_name}</div>
                        <div style={{ fontSize:12,color:"#7D3C98",fontWeight:600 }}>{vt?.icon} {vt?.label}</div>
                        <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>📍 {r.usafiri_stage} · {r.town}</div>
                        {r.usafiri_area && <div style={{ fontSize:11,color:T.textMuted }}>🗺️ {r.usafiri_area}</div>}
                      </div>
                      <div style={{ flexShrink:0,display:"flex",flexDirection:"column",alignItems:"flex-end",gap:6 }}>
                        <div style={{ background:r.usafiri_available?T.successSoft:T.coralSoft,color:r.usafiri_available?T.success:T.coral,borderRadius:20,padding:"4px 10px",fontSize:11,fontWeight:700 }}>
                          {r.usafiri_available?"✅ Available":"⛔ Off Duty"}
                        </div>
                        {r.usafiri_available && (
                          <a href={`tel:${r.seller_phone}`} onClick={e=>e.stopPropagation()}
                            style={{ background:"#7D3C98",color:"#fff",borderRadius:20,padding:"4px 12px",fontSize:11,fontWeight:700,textDecoration:"none" }}>
                            📞 Call
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
        }
      </div>
    </div>
  );
}

// ─── SHAMBA SCREEN ────────────────────────────────────────────────────────────
const PRODUCE_CATS = [
  { id:"maize",      icon:"🌽", label:"Maize/Corn" },
  { id:"vegetables", icon:"🥬", label:"Vegetables" },
  { id:"fruits",     icon:"🍎", label:"Fruits" },
  { id:"potatoes",   icon:"🥔", label:"Potatoes/Roots" },
  { id:"beans",      icon:"🫘", label:"Beans/Legumes" },
  { id:"rice",       icon:"🌾", label:"Rice/Grains" },
  { id:"livestock",  icon:"🐄", label:"Livestock" },
  { id:"poultry",    icon:"🐔", label:"Poultry/Eggs" },
  { id:"milk",       icon:"🥛", label:"Milk/Dairy" },
  { id:"honey",      icon:"🍯", label:"Honey" },
  { id:"coffee",     icon:"☕", label:"Coffee/Tea" },
  { id:"other",      icon:"🌿", label:"Other Produce" },
];

const LAND_TYPES = ["Plot","Farm Land","Acre","Half Acre","Quarter Acre","Residential Land","Commercial Land"];
const EQUIPMENT_CATS = ["Tractor Hire","Plough/Jembe","Irrigation Equipment","Seeds","Fertilizer","Sprayer","Harvesting Equipment","Other"];

function ShambaScreen({ userName, phone, town, showToast, onBack, lang }) {
  const [tab, setTab]         = useState("produce"); // produce | land | equipment
  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [posting, setPosting] = useState(false);

  // Produce form
  const [pName, setPName]     = useState("");
  const [pCat, setPCat]       = useState("");
  const [pPrice, setPPrice]   = useState("");
  const [pUnit, setPUnit]     = useState("Per Kg");
  const [pQty, setPQty]       = useState("");
  const [pTown, setPTown]     = useState(town!=="All"?town:"");
  const [pDesc, setPDesc]     = useState("");
  const [pPhotos, setPPhotos] = useState([]);

  // Land form
  const [lTitle, setLTitle]   = useState("");
  const [lType, setLType]     = useState("Plot");
  const [lPrice, setLPrice]   = useState("");
  const [lSize, setLSize]     = useState("");
  const [lTown, setLTown]     = useState(town!=="All"?town:"");
  const [lDesc, setLDesc]     = useState("");
  const [lPhotos, setLPhotos] = useState([]);

  // Equipment form
  const [eTitle, setETitle]   = useState("");
  const [eCat, setECat]       = useState("");
  const [ePrice, setEPrice]   = useState("");
  const [eTown, setETown]     = useState(town!=="All"?town:"");
  const [eDesc, setEDesc]     = useState("");
  const [ePhotos, setEPhotos] = useState([]);

  useEffect(()=>{ load(); },[tab]);

  async function load() {
    setLoading(true);
    const { data } = await sb.from("listings").select("*")
      .eq("category","shamba")
      .eq("shamba_type", tab)
      .order("featured",{ ascending:false })
      .order("created_at",{ ascending:false })
      .limit(40);
    setItems(data||[]);
    setLoading(false);
  }

  async function post() {
    setPosting(true);
    let payload = { category:"shamba", shamba_type:tab, seller_name:userName, seller_phone:phone };
    if(tab==="produce") {
      if(!pName||!pPrice||!pTown) { showToast("Fill in name, price and town","error"); setPosting(false); return; }
      const cat = PRODUCE_CATS.find(c=>c.id===pCat);
      payload = { ...payload, title:`${cat?.icon||"🌿"} ${pName}`, price:parsePriceInput(pPrice), price_label:`${pPrice} ${pUnit}`, description:`${pDesc}${pQty?` · Available: ${pQty}`:""}`, town:pTown, photos:pPhotos, shamba_unit:pUnit, shamba_produce_cat:pCat };
    } else if(tab==="land") {
      if(!lTitle||!lPrice||!lTown) { showToast("Fill in title, price and town","error"); setPosting(false); return; }
      payload = { ...payload, title:`🏞️ ${lTitle}`, price:parsePriceInput(lPrice), price_label:lPrice, description:`${lDesc}${lSize?` · Size: ${lSize}`:""}`, town:lTown, photos:lPhotos, shamba_land_type:lType };
    } else {
      if(!eTitle||!eTown) { showToast("Fill in title and town","error"); setPosting(false); return; }
      payload = { ...payload, title:`🚜 ${eTitle}`, price:parsePriceInput(ePrice), price_label:ePrice, description:eDesc, town:eTown, photos:ePhotos, shamba_equipment_cat:eCat };
    }
    const { error } = await sb.from("listings").insert(payload);
    if(error) showToast("Error posting. Try again.","error");
    else { showToast("Posted successfully! 🌱"); setShowForm(false); await load(); }
    setPosting(false);
  }

  const TAB_CONFIG = {
    produce:  { icon:"🌽", label:"Farm Produce",   color:"#2E7D32", bg:"#E8F5E9" },
    land:     { icon:"🏞️", label:"Land for Sale",  color:"#5D4037", bg:"#EFEBE9" },
    equipment:{ icon:"🚜", label:"Farm Equipment", color:"#E65100", bg:"#FFF3E0" },
  };
  const tc = TAB_CONFIG[tab];

  if(selected) {
    return (
      <div>
        <BackHeader title={selected.title} onBack={()=>setSelected(null)} />
        <div style={{ padding:16 }}>
          {selected.photos?.length > 0 && (
            <div style={{ display:"flex",gap:8,overflowX:"auto",marginBottom:16 }}>
              {selected.photos.map((url,i)=>(
                <img key={i} src={url} alt="" style={{ width:i===0?280:160,height:180,objectFit:"cover",borderRadius:14,flexShrink:0 }} />
              ))}
            </div>
          )}
          <div style={{ background:T.card,borderRadius:16,padding:16,marginBottom:12,border:`1px solid ${T.border}` }}>
            <div style={{ display:"flex",justifyContent:"space-between",gap:8 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:18,fontWeight:800,color:T.text }}>{selected.title}</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:3 }}>📍 {selected.town} · {selected.seller_name}</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:20,fontWeight:900,color:tc.color }}>{fmtListingPrice(selected)}</div>
              </div>
            </div>
            {selected.description && <div style={{ marginTop:12,fontSize:13,color:T.textMid,lineHeight:1.7 }}>{selected.description}</div>}
          </div>
          <div style={{ background:tc.bg,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:tc.color,lineHeight:1.5 }}>
            💬 Chat with the seller to confirm availability, quantity and arrange payment or delivery.
          </div>
          <Btn onClick={()=>showToast("Open chat to contact this seller")} style={{ background:tc.color }}>💬 Contact Seller</Btn>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ background:"#2E7D32",padding:"16px 16px 0",borderRadius:"0 0 18px 18px" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:12 }}>
          <div onClick={onBack} style={{ color:"#fff",fontSize:22,cursor:"pointer" }}>←</div>
          <div style={{ color:"#fff",fontWeight:800,fontSize:18,flex:1 }}>🌱 Shamba & Farm</div>
          <button onClick={()=>setShowForm(true)} style={{ background:T.accent,border:"none",borderRadius:20,padding:"6px 14px",fontSize:12,fontWeight:800,color:"#2E7D32",cursor:"pointer" }}>+ Post</button>
        </div>
        <div style={{ display:"flex",gap:6,paddingBottom:14 }}>
          {Object.entries(TAB_CONFIG).map(([key,cfg])=>(
            <div key={key} onClick={()=>setTab(key)}
              style={{ flex:1,background:tab===key?"#fff":"rgba(255,255,255,0.15)",color:tab===key?cfg.color:"#fff",borderRadius:12,padding:"8px 0",textAlign:"center",cursor:"pointer",fontWeight:700,fontSize:11 }}>
              {cfg.icon}<div style={{ fontSize:9,marginTop:2 }}>{cfg.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Post form */}
      {showForm && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:150,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>setShowForm(false)}>
          <div style={{ background:T.card,borderRadius:"22px 22px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:430,maxHeight:"88vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>

            {tab==="produce" && (
              <>
                <div style={{ fontWeight:800,color:T.text,fontSize:17,marginBottom:16 }}>🌽 Post Farm Produce</div>
                <div style={{ marginBottom:14 }}>
                  <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Produce Type</label>
                  <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6 }}>
                    {PRODUCE_CATS.map(c=>(
                      <div key={c.id} onClick={()=>setPCat(c.id)}
                        style={{ background:pCat===c.id?"#2E7D32":T.surface,color:pCat===c.id?"#fff":T.text,borderRadius:10,padding:"8px 6px",cursor:"pointer",border:`1px solid ${pCat===c.id?"#2E7D32":T.border}`,textAlign:"center" }}>
                        <div style={{ fontSize:20 }}>{c.icon}</div>
                        <div style={{ fontSize:10,fontWeight:600,marginTop:2 }}>{c.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <Field label="Product Name" value={pName} onChange={setPName} placeholder="e.g. Fresh Tomatoes, Maize Grade A..." />
                <div style={{ display:"flex",gap:10,marginBottom:14 }}>
                  <div style={{ flex:2 }}><Field label="Price (Ksh)" value={pPrice} onChange={setPPrice} placeholder="50" /></div>
                  <div style={{ flex:1 }}>
                    <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Per</label>
                    <select value={pUnit} onChange={e=>setPUnit(e.target.value)} style={{ width:"100%",padding:"11px 8px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:12,color:T.text,background:T.card }}>
                      {["Per Kg","Per Bag","Per Crate","Per Litre","Per Dozen","Per Piece","Negotiable"].map(u=><option key={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
                <Field label="Available Quantity" value={pQty} onChange={setPQty} placeholder="e.g. 50 bags, 200kg available..." />
                <Field label="Your Town / Area" value={pTown} onChange={setPTown} placeholder="e.g. Nakuru, Eldoret..." />
                <Field label="Description (optional)" value={pDesc} onChange={setPDesc} placeholder="Quality, harvest date, delivery available?..." rows={3} />
                <PhotoUploader photos={pPhotos} setPhotos={setPPhotos} maxPhotos={4} />
              </>
            )}

            {tab==="land" && (
              <>
                <div style={{ fontWeight:800,color:T.text,fontSize:17,marginBottom:16 }}>🏞️ Post Land for Sale</div>
                <div style={{ marginBottom:14 }}>
                  <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Land Type</label>
                  <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
                    {LAND_TYPES.map(t=>(
                      <div key={t} onClick={()=>setLType(t)}
                        style={{ background:lType===t?"#5D4037":T.surface,color:lType===t?"#fff":T.textMid,borderRadius:20,padding:"5px 12px",fontSize:12,fontWeight:600,cursor:"pointer",border:`1px solid ${lType===t?"#5D4037":T.border}` }}>
                        {t}
                      </div>
                    ))}
                  </div>
                </div>
                <Field label="Title / Description" value={lTitle} onChange={setLTitle} placeholder="e.g. 50x100 Plot Nakuru Milimani..." />
                <Field label="Price (Ksh)" value={lPrice} onChange={setLPrice} placeholder="e.g. 500000 or Negotiable" />
                <Field label="Size" value={lSize} onChange={setLSize} placeholder="e.g. 50x100ft, 2 acres, Quarter acre..." />
                <Field label="Town / Location" value={lTown} onChange={setLTown} placeholder="e.g. Nakuru, Eldoret..." />
                <Field label="Details (title deed, amenities, road access...)" value={lDesc} onChange={setLDesc} placeholder="Describe the land — title deed status, nearby facilities, road access, water..." rows={4} />
                <PhotoUploader photos={lPhotos} setPhotos={setLPhotos} maxPhotos={6} />
              </>
            )}

            {tab==="equipment" && (
              <>
                <div style={{ fontWeight:800,color:T.text,fontSize:17,marginBottom:16 }}>🚜 Post Farm Equipment</div>
                <div style={{ marginBottom:14 }}>
                  <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Equipment Type</label>
                  <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
                    {EQUIPMENT_CATS.map(c=>(
                      <div key={c} onClick={()=>setECat(c)}
                        style={{ background:eCat===c?"#E65100":T.surface,color:eCat===c?"#fff":T.textMid,borderRadius:20,padding:"5px 12px",fontSize:12,fontWeight:600,cursor:"pointer",border:`1px solid ${eCat===c?"#E65100":T.border}` }}>
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
                <Field label="Title" value={eTitle} onChange={setETitle} placeholder="e.g. Tractor for hire — Nakuru, Seeds (maize)..." />
                <Field label="Price (Ksh)" value={ePrice} onChange={setEPrice} placeholder="e.g. 3000 per day or Negotiable" />
                <Field label="Town / Area" value={eTown} onChange={setETown} placeholder="e.g. Nakuru, Eldoret..." />
                <Field label="Description" value={eDesc} onChange={setEDesc} placeholder="Describe the equipment, condition, availability..." rows={3} />
                <PhotoUploader photos={ePhotos} setPhotos={setEPhotos} maxPhotos={4} />
              </>
            )}

            <button onClick={post} disabled={posting}
              style={{ width:"100%",padding:15,background:posting?"#ccc":tc.color,color:"#fff",border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:posting?"default":"pointer",marginTop:8 }}>
              {posting ? "Posting..." : "Post Now →"}
            </button>
          </div>
        </div>
      )}

      {/* Listings */}
      <div style={{ padding:16 }}>
        <div style={{ background:tc.bg,borderRadius:12,padding:"10px 14px",marginBottom:14,fontSize:12,color:tc.color }}>
          {tab==="produce" && "🌽 Fresh farm produce from farmers near you. Contact directly for bulk orders and delivery."}
          {tab==="land" && "🏞️ Land and plots for sale across Kenya. Always verify title deed before any payment."}
          {tab==="equipment" && "🚜 Farm equipment for hire or sale. Chat with the owner to confirm availability."}
        </div>
        {loading
          ? <div style={{ textAlign:"center",padding:30,color:T.textMuted }}>Loading...</div>
          : items.length === 0
            ? <div style={{ textAlign:"center",padding:"40px 0",color:T.textMuted }}>
                <div style={{ fontSize:44 }}>{tc.icon}</div>
                <div style={{ fontWeight:700,color:T.text,fontSize:15,marginTop:12 }}>No {tc.label} listings yet.</div>
                <div style={{ fontSize:13,marginTop:6 }}>No opportunities posted here yet. Be the first to share one.</div>
                <button onClick={()=>setShowForm(true)} style={{ marginTop:16,background:tc.color,color:"#fff",border:"none",borderRadius:11,padding:"11px 24px",fontSize:14,fontWeight:700,cursor:"pointer" }}>+ Post {tc.label}</button>
              </div>
            : items.map(item=>(
              <div key={item.id} onClick={()=>setSelected(item)}
                style={{ background:T.card,borderRadius:14,marginBottom:10,cursor:"pointer",border:`1px solid ${T.border}`,overflow:"hidden" }}>
                <div style={{ height:4,background:item.featured?T.accent:tc.color }} />
                <div style={{ display:"flex",gap:10,padding:"12px 14px",alignItems:"flex-start" }}>
                  {item.photos?.[0]
                    ? <img src={item.photos[0]} alt="" style={{ width:72,height:72,borderRadius:12,objectFit:"cover",flexShrink:0 }} />
                    : <div style={{ width:72,height:72,borderRadius:12,background:tc.bg,display:"flex",alignItems:"center",justifyContent:"center",fontSize:36,flexShrink:0 }}>{tc.icon}</div>
                  }
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{item.title}</div>
                    <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>📍 {item.town} · {item.seller_name}</div>
                    {item.description && <div style={{ fontSize:12,color:T.textMid,marginTop:4,overflow:"hidden",display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical" }}>{item.description}</div>}
                    <div style={{ marginTop:6,display:"flex",gap:6 }}>
                      {item.featured && <Pill color={T.accentDark} bg={T.accentSoft}>🚀 Featured</Pill>}
                    </div>
                  </div>
                  <div style={{ textAlign:"right",flexShrink:0 }}>
                    <div style={{ fontSize:14,fontWeight:800,color:tc.color }}>{fmtListingPrice(item)}</div>
                  </div>
                </div>
              </div>
            ))
        }
      </div>
    </div>
  );
}

// ─── FUNDI SCREEN ─────────────────────────────────────────────────────────────
const FUNDI_CATS = [
  { id:"plumber",    icon:"🔧", label:"Plumber",           sub:"Maji, mabomba, sinks" },
  { id:"electrician",icon:"⚡", label:"Electrician",        sub:"Wiring, connections, repairs" },
  { id:"mason",      icon:"🏗️", label:"Mason/Builder",      sub:"Ujenzi, plastering, tiling" },
  { id:"carpenter",  icon:"🪵", label:"Carpenter",          sub:"Furniture, doors, windows" },
  { id:"painter",    icon:"🎨", label:"Painter",            sub:"Walls, houses, furniture" },
  { id:"phonerepair",icon:"📱", label:"Phone Repair",       sub:"Screens, batteries, software" },
  { id:"mechanic",   icon:"🚗", label:"Mechanic",           sub:"Cars, bodaboda, tuk-tuks" },
  { id:"tailor",     icon:"🧵", label:"Tailor",             sub:"Clothes, alterations, uniforms" },
  { id:"welder",     icon:"🏠", label:"Welder",             sub:"Gates, grills, metalwork" },
  { id:"landscaper", icon:"🌿", label:"Landscaper/Gardener",sub:"Shamba, lawn, compound" },
  { id:"househelp",  icon:"🧹", label:"House Help/Cleaner", sub:"Domestic work, cleaning" },
  { id:"barber",     icon:"💇", label:"Barber/Salon",       sub:"Hair services" },
  { id:"photo",      icon:"📷", label:"Photographer",       sub:"Events, portraits, videos" },
  { id:"it",         icon:"💻", label:"IT/Tech Support",    sub:"Computers, printers, CCTV" },
  { id:"transport",  icon:"🚛", label:"Transporter",        sub:"Pickup, lorry, moving" },
  { id:"other",      icon:"🔨", label:"Other",              sub:"Not listed above" },
];

function FundiScreen({ userName, phone, town, showToast, onBack, lang }) {
  const [view, setView]           = useState("browse"); // browse | post | detail
  const [fundis, setFundis]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [selected, setSelected]   = useState(null);
  const [fundiChat, setFundiChat] = useState(null);
  const [filterCat, setFilterCat] = useState(null);
  const [showForm, setShowForm]   = useState(false);

  // Form state
  const [fSpecialization, setFSpecialization] = useState("");
  const [fCustomSpec, setFCustomSpec]         = useState("");
  const [fExperience, setFExperience]         = useState("");
  const [fRate, setFRate]                     = useState("");
  const [fRateType, setFRateType]             = useState("Per Job");
  const [fTown, setFTown]                     = useState(town !== "All" ? town : "");
  const [fDesc, setFDesc]                     = useState("");
  const [fAvail, setFAvail]                   = useState(true);
  const [fPhotos, setFPhotos]                 = useState([]);
  const [posting, setPosting]                 = useState(false);
  const [fMarketId, setFMarketId] = useState(null);
  const [fMarketName, setFMarketName] = useState("");

  useEffect(()=>{ load(); },[filterCat]);

  async function load() {
    setLoading(true);
    let q = sb.from("listings").select("*").eq("category","fundi").order("featured",{ ascending:false }).order("created_at",{ ascending:false });
    if(filterCat) q = q.eq("fundi_specialization", filterCat);
    const { data } = await q.limit(40);
    setFundis(data||[]);
    setLoading(false);
  }

  async function post() {
    const spec = fSpecialization === "other" ? fCustomSpec : fSpecialization;
    if(!spec || !fTown) { showToast("Fill in specialization and town","error"); return; }
    setPosting(true);
    const cat = FUNDI_CATS.find(c=>c.id===fSpecialization);
    const { error } = await sb.from("listings").insert({
      title: `${cat?.icon||"🔨"} ${cat?.label||spec} — ${fTown}`,
      description: fDesc,
      price: parseInt(fRate)||0,
      category: "fundi",
      town: fTown,
      seller_name: userName,
      seller_phone: phone,
      fundi_specialization: fSpecialization,
      fundi_custom_spec: fCustomSpec,
      fundi_experience: fExperience,
      fundi_rate_type: fRateType,
      fundi_available: fAvail,
      photos: fPhotos,
      market_id: fMarketId, market_name: fMarketName||null,
    });
    if(error) { showToast("Error posting. Try again.","error"); }
    else {
      showToast("Profile posted! Clients can find you now. 🎉");
      setShowForm(false);
      setFSpecialization(""); setFCustomSpec(""); setFExperience(""); setFRate(""); setFDesc(""); setFPhotos([]);
      setFMarketId(null); setFMarketName("");
      await load();
    }
    setPosting(false);
  }

  // Detail view
  if(selected) {
    const cat = FUNDI_CATS.find(c=>c.id===selected.fundi_specialization);
    return (
      <div>
        <BackHeader title={cat?.label||selected.fundi_custom_spec||"Fundi"} onBack={()=>setSelected(null)} />
        <div style={{ padding:16 }}>
          {selected.photos?.length > 0 && (
            <div style={{ display:"flex",gap:8,overflowX:"auto",marginBottom:16 }}>
              {selected.photos.map((url,i)=>(
                <img key={i} src={url} alt="" style={{ width:i===0?260:140,height:160,objectFit:"cover",borderRadius:14,flexShrink:0 }} />
              ))}
            </div>
          )}
          <div style={{ background:T.card,borderRadius:16,padding:16,marginBottom:12,border:`1px solid ${T.border}` }}>
            <div style={{ display:"flex",alignItems:"flex-start",gap:12 }}>
              <div style={{ width:56,height:56,borderRadius:14,background:T.primary,display:"flex",alignItems:"center",justifyContent:"center",fontSize:28,flexShrink:0 }}>{cat?.icon||"🔨"}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:18,fontWeight:800,color:T.text }}>{selected.seller_name}</div>
                <div style={{ fontSize:13,color:T.textMuted,marginTop:2 }}>📍 {selected.town}</div>
                <div style={{ display:"flex",gap:6,marginTop:6,flexWrap:"wrap" }}>
                  <Pill color="#1A5276" bg="#EAF2FF">{cat?.icon} {cat?.label||selected.fundi_custom_spec}</Pill>
                  {selected.fundi_available ? <Pill color={T.success} bg={T.successSoft}>✅ Available</Pill> : <Pill color={T.coral} bg={T.coralSoft}>Busy</Pill>}
                  {selected.fundi_experience && <Pill color={T.primary} bg={T.primarySoft}>{selected.fundi_experience} exp</Pill>}
                </div>
              </div>
            </div>
            {selected.price > 0 && (
              <div style={{ marginTop:12,display:"flex",justifyContent:"space-between",alignItems:"center",background:T.surface,borderRadius:10,padding:"10px 14px" }}>
                <span style={{ fontSize:13,color:T.textMid }}>Rate</span>
                <span style={{ fontSize:16,fontWeight:800,color:T.primary }}>Ksh {selected.price?.toLocaleString()} <span style={{ fontSize:11,fontWeight:400 }}>{selected.fundi_rate_type||"per job"}</span></span>
              </div>
            )}
            {selected.description && <div style={{ marginTop:12,fontSize:13,color:T.textMid,lineHeight:1.7 }}>{selected.description}</div>}
          </div>
          <div style={{ background:T.primarySoft,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:T.primary,lineHeight:1.5 }}>
            💬 Chat first to agree on price and scope of work before any payment. Only pay after the job is done to your satisfaction.
          </div>
          {selected.seller_phone !== phone && (
            <>
              <Btn onClick={()=>setFundiChat(selected)}>💬 Contact This Fundi</Btn>
              <a href={`tel:${selected.seller_phone}`} style={{ textDecoration:"none" }}>
                <button style={{ width:"100%",padding:13,marginTop:10,background:T.successSoft,color:T.success,border:"none",borderRadius:13,fontSize:14,fontWeight:800,cursor:"pointer" }}>
                  📞 Call {selected.seller_name}
                </button>
              </a>
            </>
          )}
          {selected.seller_phone === phone && (
            <div style={{ display:"flex",gap:8 }}>
              <button onClick={async()=>{
                await sb.from("listings").update({ fundi_available: !selected.fundi_available }).eq("id",selected.id);
                showToast(selected.fundi_available ? "Marked as busy" : "Marked as available");
                setSelected(null); await load();
              }} style={{ flex:1,padding:13,background:selected.fundi_available?T.coral:T.success,color:"#fff",border:"none",borderRadius:13,fontSize:13,fontWeight:800,cursor:"pointer" }}>
                {selected.fundi_available ? "Mark Busy" : "Mark Available"}
              </button>
              <button onClick={async()=>{
                if(await askConfirm("Delete this profile?")) {
                  const { error } = await sb.from("listings").delete().eq("id",selected.id);
                  if (error) { showToast("Delete failed: " + error.message, "error"); return; }
                  showToast("Profile deleted."); setSelected(null); await load();
                }
              }} style={{ flex:1,padding:13,background:T.coral,color:"#fff",border:"none",borderRadius:13,fontSize:13,fontWeight:800,cursor:"pointer" }}>
                🗑️ Delete
              </button>
            </div>
          )}
        </div>
        {fundiChat && (
          <SimpleChatThread chatKey={`fundi-${selected.id}`} title={cat?.label||selected.fundi_custom_spec||"Fundi"} otherName={selected.seller_name} otherPhone={selected.seller_phone}
            currentPhone={phone} currentName={userName} themeColor="#1A5276" onClose={()=>setFundiChat(null)} />
        )}
      </div>
    );
  }

  return (
    <div>
      <div style={{ background:"#1A5276",padding:"16px 16px 0",borderRadius:"0 0 18px 18px" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:12 }}>
          <div onClick={onBack} style={{ color:"#fff",fontSize:22,cursor:"pointer" }}>←</div>
          <div style={{ color:"#fff",fontWeight:800,fontSize:18,flex:1 }}>🔧 Fundis & Services</div>
          <button onClick={()=>setShowForm(true)} style={{ background:T.accent,border:"none",borderRadius:20,padding:"6px 14px",fontSize:12,fontWeight:800,color:"#1A5276",cursor:"pointer" }}>+ Post</button>
        </div>
        {/* Category filter chips */}
        <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:14 }}>
          <div onClick={()=>setFilterCat(null)} style={{ background:!filterCat?"#fff":"rgba(255,255,255,0.15)",color:!filterCat?"#1A5276":"#fff",borderRadius:20,padding:"5px 14px",fontSize:11,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",flexShrink:0 }}>All</div>
          {FUNDI_CATS.filter(c=>c.id!=="other").map(c=>(
            <div key={c.id} onClick={()=>setFilterCat(filterCat===c.id?null:c.id)}
              style={{ background:filterCat===c.id?"#fff":"rgba(255,255,255,0.15)",color:filterCat===c.id?"#1A5276":"#fff",borderRadius:20,padding:"5px 14px",fontSize:11,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",flexShrink:0 }}>
              {c.icon} {c.label}
            </div>
          ))}
        </div>
      </div>

      {/* Post form modal */}
      {showForm && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:150,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>setShowForm(false)}>
          <div style={{ background:T.card,borderRadius:"22px 22px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:430,maxHeight:"88vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,color:T.text,fontSize:17,marginBottom:4 }}>🔧 Post Your Fundi Profile</div>
            <div style={{ fontSize:12,color:T.textMuted,marginBottom:16 }}>Clients in your town will find and contact you directly.</div>

            {/* Specialization grid */}
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>What is your specialization?</label>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                {FUNDI_CATS.map(c=>(
                  <div key={c.id} onClick={()=>setFSpecialization(c.id)}
                    style={{ background:fSpecialization===c.id?"#1A5276":T.surface,color:fSpecialization===c.id?"#fff":T.text,borderRadius:12,padding:"10px 12px",cursor:"pointer",border:`1px solid ${fSpecialization===c.id?"#1A5276":T.border}`,display:"flex",alignItems:"center",gap:8 }}>
                    <span style={{ fontSize:20 }}>{c.icon}</span>
                    <div>
                      <div style={{ fontSize:12,fontWeight:700 }}>{c.label}</div>
                      <div style={{ fontSize:10,opacity:0.7 }}>{c.sub}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Custom specialization if "Other" selected */}
            {fSpecialization === "other" && (
              <Field label="Describe your specialization" value={fCustomSpec} onChange={setFCustomSpec} placeholder="e.g. Solar installation, TV repair, roofing..." />
            )}

            <Field label="Years of Experience" value={fExperience} onChange={setFExperience} placeholder="e.g. 5 years, 2 years..." />

            <div style={{ display:"flex",gap:10,marginBottom:14 }}>
              <div style={{ flex:2 }}>
                <Field label="Rate (Ksh)" value={fRate} onChange={setFRate} placeholder="500" type="number" />
              </div>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Per</label>
                <select value={fRateType} onChange={e=>setFRateType(e.target.value)} style={{ width:"100%",padding:"11px 8px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:13,color:T.text,background:T.card }}>
                  {["Per Job","Per Hour","Per Day","Negotiable"].map(t=><option key={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <Field label="Your Town / Area" value={fTown} onChange={setFTown} placeholder="e.g. Nakuru CBD, Kisumu..." />

            <Field label="Tell clients about yourself and your work" value={fDesc} onChange={setFDesc}
              placeholder="Describe your experience, what you can do, past projects, why clients should choose you..."
              rows={4} />

            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Photos of Past Work (Recommended)</label>
              <PhotoUploader photos={fPhotos} setPhotos={setFPhotos} maxPhotos={6} />
              <div style={{ fontSize:11,color:T.textMuted,marginTop:6 }}>📸 Fundis with photos of their work get 5x more clients. Add photos of completed jobs.</div>
            </div>

            <div style={{ display:"flex",alignItems:"center",gap:10,background:T.surface,borderRadius:12,padding:12,marginBottom:16,cursor:"pointer" }} onClick={()=>setFAvail(!fAvail)}>
              <div style={{ width:22,height:22,borderRadius:6,background:fAvail?T.success:T.border,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:14,flexShrink:0 }}>{fAvail?"✓":""}</div>
              <div style={{ fontSize:13,fontWeight:600,color:T.text }}>I am currently available for work</div>
            </div>

            <MarketPicker marketId={fMarketId} marketName={fMarketName} onPick={(id,name)=>{ setFMarketId(id); setFMarketName(name); }} />

            <button onClick={post} disabled={posting}
              style={{ width:"100%",padding:15,background:posting?"#ccc":"#1A5276",color:"#fff",border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:posting?"default":"pointer" }}>
              {posting ? "Posting..." : "Post My Profile →"}
            </button>
          </div>
        </div>
      )}

      {/* Listings */}
      <div style={{ padding:16 }}>
        <div style={{ background:"#EAF2FF",borderRadius:12,padding:"10px 14px",marginBottom:14,fontSize:12,color:"#1A5276" }}>
          🔧 Find skilled fundis in your town. Chat first, agree on price, pay after the job is done.
        </div>
        {loading
          ? <div style={{ textAlign:"center",padding:30,color:T.textMuted }}>Loading...</div>
          : fundis.length === 0
            ? <div style={{ textAlign:"center",padding:"40px 0",color:T.textMuted }}>
                <div style={{ fontSize:44 }}>🔧</div>
                <div style={{ fontWeight:700,color:T.text,fontSize:15,marginTop:12 }}>
                  {filterCat ? `No ${FUNDI_CATS.find(c=>c.id===filterCat)?.label||""} fundis yet.` : "No fundis posted yet."}
                </div>
                <div style={{ fontSize:13,marginTop:6 }}>No services listed yet. Be the first to offer yours to the community.</div>
                <button onClick={()=>setShowForm(true)} style={{ marginTop:16,background:"#1A5276",color:"#fff",border:"none",borderRadius:11,padding:"11px 24px",fontSize:14,fontWeight:700,cursor:"pointer" }}>
                  + Post My Services
                </button>
              </div>
            : fundis.map(f=>{
                const cat = FUNDI_CATS.find(c=>c.id===f.fundi_specialization);
                return (
                  <div key={f.id} onClick={()=>setSelected(f)}
                    style={{ background:T.card,borderRadius:14,marginBottom:10,cursor:"pointer",border:`1px solid ${T.border}`,overflow:"hidden" }}>
                    <div style={{ height:4,background:f.featured?"#F5A623":"#1A5276" }} />
                    <div style={{ padding:"12px 14px",display:"flex",gap:12,alignItems:"flex-start" }}>
                      {f.photos?.[0]
                        ? <img src={f.photos[0]} alt="" style={{ width:64,height:64,borderRadius:12,objectFit:"cover",flexShrink:0 }} />
                        : <div style={{ width:64,height:64,borderRadius:12,background:"#EAF2FF",display:"flex",alignItems:"center",justifyContent:"center",fontSize:32,flexShrink:0 }}>{cat?.icon||"🔨"}</div>
                      }
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{f.seller_name}</div>
                        <div style={{ fontSize:12,color:"#1A5276",fontWeight:600,marginTop:2 }}>{cat?.icon} {cat?.label||f.fundi_custom_spec}</div>
                        <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>📍 {f.town} {f.fundi_experience && `· ${f.fundi_experience}`}</div>
                        <div style={{ display:"flex",gap:6,marginTop:6,flexWrap:"wrap" }}>
                          {f.fundi_available ? <Pill color={T.success} bg={T.successSoft}>✅ Available</Pill> : <Pill color={T.coral} bg={T.coralSoft}>Busy</Pill>}
                          {f.featured && <Pill color="#B7410E" bg="#FFF0E8">🚀 Featured</Pill>}
                        </div>
                      </div>
                      {f.price > 0 && (
                        <div style={{ textAlign:"right",flexShrink:0 }}>
                          <div style={{ fontSize:14,fontWeight:800,color:"#1A5276" }}>Ksh {f.price?.toLocaleString()}</div>
                          <div style={{ fontSize:10,color:T.textMuted }}>{f.fundi_rate_type||"per job"}</div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
        }
      </div>
    </div>
  );
}

// ─── KIOSK SCREEN ─────────────────────────────────────────────────────────────
// ─── PUBLIC KIOSK (no login required — this is what the shareable link opens) ──
// ─── KIOSK TRACK RECORD (shared by My Kiosk and the public kiosk page) ───────
const KIOSK_TYPES = { shop:"🏪 Shop", transport:"🚗 Transport", worker:"🛠️ Worker", service:"💼 Service" };

function KioskTrackRecord({ rec, kiosk, C }) {
  const tiles = [];
  if (rec) {
    tiles.push({ big:String(rec.completed_orders||0), label:"Orders completed" });
    tiles.push({ big:String(rec.items_sold||0), label:"Items sold" });
    tiles.push({ big: rec.rating_count>0 ? "★ "+rec.rating_avg : "—", label: rec.rating_count>0 ? rec.rating_count+" rating"+(rec.rating_count===1?"":"s") : "No ratings yet" });
    if ((rec.nitume_completed||0)>0) tiles.push({ big:String(rec.nitume_completed), label:"Nitume jobs"+(rec.nitume_rating?" · ★ "+Number(rec.nitume_rating).toFixed(1):"") });
    if (rec.member_since) { let m=""; try { m = new Date(rec.member_since).toLocaleDateString([],{ month:"short", year:"numeric" }); } catch(e) {} if (m) tiles.push({ big:m, label:"On KaziApa since" }); }
  }
  const rows = [];
  if (kiosk?.kiosk_type && KIOSK_TYPES[kiosk.kiosk_type]) rows.push({ icon:"🏷️", label:"I am a", text:KIOSK_TYPES[kiosk.kiosk_type].replace(/^\S+\s/,"") });
  if (kiosk?.years_experience!=null && kiosk.years_experience!=="") rows.push({ icon:"⏳", label:"Experience", text:kiosk.years_experience+" year"+(Number(kiosk.years_experience)===1?"":"s") });
  if (kiosk?.areas_covered) rows.push({ icon:"📍", label:"Areas I cover", text:kiosk.areas_covered });
  if (kiosk?.charges) rows.push({ icon:"💰", label:"My charges", text:kiosk.charges });
  if (!tiles.length && !rows.length) return null;
  return (
    <div>
      {tiles.length>0 && (
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:rows.length?12:0 }}>
          {tiles.map((t,i)=>(
            <div key={i} style={{ background:C.card,border:"1px solid "+C.border,borderRadius:12,padding:"12px 10px",textAlign:"center" }}>
              <div style={{ fontSize:20,fontWeight:900,color:C.primary }}>{t.big}</div>
              <div style={{ fontSize:11,color:C.muted,marginTop:2 }}>{t.label}</div>
            </div>
          ))}
        </div>
      )}
      {rows.length>0 && (
        <div style={{ background:C.card,border:"1px solid "+C.border,borderRadius:12,padding:"4px 14px" }}>
          {rows.map((r,i)=>(
            <div key={i} style={{ display:"flex",gap:10,padding:"10px 0",borderBottom:i<rows.length-1?"1px solid "+C.border:"none" }}>
              <div style={{ fontSize:16 }}>{r.icon}</div>
              <div style={{ flex:1,minWidth:0 }}>
                <div style={{ fontSize:11,color:C.muted,fontWeight:700 }}>{r.label}</div>
                <div style={{ fontSize:13,color:C.text,marginTop:1,lineHeight:1.5 }}>{r.text}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function KioskTestimonialList({ items, C, onToggleHide }) {
  if (!items || items.length===0) return <div style={{ fontSize:13,color:C.muted,padding:"6px 0 2px" }}>No testimonials yet.</div>;
  return (
    <div>
      {items.map(t=>(
        <div key={t.id} style={{ background:C.card,border:"1px solid "+C.border,borderRadius:12,padding:12,marginBottom:8,opacity:t.hidden?0.55:1 }}>
          <div style={{ display:"flex",alignItems:"center",gap:10 }}>
            <div style={{ width:32,height:32,borderRadius:"50%",background:C.primary,color:"#fff",fontWeight:800,fontSize:13,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>{(t.author_name||"?")[0]}</div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontSize:13,fontWeight:700,color:C.text }}>{t.author_name}</div>
              {t.rating ? <div style={{ fontSize:12,color:"#F5A623",letterSpacing:1 }}>{"★".repeat(t.rating)}<span style={{ color:C.border }}>{"★".repeat(5-t.rating)}</span></div> : null}
            </div>
            {onToggleHide && (
              <button onClick={()=>onToggleHide(t)} style={{ background:"none",border:"1px solid "+C.border,borderRadius:14,padding:"4px 10px",fontSize:11,fontWeight:700,color:C.muted,cursor:"pointer" }}>{t.hidden?"Show":"Hide"}</button>
            )}
          </div>
          <div style={{ fontSize:13,color:C.text,marginTop:8,lineHeight:1.55 }}>{t.message}</div>
          {t.hidden && <div style={{ fontSize:11,color:C.muted,marginTop:6 }}>Hidden — only you can see this</div>}
        </div>
      ))}
    </div>
  );
}

function KioskTestimonialForm({ kioskPhone, C, onDone, onLogin }) {
  const [open,setOpen]   = useState(false);
  const [msg,setMsg]     = useState("");
  const [rating,setRating] = useState(5);
  const [busy,setBusy]   = useState(false);
  const [note,setNote]   = useState("");
  const loggedIn = !!getLoginToken();
  async function submit() {
    if (msg.trim().length<10) { setNote("Write at least 10 characters."); return; }
    setBusy(true); setNote("");
    const { data, error } = await sb.rpc("kiosk_testimonial_add", { p_phone:kioskPhone, p_message:msg.trim(), p_rating:rating });
    setBusy(false);
    const texts = { no_relation:"You can leave a testimonial after you chat or trade with this seller on KaziApa.", self:"You can't review your own kiosk.", not_logged_in:"Please log in to leave a testimonial.", too_short:"Write at least 10 characters.", too_long:"Keep it under 300 characters.", no_kiosk:"This kiosk was not found." };
    if (error || data!=="ok") { setNote(texts[data] || "Couldn't save. Try again."); return; }
    setOpen(false); setMsg(""); onDone && onDone();
  }
  if (!loggedIn) return (
    <button onClick={onLogin} style={{ width:"100%",padding:11,background:"none",border:"1.5px dashed "+C.primary,borderRadius:12,color:C.primary,fontWeight:700,fontSize:13,cursor:"pointer" }}>Log in to KaziApa to leave a testimonial</button>
  );
  if (!open) return (
    <button onClick={()=>setOpen(true)} style={{ width:"100%",padding:11,background:"none",border:"1.5px dashed "+C.primary,borderRadius:12,color:C.primary,fontWeight:700,fontSize:13,cursor:"pointer" }}>✍️ Write a testimonial</button>
  );
  return (
    <div style={{ background:C.card,border:"1px solid "+C.border,borderRadius:12,padding:12 }}>
      <div style={{ display:"flex",gap:4,marginBottom:8 }}>
        {[1,2,3,4,5].map(n=>(
          <span key={n} onClick={()=>setRating(n)} style={{ fontSize:26,cursor:"pointer",color:n<=rating?"#F5A623":C.border }}>★</span>
        ))}
      </div>
      <textarea value={msg} onChange={e=>setMsg(e.target.value.slice(0,300))} rows={3} placeholder="How was your experience? (what you bought or the work done)" style={{ width:"100%",boxSizing:"border-box",padding:10,borderRadius:10,border:"1px solid "+C.border,fontSize:13,resize:"none",outline:"none",background:"#fff",color:C.text }} />
      {note && <div style={{ fontSize:12,color:"#C53030",marginTop:6 }}>{note}</div>}
      <div style={{ display:"flex",gap:8,marginTop:8 }}>
        <button onClick={()=>{ setOpen(false); setNote(""); }} style={{ flex:1,padding:10,background:"none",border:"1px solid "+C.border,borderRadius:10,fontWeight:700,fontSize:13,color:C.muted,cursor:"pointer" }}>Cancel</button>
        <button onClick={submit} disabled={busy} style={{ flex:2,padding:10,background:C.primary,border:"none",borderRadius:10,fontWeight:800,fontSize:13,color:"#fff",cursor:"pointer" }}>{busy?"Saving...":"Post testimonial"}</button>
      </div>
    </div>
  );
}

// Small "View kiosk" link: shows only if this person has a kiosk (used in chats and on listings)
const _kioskLinkCache = {};
function KioskLink({ phone, light, full }) {
  const [ident, setIdent] = useState(()=>_kioskLinkCache[phone]===undefined ? undefined : _kioskLinkCache[phone]);
  useEffect(()=>{
    if (!phone) return;
    if (_kioskLinkCache[phone]!==undefined) { setIdent(_kioskLinkCache[phone]); return; }
    let alive = true;
    (async ()=>{
      const { data } = await sb.from("kiosks").select("slug,phone").eq("phone",phone).limit(1);
      const v = data && data[0] ? (data[0].slug||data[0].phone) : null;
      _kioskLinkCache[phone] = v;
      if (alive) setIdent(v);
    })();
    return ()=>{ alive=false; };
  },[phone]);
  if (!ident) return null;
  return (
    <span role="button" onClick={(e)=>{ e.stopPropagation(); window.open(`/?kiosk=${ident}`,"_blank"); }}
      style={ light
        ? { display:"inline-block",marginTop:3,background:"rgba(255,255,255,0.18)",color:"#fff",borderRadius:12,padding:"3px 10px",fontSize:11,fontWeight:700,cursor:"pointer" }
        : { display:"inline-block",marginTop:4,background:T.primarySoft,color:T.primary,borderRadius:12,padding:"4px 11px",fontSize:12,fontWeight:700,cursor:"pointer" } }>
      🏪 {full?"View kiosk, work & ratings":"View kiosk"}
    </span>
  );
}

function KioskTimeline({ items, C }) {
  if (!items || items.length===0) return <div style={{ fontSize:13,color:C.muted,padding:"6px 0 2px" }}>No work history yet.</div>;
  const when = (iso)=>{ try { return new Date(iso).toLocaleDateString([],{ month:"short", year:"numeric" }); } catch(e) { return ""; } };
  return (
    <div>
      {items.map((it,i)=>{
        if (it.kind==="work") {
          const after = Array.isArray(it.after_photos) ? it.after_photos : [];
          return (
            <div key={"w"+it.id} style={{ background:C.card,border:"1px solid "+C.border,borderRadius:12,padding:12,marginBottom:10 }}>
              <div style={{ display:"flex",justifyContent:"space-between",gap:8 }}>
                <div style={{ fontSize:14,fontWeight:800,color:C.text }}>🛠️ {it.title}</div>
                <div style={{ fontSize:11,color:C.muted,whiteSpace:"nowrap" }}>{when(it.at)}</div>
              </div>
              {(it.area || it.price_note) && <div style={{ fontSize:12,color:C.muted,marginTop:3 }}>{it.area?"📍 "+it.area:""}{it.area && it.price_note?" · ":""}{it.price_note?"💰 "+it.price_note:""}</div>}
              {it.description && <div style={{ fontSize:13,color:C.text,marginTop:6,lineHeight:1.5 }}>{it.description}</div>}
              {(it.before_photo || after.length>0) && (
                <div style={{ display:"flex",gap:6,marginTop:8,overflowX:"auto" }}>
                  {it.before_photo && (
                    <div style={{ position:"relative",flexShrink:0 }}>
                      <img src={it.before_photo} alt="Before" style={{ width:120,height:120,objectFit:"cover",borderRadius:10 }} />
                      <div style={{ position:"absolute",left:6,top:6,background:"rgba(0,0,0,0.6)",color:"#fff",fontSize:10,fontWeight:800,borderRadius:8,padding:"2px 7px" }}>BEFORE</div>
                    </div>
                  )}
                  {after.map((u,j)=>(
                    <div key={j} style={{ position:"relative",flexShrink:0 }}>
                      <img src={u} alt="After" style={{ width:120,height:120,objectFit:"cover",borderRadius:10 }} />
                      {j===0 && it.before_photo && <div style={{ position:"absolute",left:6,top:6,background:"#1E8E5A",color:"#fff",fontSize:10,fontWeight:800,borderRadius:8,padding:"2px 7px" }}>AFTER</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        }
        return (
          <div key={it.kind+it.id+i} style={{ display:"flex",alignItems:"center",gap:10,padding:"9px 12px",background:C.card,border:"1px solid "+C.border,borderRadius:12,marginBottom:6 }}>
            <div style={{ fontSize:16 }}>{it.kind==="order"?"✅":"🚚"}</div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontSize:13,fontWeight:700,color:C.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{it.kind==="order"?"Order completed — ":"Nitume job done — "}{it.title}</div>
            </div>
            <div style={{ fontSize:11,color:C.muted,whiteSpace:"nowrap" }}>{when(it.at)}</div>
          </div>
        );
      })}
    </div>
  );
}

function PublicKiosk({ phone, onClose }) {
  const [kiosk, setKiosk] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [rec, setRec] = useState(null);
  const [testimonials, setTestimonials] = useState([]);
  const [timeline, setTimeline] = useState([]);

  async function loadTestimonials(kp) {
    const { data } = await sb.rpc("kiosk_testimonials_get", { p_phone:kp });
    setTestimonials(Array.isArray(data) ? data : []);
  }

  useEffect(()=>{
    (async ()=>{
      const { data:matches } = await sb.from("kiosks").select("*").or(`slug.eq.${phone},phone.eq.${phone}`).limit(1);
      const k = matches && matches[0];
      if (!k) { setNotFound(true); setLoading(false); return; }
      const { data:l } = await sb.from("listings").select("*").eq("seller_phone",k.phone).order("created_at",{ ascending:false }).limit(30);
      setKiosk(k); setListings((l||[]).filter(x=>!x.kiosk_hidden)); setLoading(false);
      // track record + testimonials (totals only), and count this visit once per browser per day
      sb.rpc("kiosk_track_record", { p_phone:k.phone }).then(({ data })=>{ if (data && typeof data==="object") setRec(data); });
      loadTestimonials(k.phone);
      sb.rpc("kiosk_timeline", { p_phone:k.phone }).then(({ data })=>{ if (Array.isArray(data)) setTimeline(data); });
      try {
        const key = "kz_kview_"+k.phone+"_"+new Date().toISOString().slice(0,10);
        if (!localStorage.getItem(key)) { localStorage.setItem(key,"1"); sb.rpc("kiosk_record_view", { p_phone:k.phone }); }
      } catch(e) {}
    })();
  },[phone]);

  const T2 = { primary:"#0d6efd", accent:"#f5a623", border:"#e2e8f0", text:"#1a1a1a", muted:"#718096", bg:"#f7f9fc", card:"#fff" };

  if (loading) return <div style={{ minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",color:T2.muted }}>Loading kiosk...</div>;
  if (notFound) return (
    <div style={{ minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:30,textAlign:"center" }}>
      <div style={{ fontSize:48,marginBottom:12 }}>🏪</div>
      <div style={{ fontWeight:800,fontSize:17,color:T2.text }}>Kiosk not found</div>
      <div style={{ fontSize:13,color:T2.muted,marginTop:6 }}>This shop doesn't exist or hasn't set up their kiosk yet.</div>
      <button onClick={onClose} style={{ marginTop:20,padding:"12px 24px",background:T2.primary,color:"#fff",border:"none",borderRadius:12,fontWeight:700,cursor:"pointer" }}>Go to KaziApa →</button>
    </div>
  );

  return (
    <div style={{ minHeight:"100vh",background:T2.bg,maxWidth:430,margin:"0 auto",paddingBottom:40 }}>
      <div style={{ position:"relative",height:150,background:kiosk.banner_url?`url(${kiosk.banner_url}) center/cover`:`linear-gradient(135deg,${T2.primary},#003F8A)` }}>
        <div style={{ position:"absolute",bottom:-32,left:20,width:76,height:76,borderRadius:18,background:"#fff",border:"3px solid #fff",boxShadow:"0 4px 14px rgba(0,0,0,0.15)",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center" }}>
          {kiosk.logo_url ? <img src={kiosk.logo_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} /> : <span style={{ fontSize:32 }}>🏪</span>}
        </div>
      </div>
      <div style={{ padding:"44px 20px 0" }}>
        <div style={{ fontSize:20,fontWeight:900,color:T2.text }}>{kiosk.name}</div>
        <div style={{ fontSize:13,color:T2.muted,marginTop:2 }}>📍 {kiosk.location}</div>
        {kiosk.category && <div style={{ background:T2.primary,color:"#fff",borderRadius:20,padding:"4px 12px",fontSize:11,fontWeight:700,display:"inline-block",marginTop:8 }}>{kiosk.category}</div>}
        {kiosk.description && <div style={{ fontSize:13,color:T2.text,marginTop:12,lineHeight:1.6,background:"#fff",padding:12,borderRadius:12,border:`1px solid ${T2.border}` }}>{kiosk.description}</div>}

        <div style={{ fontWeight:800,color:T2.text,fontSize:15,marginTop:20,marginBottom:10 }}>Track record</div>
        <KioskTrackRecord rec={rec} kiosk={kiosk} C={T2} />

        <div style={{ fontWeight:800,color:T2.text,fontSize:15,marginTop:20,marginBottom:10 }}>Work history</div>
        <KioskTimeline items={timeline} C={T2} />

        <div style={{ fontWeight:800,color:T2.text,fontSize:15,marginTop:20,marginBottom:10 }}>Testimonials ({testimonials.length})</div>
        <KioskTestimonialList items={testimonials} C={T2} />
        <div style={{ marginTop:8 }}><KioskTestimonialForm kioskPhone={kiosk.phone} C={T2} onDone={()=>loadTestimonials(kiosk.phone)} onLogin={onClose} /></div>

        <div style={{ fontWeight:800,color:T2.text,fontSize:15,marginTop:20,marginBottom:12 }}>Items ({listings.length})</div>
        {listings.length===0 ? (
          <div style={{ textAlign:"center",padding:"20px 0",color:T2.muted,fontSize:13 }}>No items listed yet.</div>
        ) : (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            {listings.map(l=>(
              <div key={l.id} style={{ background:"#fff",borderRadius:12,border:`1px solid ${T2.border}`,overflow:"hidden" }}>
                {l.photos?.[0] ? <img src={l.photos[0]} alt="" style={{ width:"100%",height:100,objectFit:"cover" }} /> : <div style={{ width:"100%",height:100,background:T2.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:28 }}>📦</div>}
                <div style={{ padding:8 }}>
                  <div style={{ fontSize:12,fontWeight:700,color:T2.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{l.title}</div>
                  <div style={{ fontSize:12,fontWeight:800,color:T2.primary }}>{fmtListingPrice(l)}</div>
                  {l.sold && <div style={{ fontSize:10,color:"#e53e3e",fontWeight:700 }}>SOLD</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop:28,padding:16,background:T2.primary,borderRadius:14,textAlign:"center" }}>
          <div style={{ color:"#fff",fontWeight:800,fontSize:14 }}>Want to message {kiosk.name}?</div>
          <div style={{ color:"rgba(255,255,255,0.75)",fontSize:12,marginTop:4 }}>Open KaziApa to chat, call, or buy directly.</div>
          <button onClick={onClose} style={{ marginTop:12,width:"100%",padding:12,background:"#fff",color:T2.primary,border:"none",borderRadius:11,fontWeight:800,cursor:"pointer" }}>Open KaziApa →</button>
        </div>
      </div>
    </div>
  );
}

// ─── NITUME ───────────────────────────────────────────────────────────────
const NITUME_CATEGORIES = [
  { id:"shopping", label:"🛒 Shopping Errand" },
  { id:"fashion", label:"👗 Fashion Sourcing" },
  { id:"photography", label:"📸 Photography/Videography" },
  { id:"errand", label:"🏃 General Errand" },
  { id:"market_guide", label:"🧭 Market Guide" },
  { id:"other", label:"✨ Other" },
];

// Shared across LandlordRentView + TenantRentView so both show ledger entries consistently.
function rtEntryLabel(entry) {
  switch (entry.entry_type) {
    case "landlord_payment": return "Payment recorded by landlord";
    case "credit": return "Credit added";
    case "discount": return "Discount applied";
    case "additional_charge": return "Additional charge";
    case "correction": return "Correction";
    case "deposit_payment": return "Deposit payment";
    case "deposit_deduction": return "Deposit deduction";
    case "deposit_refund": return "Deposit refund";
    default: return "Payment";
  }
}
function rtEntryDetail(entry) {
  if (entry.entry_type === "landlord_payment" || entry.entry_type === "payment_submission" || entry.entry_type === "deposit_payment" || entry.entry_type === "deposit_refund") {
    if (entry.payment_method === "bank") return `Bank${entry.bank_name?` (${entry.bank_name})`:""} · Ref: ${entry.reference || "—"}`;
    if (entry.payment_method === "cash") return "Cash";
    if (entry.payment_method === "other") return `${entry.reference || "Other"}`;
    return `M-Pesa: ${entry.mpesa_code || "—"}`;
  }
  return entry.note || "";
}

// ─── RENT TRACKER ────────────────────────────────────────────────────────────
// KaziApa never holds rent money. Tenants pay the landlord's own Till/Paybill/
// Bank directly, then submit proof here. Landlord confirms or disputes.
// See rt_ledger for the append-only audit trail both sides can rely on.
function RentTrackerScreen({ town, showToast, onBack, userName, phone }) {
  const [role, setRole]         = useState(null); // "landlord" | "tenant" | null (choosing)
  const [loading, setLoading]   = useState(true);
  const [hasLandlordData, setHasLandlordData] = useState(false);
  const [hasTenantData, setHasTenantData]     = useState(false);
  const [teamContexts, setTeamContexts] = useState([]); // [{owner_phone, owner_name, role}]
  const [activeContext, setActiveContext] = useState(null); // null = own properties, else a teamContexts entry

  useEffect(() => { detectRole(); }, []);

  async function detectRole() {
    setLoading(true);
    const [{ data: props }, { data: tenancies }, { data: team }] = await Promise.all([
      sb.from("rt_properties").select("id").eq("landlord_phone", phone).limit(1),
      sb.from("rt_tenancies").select("id").eq("tenant_phone", phone).eq("status", "active").limit(1),
      sb.from("rt_team_members").select("owner_phone,role").eq("member_phone", phone).eq("status", "active"),
    ]);
    const isLandlord = (props?.length || 0) > 0;
    const isTenant = (tenancies?.length || 0) > 0;
    setHasLandlordData(isLandlord);
    setHasTenantData(isTenant);
    let contexts = [];
    if ((team||[]).length) {
      const ownerPhones = [...new Set(team.map(t=>t.owner_phone))];
      const { data: owners } = await sb.from("users").select("phone,name").in("phone", ownerPhones);
      const nameMap = {}; (owners||[]).forEach(o=>{ nameMap[o.phone]=o.name; });
      contexts = team.map(t=>({ owner_phone:t.owner_phone, owner_name:nameMap[t.owner_phone]||t.owner_phone, role:t.role }));
    }
    setTeamContexts(contexts);
    const isTeamMember = contexts.length > 0;
    if (isLandlord && !isTenant) setRole("landlord");
    else if (isTenant && !isLandlord) setRole("tenant");
    else if (isLandlord && isTenant) setRole("landlord"); // both — default to landlord, can switch
    else if (isTeamMember) { setRole("landlord"); setActiveContext(contexts[0]); }
    else setRole(null); // brand new — show chooser
    setLoading(false);
  }

  if (loading) {
    return (
      <div style={{ minHeight:"60vh", display:"flex", alignItems:"center", justifyContent:"center", color:T.textMuted }}>
        Loading Rent Tracker...
      </div>
    );
  }

  const Header = ({ title, sub }) => (
    <div style={{ background:T.primary, padding:"16px 16px 18px", borderRadius:"0 0 18px 18px", marginBottom:16 }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:sub?4:0 }}>
        <div onClick={onBack} style={{ color:"#fff", fontSize:22, cursor:"pointer" }}>←</div>
        <div style={{ color:"#fff", fontWeight:800, fontSize:16 }}>📒 {title}</div>
      </div>
      {sub && <div style={{ color:"rgba(255,255,255,0.8)", fontSize:12, marginLeft:32 }}>{sub}</div>}
    </div>
  );

  if (role === null) {
    return (
      <div>
        <Header title="Rent Tracker" sub="Manage rent without KaziApa touching your money" />
        <div style={{ padding:"0 16px" }}>
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:16, padding:20, marginBottom:14, textAlign:"center" }}>
            <div style={{ fontSize:36, marginBottom:8 }}>📒</div>
            <div style={{ fontWeight:800, color:T.text, fontSize:16, marginBottom:6 }}>Track rent the easy way</div>
            <div style={{ fontSize:13, color:T.textMuted, lineHeight:1.5 }}>
              Tenants pay you directly via your own Till, Paybill, or Bank — KaziApa never touches the money. We just help you both track it, with proof on both sides.
            </div>
          </div>
          <div onClick={()=>setRole("landlord")} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:12, cursor:"pointer", display:"flex", alignItems:"center", gap:12 }}>
            <span style={{ fontSize:26 }}>🏠</span>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>I'm a Landlord</div>
              <div style={{ fontSize:12, color:T.textMuted }}>Track units, tenants, and payments</div>
            </div>
            <span style={{ color:T.textMuted }}>›</span>
          </div>
          <div onClick={()=>setRole("tenant")} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, cursor:"pointer", display:"flex", alignItems:"center", gap:12 }}>
            <span style={{ fontSize:26 }}>🔑</span>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>I'm a Tenant</div>
              <div style={{ fontSize:12, color:T.textMuted }}>Track your balance and submit payments</div>
            </div>
            <span style={{ color:T.textMuted }}>›</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header title={role === "landlord" ? "Landlord Dashboard" : "My Rentals"} />
      {(
        <div style={{ padding:"0 16px", marginBottom:12 }}>
          <div style={{ display:"flex", gap:6 }}>
            {[["landlord","🏠 Landlord"],["tenant","🔑 Tenant"]].map(([r,l])=>(
              <div key={r} onClick={()=>setRole(r)} style={{ flex:1, textAlign:"center", background:role===r?T.primary:T.card, color:role===r?"#fff":T.text, border:`1px solid ${role===r?T.primary:T.border}`, borderRadius:20, padding:"7px 0", fontSize:12, fontWeight:700, cursor:"pointer" }}>{l}</div>
            ))}
          </div>
        </div>
      )}
      {role === "landlord" && (hasLandlordData ? teamContexts.length>0 : teamContexts.length>1) && (
        <div style={{ padding:"0 16px", marginBottom:12 }}>
          <div style={{ fontSize:11, color:T.textMuted, marginBottom:6, fontWeight:700 }}>Managing:</div>
          <div style={{ display:"flex", gap:6, overflowX:"auto" }}>
            {hasLandlordData && (
              <div onClick={()=>setActiveContext(null)} style={{ flexShrink:0, background:!activeContext?T.primary:T.card, color:!activeContext?"#fff":T.text, border:`1px solid ${!activeContext?T.primary:T.border}`, borderRadius:20, padding:"7px 14px", fontSize:12, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>My Properties</div>
            )}
            {teamContexts.map(ctx=>(
              <div key={ctx.owner_phone} onClick={()=>setActiveContext(ctx)} style={{ flexShrink:0, background:activeContext?.owner_phone===ctx.owner_phone?T.primary:T.card, color:activeContext?.owner_phone===ctx.owner_phone?"#fff":T.text, border:`1px solid ${activeContext?.owner_phone===ctx.owner_phone?T.primary:T.border}`, borderRadius:20, padding:"7px 14px", fontSize:12, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>{ctx.owner_name}</div>
            ))}
          </div>
        </div>
      )}
      {role === "landlord"
        ? <LandlordRentView phone={phone} landlordPhone={activeContext?activeContext.owner_phone:phone} teamRole={activeContext?activeContext.role:null} userName={userName} showToast={showToast} onDataChange={detectRole} />
        : <TenantRentView phone={phone} userName={userName} showToast={showToast} />
      }
    </div>
  );
}

// ─── LANDLORD VIEW ───────────────────────────────────────────────────────────
function LandlordRentView({ phone, landlordPhone, teamRole, userName, showToast, onDataChange }) {
  landlordPhone = landlordPhone || phone; // owner acting on their own data by default
  const isOwner = !teamRole;
  const can = {
    properties: isOwner || teamRole==="property_manager",
    payments:   isOwner || teamRole==="property_manager" || teamRole==="accountant",
    maintenance:isOwner || teamRole==="property_manager" || teamRole==="caretaker",
    settings:   isOwner || teamRole==="property_manager",
    team:       isOwner,
  };
  const [view, setView]         = useState("dashboard"); // dashboard | property | inbox | maintenance | team
  const [properties, setProperties] = useState([]);
  const [units, setUnits]       = useState({}); // propertyId -> units[]
  const [activeProperty, setActiveProperty] = useState(null);
  const [activeUnit, setActiveUnit] = useState(null);
  const [tenancy, setTenancy]   = useState(null);
  const [ledger, setLedger]     = useState([]);
  const [pendingInbox, setPendingInbox] = useState([]);
  const [maintenance, setMaintenance]   = useState([]);
  const [activeTenanciesForHealth, setActiveTenanciesForHealth] = useState([]);
  const [monthLedger, setMonthLedger]   = useState([]);
  const [rentProUntil, setRentProUntil] = useState(null);
  const [showAddProperty, setShowAddProperty] = useState(false);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [showAssignTenant, setShowAssignTenant] = useState(false);
  const [showEditEmergency, setShowEditEmergency] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [saving, setSaving]     = useState(false);
  const [showUpdateAccount, setShowUpdateAccount] = useState(false);
  const [uaTargetTenancy, setUaTargetTenancy] = useState(null); // when opened from dashboard, tenancy must be picked first
  const [allActiveTenancies, setAllActiveTenancies] = useState([]);
  const [uaAction, setUaAction] = useState("payment"); // payment | credit | discount | charge | correction
  const [uaAmount, setUaAmount] = useState("");
  const [uaMethod, setUaMethod] = useState("mpesa"); // mpesa | bank | cash | other
  const [uaBankName, setUaBankName] = useState("");
  const [uaReference, setUaReference] = useState("");
  const [uaNote, setUaNote] = useState("");
  const [uaSaving, setUaSaving] = useState(false);

  const [npName, setNpName] = useState(""); const [npTown, setNpTown] = useState(""); const [npArea, setNpArea] = useState("");
  const [nuLabel, setNuLabel] = useState(""); const [nuRent, setNuRent] = useState(""); const [nuDueDay, setNuDueDay] = useState("5");
  const [atPhone, setAtPhone] = useState(""); const [atName, setAtName] = useState(""); const [atRent, setAtRent] = useState("");
  const [atDueDay, setAtDueDay] = useState("5"); const [atDeposit, setAtDeposit] = useState(""); const [atInstructions, setAtInstructions] = useState("");
  const [atEmergencyName, setAtEmergencyName] = useState(""); const [atEmergencyPhone, setAtEmergencyPhone] = useState(""); const [atNextOfKin, setAtNextOfKin] = useState("");
  const [atMoveInNotes, setAtMoveInNotes] = useState(""); const [atMoveInPhotos, setAtMoveInPhotos] = useState([]);
  const [showMoveOut, setShowMoveOut] = useState(false);
  const [moNoticeReceived, setMoNoticeReceived] = useState(false);
  const [moInspectionNotes, setMoInspectionNotes] = useState("");
  const [moInspectionPhotos, setMoInspectionPhotos] = useState([]);
  const [moKeysReturned, setMoKeysReturned] = useState(false);
  const [moSaving, setMoSaving] = useState(false);
  const [moUploading, setMoUploading] = useState(false);

  const [settings, setSettings] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [stCurrency, setStCurrency] = useState("KES");
  const [stGraceDays, setStGraceDays] = useState("0");
  const [stReminderDays, setStReminderDays] = useState("3");
  const [stBranding, setStBranding] = useState("");
  const [stSmsEnabled, setStSmsEnabled] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);

  const [showAuditLog, setShowAuditLog] = useState(false);
  const [auditEntries, setAuditEntries] = useState([]);

  const [teamMembers, setTeamMembers] = useState([]);
  const [showInviteTeam, setShowInviteTeam] = useState(false);
  const [tmPhone, setTmPhone] = useState(""); const [tmName, setTmName] = useState(""); const [tmRole, setTmRole] = useState("property_manager");
  const [tmSaving, setTmSaving] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [docLabel, setDocLabel] = useState("");
  const [docType, setDocType] = useState("lease");
  const [docUploading, setDocUploading] = useState(false);

  const [comms, setComms] = useState([]);
  const [showAddComm, setShowAddComm] = useState(false);
  const [commType, setCommType] = useState("call");
  const [commNote, setCommNote] = useState("");
  const [commSaving, setCommSaving] = useState(false);

  const [showBulkReminder, setShowBulkReminder] = useState(false);
  const [bulkSelected, setBulkSelected] = useState({}); // tenancyId -> bool
  const [bulkSending, setBulkSending] = useState(false);

  const [showTenantHistory, setShowTenantHistory] = useState(false);
  const [tenantHistory, setTenantHistory] = useState(null); // { tenancies:[], ledgerByTenancy:{} }
  const [tenantHistoryLoading, setTenantHistoryLoading] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const [showImport, setShowImport] = useState(false);
  const [importRows, setImportRows] = useState([]); // parsed rows with status
  const [importParsing, setImportParsing] = useState(false);
  const [importRunning, setImportRunning] = useState(false);
  const [importDone, setImportDone] = useState(false);

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    const { data: props } = await sb.from("rt_properties").select("*").eq("landlord_phone", landlordPhone).order("created_at", { ascending:false });
    setProperties(props || []);
    const { data: allUnits } = await sb.from("rt_units").select("*").eq("landlord_phone", landlordPhone);
    const grouped = {};
    (allUnits || []).forEach(u => { (grouped[u.property_id] ||= []).push(u); });
    setUnits(grouped);
    const { data: inbox } = await sb.from("rt_ledger").select("*").eq("landlord_phone", landlordPhone).eq("status", "pending").eq("entry_type", "payment_submission").order("submitted_at", { ascending:false });
    setPendingInbox(inbox || []);
    const { data: maint } = await sb.from("rt_maintenance_requests").select("*").eq("landlord_phone", landlordPhone).neq("status", "closed").order("created_at", { ascending:false });
    setMaintenance(maint || []);
    const { data: userRow } = await sb.from("users").select("rent_pro_until").eq("phone", landlordPhone).single();
    setRentProUntil(userRow?.rent_pro_until || null);
    if (isOwner) {
      const { data: team } = await sb.from("rt_team_members").select("*").eq("owner_phone", landlordPhone).eq("status", "active").order("created_at", { ascending:false });
      setTeamMembers(team || []);
    }

    // Health card data: active tenancies (for expected rent + due days) and
    // this month's confirmed payments (for collection rate + payment delay).
    const { data: tenancyRows } = await sb.from("rt_tenancies").select("*").eq("landlord_phone", landlordPhone).eq("status", "active");
    setActiveTenanciesForHealth(tenancyRows || []);
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);
    const { data: monthLedger } = await sb.from("rt_ledger").select("*").eq("landlord_phone", landlordPhone).eq("status", "confirmed").gte("submitted_at", monthStart.toISOString());
    setMonthLedger(monthLedger || []);
  }

  const totalUnits = Object.values(units).flat().length;
  const isPro = rentProUntil && new Date(rentProUntil) > new Date();
  const atUnitLimit = !isPro && totalUnits >= 5;

  async function logAudit(actionType, description, tenancyId, unitId) {
    try {
      await sb.from("rt_audit_log").insert({ landlord_phone: landlordPhone, actor_phone: phone, action_type: actionType, description, tenancy_id: tenancyId || null, unit_id: unitId || null });
    } catch(e) { /* audit logging is best-effort, never blocks the real action */ }
  }

  async function loadSettings() {
    const { data } = await sb.from("rt_settings").select("*").eq("landlord_phone", landlordPhone).single();
    if (data) {
      setSettings(data);
      setStCurrency(data.currency); setStGraceDays(String(data.grace_period_days)); setStReminderDays(String(data.reminder_days_before));
      setStBranding(data.receipt_branding || ""); setStSmsEnabled(data.sms_reminders_enabled);
    }
    setShowSettings(true);
  }

  async function saveSettings() {
    setSettingsSaving(true);
    const payload = {
      landlord_phone: landlordPhone, currency: stCurrency, grace_period_days: parseInt(stGraceDays)||0,
      reminder_days_before: parseInt(stReminderDays)||3, receipt_branding: stBranding || null,
      sms_reminders_enabled: stSmsEnabled, updated_at: new Date().toISOString(),
    };
    await sb.from("rt_settings").upsert(payload, { onConflict: "landlord_phone" });
    setSettingsSaving(false);
    showToast("Settings saved");
    logAudit("settings_updated", "Updated Rent Tracker settings");
  }

  async function loadAuditLog() {
    const { data } = await sb.from("rt_audit_log").select("*").eq("landlord_phone", landlordPhone).order("created_at", { ascending:false }).limit(100);
    setAuditEntries(data || []);
    setShowAuditLog(true);
  }

  async function inviteTeamMember() {
    if(!tmPhone.trim()||!tmName.trim()) { showToast("Enter a name and phone number","error"); return; }
    const cleanPhone = tmPhone.replace(/\D/g,"");
    if(cleanPhone === landlordPhone.replace(/\D/g,"")) { showToast("That's your own number","error"); return; }
    setTmSaving(true);
    const { error } = await sb.from("rt_team_members").insert({
      owner_phone: landlordPhone, member_phone: cleanPhone, member_name: tmName, role: tmRole, status: "active",
    });
    setTmSaving(false);
    if(error) { showToast(error.code==="23505" ? "Already on your team" : "Couldn't add — try again","error"); return; }
    await sb.from("notifications").insert({
      recipient_phone: cleanPhone, icon: "👥", read: false,
      title: "Added to a property team",
      body: `${userName} added you as ${ROLE_LABELS[tmRole]} on KaziApa Rent Tracker. Open Rent Tracker to get started.`,
    });
    logAudit("team_member_added", `Added ${tmName} (${cleanPhone}) as ${ROLE_LABELS[tmRole]}`);
    showToast(`${tmName} added to your team`);
    setShowInviteTeam(false); setTmPhone(""); setTmName(""); setTmRole("property_manager");
    loadAll();
  }

  async function removeTeamMember(tm) {
    if(!await askConfirm(`Remove ${tm.member_name} from your team?`)) return;
    await sb.from("rt_team_members").update({ status:"removed" }).eq("id", tm.id);
    logAudit("team_member_removed", `Removed ${tm.member_name} (${tm.member_phone})`);
    showToast("Removed from team");
    loadAll();
  }

  async function changeTeamMemberRole(tm, newRole) {
    await sb.from("rt_team_members").update({ role:newRole }).eq("id", tm.id);
    logAudit("team_member_role_changed", `Changed ${tm.member_name}'s role to ${ROLE_LABELS[newRole]}`);
    showToast("Role updated");
    loadAll();
  }


  async function compressImageRT(file) {
    return new Promise((resolve)=>{
      const reader = new FileReader();
      reader.onload = (e)=>{
        const img = new Image();
        img.onload = ()=>{
          const canvas = document.createElement("canvas");
          const MAX = 900;
          let w = img.width, h = img.height;
          if(w > MAX) { h = Math.round(h * MAX / w); w = MAX; }
          if(h > MAX) { w = Math.round(w * MAX / h); h = MAX; }
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img,0,0,w,h);
          canvas.toBlob((blob)=>resolve(blob),"image/jpeg",0.75);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadRTPhoto(file, arraySetter, setUploadingFn) {
    setUploadingFn(true);
    try {
      const compressed = await compressImageRT(file);
      const name = `rent-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
      const { error } = await sb.storage.from("kaziapa-photos").upload(name, compressed, { contentType:"image/jpeg" });
      if (!error) {
        const { data:pub } = sb.storage.from("kaziapa-photos").getPublicUrl(name);
        arraySetter(prev => [...prev, pub.publicUrl]);
      } else {
        showToast("Upload failed. Try again.", "error");
      }
    } catch(err) {
      showToast("Upload failed. Try again.", "error");
    }
    setUploadingFn(false);
  }

  async function addProperty() {
    if (!npName.trim() || !npTown.trim()) { showToast("Property name and town are required", "error"); return; }
    setSaving(true);
    await sb.from("rt_properties").insert({ landlord_phone: landlordPhone, name: npName, town: npTown, area: npArea });
    setNpName(""); setNpTown(""); setNpArea(""); setShowAddProperty(false); setSaving(false);
    showToast("Property added");
    logAudit("property_added", `Added property "${npName}"`);
    loadAll();
  }

  async function addUnit() {
    if (atUnitLimit) { setShowAddUnit(false); setShowUpgrade(true); return; }
    if (!nuLabel.trim() || !nuRent) { showToast("Unit label and rent amount are required", "error"); return; }
    setSaving(true);
    const { data: uRow } = await sb.from("rt_units").insert({ property_id: activeProperty.id, landlord_phone: landlordPhone, unit_label: nuLabel, rent_amount: parseFloat(nuRent), due_day: parseInt(nuDueDay) || 5, status: "vacant" }).select().single();
    setNuLabel(""); setNuRent(""); setNuDueDay("5"); setShowAddUnit(false); setSaving(false);
    showToast("Unit added");
    logAudit("unit_added", `Added unit "${nuLabel}" to ${activeProperty.name}`, null, uRow?.id);
    loadAll();
  }

  async function openUnit(unit) {
    setActiveUnit(unit);
    setDocuments([]); setShowAddDoc(false);
    setComms([]); setShowAddComm(false);
    if (unit.status === "occupied") {
      const { data } = await sb.from("rt_tenancies").select("*").eq("unit_id", unit.id).eq("status", "active").single();
      setTenancy(data || null);
      if (data) {
        const { data: entries } = await sb.from("rt_ledger").select("*").eq("tenancy_id", data.id).order("submitted_at", { ascending:false });
        setLedger(entries || []);
        const { data: docs } = await sb.from("rt_documents").select("*").eq("tenancy_id", data.id).order("created_at", { ascending:false });
        setDocuments(docs || []);
        const { data: log } = await sb.from("rt_communications").select("*").eq("tenancy_id", data.id).order("created_at", { ascending:false });
        setComms(log || []);
      }
    } else {
      setTenancy(null); setLedger([]);
      setAtRent(String(unit.rent_amount)); setAtDueDay(String(unit.due_day));
    }
  }

  async function addComm() {
    if (!commNote.trim()) { showToast("Add a note first", "error"); return; }
    setCommSaving(true);
    const { error } = await sb.from("rt_communications").insert({
      tenancy_id: tenancy.id, unit_id: activeUnit.id, landlord_phone: landlordPhone,
      comm_type: commType, note: commNote.trim(), logged_by_phone: phone, logged_by_name: userName,
    });
    setCommSaving(false);
    if (error) { showToast("Save failed: " + error.message, "error"); return; }
    showToast("Logged");
    setCommNote(""); setCommType("call"); setShowAddComm(false);
    const { data: log } = await sb.from("rt_communications").select("*").eq("tenancy_id", tenancy.id).order("created_at", { ascending:false });
    setComms(log || []);
  }

  async function addDocument(file) {
    if (!docLabel.trim()) { showToast("Add a label first (e.g. \"Lease Agreement 2026\")", "error"); return; }
    setDocUploading(true);
    try {
      const isPdf = file.type === "application/pdf" || (file.name || "").toLowerCase().endsWith(".pdf");
      if (isPdf && file.size > 10 * 1024 * 1024) { showToast("That PDF is over 10 MB. Use a smaller file.", "error"); setDocUploading(false); return; }
      const toUpload = isPdf ? file : await compressImageRT(file);
      // Private bucket: the folder is the landlord's number, so only the landlord and their active team can reach it
      const name = `${String(landlordPhone || "").replace(/\D/g,"")}/rtdoc-${Date.now()}-${Math.random().toString(36).slice(2)}.${isPdf ? "pdf" : "jpg"}`;
      const { error: upErr } = await sb.storage.from("rent-docs").upload(name, toUpload, { contentType: isPdf ? "application/pdf" : "image/jpeg" });
      if (upErr) { showToast("Upload failed: " + (upErr.message || "try again"), "error"); setDocUploading(false); return; }
      const { error } = await sb.from("rt_documents").insert({
        tenancy_id: tenancy.id, unit_id: activeUnit.id, landlord_phone: landlordPhone,
        doc_type: docType, label: docLabel.trim(), file_url: "private:" + name,
        uploaded_by_phone: phone, uploaded_by_name: userName,
      });
      if (error) { showToast("Save failed: " + error.message, "error"); setDocUploading(false); return; }
      showToast("Document added 📄");
      setDocLabel(""); setDocType("lease"); setShowAddDoc(false);
      const { data: docs } = await sb.from("rt_documents").select("*").eq("tenancy_id", tenancy.id).order("created_at", { ascending:false });
      setDocuments(docs || []);
    } catch(err) {
      showToast("Upload failed. Try again.", "error");
    }
    setDocUploading(false);
  }

  // Private documents open through a link that works for 10 minutes
  async function openDoc(d) {
    const w = window.open("about:blank", "_blank");
    const { data, error } = await sb.storage.from("rent-docs").createSignedUrl(String(d.file_url).slice(8), 600);
    if (error || !data || !data.signedUrl) { if (w) w.close(); showToast("Couldn't open it: " + (error && error.message ? error.message : "try again"), "error"); return; }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  }

  async function deleteDocument(id) {
    if (!await askConfirm("Delete this document?")) return;
    const doc = (documents || []).find(x => x.id === id);
    if (doc && String(doc.file_url || "").startsWith("private:")) {
      await sb.storage.from("rent-docs").remove([String(doc.file_url).slice(8)]);
    }
    const { error } = await sb.from("rt_documents").delete().eq("id", id);
    if (error) { showToast("Delete failed: " + error.message, "error"); return; }
    setDocuments(prev => prev.filter(d => d.id !== id));
    showToast("Document removed");
  }

  async function assignTenant() {
    if (!atPhone.trim() || !atName.trim() || !atRent) { showToast("Tenant phone, name, and rent are required", "error"); return; }
    setSaving(true);
    const { data: tRow } = await sb.from("rt_tenancies").insert({
      unit_id: activeUnit.id, landlord_phone: landlordPhone, tenant_phone: atPhone.replace(/\D/g,""), tenant_name: atName,
      rent_amount: parseFloat(atRent), due_day: parseInt(atDueDay) || 5, deposit_amount: parseFloat(atDeposit) || 0,
      payment_instructions: atInstructions,
      emergency_contact_name: atEmergencyName || null, emergency_contact_phone: atEmergencyPhone || null, next_of_kin: atNextOfKin || null,
      move_in_notes: atMoveInNotes || null, move_in_photos: atMoveInPhotos,
      status: "active",
    }).select().single();
    await sb.from("rt_units").update({ status: "occupied" }).eq("id", activeUnit.id);
    setShowAssignTenant(false); setSaving(false);
    setAtPhone(""); setAtName(""); setAtDeposit(""); setAtInstructions(""); setAtEmergencyName(""); setAtEmergencyPhone(""); setAtNextOfKin(""); setAtMoveInNotes(""); setAtMoveInPhotos([]);
    showToast("Tenant assigned");
    logAudit("tenant_assigned", `Assigned ${atName} to unit`, tRow?.id, activeUnit.id);
    loadAll();
    setActiveUnit({ ...activeUnit, status:"occupied" });
    setTenancy(tRow);
  }

  function openMoveOut() {
    setMoNoticeReceived(!!tenancy.notice_received_at);
    setMoInspectionNotes(""); setMoInspectionPhotos([]); setMoKeysReturned(false);
    setShowMoveOut(true);
  }

  async function openTenantHistory(tenantPhone) {
    setTenantHistoryLoading(true);
    setShowTenantHistory(true);
    const { data: allT } = await sb.from("rt_tenancies").select("*, rt_units(unit_label, rt_properties(name))").eq("landlord_phone", landlordPhone).eq("tenant_phone", tenantPhone).order("started_at", { ascending:false });
    const tenancies = allT || [];
    const ledgerByTenancy = {};
    for (const t of tenancies) {
      const { data: entries } = await sb.from("rt_ledger").select("*").eq("tenancy_id", t.id);
      const paid = (entries||[]).filter(e=>e.status==="confirmed" && ["payment_submission","landlord_payment","credit","discount"].includes(e.entry_type)).reduce((s,e)=>s+Number(e.amount||0),0);
      const disputes = (entries||[]).filter(e=>e.status==="disputed").length;
      ledgerByTenancy[t.id] = { paid, entryCount: (entries||[]).length, disputes };
    }
    setTenantHistory({ tenancies, ledgerByTenancy });
    setTenantHistoryLoading(false);
  }

  function ensureJsPDF() {
    return new Promise((resolve, reject) => {
      if (window.jspdf && window.jspdf.jsPDF) { resolve(); return; }
      const existing = document.getElementById("jspdf-cdn");
      if (existing) { existing.addEventListener("load", ()=>resolve()); existing.addEventListener("error", reject); return; }
      const s = document.createElement("script");
      s.id = "jspdf-cdn";
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
      s.onload = () => resolve();
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function shareStatementPDF() {
    if (!tenancy) return;
    setPdfGenerating(true);
    try {
      await ensureJsPDF();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();
      let y = 20;
      doc.setFontSize(16); doc.setFont(undefined,"bold");
      doc.text(settings?.receipt_branding || "Rent Statement", 14, y); y += 8;
      doc.setFontSize(10); doc.setFont(undefined,"normal");
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, y); y += 10;

      doc.setFontSize(11); doc.setFont(undefined,"bold");
      doc.text(`Tenant: ${tenancy.tenant_name}`, 14, y); y += 6;
      doc.setFont(undefined,"normal");
      doc.text(`Phone: ${tenancy.tenant_phone}`, 14, y); y += 6;
      doc.text(`Unit: ${activeUnit.unit_label}${activeProperty ? " — " + activeProperty.name : ""}`, 14, y); y += 6;
      doc.text(`Rent: Ksh ${tenancy.rent_amount} · Due day ${tenancy.due_day}`, 14, y); y += 10;

      doc.setFont(undefined,"bold");
      doc.text("Date", 14, y); doc.text("Type", 55, y); doc.text("Amount", 110, y); doc.text("Status", 150, y);
      y += 5; doc.line(14, y, 196, y); y += 6;
      doc.setFont(undefined,"normal"); doc.setFontSize(9);

      const sorted = [...ledger].sort((a,b)=>new Date(a.submitted_at)-new Date(b.submitted_at));
      let totalPaid = 0;
      for (const e of sorted) {
        if (y > 275) { doc.addPage(); y = 20; }
        const d = new Date(e.payment_date || e.submitted_at).toLocaleDateString();
        doc.text(d, 14, y);
        doc.text(String(e.entry_type||"").replace(/_/g," "), 55, y);
        doc.text(`Ksh ${e.amount}`, 110, y);
        doc.text(e.status||"", 150, y);
        if (e.status === "confirmed" && ["payment_submission","landlord_payment","credit","discount"].includes(e.entry_type)) totalPaid += Number(e.amount||0);
        y += 6;
      }
      y += 4; doc.line(14, y, 196, y); y += 8;
      doc.setFont(undefined,"bold"); doc.setFontSize(11);
      doc.text(`Total Confirmed Paid: Ksh ${totalPaid}`, 14, y);

      const blob = doc.output("blob");
      const fileName = `Rent-Statement-${tenancy.tenant_name.replace(/\s+/g,"-")}.pdf`;
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files:[file] })) {
        await navigator.share({ files:[file], title:"Rent Statement", text:`Rent statement for ${tenancy.tenant_name}` });
      } else {
        doc.save(fileName);
        showToast("PDF downloaded — share it via WhatsApp from your Downloads.");
      }
    } catch(err) {
      showToast("Couldn't generate PDF. Try again.", "error");
    }
    setPdfGenerating(false);
  }

  function ensureXLSX() {
    const urls = [
      "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
      "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
    ];
    function load(url) {
      return new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = url; s.async = true;
        const t = setTimeout(()=>{ s.remove(); reject(new Error("took too long to load")); }, 15000);
        s.onload = () => { clearTimeout(t); window.XLSX ? resolve() : reject(new Error("reader missing")); };
        s.onerror = () => { clearTimeout(t); s.remove(); reject(new Error("could not load the reader")); };
        document.head.appendChild(s);
      });
    }
    return (async () => {
      if (window.XLSX) return;
      let lastErr;
      for (const u of urls) { try { await load(u); return; } catch(e) { lastErr = e; } }
      throw lastErr || new Error("could not load the reader");
    })();
  }

  // Reads a .csv without any outside library (handles quotes, commas inside quotes, Windows line breaks)
  function parseCSVText(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i+1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i++; row.push(cur); cur = ""; rows.push(row); row = []; }
      else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    const nonEmpty = rows.filter(r => r.some(x => String(x).trim() !== ""));
    if (nonEmpty.length === 0) return [];
    const head = nonEmpty[0].map(h => String(h).trim());
    return nonEmpty.slice(1).map(r => { const o = {}; head.forEach((h, idx) => { o[h] = r[idx] === undefined ? "" : r[idx]; }); return o; });
  }

  async function parseImportFile(file) {
    setImportParsing(true);
    setImportDone(false);
    try {
      let raw;
      if ((file.name || "").toLowerCase().endsWith(".csv")) {
        raw = parseCSVText(await file.text());
      } else {
        await ensureXLSX();
        const buf = await file.arrayBuffer();
        const wb = window.XLSX.read(buf, { type:"array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        raw = window.XLSX.utils.sheet_to_json(sheet, { defval:"" });
      }
      const rows = raw.map(r => {
        const property = importField(r, "property","property name");
        const unit = importField(r, "unit","unit label","house","house number");
        const rent = String(importField(r, "rent","rent amount","rent (ksh)") ?? "").replace(/,/g,"").trim();
        const dueDay = importField(r, "due day","due date","due");
        const tenantName = importField(r, "tenant name","tenant","name");
        const tenantPhone = importField(r, "tenant phone","phone","tenant phone number");
        const deposit = String(importField(r, "deposit","deposit amount") ?? "").replace(/,/g,"").trim();
        let error = null;
        if (!property) error = "Missing Property";
        else if (!unit) error = "Missing Unit";
        else if (!rent || isNaN(parseFloat(rent))) error = "Missing/invalid Rent";
        return { property, unit, rent, dueDay, tenantName, tenantPhone, deposit, status: error ? "error" : "pending", error };
      });
      setImportRows(rows);
      if (rows.length === 0) showToast("No rows found in that file", "error");
    } catch(err) {
      showToast("Couldn't read that file (" + (err && err.message ? err.message : "unknown") + "). Use .xlsx or .csv", "error");
    }
    setImportParsing(false);
  }

  async function runImport() {
    setImportRunning(true);
    const propertyIdByName = {};
    properties.forEach(p => { propertyIdByName[p.name.trim().toLowerCase()] = p.id; });
    const updated = [...importRows];
    for (let i = 0; i < updated.length; i++) {
      const row = updated[i];
      if (row.status === "error") continue;
      try {
        const key = row.property.trim().toLowerCase();
        let propertyId = propertyIdByName[key];
        if (!propertyId) {
          const { data: newProp, error: propErr } = await sb.from("rt_properties").insert({ landlord_phone: landlordPhone, name: row.property, town: "" }).select().single();
          if (propErr) { row.status = "error"; row.error = "Property: " + propErr.message; setImportRows([...updated]); continue; }
          propertyId = newProp.id;
          propertyIdByName[key] = propertyId;
        }
        const { data: newUnit, error: unitErr } = await sb.from("rt_units").insert({
          property_id: propertyId, landlord_phone: landlordPhone, unit_label: row.unit,
          rent_amount: parseFloat(row.rent), due_day: parseInt(row.dueDay) || 5, status: "vacant",
        }).select().single();
        if (unitErr) { row.status = "error"; row.error = "Unit: " + unitErr.message; setImportRows([...updated]); continue; }

        if (row.tenantName && row.tenantPhone) {
          const { error: tErr } = await sb.from("rt_tenancies").insert({
            unit_id: newUnit.id, landlord_phone: landlordPhone,
            tenant_phone: row.tenantPhone.replace(/\D/g,""), tenant_name: row.tenantName,
            rent_amount: parseFloat(row.rent), due_day: parseInt(row.dueDay) || 5,
            deposit_amount: parseFloat(row.deposit) || 0, status: "active",
          });
          if (tErr) { row.status = "error"; row.error = "Tenant: " + tErr.message; setImportRows([...updated]); continue; }
          await sb.from("rt_units").update({ status:"occupied" }).eq("id", newUnit.id);
        }
        row.status = "success"; row.error = null;
      } catch(err) {
        row.status = "error"; row.error = "Unexpected error";
      }
      setImportRows([...updated]);
    }
    setImportRunning(false);
    setImportDone(true);
    loadAll();
  }

  async function completeMoveOut() {
    setMoSaving(true);
    const now = new Date().toISOString();
    await sb.from("rt_tenancies").update({
      status:"ended", ended_at: now,
      notice_received_at: moNoticeReceived ? (tenancy.notice_received_at || now) : tenancy.notice_received_at,
      final_inspection_notes: moInspectionNotes || null,
      final_inspection_photos: moInspectionPhotos,
      keys_returned: moKeysReturned,
    }).eq("id", tenancy.id);
    await sb.from("rt_units").update({ status:"vacant" }).eq("id", activeUnit.id);
    setMoSaving(false);
    setShowMoveOut(false);
    showToast("Move-out complete — unit is now vacant");
    logAudit("tenancy_ended", `Ended tenancy for ${tenancy.tenant_name}, unit marked vacant`, tenancy.id, activeUnit.id);
    setTenancy(null); setActiveUnit({ ...activeUnit, status:"vacant" });
    loadAll();
  }

  function confirm2(msg) { return askConfirm(msg); }

  async function saveEmergencyContact() {
    setSaving(true);
    await sb.from("rt_tenancies").update({
      emergency_contact_name: atEmergencyName || null,
      emergency_contact_phone: atEmergencyPhone || null,
      next_of_kin: atNextOfKin || null,
    }).eq("id", tenancy.id);
    setSaving(false);
    setShowEditEmergency(false);
    showToast("Emergency contact saved");
    setTenancy({ ...tenancy, emergency_contact_name: atEmergencyName, emergency_contact_phone: atEmergencyPhone, next_of_kin: atNextOfKin });
  }

  async function respondToPayment(entry, action) {
    let disputeReason = null;
    if (action === "dispute") {
      disputeReason = await askPrompt("Why are you disputing this payment?");
      if (!disputeReason) return;
    }
    const tok = getLoginToken();
    if (!tok) { askNotice("Please log out, log in again with your SMS code, then try again."); return; }
    try {
      const res = await fetch("/api/rent-confirm-payment", {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ token: tok, ledgerId: entry.id, action, disputeReason }),
      });
      const data = await res.json();
      if (!data.success) { showToast(data.error || "Something went wrong", "error"); return; }
      showToast(action === "confirm" ? "Payment confirmed ✓" : "Payment disputed");
      logAudit(action === "confirm" ? "payment_confirmed" : "payment_disputed", `${action === "confirm" ? "Confirmed" : "Disputed"} payment of Ksh ${entry.amount} from ${entry.tenant_phone}`, entry.tenancy_id);
      loadAll();
      if (tenancy) openUnit(activeUnit);
    } catch(err) {
      showToast("Couldn't reach the server. Try again.", "error");
    }
  }

  async function startUpgrade(tier) {
    setUpgrading(true);
    try {
      const res = await fetch("/api/initiate-purchase", {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ token:getLoginToken(), userId:phone, type:"rent_pro", tier }),
      });
      const data = await res.json();
      if (!data.success) { showToast(data.error || "Couldn't start payment. Try again.","error"); setUpgrading(false); return; }
      let attempts = 0;
      const poll = setInterval(async ()=>{
        attempts++;
        const { data: rows } = await sb.from("users").select("rent_pro_until").eq("phone", phone).limit(1);
        if (rows?.[0]?.rent_pro_until && new Date(rows[0].rent_pro_until) > new Date()) {
          clearInterval(poll); setUpgrading(false); setShowUpgrade(false);
          showToast("Rent Tracker Pro activated!");
          loadAll();
        } else if (attempts >= 20) {
          clearInterval(poll); setUpgrading(false);
          showToast("Payment not confirmed yet. Check your M-Pesa messages, or try again.", "error");
        }
      }, 3000);
    } catch(err) {
      showToast("Something went wrong. Try again.", "error");
      setUpgrading(false);
    }
  }

  async function respondMaintenance(req, newStatus) {
    await sb.from("rt_maintenance_requests").update({ status:newStatus, updated_at:new Date().toISOString() }).eq("id", req.id);
    showToast("Updated");
    loadAll();
  }

  const UA_LABELS = { payment:"Record Payment", credit:"Add Credit", discount:"Add Discount", charge:"Add Charge", correction:"Correction", deposit_payment:"Record Deposit Payment", deposit_deduction:"Deposit Deduction", deposit_refund:"Refund Deposit" };
  const UA_ENTRY_TYPE = { payment:"landlord_payment", credit:"credit", discount:"discount", charge:"additional_charge", correction:"correction", deposit_payment:"deposit_payment", deposit_deduction:"deposit_deduction", deposit_refund:"deposit_refund" };

  function openUpdateAccount(tenancyForThis) {
    setUaTargetTenancy(tenancyForThis || tenancy || null);
    setUaAction("payment"); setUaAmount(""); setUaMethod("mpesa"); setUaBankName(""); setUaReference(""); setUaNote("");
    setShowUpdateAccount(true);
  }

  async function openReceivedOutside() {
    const { data } = await sb.from("rt_tenancies").select("*, rt_units(unit_label, rt_properties(name))").eq("landlord_phone", landlordPhone).eq("status", "active");
    setAllActiveTenancies(data || []);
    setUaTargetTenancy(null);
    setUaAction("payment"); setUaAmount(""); setUaMethod("mpesa"); setUaBankName(""); setUaReference(""); setUaNote("");
    setShowUpdateAccount(true);
  }

  async function submitUpdateAccount() {
    if (!uaTargetTenancy) { showToast("Choose a tenant first", "error"); return; }
    if (!uaAmount || (uaAction !== "correction" && parseFloat(uaAmount) <= 0)) { showToast("Enter a valid amount", "error"); return; }
    if (uaAction === "correction" && !uaNote.trim()) { showToast("A note is required to explain the correction", "error"); return; }
    setUaSaving(true);
    const now = new Date().toISOString();
    const usesMethod = uaAction === "payment" || uaAction === "deposit_payment" || uaAction === "deposit_refund";
    const { error } = await sb.from("rt_ledger").insert({
      tenancy_id: uaTargetTenancy.id,
      landlord_phone: landlordPhone,
      tenant_phone: uaTargetTenancy.tenant_phone,
      entry_type: UA_ENTRY_TYPE[uaAction],
      amount: parseFloat(uaAmount),
      payment_method: usesMethod ? uaMethod : null,
      bank_name: usesMethod && uaMethod === "bank" ? uaBankName : null,
      reference: usesMethod && uaMethod !== "mpesa" ? uaReference : null,
      mpesa_code: usesMethod && uaMethod === "mpesa" && uaReference.trim() ? uaReference.trim().toUpperCase() : null,
      note: uaNote || null,
      status: "confirmed", // landlord-authored — they're the source of truth for their own records
      recorded_by: phone,
      responded_by: phone,
      responded_at: now,
      submitted_at: now,
    });
    setUaSaving(false);
    if (error) {
      if (String(error.message||"").includes("rt_ledger_mpesa_code_unique")) {
        showToast("That M-Pesa code has already been recorded before", "error");
      } else {
        showToast("Couldn't save. Try again.", "error");
      }
      return;
    }
    showToast(`${UA_LABELS[uaAction]} saved`);
    setShowUpdateAccount(false);
    logAudit(UA_ENTRY_TYPE[uaAction], `${UA_LABELS[uaAction]}: Ksh ${uaAmount} for ${uaTargetTenancy.tenant_name}`, uaTargetTenancy.id);
    try {
      const msg = uaAction === "payment"
        ? `Your landlord recorded a payment of Ksh ${uaAmount} on your KaziApa rent account`
        : `Your landlord updated your KaziApa rent account (${UA_LABELS[uaAction]}: Ksh ${uaAmount})`;
      await fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ token:getLoginToken(), phone: uaTargetTenancy.tenant_phone, body: msg }) });
    } catch(e) {}
    loadAll();
    if (tenancy && tenancy.id === uaTargetTenancy.id) openUnit(activeUnit);
  }

  const S = { width:"100%", padding:"11px 13px", borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, color:T.text, boxSizing:"border-box", background:T.card, outline:"none", marginBottom:12 };

  const moveOutModal = (showMoveOut && tenancy) ? (() => {
    const depPaid = ledger.filter(e=>e.entry_type==="deposit_payment" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
    const depDeducted = ledger.filter(e=>e.entry_type==="deposit_deduction" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
    const depRefunded = ledger.filter(e=>e.entry_type==="deposit_refund" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
    const depRefundable = Math.max(0, depPaid - depDeducted - depRefunded);
    return (
      <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>!moSaving && setShowMoveOut(false)}>
        <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
          <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:6 }}>Move Out — {tenancy.tenant_name}</div>
          <div style={{ fontSize:12, color:T.textMuted, marginBottom:16 }}>This ends the tenancy and marks the unit vacant.</div>

          {tenancy.deposit_amount > 0 && (
            <div style={{ background:depRefundable>0?T.coralSoft:T.surface, borderRadius:10, padding:10, marginBottom:14, fontSize:12, color:depRefundable>0?T.coral:T.textMuted }}>
              Refundable deposit: <b>Ksh {depRefundable}</b>{depRefundable>0?" — record any deduction or refund before finishing, since this becomes hard to reach afterward.":""}
            </div>
          )}

          <label style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12, fontSize:13, color:T.text, cursor:"pointer" }}>
            <input type="checkbox" checked={moNoticeReceived} onChange={e=>setMoNoticeReceived(e.target.checked)} />
            Notice received from tenant
          </label>

          <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:8 }}>Final Inspection</div>
          <textarea style={{ ...S, resize:"none" }} rows={3} placeholder="Inspection notes (condition, damage, etc.)" value={moInspectionNotes} onChange={e=>setMoInspectionNotes(e.target.value)} />
          <div style={{ marginBottom:12 }}>
            <div style={{ display:"flex", gap:8, marginBottom:6 }}>
              <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                📸 Take Photo
                <input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files[0] && uploadRTPhoto(e.target.files[0], setMoInspectionPhotos, setMoUploading)} style={{ display:"none" }} />
              </label>
              <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                🖼️ Gallery
                <input type="file" accept="image/*" onChange={e=>e.target.files[0] && uploadRTPhoto(e.target.files[0], setMoInspectionPhotos, setMoUploading)} style={{ display:"none" }} />
              </label>
            </div>
            {moUploading && <div style={{ fontSize:12, color:T.textMuted }}>Uploading...</div>}
            {moInspectionPhotos.length > 0 && <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>{moInspectionPhotos.map((url,i)=><img key={i} src={url} style={{ width:60, height:60, objectFit:"cover", borderRadius:6 }} />)}</div>}
          </div>

          <label style={{ display:"flex", alignItems:"center", gap:8, marginBottom:18, fontSize:13, color:T.text, cursor:"pointer" }}>
            <input type="checkbox" checked={moKeysReturned} onChange={e=>setMoKeysReturned(e.target.checked)} />
            Keys returned
          </label>

          <div style={{ display:"flex", gap:10 }}>
            <Btn onClick={completeMoveOut} disabled={moSaving} color={T.coral} style={{ flex:1 }}>{moSaving?"Saving...":"Complete Move-Out"}</Btn>
            <Btn onClick={()=>setShowMoveOut(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </div>
      </div>
    );
  })() : null;

  const updateAccountModal = showUpdateAccount ? (
    <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>!uaSaving && setShowUpdateAccount(false)}>
      <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
        <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:16 }}>Update Tenant Account</div>

        {!uaTargetTenancy && allActiveTenancies.length > 0 && (
          <>
            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:8 }}>Which tenant?</div>
            {allActiveTenancies.map(t => (
              <div key={t.id} onClick={()=>setUaTargetTenancy(t)} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, padding:12, marginBottom:8, cursor:"pointer" }}>
                <div style={{ fontWeight:700, color:T.text, fontSize:13 }}>{t.tenant_name}</div>
                <div style={{ fontSize:11, color:T.textMuted }}>{t.rt_units?.rt_properties?.name} — {t.rt_units?.unit_label}</div>
              </div>
            ))}
          </>
        )}
        {!uaTargetTenancy && allActiveTenancies.length === 0 && (
          <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:20 }}>No active tenants yet</div>
        )}

        {uaTargetTenancy && (
          <>
            <div style={{ background:T.primarySoft, borderRadius:10, padding:10, marginBottom:14, fontSize:12, color:T.text }}>
              {uaTargetTenancy.tenant_name} — {uaTargetTenancy.rt_units?.rt_properties?.name ? `${uaTargetTenancy.rt_units.rt_properties.name} — ${uaTargetTenancy.rt_units.unit_label}` : ""}
            </div>

            <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
              {Object.entries(UA_LABELS).map(([k,l])=>(
                <div key={k} onClick={()=>setUaAction(k)} style={{ background:uaAction===k?T.primary:T.surface, color:uaAction===k?"#fff":T.text, borderRadius:16, padding:"6px 12px", fontSize:11, fontWeight:700, cursor:"pointer" }}>{l}</div>
              ))}
            </div>

            <input style={S} placeholder={uaAction==="correction" ? "Amount (use negative to reduce balance)" : "Amount (Ksh)"} type="number" value={uaAmount} onChange={e=>setUaAmount(e.target.value)} />

            {(uaAction === "payment" || uaAction === "deposit_payment" || uaAction === "deposit_refund") && (
              <>
                <select value={uaMethod} onChange={e=>setUaMethod(e.target.value)} style={S}>
                  <option value="mpesa">M-Pesa</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="other">Other</option>
                </select>
                {uaMethod === "mpesa" && <input style={S} placeholder="M-Pesa code (optional)" value={uaReference} onChange={e=>setUaReference(e.target.value.toUpperCase())} />}
                {uaMethod === "bank" && <input style={S} placeholder="Bank name" value={uaBankName} onChange={e=>setUaBankName(e.target.value)} />}
                {uaMethod !== "mpesa" && <input style={S} placeholder="Reference (optional)" value={uaReference} onChange={e=>setUaReference(e.target.value)} />}
              </>
            )}

            <textarea style={{ ...S, resize:"none" }} rows={2} placeholder={uaAction==="correction" ? "Explain this correction (required)" : uaAction==="deposit_deduction" ? "Reason for deduction (recommended)" : "Note (optional)"} value={uaNote} onChange={e=>setUaNote(e.target.value)} />

            <Btn onClick={submitUpdateAccount} disabled={uaSaving}>{uaSaving ? "Saving..." : `Save ${UA_LABELS[uaAction]}`}</Btn>
          </>
        )}
      </div>
    </div>
  ) : null;

  // ── UNIT DETAIL ──
  if (activeUnit) {
    return (
      <div style={{ padding:"0 16px 30px" }}>
        <div onClick={()=>{ setActiveUnit(null); setTenancy(null); }} style={{ color:T.primary, fontWeight:700, fontSize:13, marginBottom:14, cursor:"pointer" }}>← Back to units</div>
        {showTenantHistory && (
          <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.5)", zIndex:100, display:"flex", alignItems:"flex-end" }} onClick={()=>setShowTenantHistory(false)}>
            <div style={{ background:"#fff", borderRadius:"18px 18px 0 0", padding:20, width:"100%", maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
              <div style={{ fontWeight:800, fontSize:16, color:T.text, marginBottom:4 }}>👤 Tenant History</div>
              {tenantHistoryLoading ? (
                <div style={{ padding:20, textAlign:"center", color:T.textMuted }}>Loading...</div>
              ) : !tenantHistory || tenantHistory.tenancies.length===0 ? (
                <div style={{ padding:20, textAlign:"center", color:T.textMuted }}>No tenancy records found.</div>
              ) : (
                <>
                  <div style={{ fontSize:12, color:T.textMuted, marginBottom:14 }}>{tenantHistory.tenancies.length} tenanc{tenantHistory.tenancies.length===1?"y":"ies"} across your properties</div>
                  {tenantHistory.tenancies.map(t => {
                    const led = tenantHistory.ledgerByTenancy[t.id] || { paid:0, entryCount:0, disputes:0 };
                    return (
                      <div key={t.id} style={{ background:T.surface, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
                        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                          <div>
                            <div style={{ fontWeight:700, fontSize:13, color:T.text }}>{t.rt_units?.rt_properties?.name} — {t.rt_units?.unit_label}</div>
                            <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>
                              {new Date(t.started_at).toLocaleDateString()} → {t.ended_at ? new Date(t.ended_at).toLocaleDateString() : "Present"}
                            </div>
                          </div>
                          <Pill color={t.status==="active"?T.success:T.textMuted} bg={t.status==="active"?T.successSoft:T.surface}>{t.status==="active"?"Current":"Past"}</Pill>
                        </div>
                        <div style={{ display:"flex", gap:14, marginTop:10, fontSize:11, color:T.textMid }}>
                          <div>💰 Ksh {led.paid} paid</div>
                          <div>📋 {led.entryCount} entries</div>
                          {led.disputes > 0 && <div style={{ color:T.coral, fontWeight:700 }}>⚠️ {led.disputes} disputed</div>}
                        </div>
                        {t.status==="ended" && t.final_inspection_notes && (
                          <div style={{ fontSize:11, color:T.textMuted, marginTop:8, borderTop:`1px solid ${T.border}`, paddingTop:8 }}>Move-out notes: {t.final_inspection_notes}</div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
              <Btn onClick={()=>setShowTenantHistory(false)} color={T.border} text={T.text} style={{ marginTop:6 }}>Close</Btn>
            </div>
          </div>
        )}
        <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:4 }}>{activeUnit.unit_label}</div>
        <div style={{ fontSize:13, color:T.textMuted, marginBottom:16 }}>Rent: Ksh {activeUnit.rent_amount} · Due day {activeUnit.due_day}</div>

        {activeUnit.status === "vacant" && !showAssignTenant && can.properties && (
          <Btn onClick={()=>setShowAssignTenant(true)} style={{ marginBottom:16 }}>+ Assign Tenant</Btn>
        )}

        {showAssignTenant && (
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
            <div style={{ fontWeight:700, marginBottom:12 }}>Assign Tenant</div>
            <input style={S} placeholder="Tenant phone (07XXXXXXXX)" value={atPhone} onChange={e=>setAtPhone(e.target.value)} />
            <input style={S} placeholder="Tenant name" value={atName} onChange={e=>setAtName(e.target.value)} />
            <input style={S} placeholder="Rent amount (Ksh)" type="number" value={atRent} onChange={e=>setAtRent(e.target.value)} />
            <input style={S} placeholder="Due day of month (1-28)" type="number" value={atDueDay} onChange={e=>setAtDueDay(e.target.value)} />
            <input style={S} placeholder="Deposit amount (Ksh, optional)" type="number" value={atDeposit} onChange={e=>setAtDeposit(e.target.value)} />
            <textarea style={{ ...S, resize:"none" }} rows={3} placeholder="Your payment instructions (Till/Paybill/Bank details) — shown to the tenant" value={atInstructions} onChange={e=>setAtInstructions(e.target.value)} />
            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:8 }}>Emergency Contact (optional)</div>
            <input style={S} placeholder="Emergency contact name" value={atEmergencyName} onChange={e=>setAtEmergencyName(e.target.value)} />
            <input style={S} placeholder="Emergency contact phone" value={atEmergencyPhone} onChange={e=>setAtEmergencyPhone(e.target.value)} />
            <input style={S} placeholder="Next of kin" value={atNextOfKin} onChange={e=>setAtNextOfKin(e.target.value)} />
            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:8 }}>Move-In (optional)</div>
            <textarea style={{ ...S, resize:"none" }} rows={2} placeholder="Move-in notes (condition of unit, agreed items, etc.)" value={atMoveInNotes} onChange={e=>setAtMoveInNotes(e.target.value)} />
            <div style={{ marginBottom:12 }}>
              <div style={{ display:"flex", gap:8, marginBottom:6 }}>
                <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                  📸 Take Photo
                  <input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files[0] && uploadRTPhoto(e.target.files[0], setAtMoveInPhotos, setMoUploading)} style={{ display:"none" }} />
                </label>
                <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                  🖼️ Gallery
                  <input type="file" accept="image/*" onChange={e=>e.target.files[0] && uploadRTPhoto(e.target.files[0], setAtMoveInPhotos, setMoUploading)} style={{ display:"none" }} />
                </label>
              </div>
              {moUploading && <div style={{ fontSize:12, color:T.textMuted }}>Uploading...</div>}
              {atMoveInPhotos.length > 0 && <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>{atMoveInPhotos.map((url,i)=><img key={i} src={url} style={{ width:60, height:60, objectFit:"cover", borderRadius:6 }} />)}</div>}
            </div>
            <div style={{ display:"flex", gap:10 }}>
              <Btn onClick={assignTenant} disabled={saving} style={{ flex:1 }}>{saving?"Saving...":"Assign"}</Btn>
              <Btn onClick={()=>setShowAssignTenant(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
            </div>
          </div>
        )}

        {tenancy && (
          <>
            <div style={{ background:T.primarySoft, borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{tenancy.tenant_name}</div>
              <div style={{ fontSize:12, color:T.textMid, marginTop:2 }}>{tenancy.tenant_phone}</div>
              <div style={{ fontSize:12, color:T.textMuted, marginTop:6 }}>Rent Ksh {tenancy.rent_amount} · Due day {tenancy.due_day}</div>
              {(tenancy.emergency_contact_name || tenancy.next_of_kin) && !showEditEmergency && (
                <div style={{ fontSize:11, color:T.textMuted, marginTop:8, borderTop:`1px solid ${T.primary}22`, paddingTop:8 }}>
                  {tenancy.emergency_contact_name && <div>🆘 {tenancy.emergency_contact_name}{tenancy.emergency_contact_phone?` · ${tenancy.emergency_contact_phone}`:""}</div>}
                  {tenancy.next_of_kin && <div>👪 Next of kin: {tenancy.next_of_kin}</div>}
                </div>
              )}
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:10, flexWrap:"wrap", gap:8 }}>
                {can.payments && <div onClick={()=>openUpdateAccount(tenancy)} style={{ color:T.primary, fontSize:12, fontWeight:700, cursor:"pointer" }}>📝 Update Tenant Account</div>}
                {can.properties && <div onClick={()=>{ setAtEmergencyName(tenancy.emergency_contact_name||""); setAtEmergencyPhone(tenancy.emergency_contact_phone||""); setAtNextOfKin(tenancy.next_of_kin||""); setShowEditEmergency(true); }} style={{ color:T.accentDark, fontSize:12, fontWeight:700, cursor:"pointer" }}>🆘 {tenancy.emergency_contact_name ? "Edit" : "Add"} Emergency Contact</div>}
                {can.properties && <div onClick={openMoveOut} style={{ color:T.coral, fontSize:12, fontWeight:700, cursor:"pointer" }}>End Tenancy</div>}
                {can.properties && <div onClick={()=>openTenantHistory(tenancy.tenant_phone)} style={{ color:T.textMid, fontSize:12, fontWeight:700, cursor:"pointer" }}>👤 Full History</div>}
                {can.payments && <div onClick={shareStatementPDF} style={{ color:T.textMid, fontSize:12, fontWeight:700, cursor: pdfGenerating?"default":"pointer", opacity:pdfGenerating?0.6:1 }}>{pdfGenerating ? "Generating..." : "📄 Share Statement"}</div>}
              </div>
              {showEditEmergency && (
                <div style={{ marginTop:12, paddingTop:12, borderTop:`1px solid ${T.primary}22` }}>
                  <input style={S} placeholder="Emergency contact name" value={atEmergencyName} onChange={e=>setAtEmergencyName(e.target.value)} />
                  <input style={S} placeholder="Emergency contact phone" value={atEmergencyPhone} onChange={e=>setAtEmergencyPhone(e.target.value)} />
                  <input style={S} placeholder="Next of kin" value={atNextOfKin} onChange={e=>setAtNextOfKin(e.target.value)} />
                  <div style={{ display:"flex", gap:10 }}>
                    <Btn onClick={saveEmergencyContact} disabled={saving} style={{ flex:1 }}>{saving?"Saving...":"Save"}</Btn>
                    <Btn onClick={()=>setShowEditEmergency(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
                  </div>
                </div>
              )}
            </div>

            <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:documents.length||showAddDoc?12:0 }}>
                <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>📄 Documents</div>
                {can.properties && !showAddDoc && <div onClick={()=>setShowAddDoc(true)} style={{ color:T.primary, fontSize:12, fontWeight:700, cursor:"pointer" }}>+ Add Document</div>}
              </div>
              {showAddDoc && (
                <div style={{ marginBottom:12, paddingBottom:12, borderBottom:`1px solid ${T.border}` }}>
                  <select style={S} value={docType} onChange={e=>setDocType(e.target.value)}>
                    <option value="lease">Lease Agreement</option>
                    <option value="id">ID / KRA PIN Copy</option>
                    <option value="inspection">Inspection Report</option>
                    <option value="other">Other</option>
                  </select>
                  <input style={S} placeholder={`Label (e.g. "Lease Agreement 2026")`} value={docLabel} onChange={e=>setDocLabel(e.target.value)} />
                  <div style={{ display:"flex", gap:8, marginBottom:8 }}>
                    <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                      📸 Take Photo
                      <input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files[0] && addDocument(e.target.files[0])} style={{ display:"none" }} />
                    </label>
                    <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                      🖼️ Gallery / PDF
                      <input type="file" accept="image/*,application/pdf,.pdf" onChange={e=>{ const f=e.target.files && e.target.files[0]; if(f) addDocument(f); e.target.value=""; }} style={{ display:"none" }} />
                    </label>
                  </div>
                  {docUploading && <div style={{ fontSize:12, color:T.textMuted, marginBottom:8 }}>Uploading...</div>}
                  <div onClick={()=>{ setShowAddDoc(false); setDocLabel(""); }} style={{ color:T.textMuted, fontSize:12, fontWeight:700, cursor:"pointer", textAlign:"center" }}>Cancel</div>
                </div>
              )}
              {documents.length === 0 && !showAddDoc ? (
                <div style={{ fontSize:12, color:T.textMuted }}>No documents uploaded yet.</div>
              ) : (
                documents.map(d => {
                  const typeLabel = { lease:"📜 Lease", id:"🪪 ID/KRA", inspection:"🔍 Inspection", other:"📎 Other" }[d.doc_type] || "📎";
                  return (
                    <a key={d.id} href={String(d.file_url || "").startsWith("private:") ? "#" : d.file_url} onClick={(e)=>{ if (String(d.file_url || "").startsWith("private:")) { e.preventDefault(); openDoc(d); } }} target="_blank" rel="noreferrer" style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 0", textDecoration:"none", borderBottom:`1px solid ${T.border}` }}>
                      {(String(d.file_url || "").startsWith("private:") || /\.pdf($|\?)/i.test(d.file_url || ""))
                  ? <div style={{ width:44, height:44, borderRadius:8, flexShrink:0, background:T.surface, border:`1px solid ${T.border}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22 }}>{/\.pdf($|\?)/i.test(d.file_url || "") ? "📄" : "🖼️"}</div>
                  : <img src={d.file_url} style={{ width:44, height:44, objectFit:"cover", borderRadius:8, flexShrink:0 }} />}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:12, fontWeight:700, color:T.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{d.label}</div>
                        <div style={{ fontSize:10, color:T.textMuted }}>{typeLabel} · {new Date(d.created_at).toLocaleDateString()}</div>
                      </div>
                      {can.properties && <span onClick={(e)=>{ e.preventDefault(); deleteDocument(d.id); }} style={{ color:T.coral, fontSize:11, fontWeight:700, cursor:"pointer", flexShrink:0 }}>Delete</span>}
                    </a>
                  );
                })
              )}
            </div>

            <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:comms.length||showAddComm?12:0 }}>
                <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>💬 Communication Timeline</div>
                {can.maintenance && !showAddComm && <div onClick={()=>setShowAddComm(true)} style={{ color:T.primary, fontSize:12, fontWeight:700, cursor:"pointer" }}>+ Log</div>}
              </div>
              {showAddComm && (
                <div style={{ marginBottom:12, paddingBottom:12, borderBottom:`1px solid ${T.border}` }}>
                  <select style={S} value={commType} onChange={e=>setCommType(e.target.value)}>
                    <option value="call">📞 Phone Call</option>
                    <option value="sms">💬 SMS</option>
                    <option value="whatsapp">🟢 WhatsApp</option>
                    <option value="notice">📋 Formal Notice</option>
                    <option value="in_person">🤝 In-Person</option>
                    <option value="other">Other</option>
                  </select>
                  <textarea style={{ ...S, resize:"none" }} rows={3} placeholder="What was discussed / sent..." value={commNote} onChange={e=>setCommNote(e.target.value)} />
                  <div style={{ display:"flex", gap:10 }}>
                    <Btn onClick={addComm} disabled={commSaving} style={{ flex:1 }}>{commSaving ? "Saving..." : "Save"}</Btn>
                    <Btn onClick={()=>{ setShowAddComm(false); setCommNote(""); }} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
                  </div>
                </div>
              )}
              {comms.length === 0 && !showAddComm ? (
                <div style={{ fontSize:12, color:T.textMuted }}>No communication logged yet.</div>
              ) : (
                comms.map(c => {
                  const typeLabel = { call:"📞 Call", sms:"💬 SMS", whatsapp:"🟢 WhatsApp", notice:"📋 Notice", in_person:"🤝 In-Person", other:"Other" }[c.comm_type] || "Other";
                  return (
                    <div key={c.id} style={{ padding:"8px 0", borderBottom:`1px solid ${T.border}` }}>
                      <div style={{ fontSize:11, color:T.textMuted, marginBottom:2 }}>{typeLabel} · {new Date(c.created_at).toLocaleDateString()} · {c.logged_by_name || c.logged_by_phone}</div>
                      <div style={{ fontSize:12, color:T.text }}>{c.note}</div>
                    </div>
                  );
                })
              )}
            </div>

            {tenancy.deposit_amount > 0 && (() => {
              const depPaid = ledger.filter(e=>e.entry_type==="deposit_payment" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
              const depDeducted = ledger.filter(e=>e.entry_type==="deposit_deduction" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
              const depRefunded = ledger.filter(e=>e.entry_type==="deposit_refund" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
              const depOutstanding = Math.max(0, tenancy.deposit_amount - depPaid);
              const depRefundable = Math.max(0, depPaid - depDeducted - depRefunded);
              return (
                <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
                  <div style={{ fontWeight:800, color:T.text, fontSize:14, marginBottom:10 }}>💰 Deposit</div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, fontSize:12 }}>
                    <div><span style={{ color:T.textMuted }}>Required:</span> <span style={{ fontWeight:700, color:T.text }}>Ksh {tenancy.deposit_amount}</span></div>
                    <div><span style={{ color:T.textMuted }}>Paid:</span> <span style={{ fontWeight:700, color:T.success }}>Ksh {depPaid}</span></div>
                    <div><span style={{ color:T.textMuted }}>Outstanding:</span> <span style={{ fontWeight:700, color:depOutstanding>0?T.coral:T.success }}>Ksh {depOutstanding}</span></div>
                    <div><span style={{ color:T.textMuted }}>Refundable:</span> <span style={{ fontWeight:700, color:T.accentDark }}>Ksh {depRefundable}</span></div>
                  </div>
                  <div style={{ display:"flex", gap:14, marginTop:12 }}>
                    {can.payments && <div onClick={()=>{ openUpdateAccount(tenancy); setUaAction("deposit_payment"); }} style={{ color:T.primary, fontSize:12, fontWeight:700, cursor:"pointer" }}>+ Record Payment</div>}
                    {can.payments && <div onClick={()=>{ openUpdateAccount(tenancy); setUaAction("deposit_deduction"); }} style={{ color:T.coral, fontSize:12, fontWeight:700, cursor:"pointer" }}>− Deduction</div>}
                    {can.payments && <div onClick={()=>{ openUpdateAccount(tenancy); setUaAction("deposit_refund"); }} style={{ color:T.accentDark, fontSize:12, fontWeight:700, cursor:"pointer" }}>↩ Refund</div>}
                  </div>
                </div>
              );
            })()}

            <div style={{ fontWeight:800, color:T.text, fontSize:14, marginBottom:10 }}>Payment History</div>
            {ledger.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:20 }}>No payments submitted yet</div>}
            {ledger.map(entry => (
              <div key={entry.id} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <div>
                    <div style={{ fontWeight:700, color:T.text }}>Ksh {entry.amount} <span style={{ fontWeight:500, fontSize:11, color:T.textMuted }}>· {rtEntryLabel(entry)}</span></div>
                  </div>
                  <Pill color={entry.status==="confirmed"?T.success:entry.status==="disputed"?T.coral:T.accentDark} bg={entry.status==="confirmed"?T.successSoft:entry.status==="disputed"?T.coralSoft:T.accentSoft}>{entry.status}</Pill>
                </div>
                <div style={{ fontSize:12, color:T.textMuted, marginTop:4 }}>{rtEntryDetail(entry)} · {new Date(entry.submitted_at).toLocaleDateString()}</div>
                {entry.screenshot_url && <RentShot url={entry.screenshot_url} style={{ width:"100%", maxWidth:200, borderRadius:8, marginTop:8 }} />}
                {entry.status === "pending" && can.payments && (
                  <div style={{ display:"flex", gap:8, marginTop:10 }}>
                    <button onClick={()=>respondToPayment(entry,"confirm")} style={{ flex:1, padding:"8px 0", background:T.success, color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:800, cursor:"pointer" }}>✓ Confirm</button>
                    <button onClick={()=>respondToPayment(entry,"dispute")} style={{ flex:1, padding:"8px 0", background:T.coral, color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:800, cursor:"pointer" }}>✕ Dispute</button>
                  </div>
                )}
                {entry.status === "disputed" && entry.dispute_reason && <div style={{ fontSize:12, color:T.coral, marginTop:6 }}>Reason: {entry.dispute_reason}</div>}
              </div>
            ))}
          </>
        )}
        {updateAccountModal}
        {moveOutModal}
      </div>
    );
  }

  // ── PROPERTY DETAIL (units list) ──
  if (activeProperty) {
    const propUnits = units[activeProperty.id] || [];
    return (
      <div style={{ padding:"0 16px 30px" }}>
        <div onClick={()=>setActiveProperty(null)} style={{ color:T.primary, fontWeight:700, fontSize:13, marginBottom:14, cursor:"pointer" }}>← All properties</div>
        <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:16 }}>{activeProperty.name}</div>
        {can.properties && <Btn onClick={()=>atUnitLimit ? setShowUpgrade(true) : setShowAddUnit(true)} style={{ marginBottom:16 }}>+ Add Unit</Btn>}

        {showAddUnit && (
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
            <input style={S} placeholder="Unit label (e.g. A2, House 4)" value={nuLabel} onChange={e=>setNuLabel(e.target.value)} />
            <input style={S} placeholder="Monthly rent (Ksh)" type="number" value={nuRent} onChange={e=>setNuRent(e.target.value)} />
            <input style={S} placeholder="Due day of month (1-28)" type="number" value={nuDueDay} onChange={e=>setNuDueDay(e.target.value)} />
            <div style={{ display:"flex", gap:10 }}>
              <Btn onClick={addUnit} disabled={saving} style={{ flex:1 }}>{saving?"Saving...":"Add Unit"}</Btn>
              <Btn onClick={()=>setShowAddUnit(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
            </div>
          </div>
        )}

        {propUnits.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:30 }}>No units yet — add your first one above</div>}
        {propUnits.map(u => (
          <div key={u.id} onClick={()=>openUnit(u)} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10, cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div>
              <div style={{ fontWeight:700, color:T.text }}>{u.unit_label}</div>
              <div style={{ fontSize:12, color:T.textMuted }}>Ksh {u.rent_amount}/mo</div>
            </div>
            <Pill color={u.status==="occupied"?T.success:T.textMuted} bg={u.status==="occupied"?T.successSoft:T.surface}>{u.status}</Pill>
          </div>
        ))}
      </div>
    );
  }

  // ── INBOX ──
  if (view === "inbox") {
    const sortedInbox = [...pendingInbox].sort((a,b)=>(b.flagged?1:0)-(a.flagged?1:0));
    const flaggedCount = pendingInbox.filter(e=>e.flagged).length;
    return (
      <div style={{ padding:"0 16px 30px" }}>
        <div onClick={()=>setView("dashboard")} style={{ color:T.primary, fontWeight:700, fontSize:13, marginBottom:14, cursor:"pointer" }}>← Dashboard</div>
        <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:4 }}>Payment Inbox</div>
        {flaggedCount > 0 && <div style={{ fontSize:12, color:T.coral, fontWeight:700, marginBottom:16 }}>⚠️ {flaggedCount} need{flaggedCount===1?"s":""} review</div>}
        {flaggedCount === 0 && <div style={{ marginBottom:16 }} />}
        {sortedInbox.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:30 }}>No payments awaiting confirmation</div>}
        {sortedInbox.map(entry => (
          <div key={entry.id} style={{ background:T.card, border:`1px solid ${entry.flagged?T.coral:T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
            {entry.flagged && <div style={{ background:T.coralSoft, color:T.coral, fontSize:11, fontWeight:800, borderRadius:8, padding:"4px 8px", marginBottom:8, display:"inline-block" }}>⚠️ {entry.flag_reason || "Needs review"}</div>}
            <div style={{ fontWeight:700, color:T.text }}>Ksh {entry.amount} <span style={{ fontWeight:500, fontSize:11, color:T.textMuted }}>· {rtEntryLabel(entry)}</span></div>
            <div style={{ fontSize:12, color:T.textMuted, marginTop:2 }}>From {entry.tenant_phone} · {rtEntryDetail(entry)}</div>
            <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>{entry.payment_date ? `Paid ${entry.payment_date} · ` : ""}Submitted {new Date(entry.submitted_at).toLocaleString()}</div>
            {entry.screenshot_url && <RentShot url={entry.screenshot_url} style={{ width:"100%", maxWidth:200, borderRadius:8, marginTop:8 }} />}
            <div style={{ display:"flex", gap:8, marginTop:10 }}>
              <button onClick={()=>respondToPayment(entry,"confirm")} style={{ flex:1, padding:"8px 0", background:T.success, color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:800, cursor:"pointer" }}>✓ Confirm</button>
              <button onClick={()=>respondToPayment(entry,"dispute")} style={{ flex:1, padding:"8px 0", background:T.coral, color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:800, cursor:"pointer" }}>✕ Dispute</button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ── MAINTENANCE ──
  if (view === "maintenance") {
    return (
      <div style={{ padding:"0 16px 30px" }}>
        <div onClick={()=>setView("dashboard")} style={{ color:T.primary, fontWeight:700, fontSize:13, marginBottom:14, cursor:"pointer" }}>← Dashboard</div>
        <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:16 }}>Maintenance Requests</div>
        {maintenance.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:30 }}>No open maintenance requests</div>}
        {maintenance.map(req => (
          <div key={req.id} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
            <div style={{ display:"flex", justifyContent:"space-between" }}>
              <div style={{ fontWeight:700, color:T.text, textTransform:"capitalize" }}>{req.category}</div>
              <Pill color={T.accentDark} bg={T.accentSoft}>{req.status.replace("_"," ")}</Pill>
            </div>
            <div style={{ fontSize:13, color:T.textMid, marginTop:6 }}>{req.description}</div>
            {req.photo_url && <img src={req.photo_url} style={{ width:"100%", maxWidth:200, borderRadius:8, marginTop:8 }} />}
            <div style={{ fontSize:11, color:T.textMuted, marginTop:6 }}>From {req.tenant_phone} · {new Date(req.created_at).toLocaleDateString()}</div>
            <div style={{ display:"flex", gap:8, marginTop:10, flexWrap:"wrap" }}>
              {req.status==="reported" && <button onClick={()=>respondMaintenance(req,"in_progress")} style={{ padding:"7px 12px", background:T.primary, color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:700, cursor:"pointer" }}>Mark In Progress</button>}
              {req.status==="in_progress" && <button onClick={()=>respondMaintenance(req,"completed")} style={{ padding:"7px 12px", background:T.success, color:"#fff", border:"none", borderRadius:8, fontSize:12, fontWeight:700, cursor:"pointer" }}>Mark Completed</button>}
              {req.status==="completed" && <button onClick={()=>respondMaintenance(req,"closed")} style={{ padding:"7px 12px", background:T.border, color:T.text, border:"none", borderRadius:8, fontSize:12, fontWeight:700, cursor:"pointer" }}>Close Ticket</button>}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (view === "team") {
    return (
      <div style={{ padding:"0 16px 30px" }}>
        <div onClick={()=>setView("dashboard")} style={{ color:T.primary, fontWeight:700, fontSize:13, marginBottom:14, cursor:"pointer" }}>← Dashboard</div>
        <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:4 }}>Team</div>
        <div style={{ fontSize:12, color:T.textMuted, marginBottom:16 }}>Give trusted people access to help manage your properties.</div>
        <Btn onClick={()=>setShowInviteTeam(true)} style={{ marginBottom:16 }}>+ Add Team Member</Btn>
        {showInviteTeam && (
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
            <input style={S} placeholder="Their name" value={tmName} onChange={e=>setTmName(e.target.value)} />
            <input style={S} placeholder="Their phone (07XXXXXXXX)" value={tmPhone} onChange={e=>setTmPhone(e.target.value)} />
            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>Role</div>
            {["property_manager","caretaker","accountant"].map(r=>(
              <div key={r} onClick={()=>setTmRole(r)} style={{ background:tmRole===r?T.primarySoft||T.accentSoft:T.surface, border:`1.5px solid ${tmRole===r?T.primary:T.border}`, borderRadius:12, padding:12, marginBottom:8, cursor:"pointer" }}>
                <div style={{ fontWeight:700, fontSize:13, color:T.text }}>{ROLE_LABELS[r]}</div>
                <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>{ROLE_DESCRIPTIONS[r]}</div>
              </div>
            ))}
            <div style={{ display:"flex", gap:10, marginTop:8 }}>
              <Btn onClick={inviteTeamMember} disabled={tmSaving} style={{ flex:1 }}>{tmSaving?"Adding...":"Add to Team"}</Btn>
              <Btn onClick={()=>setShowInviteTeam(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
            </div>
          </div>
        )}
        {teamMembers.length === 0 && !showInviteTeam && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:30 }}>No team members yet — add one above.</div>}
        {teamMembers.map(tm => (
          <div key={tm.id} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div>
                <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{tm.member_name}</div>
                <div style={{ fontSize:11, color:T.textMuted }}>{tm.member_phone}</div>
              </div>
              <Pill color={T.primary} bg={T.accentSoft}>{ROLE_LABELS[tm.role]}</Pill>
            </div>
            <div style={{ display:"flex", gap:14, marginTop:10 }}>
              <select value={tm.role} onChange={e=>changeTeamMemberRole(tm,e.target.value)} style={{ fontSize:12, padding:"5px 8px", borderRadius:8, border:`1px solid ${T.border}`, color:T.text, background:T.surface }}>
                <option value="property_manager">Property Manager</option>
                <option value="caretaker">Caretaker</option>
                <option value="accountant">Accountant</option>
              </select>
              <div onClick={()=>removeTeamMember(tm)} style={{ color:T.coral, fontSize:12, fontWeight:700, cursor:"pointer" }}>Remove</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ── DASHBOARD ──
  const occupied = Object.values(units).flat().filter(u=>u.status==="occupied").length;
  const vacant = totalUnits - occupied;

  const reducesTypes = ["payment_submission","landlord_payment","credit","discount"];
  const expectedThisMonth = activeTenanciesForHealth.reduce((s,t)=>s+Number(t.rent_amount||0),0);
  const collectedThisMonth = monthLedger.filter(l=>reducesTypes.includes(l.entry_type)).reduce((s,l)=>s+Number(l.amount||0),0);
  const collectionRate = expectedThisMonth > 0 ? Math.round((collectedThisMonth/expectedThisMonth)*100) : 0;
  const occupancyRate = totalUnits > 0 ? Math.round((occupied/totalUnits)*100) : 0;

  const tenancyById = {}; activeTenanciesForHealth.forEach(t=>{ tenancyById[t.id]=t; });
  const delayedPayments = monthLedger.filter(l=>reducesTypes.includes(l.entry_type) && tenancyById[l.tenancy_id]);
  const avgDelay = delayedPayments.length > 0
    ? Math.round(delayedPayments.reduce((s,l)=>{
        const t = tenancyById[l.tenancy_id];
        const day = new Date(l.payment_date || l.submitted_at).getDate();
        return s + Math.max(0, day - t.due_day);
      }, 0) / delayedPayments.length)
    : 0;

  const unitById = {}; Object.values(units).flat().forEach(u=>{ unitById[u.id]=u; });
  const collectedByTenancy = {};
  monthLedger.filter(l=>reducesTypes.includes(l.entry_type)).forEach(l=>{
    collectedByTenancy[l.tenancy_id] = (collectedByTenancy[l.tenancy_id]||0) + Number(l.amount||0);
  });
  const todayDate = new Date().getDate();
  const overdueTenants = activeTenanciesForHealth
    .filter(t => (collectedByTenancy[t.id]||0) < Number(t.rent_amount||0) && todayDate > t.due_day)
    .map(t => ({ ...t, owed: Number(t.rent_amount||0) - (collectedByTenancy[t.id]||0), daysOverdue: todayDate - t.due_day, unit: unitById[t.unit_id] }));

  function openBulkReminder() {
    const sel = {}; overdueTenants.forEach(t => sel[t.id] = true);
    setBulkSelected(sel);
    setShowBulkReminder(true);
  }

  async function sendBulkReminders() {
    const targets = overdueTenants.filter(t => bulkSelected[t.id]);
    if (targets.length === 0) { showToast("Select at least one tenant", "error"); return; }
    setBulkSending(true);
    for (const t of targets) {
      const body = `Hi ${t.tenant_name}, this is a reminder that Ksh ${t.owed} rent is overdue (${t.daysOverdue} day${t.daysOverdue===1?"":"s"} past due day ${t.due_day}). Please make payment as soon as possible.`;
      await sb.from("notifications").insert({
        recipient_phone: t.tenant_phone, icon: "⏰", read: false,
        title: "Rent Reminder", body,
      });
      await sb.from("rt_communications").insert({
        tenancy_id: t.id, unit_id: t.unit_id, landlord_phone: landlordPhone,
        comm_type: "notice", note: `Bulk reminder sent: ${body}`, logged_by_phone: phone, logged_by_name: userName,
      });
    }
    setBulkSending(false);
    setShowBulkReminder(false);
    showToast(`Reminder sent to ${targets.length} tenant${targets.length===1?"":"s"}`);
  }

  return (
    <div style={{ padding:"0 16px 30px" }}>
      <div style={{ display:"flex", justifyContent:"flex-end", gap:16, marginBottom:10 }}>
        {can.payments && overdueTenants.length > 0 && <div onClick={openBulkReminder} style={{ fontSize:12, color:T.coral, fontWeight:700, cursor:"pointer" }}>⏰ Remind Overdue ({overdueTenants.length})</div>}
        {can.team && <div onClick={()=>setView("team")} style={{ fontSize:12, color:T.textMuted, fontWeight:700, cursor:"pointer" }}>👥 Team</div>}
        {can.settings && <div onClick={loadAuditLog} style={{ fontSize:12, color:T.textMuted, fontWeight:700, cursor:"pointer" }}>📋 Audit Log</div>}
        {can.settings && <div onClick={loadSettings} style={{ fontSize:12, color:T.textMuted, fontWeight:700, cursor:"pointer" }}>⚙️ Settings</div>}
      </div>
      {showBulkReminder && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.5)", zIndex:100, display:"flex", alignItems:"flex-end" }} onClick={()=>setShowBulkReminder(false)}>
          <div style={{ background:"#fff", borderRadius:"18px 18px 0 0", padding:20, width:"100%", maxHeight:"80vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, fontSize:16, color:T.text, marginBottom:4 }}>⏰ Remind Overdue Tenants</div>
            <div style={{ fontSize:12, color:T.textMuted, marginBottom:14 }}>Sends an in-app reminder (bell notification) and logs it to each tenant's Communication Timeline.</div>
            {overdueTenants.map(t => (
              <label key={t.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:`1px solid ${T.border}`, cursor:"pointer" }}>
                <input type="checkbox" checked={!!bulkSelected[t.id]} onChange={e=>setBulkSelected(prev=>({ ...prev, [t.id]:e.target.checked }))} />
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:13, fontWeight:700, color:T.text }}>{t.tenant_name} — {t.unit?.unit_label || ""}</div>
                  <div style={{ fontSize:11, color:T.coral }}>Ksh {t.owed} owed · {t.daysOverdue} day{t.daysOverdue===1?"":"s"} overdue</div>
                </div>
              </label>
            ))}
            <div style={{ display:"flex", gap:10, marginTop:16 }}>
              <Btn onClick={sendBulkReminders} disabled={bulkSending} style={{ flex:1 }}>{bulkSending ? "Sending..." : "Send Reminders"}</Btn>
              <Btn onClick={()=>setShowBulkReminder(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
            </div>
          </div>
        </div>
      )}
      {!isOwner && (
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:"8px 12px", marginBottom:12, fontSize:11, color:T.textMuted, fontWeight:700 }}>
          👥 You're managing this as {ROLE_LABELS[teamRole]}
        </div>
      )}
      {isOwner && !isPro && (
        <div onClick={()=>setShowUpgrade(true)} style={{ background:T.accentSoft, border:`1px solid ${T.accent}`, borderRadius:14, padding:14, marginBottom:16, cursor:"pointer", display:"flex", alignItems:"center", gap:10 }}>
          <span style={{ fontSize:22,color:T.accentDark }}><Icon n="zap" s={22} /></span>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:700, color:T.accentDark, fontSize:13 }}>Upgrade to Rent Tracker Pro</div>
            <div style={{ fontSize:11, color:T.textMuted }}>{totalUnits}/5 free units used · Unlimited units, reports & more</div>
          </div>
        </div>
      )}
      {isPro && (
        <div style={{ background:T.successSoft, border:`1px solid ${T.success}`, borderRadius:14, padding:12, marginBottom:16, textAlign:"center", fontSize:12, fontWeight:700, color:T.success }}>
          <Icon n="check" s={13} /> Rent Tracker Pro active until {new Date(rentProUntil).toLocaleDateString()}
        </div>
      )}

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:16 }}>
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14 }}>
          <div style={{ fontSize:11, color:T.textMuted, marginBottom:4 }}>Collection Rate</div>
          <div style={{ fontWeight:800, fontSize:22, color:collectionRate>=90?T.success:collectionRate>=60?T.accentDark:T.coral }}>{collectionRate}%</div>
          <div style={{ fontSize:10, color:T.textMuted, marginTop:2 }}>This month</div>
        </div>
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14 }}>
          <div style={{ fontSize:11, color:T.textMuted, marginBottom:4 }}>Occupancy Rate</div>
          <div style={{ fontWeight:800, fontSize:22, color:occupancyRate>=80?T.success:occupancyRate>=50?T.accentDark:T.coral }}>{occupancyRate}%</div>
          <div style={{ fontSize:10, color:T.textMuted, marginTop:2 }}>{occupied}/{totalUnits} units</div>
        </div>
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14 }}>
          <div style={{ fontSize:11, color:T.textMuted, marginBottom:4 }}>Avg. Payment Delay</div>
          <div style={{ fontWeight:800, fontSize:22, color:avgDelay===0?T.success:avgDelay<=3?T.accentDark:T.coral }}>{avgDelay}d</div>
          <div style={{ fontSize:10, color:T.textMuted, marginTop:2 }}>Days past due day</div>
        </div>
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14 }}>
          <div style={{ fontSize:11, color:T.textMuted, marginBottom:4 }}>Pending Confirmations</div>
          <div style={{ fontWeight:800, fontSize:22, color:pendingInbox.length===0?T.success:T.coral }}>{pendingInbox.length}</div>
          <div style={{ fontSize:10, color:T.textMuted, marginTop:2 }}>Awaiting review</div>
        </div>
      </div>

      <div style={{ display:"flex", gap:10, marginBottom:16 }}>
        <div style={{ flex:1, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:12, textAlign:"center" }}>
          <div style={{ fontWeight:800, fontSize:20, color:T.text }}>{totalUnits}</div>
          <div style={{ fontSize:11, color:T.textMuted }}>Total Units</div>
        </div>
        <div style={{ flex:1, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:12, textAlign:"center" }}>
          <div style={{ fontWeight:800, fontSize:20, color:T.success }}>{occupied}</div>
          <div style={{ fontSize:11, color:T.textMuted }}>Occupied</div>
        </div>
        <div style={{ flex:1, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:12, textAlign:"center" }}>
          <div style={{ fontWeight:800, fontSize:20, color:T.accentDark }}>{vacant}</div>
          <div style={{ fontSize:11, color:T.textMuted }}>Vacant</div>
        </div>
      </div>

      <div style={{ display:"flex", gap:10, marginBottom:16 }}>
        {can.payments && (
          <div onClick={()=>setView("inbox")} style={{ flex:1, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, cursor:"pointer", position:"relative" }}>
            <div style={{ fontSize:20 }}>📥</div>
            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginTop:4 }}>Payment Inbox</div>
            {pendingInbox.length > 0 && <div style={{ position:"absolute", top:10, right:10, background:T.coral, color:"#fff", borderRadius:10, fontSize:10, fontWeight:800, padding:"2px 6px" }}>{pendingInbox.length}</div>}
          </div>
        )}
        {can.maintenance && (
          <div onClick={()=>setView("maintenance")} style={{ flex:1, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, cursor:"pointer", position:"relative" }}>
            <div style={{ fontSize:20 }}>🔧</div>
            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginTop:4 }}>Maintenance</div>
            {maintenance.length > 0 && <div style={{ position:"absolute", top:10, right:10, background:T.accentDark, color:"#fff", borderRadius:10, fontSize:10, fontWeight:800, padding:"2px 6px" }}>{maintenance.length}</div>}
          </div>
        )}
      </div>

      {can.payments && (
        <div onClick={openReceivedOutside} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:16, cursor:"pointer", display:"flex", alignItems:"center", gap:10 }}>
          <div style={{ fontSize:20 }}>💵</div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:12, fontWeight:700, color:T.text }}>Received Outside KaziApa</div>
            <div style={{ fontSize:11, color:T.textMuted }}>Record a payment you got via M-Pesa, bank, or cash directly</div>
          </div>
          <span style={{ color:T.textMuted }}>›</span>
        </div>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
        <div style={{ fontWeight:800, color:T.text, fontSize:14 }}>Properties</div>
        <div style={{ display:"flex", gap:14 }}>
          {can.properties && <div onClick={()=>{ setShowImport(true); setImportRows([]); setImportDone(false); }} style={{ color:T.textMid, fontWeight:700, fontSize:13, cursor:"pointer" }}>📥 Import</div>}
          {can.properties && <div onClick={()=>setShowAddProperty(true)} style={{ color:T.primary, fontWeight:700, fontSize:13, cursor:"pointer" }}>+ Add</div>}
        </div>
      </div>

      {can.properties && showImport && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.5)", zIndex:100, display:"flex", alignItems:"flex-end" }} onClick={()=>{ if(!importRunning) setShowImport(false); }}>
          <div style={{ background:"#fff", borderRadius:"18px 18px 0 0", padding:20, width:"100%", maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, fontSize:16, color:T.text, marginBottom:4 }}>📥 Import from Excel</div>
            <div style={{ fontSize:12, color:T.textMuted, marginBottom:14 }}>
              Upload a .xlsx or .csv with columns: <b>Property</b>, <b>Unit</b>, <b>Rent</b>, Due Day, Tenant Name, Tenant Phone, Deposit. Only Property, Unit and Rent are required — leave tenant columns blank for vacant units.
            </div>
            {importRows.length === 0 && (
              <label style={{ display:"block", textAlign:"center", padding:"16px 0", background:T.surface, border:`1px dashed ${T.border}`, borderRadius:12, fontSize:13, fontWeight:700, color:T.primary, cursor:"pointer" }}>
                {importParsing ? "Reading file..." : "Choose File"}
                <input type="file" accept=".xlsx,.xls,.csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e=>{ const f=e.target.files && e.target.files[0]; if(f) parseImportFile(f); e.target.value=""; }} style={{ display:"none" }} />
              </label>
            )}
            {importRows.length > 0 && (
              <>
                <div style={{ fontSize:12, color:T.textMuted, marginBottom:10 }}>
                  {importRows.length} row{importRows.length===1?"":"s"} found
                  {importDone && <> — {importRows.filter(r=>r.status==="success").length} imported, {importRows.filter(r=>r.status==="error").length} failed</>}
                </div>
                {importRows.map((r,i) => (
                  <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"7px 0", borderBottom:`1px solid ${T.border}` }}>
                    <div style={{ fontSize:12, color:T.text }}>
                      {r.property || "—"} · {r.unit || "—"} · Ksh {r.rent || "—"}{r.tenantName ? ` · ${r.tenantName}` : ""}
                    </div>
                    <div style={{ fontSize:11, fontWeight:700, color: r.status==="success"?T.success : r.status==="error"?T.coral : T.textMuted }}>
                      {r.status==="success" ? "✓ Done" : r.status==="error" ? r.error : "Pending"}
                    </div>
                  </div>
                ))}
                <div style={{ display:"flex", gap:10, marginTop:16 }}>
                  {!importDone && (
                    <Btn onClick={runImport} disabled={importRunning || importRows.every(r=>r.status==="error")} style={{ flex:1 }}>
                      {importRunning ? "Importing..." : `Import ${importRows.filter(r=>r.status!=="error").length} Row${importRows.filter(r=>r.status!=="error").length===1?"":"s"}`}
                    </Btn>
                  )}
                  <Btn onClick={()=>{ setShowImport(false); setImportRows([]); }} color={T.border} text={T.text} style={{ flex:1 }}>{importDone ? "Close" : "Cancel"}</Btn>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {can.properties && showAddProperty && (
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
          <input style={S} placeholder="Property name (e.g. Green View Apartments)" value={npName} onChange={e=>setNpName(e.target.value)} />
          <input style={S} placeholder="Town" value={npTown} onChange={e=>setNpTown(e.target.value)} />
          <input style={S} placeholder="Area / Estate (optional)" value={npArea} onChange={e=>setNpArea(e.target.value)} />
          <div style={{ display:"flex", gap:10 }}>
            <Btn onClick={addProperty} disabled={saving} style={{ flex:1 }}>{saving?"Saving...":"Add Property"}</Btn>
            <Btn onClick={()=>setShowAddProperty(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
          </div>
        </div>
      )}

      {properties.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:30 }}>No properties yet — add your first one above</div>}
      {properties.map(p => (
        <div key={p.id} onClick={()=>setActiveProperty(p)} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10, cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div>
            <div style={{ fontWeight:700, color:T.text }}>{p.name}</div>
            <div style={{ fontSize:12, color:T.textMuted }}>{p.town}{p.area?`, ${p.area}`:""} · {(units[p.id]||[]).length} units</div>
          </div>
          <span style={{ color:T.textMuted }}>›</span>
        </div>
      ))}

      {showUpgrade && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>!upgrading && setShowUpgrade(false)}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430 }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:6 }}><Icon n="zap" s={17} /> Rent Tracker Pro</div>
            <div style={{ fontSize:13, color:T.textMuted, marginBottom:18 }}>Unlimited units, advanced reports, multiple caretakers, and priority reminders.</div>
            <div onClick={()=>!upgrading && startUpgrade("monthly")} style={{ background:T.primarySoft, borderRadius:14, padding:16, marginBottom:10, cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <div><div style={{ fontWeight:700, color:T.text }}>Monthly</div><div style={{ fontSize:12, color:T.textMuted }}>Billed every 30 days</div></div>
              <div style={{ fontWeight:800, color:T.primary, fontSize:16 }}>Ksh 350</div>
            </div>
            <div onClick={()=>!upgrading && startUpgrade("yearly")} style={{ background:T.accentSoft, borderRadius:14, padding:16, marginBottom:16, cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center", border:`1px solid ${T.accent}` }}>
              <div><div style={{ fontWeight:700, color:T.text }}>Yearly — Best Value</div><div style={{ fontSize:12, color:T.textMuted }}>Save vs monthly</div></div>
              <div style={{ fontWeight:800, color:T.accentDark, fontSize:16 }}>Ksh 3,500</div>
            </div>
            {upgrading && <div style={{ textAlign:"center", color:T.textMuted, fontSize:13 }}>Waiting for M-Pesa confirmation... check your phone</div>}
          </div>
        </div>
      )}

      {updateAccountModal}

      {showSettings && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>!settingsSaving && setShowSettings(false)}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:16 }}>⚙️ Rent Tracker Settings</div>

            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>Currency</div>
            <input style={S} value={stCurrency} onChange={e=>setStCurrency(e.target.value)} placeholder="KES" />

            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>Grace period after due date (days)</div>
            <input style={S} type="number" value={stGraceDays} onChange={e=>setStGraceDays(e.target.value)} />

            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>Send reminders (days before due date)</div>
            <input style={S} type="number" value={stReminderDays} onChange={e=>setStReminderDays(e.target.value)} />

            <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:6 }}>Receipt branding (shown on receipts)</div>
            <input style={S} value={stBranding} onChange={e=>setStBranding(e.target.value)} placeholder="e.g. Green View Apartments" />

            <label style={{ display:"flex", alignItems:"center", gap:8, marginBottom:16, fontSize:13, color:T.text, cursor:"pointer" }}>
              <input type="checkbox" checked={stSmsEnabled} onChange={e=>setStSmsEnabled(e.target.checked)} />
              SMS reminders enabled
            </label>

            <Btn onClick={saveSettings} disabled={settingsSaving}>{settingsSaving?"Saving...":"Save Settings"}</Btn>
          </div>
        </div>
      )}

      {showAuditLog && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>setShowAuditLog(false)}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 36px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:16 }}>📋 Audit Log</div>
            {auditEntries.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:20 }}>No activity recorded yet</div>}
            {auditEntries.map(e => (
              <div key={e.id} style={{ borderBottom:`1px solid ${T.border}`, padding:"10px 0" }}>
                <div style={{ fontSize:13, color:T.text }}>{e.description}</div>
                <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>{new Date(e.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TENANT VIEW ─────────────────────────────────────────────────────────────
function TenantRentView({ phone, userName, showToast }) {
  const [tenancies, setTenancies] = useState([]);
  const [active, setActive]       = useState(null);
  const [ledger, setLedger]       = useState([]);
  const [tab, setTab]             = useState("balance"); // balance | pay | maintenance
  const [amount, setAmount]       = useState("");
  const [payMethod, setPayMethod] = useState("mpesa"); // mpesa | bank | cash | other
  const [mpesaCode, setMpesaCode] = useState("");
  const [bankName, setBankName]   = useState("");
  const [reference, setReference] = useState("");
  const [payDate, setPayDate]     = useState(() => new Date().toISOString().slice(0,10));
  const [note, setNote]           = useState("");
  const [screenshot, setScreenshot] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mCategory, setMCategory] = useState("plumbing");
  const [mDesc, setMDesc]         = useState("");
  const [mPhoto, setMPhoto]       = useState("");
  const [myMaintenance, setMyMaintenance] = useState([]);
  const [showEditMyEmergency, setShowEditMyEmergency] = useState(false);
  const [teName, setTeName] = useState(""); const [tePhone, setTePhone] = useState(""); const [teKin, setTeKin] = useState("");
  const [savingEmergency, setSavingEmergency] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const MAINT_CATEGORIES = ["plumbing","electrical","painting","cleaning","roofing","locksmith","internet","other"];

  useEffect(() => { loadTenancies(); }, []);
  useEffect(() => { if (active) { loadLedger(); loadMaintenance(); } }, [active]);

  async function loadTenancies() {
    const { data } = await sb.from("rt_tenancies").select("*, rt_units(unit_label, rt_properties(name))").eq("tenant_phone", phone).eq("status", "active");
    setTenancies(data || []);
    if (data?.length) setActive(data[0]);
  }

  async function loadLedger() {
    const { data } = await sb.from("rt_ledger").select("*").eq("tenancy_id", active.id).order("submitted_at", { ascending:false });
    setLedger(data || []);
  }

  async function loadMaintenance() {
    const { data } = await sb.from("rt_maintenance_requests").select("*").eq("tenancy_id", active.id).order("created_at", { ascending:false });
    setMyMaintenance(data || []);
  }

  function ensureJsPDF() {
    return new Promise((resolve, reject) => {
      if (window.jspdf && window.jspdf.jsPDF) { resolve(); return; }
      const existing = document.getElementById("jspdf-cdn");
      if (existing) { existing.addEventListener("load", ()=>resolve()); existing.addEventListener("error", reject); return; }
      const s = document.createElement("script");
      s.id = "jspdf-cdn";
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
      s.onload = () => resolve();
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function shareMyStatementPDF() {
    if (!active) return;
    setPdfGenerating(true);
    try {
      await ensureJsPDF();
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();
      let y = 20;
      doc.setFontSize(16); doc.setFont(undefined,"bold");
      doc.text("Rent Statement", 14, y); y += 8;
      doc.setFontSize(10); doc.setFont(undefined,"normal");
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, y); y += 10;

      doc.setFontSize(11); doc.setFont(undefined,"bold");
      doc.text(`Tenant: ${active.tenant_name}`, 14, y); y += 6;
      doc.setFont(undefined,"normal");
      doc.text(`Phone: ${active.tenant_phone}`, 14, y); y += 6;
      doc.text(`Unit: ${active.rt_units?.unit_label || ""}${active.rt_units?.rt_properties?.name ? " — " + active.rt_units.rt_properties.name : ""}`, 14, y); y += 6;
      doc.text(`Rent: Ksh ${active.rent_amount} · Due day ${active.due_day}`, 14, y); y += 10;

      doc.setFont(undefined,"bold");
      doc.text("Date", 14, y); doc.text("Type", 55, y); doc.text("Amount", 110, y); doc.text("Status", 150, y);
      y += 5; doc.line(14, y, 196, y); y += 6;
      doc.setFont(undefined,"normal"); doc.setFontSize(9);

      const sorted = [...ledger].sort((a,b)=>new Date(a.submitted_at)-new Date(b.submitted_at));
      let totalPaid = 0;
      for (const e of sorted) {
        if (y > 275) { doc.addPage(); y = 20; }
        const d = new Date(e.payment_date || e.submitted_at).toLocaleDateString();
        doc.text(d, 14, y);
        doc.text(String(e.entry_type||"").replace(/_/g," "), 55, y);
        doc.text(`Ksh ${e.amount}`, 110, y);
        doc.text(e.status||"", 150, y);
        if (e.status === "confirmed" && ["payment_submission","landlord_payment","credit","discount"].includes(e.entry_type)) totalPaid += Number(e.amount||0);
        y += 6;
      }
      y += 4; doc.line(14, y, 196, y); y += 8;
      doc.setFont(undefined,"bold"); doc.setFontSize(11);
      doc.text(`Total Confirmed Paid: Ksh ${totalPaid}`, 14, y);

      const blob = doc.output("blob");
      const fileName = `Rent-Statement-${active.tenant_name.replace(/\s+/g,"-")}.pdf`;
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files:[file] })) {
        await navigator.share({ files:[file], title:"Rent Statement", text:"My rent statement" });
      } else {
        doc.save(fileName);
        showToast("PDF downloaded — share it via WhatsApp from your Downloads.");
      }
    } catch(err) {
      showToast("Couldn't generate PDF. Try again.", "error");
    }
    setPdfGenerating(false);
  }

  async function compressImage(file) {
    return new Promise((resolve)=>{
      const reader = new FileReader();
      reader.onload = (e)=>{
        const img = new Image();
        img.onload = ()=>{
          const canvas = document.createElement("canvas");
          const MAX = 900;
          let w = img.width, h = img.height;
          if(w > MAX) { h = Math.round(h * MAX / w); w = MAX; }
          if(h > MAX) { w = Math.round(w * MAX / h); h = MAX; }
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img,0,0,w,h);
          canvas.toBlob((blob)=>resolve(blob),"image/jpeg",0.75);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadShot(file, setter) {
    setUploading(true);
    try {
      const compressed = await compressImage(file);
      const name = `rent-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
      const { error } = await sb.storage.from("kaziapa-photos").upload(name, compressed, { contentType:"image/jpeg" });
      if (!error) {
        const { data:pub } = sb.storage.from("kaziapa-photos").getPublicUrl(name);
        setter(pub.publicUrl);
      } else {
        showToast("Upload failed. Try again.", "error");
      }
    } catch(err) {
      showToast("Upload failed. Try again.", "error");
    }
    setUploading(false);
  }

  async function uploadPaymentShot(file) {
    setUploading(true);
    try {
      const compressed = await compressImage(file);
      // Private folder: <landlord digits>/payments/<tenancy id>/
      const name = `${String(active.landlord_phone||"").replace(/\D/g,"")}/payments/${active.id}/shot-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
      const { error } = await sb.storage.from("rent-docs").upload(name, compressed, { contentType:"image/jpeg" });
      if (error) showToast("Upload failed. Try again.", "error");
      else setScreenshot("private:" + name);
    } catch(err) {
      showToast("Upload failed. Try again.", "error");
    }
    setUploading(false);
  }

  async function submitPayment() {
    if (!amount) { showToast("Enter the amount you paid", "error"); return; }
    if (payMethod === "mpesa" && !mpesaCode.trim()) { showToast("M-Pesa transaction code is required", "error"); return; }
    if (payMethod === "bank" && (!bankName.trim() || !reference.trim())) { showToast("Bank name and reference are required", "error"); return; }
    const tok = getLoginToken();
    if (!tok) { askNotice("Please log out, log in again with your SMS code, then try again."); return; }
    setSubmitting(true);
    try {
      const res = await fetch("/api/rent-submit-payment", {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({
          token: tok, tenancyId: active.id,
          amount: parseFloat(amount), paymentMethod: payMethod,
          mpesaCode: payMethod === "mpesa" ? mpesaCode : undefined,
          bankName: payMethod === "bank" ? bankName : undefined,
          reference: payMethod !== "mpesa" ? reference : undefined,
          paymentDate: payDate, screenshotUrl: screenshot, note,
        }),
      });
      const data = await res.json();
      if (!data.success) { showToast(data.error || "Something went wrong", "error"); setSubmitting(false); return; }
      showToast("Payment submitted — waiting for landlord to confirm");
      setAmount(""); setMpesaCode(""); setBankName(""); setReference(""); setNote(""); setScreenshot("");
      setTab("balance");
      loadLedger();
    } catch(err) {
      showToast("Couldn't reach the server. Try again.", "error");
    }
    setSubmitting(false);
  }

  async function saveMyEmergencyContact() {
    setSavingEmergency(true);
    await sb.from("rt_tenancies").update({
      emergency_contact_name: teName || null,
      emergency_contact_phone: tePhone || null,
      next_of_kin: teKin || null,
    }).eq("id", active.id);
    setSavingEmergency(false);
    setShowEditMyEmergency(false);
    showToast("Emergency contact saved");
    setActive({ ...active, emergency_contact_name: teName, emergency_contact_phone: tePhone, next_of_kin: teKin });
    setTenancies(tenancies.map(t => t.id === active.id ? { ...t, emergency_contact_name: teName, emergency_contact_phone: tePhone, next_of_kin: teKin } : t));
  }

  async function reportMaintenance() {
    if (!mDesc.trim()) { showToast("Describe the issue", "error"); return; }
    setSubmitting(true);
    await sb.from("rt_maintenance_requests").insert({
      tenancy_id: active.id, landlord_phone: active.landlord_phone, tenant_phone: phone,
      category: mCategory, description: mDesc, photo_url: mPhoto || null,
    });
    showToast("Issue reported — your landlord has been notified");
    try {
      await fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ token:getLoginToken(), phone: active.landlord_phone, body: `New maintenance report (${mCategory}) — open KaziApa` }) });
    } catch(e) {}
    setMDesc(""); setMPhoto(""); setMCategory("plumbing");
    setSubmitting(false);
    loadMaintenance();
  }

  const S = { width:"100%", padding:"11px 13px", borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, color:T.text, boxSizing:"border-box", background:T.card, outline:"none", marginBottom:12 };

  if (tenancies.length === 0) {
    return (
      <div style={{ padding:"0 16px", textAlign:"center", paddingTop:40 }}>
        <div style={{ fontSize:36, marginBottom:10 }}>🔑</div>
        <div style={{ fontWeight:700, color:T.text, marginBottom:6 }}>No active rental found</div>
        <div style={{ fontSize:13, color:T.textMuted }}>Ask your landlord to add you as a tenant on KaziApa Rent Tracker — once they do, it'll show up here automatically.</div>
      </div>
    );
  }

  const confirmedEntries = ledger.filter(l=>l.status==="confirmed");
  const totalReduces = confirmedEntries.filter(l=>["payment_submission","landlord_payment","credit","discount"].includes(l.entry_type)).reduce((s,l)=>s+Number(l.amount),0);
  const totalCharges = confirmedEntries.filter(l=>l.entry_type==="additional_charge").reduce((s,l)=>s+Number(l.amount),0);
  const totalCorrections = confirmedEntries.filter(l=>l.entry_type==="correction").reduce((s,l)=>s+Number(l.amount),0);
  const monthsSinceStart = active ? Math.max(1, Math.ceil((Date.now() - new Date(active.started_at).getTime()) / (30*24*60*60*1000))) : 1;
  const expectedSoFar = active ? active.rent_amount * monthsSinceStart : 0;
  const estBalance = Math.max(0, expectedSoFar + totalCharges + totalCorrections - totalReduces);

  return (
    <div style={{ padding:"0 16px 30px" }}>
      {tenancies.length > 1 && (
        <select value={active?.id} onChange={e=>setActive(tenancies.find(t=>t.id===e.target.value))} style={{ ...S, marginBottom:16 }}>
          {tenancies.map(t=><option key={t.id} value={t.id}>{t.rt_units?.rt_properties?.name} — {t.rt_units?.unit_label}</option>)}
        </select>
      )}

      <div style={{ background:T.primary, borderRadius:16, padding:18, marginBottom:16, color:"#fff" }}>
        <div style={{ fontSize:12, opacity:0.85 }}>{active?.rt_units?.rt_properties?.name} — {active?.rt_units?.unit_label}</div>
        <div style={{ fontSize:28, fontWeight:800, marginTop:6 }}>Ksh {estBalance.toLocaleString()}</div>
        <div style={{ fontSize:12, opacity:0.85 }}>Estimated balance · Due day {active?.due_day} of each month</div>
      </div>

      {active?.payment_instructions && (
        <div style={{ background:T.accentSoft, border:`1px solid ${T.accent}`, borderRadius:12, padding:14, marginBottom:16 }}>
          <div style={{ fontWeight:700, color:T.accentDark, fontSize:12, marginBottom:4 }}>Payment Instructions</div>
          <div style={{ fontSize:13, color:T.text, whiteSpace:"pre-wrap" }}>{active.payment_instructions}</div>
        </div>
      )}

      {active?.deposit_amount > 0 && (() => {
        const depPaid = ledger.filter(e=>e.entry_type==="deposit_payment" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
        const depDeducted = ledger.filter(e=>e.entry_type==="deposit_deduction" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
        const depRefunded = ledger.filter(e=>e.entry_type==="deposit_refund" && e.status==="confirmed").reduce((s,e)=>s+Number(e.amount),0);
        const depOutstanding = Math.max(0, active.deposit_amount - depPaid);
        const depRefundable = Math.max(0, depPaid - depDeducted - depRefunded);
        return (
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:16 }}>
            <div style={{ fontWeight:700, color:T.text, fontSize:12, marginBottom:8 }}>💰 Deposit</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:6, fontSize:12 }}>
              <div><span style={{ color:T.textMuted }}>Required:</span> <span style={{ fontWeight:700 }}>Ksh {active.deposit_amount}</span></div>
              <div><span style={{ color:T.textMuted }}>Paid:</span> <span style={{ fontWeight:700, color:T.success }}>Ksh {depPaid}</span></div>
              <div><span style={{ color:T.textMuted }}>Outstanding:</span> <span style={{ fontWeight:700, color:depOutstanding>0?T.coral:T.success }}>Ksh {depOutstanding}</span></div>
              <div><span style={{ color:T.textMuted }}>Refundable:</span> <span style={{ fontWeight:700, color:T.accentDark }}>Ksh {depRefundable}</span></div>
              {depDeducted > 0 && <div><span style={{ color:T.textMuted }}>Deducted:</span> <span style={{ fontWeight:700, color:T.coral }}>Ksh {depDeducted}</span></div>}
              {depRefunded > 0 && <div><span style={{ color:T.textMuted }}>Refunded:</span> <span style={{ fontWeight:700 }}>Ksh {depRefunded}</span></div>}
            </div>
          </div>
        );
      })()}

      <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:16 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:showEditMyEmergency?10:0 }}>
          <div style={{ fontWeight:700, color:T.text, fontSize:12 }}>🆘 Emergency Contact</div>
          {!showEditMyEmergency && (
            <div onClick={()=>{ setTeName(active?.emergency_contact_name||""); setTePhone(active?.emergency_contact_phone||""); setTeKin(active?.next_of_kin||""); setShowEditMyEmergency(true); }} style={{ color:T.primary, fontSize:12, fontWeight:700, cursor:"pointer" }}>{active?.emergency_contact_name || active?.next_of_kin ? "Edit" : "Add"}</div>
          )}
        </div>
        {!showEditMyEmergency && (active?.emergency_contact_name || active?.next_of_kin) && (
          <div style={{ fontSize:12, color:T.textMid }}>
            {active.emergency_contact_name && <div>{active.emergency_contact_name}{active.emergency_contact_phone?` · ${active.emergency_contact_phone}`:""}</div>}
            {active.next_of_kin && <div style={{ marginTop:2 }}>Next of kin: {active.next_of_kin}</div>}
          </div>
        )}
        {!showEditMyEmergency && !active?.emergency_contact_name && !active?.next_of_kin && (
          <div style={{ fontSize:12, color:T.textMuted }}>Not set yet — tap Add to fill this in yourself.</div>
        )}
        {showEditMyEmergency && (
          <>
            <input style={S} placeholder="Emergency contact name" value={teName} onChange={e=>setTeName(e.target.value)} />
            <input style={S} placeholder="Emergency contact phone" value={tePhone} onChange={e=>setTePhone(e.target.value)} />
            <input style={S} placeholder="Next of kin" value={teKin} onChange={e=>setTeKin(e.target.value)} />
            <div style={{ display:"flex", gap:10 }}>
              <Btn onClick={saveMyEmergencyContact} disabled={savingEmergency} style={{ flex:1 }}>{savingEmergency?"Saving...":"Save"}</Btn>
              <Btn onClick={()=>setShowEditMyEmergency(false)} color={T.border} text={T.text} style={{ flex:1 }}>Cancel</Btn>
            </div>
          </>
        )}
      </div>

      <div style={{ display:"flex", gap:6, marginBottom:16 }}>
        {[["balance","History"],["pay","I Have Paid"],["maintenance","Maintenance"]].map(([t,l])=>(
          <div key={t} onClick={()=>setTab(t)} style={{ flex:1, textAlign:"center", background:tab===t?T.primary:T.card, color:tab===t?"#fff":T.text, border:`1px solid ${tab===t?T.primary:T.border}`, borderRadius:20, padding:"7px 0", fontSize:12, fontWeight:700, cursor:"pointer" }}>{l}</div>
        ))}
      </div>

      {tab === "balance" && (
        <>
          {ledger.length > 0 && (
            <div onClick={pdfGenerating ? undefined : shareMyStatementPDF} style={{ textAlign:"center", padding:"9px 0", marginBottom:12, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, fontSize:12, fontWeight:700, color:T.primary, cursor:pdfGenerating?"default":"pointer", opacity:pdfGenerating?0.6:1 }}>
              {pdfGenerating ? "Generating..." : "📄 Share My Statement (PDF)"}
            </div>
          )}
          {ledger.length === 0 && <div style={{ color:T.textMuted, fontSize:13, textAlign:"center", padding:30 }}>No payments submitted yet</div>}
          {ledger.map(entry => (
            <div key={entry.id} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
              <div style={{ display:"flex", justifyContent:"space-between" }}>
                <div style={{ fontWeight:700, color:T.text }}>Ksh {entry.amount} <span style={{ fontWeight:500, fontSize:11, color:T.textMuted }}>· {rtEntryLabel(entry)}</span></div>
                <Pill color={entry.status==="confirmed"?T.success:entry.status==="disputed"?T.coral:T.accentDark} bg={entry.status==="confirmed"?T.successSoft:entry.status==="disputed"?T.coralSoft:T.accentSoft}>{entry.status}</Pill>
              </div>
              <div style={{ fontSize:12, color:T.textMuted, marginTop:4 }}>{rtEntryDetail(entry)} · {new Date(entry.submitted_at).toLocaleDateString()}</div>
              {entry.status === "disputed" && entry.dispute_reason && <div style={{ fontSize:12, color:T.coral, marginTop:6 }}>Landlord's reason: {entry.dispute_reason}</div>}
            </div>
          ))}
        </>
      )}

      {tab === "pay" && (
        <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16 }}>
          <div style={{ fontSize:12, color:T.textMuted, marginBottom:14 }}>Pay your landlord directly first using the instructions above, then submit proof here.</div>

          <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:7 }}>How did you pay?</div>
          <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
            {[["mpesa","M-Pesa"],["bank","Bank Transfer"],["cash","Cash"],["other","Other"]].map(([k,l])=>(
              <div key={k} onClick={()=>setPayMethod(k)} style={{ background:payMethod===k?T.primary:T.surface, color:payMethod===k?"#fff":T.text, borderRadius:16, padding:"6px 14px", fontSize:12, fontWeight:700, cursor:"pointer" }}>{l}</div>
            ))}
          </div>

          <input style={S} placeholder="Amount paid (Ksh)" type="number" value={amount} onChange={e=>setAmount(e.target.value)} />
          <input style={S} type="date" value={payDate} onChange={e=>setPayDate(e.target.value)} />

          {payMethod === "mpesa" && (
            <input style={S} placeholder="M-Pesa transaction code" value={mpesaCode} onChange={e=>setMpesaCode(e.target.value.toUpperCase())} />
          )}
          {payMethod === "bank" && (
            <>
              <input style={S} placeholder="Bank name" value={bankName} onChange={e=>setBankName(e.target.value)} />
              <input style={S} placeholder="Transaction reference" value={reference} onChange={e=>setReference(e.target.value)} />
            </>
          )}
          {payMethod === "other" && (
            <input style={S} placeholder="Reference (optional)" value={reference} onChange={e=>setReference(e.target.value)} />
          )}

          <textarea style={{ ...S, resize:"none" }} rows={2} placeholder={payMethod==="cash" ? "Notes (e.g. who you paid, where)" : "Note (optional)"} value={note} onChange={e=>setNote(e.target.value)} />

          {payMethod !== "cash" && (
            <label style={{ display:"block", marginBottom:12 }}>
              <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:7 }}>{payMethod==="mpesa" ? "M-Pesa confirmation screenshot" : "Receipt (optional)"}</div>
              <div style={{ display:"flex", gap:8, marginBottom:6 }}>
                <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                  📸 Take Photo
                  <input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files[0] && uploadPaymentShot(e.target.files[0])} style={{ display:"none" }} />
                </label>
                <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                  🖼️ Gallery
                  <input type="file" accept="image/*" onChange={e=>e.target.files[0] && uploadPaymentShot(e.target.files[0])} style={{ display:"none" }} />
                </label>
              </div>
              {uploading && <div style={{ fontSize:12, color:T.textMuted, marginTop:6 }}>Uploading...</div>}
              {screenshot && <RentShot url={screenshot} style={{ width:120, borderRadius:8, marginTop:8 }} />}
            </label>
          )}

          <div style={{ fontSize:11, color:T.textMuted, marginBottom:12 }}>A screenshot is supporting evidence, not proof of payment — your landlord still confirms it manually.</div>

          <Btn onClick={submitPayment} disabled={submitting || uploading}>{submitting ? "Submitting..." : "Submit Payment"}</Btn>
        </div>
      )}

      {tab === "maintenance" && (
        <>
          <div style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:14, padding:16, marginBottom:16 }}>
            <div style={{ fontWeight:700, color:T.text, marginBottom:12 }}>Report an Issue</div>
            <select value={mCategory} onChange={e=>setMCategory(e.target.value)} style={S}>
              {MAINT_CATEGORIES.map(c=><option key={c} value={c}>{c.charAt(0).toUpperCase()+c.slice(1)}</option>)}
            </select>
            <textarea style={{ ...S, resize:"none" }} rows={3} placeholder="Describe the issue" value={mDesc} onChange={e=>setMDesc(e.target.value)} />
            <label style={{ display:"block", marginBottom:12 }}>
              <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:7 }}>Photo (optional)</div>
              <div style={{ display:"flex", gap:8 }}>
                <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                  📸 Take Photo
                  <input type="file" accept="image/*" capture="environment" onChange={e=>e.target.files[0] && uploadShot(e.target.files[0], setMPhoto)} style={{ display:"none" }} />
                </label>
                <label style={{ flex:1, textAlign:"center", padding:"8px 0", background:T.surface, border:`1px solid ${T.border}`, borderRadius:9, fontSize:12, fontWeight:700, color:T.text, cursor:"pointer" }}>
                  🖼️ Gallery
                  <input type="file" accept="image/*" onChange={e=>e.target.files[0] && uploadShot(e.target.files[0], setMPhoto)} style={{ display:"none" }} />
                </label>
              </div>
              {mPhoto && <img src={mPhoto} style={{ width:120, borderRadius:8, marginTop:8 }} />}
            </label>
            <Btn onClick={reportMaintenance} disabled={submitting || uploading}>{submitting ? "Reporting..." : "Report Issue"}</Btn>
          </div>
          {myMaintenance.map(req => (
            <div key={req.id} style={{ background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:10 }}>
              <div style={{ display:"flex", justifyContent:"space-between" }}>
                <div style={{ fontWeight:700, color:T.text, textTransform:"capitalize" }}>{req.category}</div>
                <Pill color={T.accentDark} bg={T.accentSoft}>{req.status.replace("_"," ")}</Pill>
              </div>
              <div style={{ fontSize:13, color:T.textMid, marginTop:6 }}>{req.description}</div>
              <div style={{ fontSize:11, color:T.textMuted, marginTop:6 }}>{new Date(req.created_at).toLocaleDateString()}</div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}


function NitumeChatThread({ req, currentPhone, currentName, onClose }) {
  const isCustomer = currentPhone === req.customer_phone;
  const otherName = isCustomer ? (req.provider_name||"Provider") : (req.customer_name||"Customer");
  const chatKey = `nitume-${req.id}`;
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendingImage, setSendingImage] = useState(false);
  const imgRef = useRef();

  useEffect(()=>{
    load();
    const interval = setInterval(load, 3000);
    return ()=>clearInterval(interval);
  },[]);

  async function load() {
    const { data } = await sb.from("chats").select("*").eq("listing_id",chatKey).order("created_at",{ ascending:true });
    setMsgs(data||[]);
    await sb.from("chats").update({ read:true }).eq("listing_id",chatKey).neq("sender_phone",currentPhone);
  }

  async function send() {
    if(!input.trim()) return;
    setSending(true);
    await sb.from("chats").insert({
      listing_id: chatKey, listing_title: req.title,
      buyer_phone: req.customer_phone, buyer_name: req.customer_name,
      seller_phone: req.provider_phone, seller_name: req.provider_name,
      sender_phone: currentPhone, sender_name: currentName,
      message: input, read:false,
    });
    setInput("");
    setSending(false);
    load();
  }

  async function sendImage(e) {
    const file = e.target.files?.[0];
    if(!file) return;
    setSendingImage(true);
    try {
      const url = await compressAndUploadChatImage(file);
      await sb.from("chats").insert({
        listing_id: chatKey, listing_title: req.title,
        buyer_phone: req.customer_phone, buyer_name: req.customer_name,
        seller_phone: req.provider_phone, seller_name: req.provider_name,
        sender_phone: currentPhone, sender_name: currentName,
        message: "📷 Photo", image_url: url, read:false,
      });
      load();
    } catch(err) { askNotice("Couldn't send that photo — try again."); }
    setSendingImage(false);
    e.target.value = "";
  }

  return (
    <div style={{ position:"fixed", inset:0, background:"#fff", zIndex:200, display:"flex", flexDirection:"column" }}>
      <div style={{ background:`linear-gradient(130deg,${T.primary},${T.primaryMid})`, padding:"16px 16px 14px", color:"#fff", display:"flex", alignItems:"center", gap:10 }}>
        <span onClick={onClose} style={{ cursor:"pointer", fontSize:20 }}>←</span>
        <div>
          <div style={{ fontWeight:800, fontSize:15 }}>{otherName}</div>
          <div style={{ fontSize:11, opacity:0.85 }}>{req.title}</div>
        </div>
      </div>
      <div style={{ flex:1, overflowY:"auto", padding:14, background:T.bg }}>
        {msgs.length===0 && <div style={{ textAlign:"center", color:T.textMuted, fontSize:12, marginTop:20 }}>No messages yet — say hello 👋</div>}
        {msgs.map(m=>(
          <div key={m.id} style={{ display:"flex", justifyContent:m.sender_phone===currentPhone?"flex-end":"flex-start", marginBottom:8 }}>
            <div style={{ maxWidth:"75%", padding:m.image_url?6:"9px 13px", borderRadius:14, fontSize:13, background:m.sender_phone===currentPhone?T.primary:T.card, color:m.sender_phone===currentPhone?"#fff":T.text, border:m.sender_phone===currentPhone?"none":`1px solid ${T.border}` }}>
              {m.image_url ? <img src={m.image_url} alt="" onClick={()=>window.open(m.image_url,"_blank")} style={{ maxWidth:200,borderRadius:10,display:"block",cursor:"pointer" }} /> : m.message}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:8, padding:12, borderTop:`1px solid ${T.border}`, background:"#fff" }}>
        <input type="file" accept="image/*" ref={imgRef} onChange={sendImage} style={{ display:"none" }} />
        <button onClick={()=>imgRef.current?.click()} disabled={sendingImage} style={{ width:44,height:44,borderRadius:"50%",background:T.surface,border:`1px solid ${T.border}`,color:T.textMid,fontSize:16,cursor:sendingImage?"default":"pointer",flexShrink:0 }}>{sendingImage?"⏳":"📷"}</button>
        <input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter") send(); }} placeholder="Type a message..."
          style={{ flex:1, padding:12, borderRadius:20, border:`1px solid ${T.border}`, fontSize:14 }} />
        <button onClick={send} disabled={sending||!input.trim()} style={{ padding:"0 18px", background:T.primary, color:"#fff", border:"none", borderRadius:20, fontWeight:700, cursor:"pointer" }}>Send</button>
      </div>
    </div>
  );
}

function NitumeScreen({ town, showToast, onBack, userName, phone }) {
  const [tab, setTab] = useState("browse");
  const [showForm, setShowForm] = useState(false);
  const [requests, setRequests] = useState([]);
  const [myPosted, setMyPosted] = useState([]);
  const [viewReq, setViewReq] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [chatReq, setChatReq] = useState(null);
  const [myAccepted, setMyAccepted] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const [pinInputs, setPinInputs] = useState({});
  const [featuredProviders, setFeaturedProviders] = useState([]);
  const [availableIndividuals, setAvailableIndividuals] = useState([]);
  const [nitumeAvailable, setNitumeAvailable] = useState(false);
  const [providers, setProviders] = useState([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [providerSearch, setProviderSearch] = useState("");
  const [targetProvider, setTargetProvider] = useState(null);
  const [payNow, setPayNow] = useState(false);

  const [fCategory, setFCategory] = useState("shopping");
  const [fTitle, setFTitle] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fLocation, setFLocation] = useState("");
  const [fFee, setFFee] = useState("");
  const [posting, setPosting] = useState(false);
  const [formError, setFormError] = useState("");
  const [guideMarkets, setGuideMarkets] = useState([]);
  const [showGuideAdd, setShowGuideAdd] = useState(false);
  const [guidePickId, setGuidePickId] = useState(null);
  const [guidePickName, setGuidePickName] = useState("");

  useEffect(()=>{ if(tab==="browse") loadRequests(); else if(tab==="providers") loadProviders(); else loadMyNitume(); },[tab]);
  useEffect(()=>{ loadFeaturedProviders(fCategory); },[fCategory]);
  useEffect(()=>{
    (async ()=>{
      const { data } = await sb.from("users").select("nitume_available").eq("phone",phone).single();
      setNitumeAvailable(!!data?.nitume_available);
    })();
    loadGuideMarkets();
    // Consume a pending "Request Guide" prefill set from a market page, if any
    try {
      const raw = sessionStorage.getItem("kaziapa_pending_guide_request");
      if(raw) {
        const pending = JSON.parse(raw);
        sessionStorage.removeItem("kaziapa_pending_guide_request");
        setFCategory("market_guide");
        setFLocation(pending.marketName || "");
        setFTitle(`Need a guide at ${pending.marketName || "the market"}`);
        setFormError("Almost done — enter the Fee you're offering below, then tap Post Request.");
        setShowForm(true);
      }
    } catch(e) {}
  },[]);

  async function loadGuideMarkets() {
    const { data } = await sb.from("nitume_guide_markets").select("id,market_id,markets:market_id(name,town)").eq("phone",phone);
    if(data) setGuideMarkets(data);
  }

  async function addGuideMarket() {
    if(!guidePickId) { showToast("Pick a market first","error"); return; }
    await sb.from("nitume_guide_markets").upsert({ phone, market_id:guidePickId }, { onConflict:"phone,market_id" });
    showToast(`Added ${guidePickName} to your guide markets 🧭`);
    setGuidePickId(null); setGuidePickName(""); setShowGuideAdd(false);
    loadGuideMarkets();
  }

  async function removeGuideMarket(id) {
    await sb.from("nitume_guide_markets").delete().eq("id",id);
    loadGuideMarkets();
  }

  async function toggleNitumeAvailability() {
    const next = !nitumeAvailable;
    await sb.from("users").update({ nitume_available:next }).eq("phone",phone);
    setNitumeAvailable(next);
    showToast(next ? "You're now listed as available for Nitume jobs! 🛍️" : "Removed from Nitume availability.");
  }

  async function loadRequests() {
    setLoading(true);
    const { data } = await sb.from("nitume_requests").select("*")
      .eq("status","open").neq("customer_phone",phone)
      .or(`target_provider_phone.is.null,target_provider_phone.eq.${phone}`)
      .order("created_at",{ ascending:false }).limit(30);
    setRequests(data||[]);
    setLoading(false);
  }

  async function loadProviders() {
    setLoadingProviders(true);
    let q = sb.from("users")
      .select("phone,name,town,avatar_url,nitume_rating_avg,nitume_completed_count,is_verified_shopper")
      .eq("nitume_available",true).neq("phone",phone);
    if(providerSearch.trim()) q = q.ilike("town", `%${providerSearch.trim()}%`);
    const { data } = await q
      .order("is_verified_shopper",{ ascending:false })
      .order("nitume_rating_avg",{ ascending:false })
      .limit(50);
    setProviders(data||[]);
    setLoadingProviders(false);
  }

  async function loadMyNitume() {
    setLoading(true);
    const { data:posted } = await sb.from("nitume_requests").select("*").eq("customer_phone",phone).order("created_at",{ ascending:false });
    const { data:accepted } = await sb.from("nitume_requests").select("*").eq("provider_phone",phone).order("accepted_at",{ ascending:false });
    setMyPosted(posted||[]);
    setMyAccepted(accepted||[]);
    setLoading(false);
  }

  async function cancelNitumeRequest(id) {
    setCancelling(true);
    const { error } = await sb.from("nitume_requests").delete().eq("id",id).eq("customer_phone",phone);
    setCancelling(false);
    if(error) { showToast("Couldn't cancel — try again","error"); return; }
    showToast("Request cancelled");
    setViewReq(null);
    loadMyNitume();
  }

  async function loadFeaturedProviders(category) {
    if (category==="fashion" || category==="photography") {
      const { data } = await sb.from("kiosks").select("*").eq("accepts_nitume",true).limit(5);
      setFeaturedProviders(data||[]);
      setAvailableIndividuals([]);
    } else {
      const { data } = await sb.from("users").select("name,town,nitume_rating_avg,nitume_completed_count,is_verified_shopper").eq("nitume_available",true).limit(5);
      setAvailableIndividuals(data||[]);
      setFeaturedProviders([]);
    }
  }

  async function postNitumeRequest() {
    if(!fTitle.trim()||!fLocation.trim()||!fFee) { setFormError("Please fill in: " + [!fTitle.trim()&&"what you need",!fLocation.trim()&&"location",!fFee&&"fee you're offering"].filter(Boolean).join(", ")); showToast("Fill in title, location and offered fee","error"); return; }
    setFormError("");
    setPosting(true);
    const { error } = await sb.from("nitume_requests").insert({
      customer_phone:phone, customer_name:userName, category:fCategory,
      title:fTitle, description:fDesc, location:fLocation, offered_fee:parseInt(fFee)||0,
      target_provider_phone: targetProvider?.phone || null,
      target_provider_name: targetProvider?.name || null,
    });
    setPosting(false);
    if(error) {
      setFormError("Couldn't post: " + (error.message || "please try again."));
      showToast("Error posting request — see details above","error");
      return;
    }
    showToast(targetProvider ? `Request sent directly to ${targetProvider.name}! 🎉` : "Nitume request posted! 🎉");
    setFTitle(""); setFDesc(""); setFLocation(""); setFFee(""); setFCategory("shopping");
    setTargetProvider(null);
    setShowForm(false);
    setTab("my");
  }

  async function postAndPayNow() {
    if(!fTitle.trim()||!fLocation.trim()||!fFee) { setFormError("Please fill in: " + [!fTitle.trim()&&"what you need",!fLocation.trim()&&"location",!fFee&&"fee you're offering"].filter(Boolean).join(", ")); showToast("Fill in title, location and offered fee","error"); return; }
    setFormError("");
    setPosting(true);
    const { data:rows, error } = await sb.from("nitume_requests").insert({
      customer_phone:phone, customer_name:userName, category:fCategory,
      title:fTitle, description:fDesc, location:fLocation, offered_fee:parseInt(fFee)||0,
      target_provider_phone: targetProvider.phone,
      target_provider_name: targetProvider.name,
    }).select();
    if(error || !rows?.[0]) {
      setPosting(false);
      setFormError("Couldn't post: " + (error?.message || "please try again."));
      showToast("Error posting request — see details above","error");
      return;
    }
    const newReq = rows[0];
    try {
      const res = await fetch("/api/initiate-purchase", {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ token:getLoginToken(), userId:phone, type:"nitume_unlock", tier:"standard", listingId:newReq.id }),
      });
      const data = await res.json();
      if(!data.success) { showToast(data.error || "Couldn't start payment. Try again.","error"); setPosting(false); return; }
      let attempts=0;
      const poll = setInterval(async ()=>{
        attempts++;
        const { data:checkRows } = await sb.from("nitume_requests").select("status,provider_phone").eq("id",newReq.id).limit(1);
        if(checkRows?.[0]?.status==="accepted" && checkRows[0].provider_phone===targetProvider.phone) {
          clearInterval(poll); setPosting(false);
          showToast(`Paid & confirmed with ${targetProvider.name}! 🎉 Check My Nitume.`);
          setFTitle(""); setFDesc(""); setFLocation(""); setFFee(""); setFCategory("shopping");
          setTargetProvider(null); setPayNow(false);
          setShowForm(false); setTab("my");
        } else if(attempts>=20) {
          clearInterval(poll); setPosting(false);
          showToast("Payment not confirmed yet. Check your M-Pesa messages, or check My Nitume shortly.","error");
          setShowForm(false); setTab("my");
        }
      },3000);
    } catch(err) {
      showToast("Something went wrong. Try again.","error");
      setPosting(false);
    }
  }

  async function acceptRequest(req) {
    setAccepting(true);
    try {
      const res = await fetch("/api/initiate-purchase", {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ token:getLoginToken(), userId:phone, type:"nitume_unlock", tier:"standard", listingId:req.id }),
      });
      const data = await res.json();
      if(!data.success) { showToast(data.error || "Couldn't start payment. Try again.","error"); setAccepting(false); return; }
      let attempts=0;
      const poll = setInterval(async ()=>{
        attempts++;
        const { data:rows } = await sb.from("nitume_requests").select("status,provider_phone").eq("id",req.id).limit(1);
        if(rows?.[0]?.status==="accepted" && rows[0].provider_phone===phone) {
          clearInterval(poll); setAccepting(false); setSelected(null);
          showToast("Job accepted! 🎉 Check My Nitume.");
          loadRequests();
        } else if(attempts>=20) {
          clearInterval(poll); setAccepting(false);
          showToast("Payment not confirmed yet. Check your M-Pesa messages, or try again.","error");
        }
      },3000);
    } catch(err) {
      showToast("Something went wrong. Try again.","error");
      setAccepting(false);
    }
  }

  async function markDelivered(req) {
    const { error:delErr } = await sb.rpc("nitume_mark_delivered", { req_id:String(req.id) });
    if(delErr) { showToast("Couldn't mark it delivered. Try again.","error"); return; }
    showToast("Marked as delivered. Ask the customer for their PIN when you meet.");
    loadMyNitume();
  }

  async function confirmPin(req) {
    const entered = (pinInputs[req.id]||"").trim();
    if(!/^\d{4}$/.test(entered)) { showToast("Enter the 4-digit PIN","error"); return; }
    const { data:pinResult, error:pinErr } = await sb.rpc("nitume_confirm_pin", { req_id:String(req.id), entered });
    if(pinErr) { showToast("Couldn't check the PIN. Try again.","error"); return; }
    if(pinResult==="wrong") { showToast("PIN doesn't match. Ask the customer again.","error"); return; }
    if(pinResult==="locked") { showToast("Too many wrong tries. Contact KaziApa support.","error"); return; }
    if(pinResult!=="ok") { showToast("You can't complete this job.","error"); return; }
    const { data:u } = await sb.from("users").select("nitume_completed_count").eq("phone",phone).single();
    await sb.from("users").update({ nitume_completed_count:(u?.nitume_completed_count||0)+1 }).eq("phone",phone);
    showToast("Job completed! 🎉");
    setPinInputs(p=>({ ...p,[req.id]:"" }));
    loadMyNitume();
  }

  const catLabel = (id) => NITUME_CATEGORIES.find(c=>c.id===id)?.label || id;

  return (
    <div style={{ minHeight:"100vh", background:T.surface, paddingBottom:90 }}>
      <div style={{ background:`linear-gradient(130deg,${T.primary},${T.primaryMid})`, padding:"16px 16px 14px", color:"#fff" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <span onClick={onBack} style={{ cursor:"pointer", fontSize:20 }}>←</span>
            <span style={{ fontWeight:800, fontSize:18 }}>🛍️ Nitume</span>
          </div>
          <button onClick={()=>{ setFormError(""); setTargetProvider(null); setPayNow(false); setShowForm(true); }} style={{ padding:"8px 16px", background:T.accent, color:T.primary, border:"none", borderRadius:20, fontSize:13, fontWeight:800, cursor:"pointer" }}>+ Post</button>
        </div>
        <div style={{ display:"flex", gap:8 }}>
          {[["browse","Browse"],["providers","Providers"],["my","My Nitume"]].map(([key,label])=>(
            <button key={key} onClick={()=>setTab(key)}
              style={{ padding:"8px 16px", background:tab===key?T.accent:"rgba(255,255,255,0.15)", color:tab===key?T.primary:"#fff", border:"none", borderRadius:20, fontSize:13, fontWeight:700, cursor:"pointer" }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding:"16px 16px 0" }}>
        <div onClick={toggleNitumeAvailability} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", background:nitumeAvailable?T.successSoft:T.card, border:`1px solid ${nitumeAvailable?T.success:T.border}`, borderRadius:14, padding:14, marginBottom:14, cursor:"pointer" }}>
          <div>
            <div style={{ fontSize:14, fontWeight:800, color:T.text }}>{nitumeAvailable ? "✅ You're available for Nitume jobs" : "🛍️ Become a Nitume Provider"}</div>
            <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>{nitumeAvailable ? "You'll show up to customers posting shopping/errand requests nearby" : "Get shown to customers posting shopping & errand requests near you"}</div>
          </div>
          <div style={{ width:44, height:26, borderRadius:20, background:nitumeAvailable?T.primary:T.border, position:"relative", flexShrink:0 }}>
            <div style={{ width:20, height:20, borderRadius:"50%", background:"#fff", position:"absolute", top:3, left:nitumeAvailable?21:3, transition:"left 0.15s" }} />
          </div>
        </div>

        {nitumeAvailable && (
          <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:14,marginBottom:14 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8 }}>
              <div style={{ fontSize:13,fontWeight:800,color:T.text }}>🧭 My Guide Markets</div>
              <span onClick={()=>setShowGuideAdd(true)} style={{ color:T.primary,fontSize:12,fontWeight:700,cursor:"pointer" }}>+ Add</span>
            </div>
            <div style={{ fontSize:11,color:T.textMuted,marginBottom:10 }}>Markets where you can help newcomers navigate, find sellers, and shop. Shows up as "Nitume Verified Market Guide" on that market's page.</div>
            {guideMarkets.length===0 ? (
              <div style={{ fontSize:12,color:T.textMuted }}>Not registered as a guide for any market yet.</div>
            ) : guideMarkets.map(g=>(
              <div key={g.id} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderTop:`1px solid ${T.border}` }}>
                <div style={{ fontSize:13,color:T.text }}>{g.markets?.name || "Market"}</div>
                <span onClick={()=>removeGuideMarket(g.id)} style={{ color:T.coral,fontSize:11,fontWeight:700,cursor:"pointer" }}>Remove</span>
              </div>
            ))}
            {showGuideAdd && (
              <div style={{ marginTop:12,paddingTop:12,borderTop:`1px solid ${T.border}` }}>
                <MarketPicker marketId={guidePickId} marketName={guidePickName} onPick={(id,name)=>{ setGuidePickId(id); setGuidePickName(name); }} label="Which market?" />
                <div style={{ display:"flex",gap:8 }}>
                  <Btn onClick={addGuideMarket} style={{ flex:1 }}>Add →</Btn>
                  <button onClick={()=>{ setShowGuideAdd(false); setGuidePickId(null); setGuidePickName(""); }} style={{ padding:"11px 16px",background:"transparent",border:`1px solid ${T.border}`,borderRadius:11,color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ padding:"0 16px 16px" }}>
        {loading && <div style={{ textAlign:"center", padding:30, color:T.textMuted }}>Loading...</div>}
        {loadingProviders && tab==="providers" && <div style={{ textAlign:"center", padding:30, color:T.textMuted }}>Loading...</div>}

        {!loading && tab==="browse" && (
          requests.length===0 ? (
            <div style={{ textAlign:"center", padding:40, color:T.textMuted }}>
              <div style={{ fontSize:36, marginBottom:10 }}>🛍️</div>
              <div style={{ fontWeight:700, color:T.text, marginBottom:4 }}>No open requests right now</div>
              <div style={{ fontSize:13 }}>Check back soon, or post your own request.</div>
            </div>
          ) : requests.map(r=>(
            <div key={r.id} onClick={()=>setSelected(r)} style={{ background:T.card, borderRadius:14, padding:14, marginBottom:10, border:`1px solid ${T.border}`, cursor:"pointer" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
                <div style={{ flex:1 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:4 }}>
                    <span style={{ fontSize:11, color:T.primary, fontWeight:700 }}>{catLabel(r.category)}</span>
                    {r.target_provider_phone===phone && <span style={{ fontSize:10, fontWeight:800, color:T.accentDark, background:T.accentSoft, borderRadius:6, padding:"1px 6px" }}>🎯 Direct for you</span>}
                  </div>
                  <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{r.title}</div>
                  <div style={{ fontSize:12, color:T.textMuted, marginTop:2 }}>📍 {r.location}</div>
                </div>
                <div style={{ fontWeight:800, color:T.primary, fontSize:15 }}>Ksh {(r.offered_fee||0).toLocaleString()}</div>
              </div>
            </div>
          ))
        )}

        {!loadingProviders && tab==="providers" && (
          <>
            <div style={{ display:"flex", gap:8, marginBottom:14 }}>
              <input value={providerSearch} onChange={e=>setProviderSearch(e.target.value)}
                onKeyDown={e=>{ if(e.key==="Enter") loadProviders(); }}
                placeholder="Search by town or place (e.g. CBD)"
                style={{ flex:1, padding:11, borderRadius:11, border:`1px solid ${T.border}`, fontSize:13 }} />
              <button onClick={loadProviders} style={{ padding:"0 16px", background:T.primary, color:"#fff", border:"none", borderRadius:11, fontSize:13, fontWeight:700, cursor:"pointer" }}>Search</button>
            </div>
            {providers.length===0 ? (
              <div style={{ textAlign:"center", padding:40, color:T.textMuted }}>
                <div style={{ fontSize:36, marginBottom:10 }}>🧍</div>
                <div style={{ fontWeight:700, color:T.text, marginBottom:4 }}>No one's available right now</div>
                <div style={{ fontSize:13 }}>Post a request instead and providers can accept it as they come online.</div>
              </div>
            ) : providers.map(p=>(
              <div key={p.phone} style={{ background:T.card, borderRadius:14, padding:14, marginBottom:10, border:`1px solid ${T.border}`, display:"flex", gap:12, alignItems:"center" }}>
                {p.avatar_url
                  ? <img src={p.avatar_url} style={{ width:44,height:44,borderRadius:"50%",objectFit:"cover",flexShrink:0 }} />
                  : <div style={{ width:44,height:44,borderRadius:"50%",background:T.primarySoft,color:T.primary,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:16,flexShrink:0 }}>{(p.name||"?")[0].toUpperCase()}</div>}
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{p.name||"Nitume Provider"}</div>
                    {p.is_verified_shopper && <span style={{ fontSize:10, fontWeight:800, color:T.success }}>✅ Verified</span>}
                  </div>
                  <div style={{ fontSize:12, color:T.textMuted, marginTop:2 }}>{p.town||"Kenya"} · ⭐ {(p.nitume_rating_avg||0).toFixed(1)} ({p.nitume_completed_count||0} completed)</div>
                </div>
                <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                  <button onClick={()=>{ setTargetProvider(p); setPayNow(false); setFormError(""); setShowForm(true); }} style={{ padding:"9px 14px", background:T.accentSoft, color:T.accentDark, border:"none", borderRadius:10, fontSize:12, fontWeight:800, cursor:"pointer", whiteSpace:"nowrap" }}>👉 Nudge</button>
                </div>
              </div>
            ))}
          </>
        )}

        {!loading && tab==="my" && (
          <>
            <div style={{ fontWeight:800, color:T.text, fontSize:14, marginBottom:10 }}>My Posted Requests</div>
            {myPosted.length===0 ? <div style={{ fontSize:12, color:T.textMuted, marginBottom:20 }}>You haven't posted any Nitume requests yet.</div> :
              myPosted.map(r=>(
                <div key={r.id} onClick={()=>setViewReq(r)} style={{ background:T.card, borderRadius:14, padding:14, marginBottom:10, border:`1px solid ${T.border}`, cursor:"pointer" }}>
                  <div style={{ display:"flex", justifyContent:"space-between" }}>
                    <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{r.title}</div>
                    <Pill color={
                      r.status==="open"?T.primary : r.status==="accepted"?T.accentDark : r.status==="delivered"?T.accentDark : T.success
                    } bg={
                      r.status==="open"?T.primarySoft : r.status==="accepted"?T.accentSoft : r.status==="delivered"?T.accentSoft : T.successSoft
                    }>{r.status}</Pill>
                  </div>
                  <div style={{ fontSize:12, color:T.textMuted, marginTop:4 }}>Ksh {(r.offered_fee||0).toLocaleString()} · {catLabel(r.category)}</div>
                  {r.target_provider_phone && r.status==="open" && <div style={{ fontSize:11, color:T.accentDark, marginTop:4, fontWeight:700 }}>🎯 Sent directly to {r.target_provider_name}</div>}
                  {r.status!=="open" && r.provider_name && <div style={{ fontSize:12, color:T.text, marginTop:6 }}>Provider: {r.provider_name||r.provider_phone}</div>}
                  {r.provider_phone && r.status!=="open" && (
                    <div style={{ display:"flex", gap:8, marginTop:10 }}>
                      <button onClick={e=>{ e.stopPropagation(); setChatReq(r); }} style={{ flex:1, padding:10, background:T.primarySoft, color:T.primary, border:"none", borderRadius:11, fontSize:13, fontWeight:700, cursor:"pointer" }}>
                        💬 Chat
                      </button>
                      <a href={`tel:${r.provider_phone}`} onClick={e=>e.stopPropagation()} style={{ flex:1, textAlign:"center", padding:10, background:T.successSoft, color:T.success, border:"none", borderRadius:11, fontSize:13, fontWeight:700, textDecoration:"none" }}>
                        📞 Call
                      </a>
                    </div>
                  )}
                  {r.status==="delivered" && <NitumePin id={r.id} mt={10} />}
                </div>
              ))
            }

            <div style={{ fontWeight:800, color:T.text, fontSize:14, marginBottom:10, marginTop:20 }}>Jobs I've Accepted</div>
            {myAccepted.length===0 ? <div style={{ fontSize:12, color:T.textMuted }}>You haven't accepted any jobs yet — check Browse.</div> :
              myAccepted.map(r=>(
                <div key={r.id} style={{ background:T.card, borderRadius:14, padding:14, marginBottom:10, border:`1px solid ${T.border}` }}>
                  <div style={{ display:"flex", justifyContent:"space-between" }}>
                    <div style={{ fontWeight:700, color:T.text, fontSize:14 }}>{r.title}</div>
                    <Pill color={r.status==="completed"?T.success:T.accentDark} bg={r.status==="completed"?T.successSoft:T.accentSoft}>{r.status}</Pill>
                  </div>
                  <div style={{ fontSize:12, color:T.textMuted, marginTop:4 }}>Ksh {(r.offered_fee||0).toLocaleString()} · Customer: {r.customer_name||r.customer_phone}</div>
                  <div style={{ fontSize:12, color:T.textMuted, marginTop:2 }}>📍 {r.location}</div>
                  {r.customer_phone && (r.status==="accepted"||r.status==="delivered") && (
                    <div style={{ display:"flex", gap:8, marginTop:10 }}>
                      <button onClick={e=>{ e.stopPropagation(); setChatReq(r); }} style={{ flex:1, padding:10, background:T.primarySoft, color:T.primary, border:"none", borderRadius:11, fontSize:13, fontWeight:700, cursor:"pointer" }}>
                        💬 Chat
                      </button>
                      <a href={`tel:${r.customer_phone}`} onClick={e=>e.stopPropagation()} style={{ flex:1, textAlign:"center", padding:10, background:T.successSoft, color:T.success, border:"none", borderRadius:11, fontSize:13, fontWeight:700, textDecoration:"none" }}>
                        📞 Call
                      </a>
                    </div>
                  )}
                  {r.status==="accepted" && (
                    <button onClick={()=>markDelivered(r)} style={{ width:"100%", marginTop:10, padding:11, background:T.primary, color:"#fff", border:"none", borderRadius:11, fontSize:13, fontWeight:700, cursor:"pointer" }}>
                      ✅ Mark as Delivered
                    </button>
                  )}
                  {r.status==="delivered" && (
                    <div style={{ marginTop:10, display:"flex", gap:8 }}>
                      <input value={pinInputs[r.id]||""} onChange={e=>setPinInputs(p=>({ ...p,[r.id]:e.target.value }))} placeholder="Enter customer's PIN" maxLength={4}
                        style={{ flex:1, padding:10, borderRadius:10, border:`1px solid ${T.border}`, fontSize:14, textAlign:"center", letterSpacing:2 }} />
                      <button onClick={()=>confirmPin(r)} style={{ padding:"0 16px", background:T.success, color:"#fff", border:"none", borderRadius:10, fontWeight:700, cursor:"pointer" }}>Confirm</button>
                    </div>
                  )}
                </div>
              ))
            }
          </>
        )}
      </div>

      {/* Request detail / accept modal */}
      {selected && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>!accepting && setSelected(null)}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 32px", width:"100%", maxWidth:430 }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontSize:11, color:T.primary, fontWeight:700, marginBottom:6 }}>{catLabel(selected.category)}</div>
            <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:6 }}>{selected.title}</div>
            {selected.description && <div style={{ fontSize:13, color:T.textMuted, marginBottom:10, lineHeight:1.5 }}>{selected.description}</div>}
            <div style={{ fontSize:13, color:T.text, marginBottom:4 }}>📍 {selected.location}</div>
            <div style={{ fontSize:20, fontWeight:900, color:T.primary, marginBottom:16 }}>Ksh {(selected.offered_fee||0).toLocaleString()} offered</div>
            <button onClick={()=>acceptRequest(selected)} disabled={accepting}
              style={{ width:"100%", padding:13, background:accepting?T.border:T.accent, color:T.primary, border:"none", borderRadius:12, fontSize:14, fontWeight:800, cursor:accepting?"default":"pointer" }}>
              {accepting ? <><Icon n="phone" /> Check your phone for the M-Pesa prompt...</> : <><Icon n="unlock" /> Accept — Ksh 20 unlock fee</>}
            </button>
            <div style={{ fontSize:11, color:T.textMuted, textAlign:"center", marginTop:8 }}>One-time fee to KaziApa to accept this job. The Ksh {(selected.offered_fee||0).toLocaleString()} above is paid to you directly by the customer.</div>
            {!accepting && <button onClick={()=>setSelected(null)} style={{ width:"100%", padding:10, marginTop:10, background:"transparent", border:"none", color:T.textMuted, fontSize:13, cursor:"pointer" }}>Cancel</button>}
          </div>
        </div>
      )}

      {/* Post request form */}
      {showForm && (
        <div style={{ position:"fixed", inset:0, background:T.overlay, zIndex:150, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={()=>{ setShowForm(false); setTargetProvider(null); }}>
          <div style={{ background:T.card, borderRadius:"22px 22px 0 0", padding:"24px 20px 32px", width:"100%", maxWidth:430, maxHeight:"85vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800, fontSize:17, color:T.text, marginBottom:targetProvider?6:16 }}>{targetProvider ? "Send Nitume Request" : "Post a Nitume Request"}</div>
            {targetProvider && (
              <div style={{ background:T.primarySoft, borderRadius:10, padding:"8px 12px", fontSize:12, color:T.primary, fontWeight:700, marginBottom:14 }}>
                🎯 Going directly to {targetProvider.name} — only they can accept this
              </div>
            )}

            {formError && (
              <div style={{ background:"#FDECEA", border:"1px solid #F5C2C0", color:"#B3261E", borderRadius:11, padding:"10px 13px", fontSize:12, fontWeight:700, marginBottom:14 }}>
                ⚠️ {formError}
              </div>
            )}

            <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:6 }}>Category</label>
            <select value={fCategory} onChange={e=>setFCategory(e.target.value)}
              style={{ width:"100%", padding:12, borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, marginBottom:14, background:"#fff" }}>
              {NITUME_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
            </select>

            {featuredProviders.length>0 && (
              <div style={{ marginBottom:14 }}>
                <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:8 }}>🌟 Providers open to Nitume in this category</div>
                {featuredProviders.map(k=>(
                  <div key={k.phone} onClick={()=>window.open(`/?kiosk=${k.slug||k.phone}`,"_blank")}
                    style={{ display:"flex", alignItems:"center", gap:10, padding:10, background:T.primarySoft, borderRadius:10, marginBottom:6, cursor:"pointer" }}>
                    {k.logo_url ? <img src={k.logo_url} alt="" style={{ width:32, height:32, borderRadius:8, objectFit:"cover" }} /> : <span style={{ fontSize:22 }}>🏪</span>}
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13, fontWeight:700, color:T.text }}>{k.name}</div>
                      <div style={{ fontSize:11, color:T.textMuted }}>{k.location}</div>
                    </div>
                    <span style={{ fontSize:11, color:T.primary, fontWeight:700 }}>View Shop →</span>
                  </div>
                ))}
              </div>
            )}

            {availableIndividuals.length>0 && (
              <div style={{ marginBottom:14 }}>
                <div style={{ fontSize:12, fontWeight:700, color:T.text, marginBottom:8 }}>🌟 People available for Nitume nearby</div>
                {availableIndividuals.map((u,i)=>(
                  <div key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:10, background:T.primarySoft, borderRadius:10, marginBottom:6 }}>
                    <span style={{ fontSize:22 }}>🙋</span>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13, fontWeight:700, color:T.text }}>{u.name} {u.is_verified_shopper && "🛍️✓"}</div>
                      <div style={{ fontSize:11, color:T.textMuted }}>{u.town} · ⭐ {(u.nitume_rating_avg||0).toFixed(1)} ({u.nitume_completed_count||0} completed)</div>
                    </div>
                  </div>
                ))}
                <div style={{ fontSize:11, color:T.textMuted, marginTop:4 }}>Post your request below — any of these people (or others) can accept it.</div>
              </div>
            )}

            <Field label="What do you need?" value={fTitle} onChange={setFTitle} placeholder="e.g. Buy 2 bags of cement from Nakuru hardware" />
            <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:6 }}>Details (optional)</label>
            <textarea value={fDesc} onChange={e=>setFDesc(e.target.value)} rows={3}
              style={{ width:"100%", padding:12, borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, marginBottom:14, fontFamily:"inherit" }} />
            <Field label="Location" value={fLocation} onChange={setFLocation} placeholder={town||"e.g. Nakuru CBD"} />
            <Field label="Fee you're offering (Ksh)" value={fFee} onChange={setFFee} placeholder="e.g. 300" type="number" />

            {targetProvider ? (
              <>
                <button onClick={postNitumeRequest} disabled={posting}
                  style={{ width:"100%", padding:14, background:posting?T.border:T.primary, color:"#fff", border:"none", borderRadius:12, fontSize:14, fontWeight:800, cursor:posting?"default":"pointer", marginTop:8 }}>
                  {posting && !payNow ? "Sending..." : <><Icon n="arrow" />{` Nudge — ${targetProvider.name} pays Ksh 20 to accept`}</>}
                </button>
                <button onClick={()=>{ setPayNow(true); postAndPayNow(); }} disabled={posting}
                  style={{ width:"100%", padding:14, background:posting?T.border:T.accent, color:T.primary, border:"none", borderRadius:12, fontSize:14, fontWeight:800, cursor:posting?"default":"pointer", marginTop:8 }}>
                  {posting && payNow ? <><Icon n="phone" /> Check your phone for the M-Pesa prompt...</> : <><Icon n="zap" /> Pay Ksh 20 now — guarantee priority</>}
                </button>
                <div style={{ fontSize:11, color:T.textMuted, textAlign:"center", marginTop:6 }}>Paying now confirms {targetProvider.name} immediately, no waiting for them to accept.</div>
              </>
            ) : (
              <button onClick={postNitumeRequest} disabled={posting}
                style={{ width:"100%", padding:14, background:posting?T.border:T.primary, color:"#fff", border:"none", borderRadius:12, fontSize:14, fontWeight:800, cursor:posting?"default":"pointer", marginTop:8 }}>
                {posting ? "Posting..." : "Post Request"}
              </button>
            )}
            <button onClick={()=>{ setShowForm(false); setFormError(""); setTargetProvider(null); setPayNow(false); }} style={{ width:"100%", padding:11, marginTop:8, background:"transparent", border:"none", color:T.textMuted, fontSize:13, cursor:"pointer" }}>Cancel</button>
          </div>
        </div>
      )}

      {viewReq && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.5)", zIndex:100, display:"flex", alignItems:"flex-end" }} onClick={()=>setViewReq(null)}>
          <div style={{ background:"#fff", borderRadius:"20px 20px 0 0", padding:20, width:"100%", maxHeight:"80vh", overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:6 }}>
              <div style={{ fontWeight:800, fontSize:17, color:T.text }}>{viewReq.title}</div>
              <Pill color={
                viewReq.status==="open"?T.primary : viewReq.status==="accepted"?T.accentDark : viewReq.status==="delivered"?T.accentDark : T.success
              } bg={
                viewReq.status==="open"?T.primarySoft : viewReq.status==="accepted"?T.accentSoft : viewReq.status==="delivered"?T.accentSoft : T.successSoft
              }>{viewReq.status}</Pill>
            </div>
            <div style={{ fontSize:13, color:T.textMuted, marginBottom:14 }}>{catLabel(viewReq.category)} · Ksh {(viewReq.offered_fee||0).toLocaleString()}</div>
            {viewReq.description && <div style={{ fontSize:13, color:T.text, marginBottom:10, lineHeight:1.5 }}>{viewReq.description}</div>}
            <div style={{ fontSize:13, color:T.textMid, marginBottom:6 }}>📍 {viewReq.location}</div>
            {viewReq.status!=="open" && (viewReq.provider_name || viewReq.provider_phone) && (
              <div style={{ fontSize:13, color:T.text, marginTop:6 }}>Provider: {viewReq.provider_name||viewReq.provider_phone}</div>
            )}
            {viewReq.provider_phone && viewReq.status!=="open" && (
              <div style={{ display:"flex", gap:8, marginTop:10 }}>
                <button onClick={()=>{ setChatReq(viewReq); setViewReq(null); }} style={{ flex:1, padding:11, background:T.primarySoft, color:T.primary, border:"none", borderRadius:11, fontSize:14, fontWeight:700, cursor:"pointer" }}>
                  💬 Chat
                </button>
                <a href={`tel:${viewReq.provider_phone}`} style={{ flex:1, textAlign:"center", padding:11, background:T.successSoft, color:T.success, border:"none", borderRadius:11, fontSize:14, fontWeight:700, textDecoration:"none" }}>
                  📞 Call
                </a>
              </div>
            )}
            {viewReq.status==="delivered" && <NitumePin id={viewReq.id} mt={12} />}
            {viewReq.status==="open" && (
              <button onClick={()=>cancelNitumeRequest(viewReq.id)} disabled={cancelling}
                style={{ width:"100%", padding:13, marginTop:16, background:cancelling?T.border:"#FDECEA", color:"#B3261E", border:"1px solid #F5C2C0", borderRadius:12, fontSize:14, fontWeight:800, cursor:cancelling?"default":"pointer" }}>
                {cancelling ? "Cancelling..." : "Cancel This Request"}
              </button>
            )}
            <button onClick={()=>setViewReq(null)} style={{ width:"100%", padding:11, marginTop:8, background:"transparent", border:"none", color:T.textMuted, fontSize:13, cursor:"pointer" }}>Close</button>
          </div>
        </div>
      )}

      {chatReq && (
        <NitumeChatThread req={chatReq} currentPhone={phone} currentName={userName} onClose={()=>setChatReq(null)} />
      )}
    </div>
  );
}

// ─── MTUMBA POOL ─────────────────────────────────────────────────────────────
// Organizers (brokers / wholesalers) run pools, traders join, and the MONEY IS PAID
// OUTSIDE KaziApa straight to the organizer's till / paybill. KaziApa only keeps the records.
const POOL_ST = {
  open:       { l:"Gathering orders", c:T.primary,    bg:T.primarySoft },
  collecting: { l:"Payments open",    c:T.accentDark, bg:T.accentSoft },
  ordered:    { l:"Bales ordered",    c:T.primary,    bg:T.primarySoft },
  completed:  { l:"Completed",        c:T.success,    bg:T.successSoft },
  cancelled:  { l:"Cancelled",        c:T.coral,      bg:T.coralSoft },
};
const POOL_MEM_ST = {
  joined:         { l:"Joined",                 c:T.primary,    bg:T.primarySoft },
  paid_submitted: { l:"Waiting for confirmation", c:T.accentDark, bg:T.accentSoft },
  paid:           { l:"Payment confirmed",      c:T.success,    bg:T.successSoft },
  disputed:       { l:"Payment problem",        c:T.coral,      bg:T.coralSoft },
  collected:      { l:"Collected",              c:T.success,    bg:T.successSoft },
  cancelled:      { l:"Cancelled",              c:T.textMuted,  bg:T.surface },
  refunded:       { l:"Refunded",               c:T.textMuted,  bg:T.surface },
};
const POOL_PAY_METHODS = { till:"Buy Goods Till", paybill:"Paybill", pochi:"Pochi la Biashara", send:"Send money (phone)", bank:"Bank account" };
const poolD9 = (x)=>String(x||"").replace(/\D/g,"").slice(-9);
const poolMoney = (n)=>"KSh "+Number(n||0).toLocaleString("en-KE");
const poolNum = (v)=>parseInt(String(v||"").replace(/\D/g,""),10)||0;
const poolPlace = (m)=>String((m.name||"")+(m.town?", "+m.town:(m.county?", "+m.county:""))).slice(0,80);
function poolDaysLeft(d) {
  const n = Math.ceil((new Date(d)-Date.now())/86400000);
  if(isNaN(n)) return "";
  if(n<0) return "Deadline passed";
  if(n===0) return "Last day";
  return n+" day"+(n===1?"":"s")+" left";
}
function poolErr(error) {
  const m = String((error&&error.message)||"");
  if(/pool_wants/.test(m)) return "You already asked for this bale.";
  if((error&&error.code)==="23505" || /one_per_pool|duplicate key/i.test(m)) return "You already joined this pool.";
  if(/row-level security|permission denied/i.test(m)) return "You are not allowed to do that.";
  return (m.replace(/^.*?ERROR:\s*/,"").slice(0,160)) || "Something went wrong. Try again.";
}
async function poolNotify(phone, senderName, message) {
  try {
    await fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" },
      body:JSON.stringify({ token:getLoginToken(), phone, senderName, message }) });
  } catch(e) {}
}
function poolPayLine(p) {
  if(!p) return "";
  if(p.method==="till") return "Buy Goods Till "+p.number;
  if(p.method==="paybill") return "Paybill "+p.number+(p.account_ref?" · Account: "+p.account_ref:"");
  if(p.method==="pochi") return "Pochi la Biashara "+p.number;
  if(p.method==="send") return "Send money to "+p.number;
  return "Bank: "+p.number;
}
// Organizer downloads: a CSV file that opens in Excel or Google Sheets
const poolCsvCell = (v)=>{ let t=String(v??""); if(/^\s*[=+\-@]/.test(t)) t="'"+t; return '"'+t.replace(/"/g,'""')+'"'; };
const poolPhone = (p)=>{ const d=poolD9(p); return d.length===9 ? `0${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6)}` : ""; };
const poolDate = (iso)=>iso ? new Date(iso).toLocaleDateString("en-KE",{ day:"numeric",month:"short",year:"numeric" }) : "";
const POOL_ORDER_HEAD = ["Pool","Category","Pool status","Trader","Phone","Bales","Market","Stage","Details","Order status","Amount due (KSh)","Trader says paid (KSh)","M-Pesa code","Joined on"];
const poolOrderRows = (pool, cat, list)=>list.map(m=>[
  pool.title, cat?cat.name:"", (POOL_ST[pool.status]||{}).l, m.member_name, poolPhone(m.member_phone), m.qty,
  m.market_text, m.stage, m.specs, (POOL_MEM_ST[m.status]||{}).l, m.status==="cancelled"?0:m.qty*pool.price_per_bale,
  m.paid_amount, m.mpesa_code, poolDate(m.created_at)
]);
async function poolDownload(filename, rows, showToast) {
  const csv = "\uFEFF"+rows.map(r=>r.map(poolCsvCell).join(",")).join("\r\n");
  const name = filename.replace(/[^a-z0-9]+/gi,"-").replace(/^-+|-+$/g,"").toLowerCase()+"-"+new Date().toISOString().slice(0,10)+".csv";
  try {
    const file = new File([csv], name, { type:"text/csv" });
    if(navigator.canShare && navigator.canShare({ files:[file] })) {
      await navigator.share({ files:[file], title:name });
      return;
    }
  } catch(e) { if(e && e.name==="AbortError") return; }
  try {
    const url = URL.createObjectURL(new Blob([csv], { type:"text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 30000);
    showToast("Downloaded ✅ Check your Downloads folder");
  } catch(e) { showToast("Could not download on this phone","error"); }
}

function PoolChip({ st }) {
  return <span style={{ background:st.bg,color:st.c,fontSize:10,fontWeight:700,padding:"3px 9px",borderRadius:20,whiteSpace:"nowrap" }}>{st.l}</span>;
}
function PoolBar({ joined, target }) {
  const pct = Math.min(100, Math.round((joined||0)*100/(target||1)));
  return (
    <div>
      <div style={{ height:8,background:T.border,borderRadius:8,overflow:"hidden" }}>
        <div style={{ width:pct+"%",height:"100%",background:pct>=100?T.success:T.primary,borderRadius:8 }} />
      </div>
      <div style={{ fontSize:11,color:T.textMuted,marginTop:4 }}>{joined||0} of {target} bales</div>
    </div>
  );
}
function PoolMoneyNote() {
  return (
    <div style={{ background:T.accentSoft,border:`1px solid ${T.accent}55`,borderRadius:12,padding:"10px 12px",fontSize:12,color:T.textMid,lineHeight:1.5,marginBottom:12 }}>
      <b>KaziApa does not collect or hold any money.</b> You pay the organizer directly, only after the price is final. Check the organizer before you pay.
    </div>
  );
}
function PoolSheetShell({ title, onClose, children }) {
  return (
    <div onClick={onClose} style={{ position:"fixed",left:0,right:0,top:0,bottom:0,background:T.overlay,zIndex:400,display:"flex",alignItems:"flex-end" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:T.card,width:"100%",maxWidth:430,margin:"0 auto",maxHeight:"90vh",overflowY:"auto",borderRadius:"20px 20px 0 0",padding:"18px 16px 28px",boxSizing:"border-box" }}>
        <div style={{ display:"flex",alignItems:"center",marginBottom:12 }}>
          <div style={{ flex:1,fontWeight:800,fontSize:16,color:T.text }}>{title}</div>
          <div onClick={onClose} style={{ fontSize:22,color:T.textMuted,cursor:"pointer",padding:"0 4px" }}>✕</div>
        </div>
        {children}
      </div>
    </div>
  );
}
const poolInput = { width:"100%",padding:"11px 13px",borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,color:T.text,boxSizing:"border-box",background:T.card,outline:"none" };
const poolSmallBtn = (bg,color)=>({ background:bg,color,border:"none",borderRadius:9,padding:"8px 12px",fontSize:12,fontWeight:700,cursor:"pointer" });

function PoolCard({ pool, cat, mineRow, onOpen }) {
  const st = POOL_ST[pool.status] || POOL_ST.open;
  return (
    <div onClick={onOpen} style={{ background:T.card,borderRadius:16,padding:14,marginBottom:10,border:`1px solid ${T.border}`,cursor:"pointer" }}>
      <div style={{ display:"flex",gap:8,alignItems:"flex-start" }}>
        <div style={{ flex:1,minWidth:0 }}>
          <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{pool.title}</div>
          <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{cat?cat.grp+" · ":""}{pool.grade||"Any grade"}</div>
        </div>
        <PoolChip st={st} />
      </div>
      <div style={{ display:"flex",alignItems:"baseline",gap:6,margin:"10px 0 8px" }}>
        <div style={{ fontWeight:800,fontSize:20,color:T.primary }}>{poolMoney(pool.price_per_bale)}</div>
        <div style={{ fontSize:12,color:T.textMuted }}>per bale</div>
      </div>
      <PoolBar joined={pool.joined_bales} target={pool.target_bales} />
      <div style={{ display:"flex",justifyContent:"space-between",fontSize:11,color:T.textMuted,marginTop:8 }}>
        <span>By {pool.organizer_name}</span>
        <span>{pool.status==="open"?poolDaysLeft(pool.deadline):POOL_ST[pool.status].l}</span>
      </div>
      {mineRow && mineRow.status!=="cancelled" && (
        <div style={{ marginTop:8,fontSize:12,fontWeight:700,color:T.success }}>✓ You joined with {mineRow.qty} bale{mineRow.qty===1?"":"s"}</div>
      )}
    </div>
  );
}

function PoolJoinSheet({ pool, cat, mineRow, phone, name, onClose, onDone, showToast }) {
  const [qty, setQty] = useState("1");
  const [mkId, setMkId] = useState(null);
  const [mkPlace, setMkPlace] = useState("");
  const [mkCustom, setMkCustom] = useState("");
  const [stage, setStage] = useState("");
  const [specs, setSpecs] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const q = poolNum(qty);
  const market = mkId ? mkPlace : mkCustom.trim();
  const joined = mineRow && mineRow.status!=="cancelled" && mineRow.status!=="refunded";
  async function join() {
    if(busy) return;
    if(q<1 || q>100) { setMsg("Enter how many bales you want (1 to 100)."); return; }
    if(market.length<2) { setMsg("Choose your market or area, or type it if it is not listed."); return; }
    if(stage.trim().length<2) { setMsg("Tell us where you will collect (stage or town)."); return; }
    setBusy(true); setMsg("");
    const { error } = await sb.from("pool_members").insert({ pool_id:pool.id, member_phone:phone, member_name:name, qty:q, specs:specs.trim()||null, market_text:market.slice(0,80), stage:stage.trim() });
    setBusy(false);
    if(error) { setMsg(poolErr(error)); return; }
    poolNotify(pool.organizer_phone, name, `🧺 ${name} joined "${pool.title}" for ${q} bale${q===1?"":"s"}.`);
    showToast("You joined the pool ✅");
    onDone();
  }
  return (
    <PoolSheetShell title={pool.title} onClose={onClose}>
      <div style={{ fontSize:12,color:T.textMuted,marginBottom:10 }}>{cat?cat.name+" · ":""}{pool.grade||"Any grade"} · by {pool.organizer_name}</div>
      <div style={{ display:"flex",alignItems:"baseline",gap:6,marginBottom:8 }}>
        <div style={{ fontWeight:800,fontSize:24,color:T.primary }}>{poolMoney(pool.price_per_bale)}</div>
        <div style={{ fontSize:12,color:T.textMuted }}>per bale · {poolDaysLeft(pool.deadline)}</div>
      </div>
      <PoolBar joined={pool.joined_bales} target={pool.target_bales} />
      {pool.description && <div style={{ fontSize:13,color:T.textMid,marginTop:12,lineHeight:1.5 }}>{pool.description}</div>}
      {pool.delivery_note && <div style={{ fontSize:12,color:T.textMid,marginTop:8 }}>🚚 {pool.delivery_note}</div>}
      <div style={{ height:14 }} />
      <PoolMoneyNote />
      {joined ? (
        <div style={{ textAlign:"center",padding:"10px 0",fontSize:14,fontWeight:700,color:T.success }}>✓ You already joined. Open “My orders” to follow it.</div>
      ) : pool.status!=="open" ? (
        <div style={{ textAlign:"center",padding:"10px 0",fontSize:14,color:T.textMuted }}>This pool is closed to new members.</div>
      ) : (
        <>
          <Field label="How many bales?" value={qty} onChange={v=>setQty(v.replace(/\D/g,"").slice(0,3))} type="tel" placeholder="e.g. 2" />
          <MarketPicker marketId={mkId} marketName={mkPlace} label="Your market or area" onPick={(id,name,m)=>{ setMkId(id); setMkPlace(id?poolPlace(m||{ name }):""); if(id && !stage.trim()) setStage(name); }} />
          {!mkId && <Field label="Market not in the list? Type it here" value={mkCustom} onChange={v=>setMkCustom(v.slice(0,80))} placeholder="e.g. Kibuye, Kisumu" />}
          <Field label="Where will you collect?" value={stage} onChange={setStage} placeholder="e.g. Kibuye stage" />
          <Field label="Size, grade or other details (optional)" value={specs} onChange={setSpecs} placeholder="e.g. sizes 4–12, plain only" rows={2} />
          <div style={{ fontSize:12,color:T.textMuted,marginBottom:10,lineHeight:1.5 }}>
            Estimated total: <b style={{ color:T.text }}>{poolMoney(q*pool.price_per_bale)}</b>. The organizer can see your name and phone number to complete your order. Other traders cannot.
          </div>
          {msg && <div role="alert" style={{ color:T.coral,fontSize:13,fontWeight:600,marginBottom:10 }}>{msg}</div>}
          <Btn onClick={join} disabled={busy}>{busy?"Joining…":"Join this pool"}</Btn>
        </>
      )}
    </PoolSheetShell>
  );
}

function PoolMineCard({ row, pool, phone, name, onChat, reload, showToast }) {
  const [open, setOpen] = useState(false);
  const [pay, setPay] = useState(null);
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState(String(row.qty*pool.price_per_bale));
  const [busy, setBusy] = useState(false);
  const st = POOL_MEM_ST[row.status] || POOL_MEM_ST.joined;
  const total = row.qty*pool.price_per_bale;
  const canPay = pool.status==="collecting" && (row.status==="joined" || row.status==="disputed");
  useEffect(()=>{
    if(!open || pay!==null) return;
    if(!["collecting","ordered","completed"].includes(pool.status)) return;
    sb.from("pool_pay").select("*").eq("pool_id",pool.id).maybeSingle().then(({ data })=>setPay(data||false));
  },[open]);
  async function submit() {
    if(busy) return;
    const c = code.trim().toUpperCase().replace(/\s/g,"");
    if(!/^[A-Z0-9]{10}$/.test(c)) { showToast("Enter the 10-character M-Pesa code from your payment message","error"); return; }
    const amt = poolNum(amount);
    if(amt<1) { showToast("Enter the amount you paid","error"); return; }
    setBusy(true);
    const { error } = await sb.rpc("pool_submit_payment", { p_member:row.id, p_code:c, p_amount:amt });
    setBusy(false);
    if(error) { showToast(poolErr(error),"error"); return; }
    poolNotify(pool.organizer_phone, name, `💰 ${name} paid ${poolMoney(amt)} for "${pool.title}" (code ${c}). Please confirm.`);
    showToast("Sent. The organizer will confirm your payment ✅");
    setCode(""); reload();
  }
  async function leave() {
    const ok = await askConfirm("Leave this pool? You can join again while it is still open.", { okLabel:"Leave pool" });
    if(!ok) return;
    const { error } = await sb.rpc("pool_leave", { p_member:row.id });
    if(error) { showToast(poolErr(error),"error"); return; }
    showToast("You left the pool"); reload();
  }
  return (
    <div style={{ background:T.card,borderRadius:16,padding:14,marginBottom:10,border:`1px solid ${T.border}` }}>
      <div onClick={()=>setOpen(!open)} style={{ cursor:"pointer" }}>
        <div style={{ display:"flex",gap:8,alignItems:"flex-start" }}>
          <div style={{ flex:1,minWidth:0 }}>
            <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{pool.title}</div>
            <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{row.qty} bale{row.qty===1?"":"s"} × {poolMoney(pool.price_per_bale)} = <b style={{ color:T.text }}>{poolMoney(total)}</b></div>
          </div>
          <PoolChip st={st} />
        </div>
        <div style={{ fontSize:11,color:T.textMuted,marginTop:6 }}>Pool: {POOL_ST[pool.status].l} · {pool.joined_bales}/{pool.target_bales} bales</div>
      </div>
      {open && (
        <div style={{ marginTop:12,borderTop:`1px solid ${T.border}`,paddingTop:12 }}>
          {row.specs && <div style={{ fontSize:12,color:T.textMid,marginBottom:6 }}>Details: {row.specs}</div>}
          <div style={{ fontSize:12,color:T.textMid,marginBottom:10 }}>Market: {row.market_text||"—"} · Collect at: {row.stage||"—"}</div>
          {row.status==="joined" && pool.status==="open" && <div style={{ fontSize:13,color:T.textMid,marginBottom:10,lineHeight:1.5 }}>Waiting for the pool to fill. The organizer will open payments when the price is final.</div>}
          {row.status==="joined" && pool.status==="collecting" && <div style={{ fontSize:13,color:T.textMid,marginBottom:10 }}>Payments are open. Pay the organizer below, then send the M-Pesa code.</div>}
          {row.status==="paid_submitted" && <div style={{ fontSize:13,color:T.textMid,marginBottom:10 }}>Code {row.mpesa_code} sent. Waiting for the organizer to confirm.</div>}
          {row.status==="paid" && <div style={{ fontSize:13,color:T.success,fontWeight:700,marginBottom:10 }}>Payment confirmed ✅. The organizer will tell you when the bales arrive.</div>}
          {row.status==="disputed" && <div style={{ fontSize:13,color:T.coral,marginBottom:10,lineHeight:1.5 }}>The organizer could not confirm your payment. {row.pay_note||""} Check with them in chat{canPay?", or send the correct code below":""}.</div>}
          {canPay && (
            <div style={{ background:T.surface,borderRadius:12,padding:12,marginBottom:10 }}>
              <PoolMoneyNote />
              {pay===null && <div style={{ fontSize:12,color:T.textMuted }}>Loading payment details…</div>}
              {pay===false && <div style={{ fontSize:12,color:T.coral }}>Payment details are not available yet. Ask the organizer in chat.</div>}
              {pay && (
                <>
                  <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{poolPayLine(pay)}</div>
                  <div style={{ fontSize:12,color:T.textMid,marginTop:2 }}>Name: {pay.account_name}</div>
                  {pay.instructions && <div style={{ fontSize:12,color:T.textMid,marginTop:2 }}>{pay.instructions}</div>}
                  <div style={{ fontSize:13,color:T.text,margin:"8px 0" }}>Pay <b>{poolMoney(total)}</b></div>
                  <button onClick={()=>{ try{ navigator.clipboard.writeText(pay.number); showToast("Number copied"); }catch(e){} }} style={poolSmallBtn(T.primarySoft,T.primary)}>Copy number</button>
                  <div style={{ height:12 }} />
                  <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:6 }}>M-Pesa code (from your message)</label>
                  <input value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10))} placeholder="e.g. SHK7X2L9QP" style={{ ...poolInput,letterSpacing:1,marginBottom:10 }} />
                  <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:6 }}>Amount you paid (KSh)</label>
                  <input value={amount} onChange={e=>setAmount(e.target.value.replace(/\D/g,"").slice(0,8))} type="tel" style={{ ...poolInput,marginBottom:12 }} />
                  <Btn onClick={submit} disabled={busy}>{busy?"Sending…":"I have paid. Send code"}</Btn>
                </>
              )}
            </div>
          )}
          <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
            <button onClick={()=>onChat({ listing_id:`pool-${pool.id}`, listing_title:`Pool: ${pool.title}`.slice(0,60), buyer_phone:phone, buyer_name:name, seller_phone:pool.organizer_phone, seller_name:pool.organizer_name })} style={poolSmallBtn(T.primary,"#fff")}>💬 Chat with {pool.organizer_name}</button>
            {row.status==="joined" && <button onClick={leave} style={poolSmallBtn(T.coralSoft,T.coral)}>Leave pool</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function PoolPayFields({ f, set }) {
  return (
    <>
      <div style={{ marginBottom:14 }}>
        <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>How should traders pay you?</label>
        <select value={f.method} onChange={e=>set({ ...f, method:e.target.value })} style={poolInput}>
          {Object.keys(POOL_PAY_METHODS).map(k=><option key={k} value={k}>{POOL_PAY_METHODS[k]}</option>)}
        </select>
      </div>
      <Field label={f.method==="send"||f.method==="pochi"?"Phone number":f.method==="bank"?"Bank and account number":"Till / Paybill number"} value={f.number} onChange={v=>set({ ...f, number:v.slice(0,40) })} placeholder="e.g. 123456" />
      {f.method==="paybill" && <Field label="Account number (if any)" value={f.ref} onChange={v=>set({ ...f, ref:v.slice(0,40) })} placeholder="e.g. your name" />}
      <Field label="Name traders will see when paying" value={f.name} onChange={v=>set({ ...f, name:v.slice(0,80) })} placeholder="e.g. Araff Mtumba Bales" />
      <Field label="Payment note (optional)" value={f.note} onChange={v=>set({ ...f, note:v.slice(0,200) })} placeholder="e.g. Pay before Friday 6pm" rows={2} />
    </>
  );
}

function PoolNewSheet({ cats, startCat, startTitle, defaultName, phone, onClose, onDone, showToast }) {
  const [catId, setCatId] = useState(startCat||"");
  const [title, setTitle] = useState(startTitle||"");
  const [grade, setGrade] = useState("");
  const [price, setPrice] = useState("");
  const [target, setTarget] = useState("30");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [desc, setDesc] = useState("");
  const [pf, setPf] = useState({ method:"till", number:"", ref:"", name:defaultName||"", note:"" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const cat = cats.find(c=>c.id===catId);
  const minDate = new Date(Date.now()+86400000).toISOString().slice(0,10);
  const maxDate = new Date(Date.now()+119*86400000).toISOString().slice(0,10);
  async function save() {
    if(busy) return;
    const t = (title.trim() || (cat?cat.name+(grade.trim()?" "+grade.trim():""):"")).slice(0,80);
    if(!catId) { setMsg("Choose the bale category."); return; }
    if(cat && String(cat.name).startsWith("Other (") && title.trim().length<3) { setMsg("Type the bale name as the pool title."); return; }
    if(t.length<3) { setMsg("Give the pool a title."); return; }
    if(poolNum(price)<1) { setMsg("Enter the price per bale."); return; }
    if(poolNum(target)<1) { setMsg("Enter how many bales you need."); return; }
    if(!date || date<minDate || date>maxDate) { setMsg("Pick a deadline between tomorrow and 4 months from now."); return; }
    if(pf.number.trim().length<3 || pf.name.trim().length<2) { setMsg("Add your payment number and name."); return; }
    setBusy(true); setMsg("");
    const dl = new Date(date+"T23:59:00").toISOString();
    const { data, error } = await sb.from("pools").insert({
      organizer_phone:phone, organizer_name:defaultName||"Organizer", category_id:catId, title:t,
      grade:grade.trim()||null, description:desc.trim()||null, price_per_bale:poolNum(price),
      target_bales:poolNum(target), deadline:dl, delivery_note:note.trim()||null,
    }).select("id").single();
    if(error || !data) { setBusy(false); setMsg(poolErr(error)); return; }
    const pr = await sb.from("pool_pay").insert({ pool_id:data.id, method:pf.method, number:pf.number.trim(), account_ref:pf.ref.trim()||null, account_name:pf.name.trim(), instructions:pf.note.trim()||null });
    setBusy(false);
    // tell the traders who asked for this bale (the server checks you own the pool and only sends once)
    try { fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:getLoginToken(), action:"pool_opened", pool_id:data.id }) }).catch(()=>{}); } catch(e) {}
    if(pr.error) { showToast("Pool created, but payment details failed. Open the pool and add them.","error"); onDone(); return; }
    showToast("Pool created ✅ Traders who asked for this bale are being told.");
    onDone();
  }
  return (
    <PoolSheetShell title="New pool" onClose={onClose}>
      <div style={{ marginBottom:14 }}>
        <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Bale category</label>
        <select value={catId} onChange={e=>setCatId(e.target.value)} style={poolInput}>
          <option value="">Choose…</option>
          {cats.map(c=><option key={c.id} value={c.id}>{c.grp} · {c.name}</option>)}
        </select>
      </div>
      <Field label="Grade or quality" value={grade} onChange={v=>setGrade(v.slice(0,60))} placeholder="e.g. Grade A, cream" />
      <Field label="Pool title (optional)" value={title} onChange={v=>setTitle(v.slice(0,80))} placeholder={cat?cat.name:"Filled in from the category"} />
      <Field label="Price per bale (KSh)" value={price} onChange={v=>setPrice(v.replace(/\D/g,"").slice(0,6))} type="tel" placeholder="e.g. 17500" />
      <Field label="Bales needed in total" value={target} onChange={v=>setTarget(v.replace(/\D/g,"").slice(0,4))} type="tel" placeholder="e.g. 30" />
      <div style={{ marginBottom:14 }}>
        <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Join deadline</label>
        <input type="date" value={date} min={minDate} max={maxDate} onChange={e=>setDate(e.target.value)} style={poolInput} />
      </div>
      <Field label="Delivery or collection note (optional)" value={note} onChange={v=>setNote(v.slice(0,200))} placeholder="e.g. Delivered to Kibuye stage, stage fee KSh 100 extra" rows={2} />
      <Field label="About these bales (optional)" value={desc} onChange={v=>setDesc(v.slice(0,600))} placeholder="Origin, what is inside, why this price" rows={3} />
      <div style={{ fontWeight:800,fontSize:13,color:T.text,margin:"6px 0 10px" }}>Your payment details</div>
      <div style={{ fontSize:12,color:T.textMuted,marginBottom:10,lineHeight:1.5 }}>Traders see these only after they join and you open payments. KaziApa never receives the money.</div>
      <PoolPayFields f={pf} set={setPf} />
      {msg && <div role="alert" style={{ color:T.coral,fontSize:13,fontWeight:600,marginBottom:10 }}>{msg}</div>}
      <Btn onClick={save} disabled={busy}>{busy?"Creating…":"Create pool"}</Btn>
    </PoolSheetShell>
  );
}

function PoolManageSheet({ pool, cat, members, phone, name, onChat, onClose, reload, showToast }) {
  const [pay, setPay] = useState(null);
  const [editPay, setEditPay] = useState(false);
  const [pf, setPf] = useState({ method:"till", number:"", ref:"", name:"", note:"" });
  const [editing, setEditing] = useState(false);
  const [ePrice, setEPrice] = useState(String(pool.price_per_bale));
  const [eTarget, setETarget] = useState(String(pool.target_bales));
  const [eDate, setEDate] = useState(String(pool.deadline).slice(0,10));
  const [busy, setBusy] = useState(false);
  const live = members.filter(m=>!["cancelled","refunded"].includes(m.status));
  const dead = members.filter(m=>["cancelled","refunded"].includes(m.status));
  const expected = live.reduce((s,m)=>s+m.qty*pool.price_per_bale,0);
  const confirmed = members.filter(m=>["paid","collected"].includes(m.status)).reduce((s,m)=>s+m.qty*pool.price_per_bale,0);
  const st = POOL_ST[pool.status];
  function loadPay() {
    sb.from("pool_pay").select("*").eq("pool_id",pool.id).maybeSingle().then(({ data })=>{
      setPay(data||false);
      if(data) setPf({ method:data.method, number:data.number, ref:data.account_ref||"", name:data.account_name, note:data.instructions||"" });
    });
  }
  useEffect(()=>{ loadPay(); },[pool.id]);
  async function savePay() {
    if(pf.number.trim().length<3 || pf.name.trim().length<2) { showToast("Add your payment number and name","error"); return; }
    setBusy(true);
    const row = { method:pf.method, number:pf.number.trim(), account_ref:pf.ref.trim()||null, account_name:pf.name.trim(), instructions:pf.note.trim()||null };
    const r = pay ? await sb.from("pool_pay").update(row).eq("pool_id",pool.id) : await sb.from("pool_pay").insert({ pool_id:pool.id, ...row });
    setBusy(false);
    if(r.error) { showToast(poolErr(r.error),"error"); return; }
    showToast("Payment details saved ✅"); setEditPay(false); loadPay();
  }
  async function saveEdit() {
    const price = poolNum(ePrice), target = poolNum(eTarget);
    if(price<1 || target<1) { showToast("Check the price and target","error"); return; }
    setBusy(true);
    const { error } = await sb.from("pools").update({ price_per_bale:price, target_bales:target, deadline:new Date(eDate+"T23:59:00").toISOString() }).eq("id",pool.id);
    setBusy(false);
    if(error) { showToast(poolErr(error),"error"); return; }
    showToast("Pool updated ✅"); setEditing(false); reload();
  }
  async function moveTo(next) {
    let text;
    if(next==="collecting") text = `Open payments at ${poolMoney(pool.price_per_bale)} per bale? The price is locked after this and ${live.filter(m=>m.status==="joined").length} member(s) will be told to pay you.`;
    else if(next==="ordered") text = "Mark the bales as ordered from your supplier?";
    else if(next==="completed") text = "Mark this pool as completed?";
    else text = "Cancel this pool? Members who have not paid are cancelled. Anyone who already paid must be refunded by you.";
    const ok = await askConfirm(text, { okLabel: next==="cancelled"?"Cancel pool":"Yes" });
    if(!ok) return;
    setBusy(true);
    const { error } = await sb.from("pools").update({ status:next }).eq("id",pool.id);
    setBusy(false);
    if(error) { showToast(poolErr(error),"error"); return; }
    const msg = next==="collecting" ? `💰 Payments are open for "${pool.title}". Open Mtumba Pool → My orders to pay.` : next==="cancelled" ? `The pool "${pool.title}" was cancelled by the organizer.` : null;
    if(msg) live.filter(m=>m.status==="joined").forEach(m=>poolNotify(m.member_phone, pool.organizer_name, msg));
    showToast("Pool updated ✅"); reload();
  }
  async function setMember(m, to) {
    let note = null;
    if(to==="disputed") {
      note = await askPrompt("Why can't you confirm it? The trader will see this.", { okLabel:"Dispute" });
      if(note===null) return;
    }
    if(to==="refunded") { const ok = await askConfirm("Record that you have refunded this trader outside KaziApa?", { okLabel:"Yes, refunded" }); if(!ok) return; }
    const { error } = await sb.rpc("pool_organizer_set", { p_member:m.id, p_status:to, p_note:note });
    if(error) { showToast(poolErr(error),"error"); return; }
    const txt = to==="paid" ? `✅ Your payment for "${pool.title}" is confirmed.` : to==="disputed" ? `⚠️ Problem with your payment for "${pool.title}". Open Mtumba Pool → My orders.` : to==="refunded" ? `💸 Refund recorded for "${pool.title}".` : null;
    if(txt) poolNotify(m.member_phone, pool.organizer_name, txt);
    reload();
  }
  function copyList() {
    const paid = members.filter(m=>["paid","collected"].includes(m.status));
    if(!paid.length) { showToast("No confirmed payments yet","error"); return; }
    const lines = paid.map((m,i)=>`${i+1}. ${m.member_name} (${m.member_phone}) · ${m.qty} bale${m.qty===1?"":"s"} · ${m.stage||m.market_text||""}${m.specs?" · "+m.specs:""}`);
    const txt = `${pool.title}: ${paid.reduce((s,m)=>s+m.qty,0)} bales paid\n`+lines.join("\n");
    try { navigator.clipboard.writeText(txt); showToast("Order list copied"); } catch(e) { showToast("Could not copy","error"); }
  }
  const act = (bg,c)=>poolSmallBtn(bg,c);
  const unpaid = live.filter(m=>m.status==="joined");
  async function remindUnpaid() {
    const ok = await askConfirm(`Send a payment reminder to ${unpaid.length} trader${unpaid.length===1?"":"s"}?`, { okLabel:"Send" });
    if(!ok) return;
    unpaid.forEach(m=>poolNotify(m.member_phone, pool.organizer_name, `⏰ Reminder: payment for "${pool.title}" is due. Open Mtumba Pool → My orders to pay.`));
    showToast("Reminders sent");
  }
  return (
    <PoolSheetShell title={pool.title} onClose={onClose}>
      <div style={{ display:"flex",gap:8,alignItems:"center",marginBottom:10 }}>
        <PoolChip st={st} />
        <div style={{ fontSize:12,color:T.textMuted }}>{cat?cat.name:""} · {poolDaysLeft(pool.deadline)}</div>
      </div>
      <PoolBar joined={pool.joined_bales} target={pool.target_bales} />
      <div style={{ display:"flex",gap:8,margin:"12px 0" }}>
        <div style={{ flex:1,background:T.surface,borderRadius:12,padding:10 }}>
          <div style={{ fontSize:11,color:T.textMuted }}>Expected</div>
          <div style={{ fontWeight:800,fontSize:14,color:T.text }}>{poolMoney(expected)}</div>
        </div>
        <div style={{ flex:1,background:T.successSoft,borderRadius:12,padding:10 }}>
          <div style={{ fontSize:11,color:T.textMuted }}>Confirmed paid</div>
          <div style={{ fontWeight:800,fontSize:14,color:T.success }}>{poolMoney(confirmed)}</div>
        </div>
      </div>
      <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:14 }}>
        {pool.status==="open" && <button disabled={busy} onClick={()=>moveTo("collecting")} style={act(T.primary,"#fff")}>Open payments</button>}
        {pool.status==="collecting" && <button disabled={busy} onClick={()=>moveTo("ordered")} style={act(T.primary,"#fff")}>Mark bales ordered</button>}
        {pool.status==="ordered" && <button disabled={busy} onClick={()=>moveTo("completed")} style={act(T.success,"#fff")}>Mark completed</button>}
        {pool.status==="open" && <button onClick={()=>setEditing(!editing)} style={act(T.primarySoft,T.primary)}>Edit price / target</button>}
        {!["completed","cancelled"].includes(pool.status) && <button disabled={busy} onClick={()=>moveTo("cancelled")} style={act(T.coralSoft,T.coral)}>Cancel pool</button>}
        <button onClick={copyList} style={act(T.surface,T.textMid)}>Copy paid order list</button>
      </div>
      {editing && (
        <div style={{ background:T.surface,borderRadius:12,padding:12,marginBottom:14 }}>
          <Field label="Price per bale (KSh)" value={ePrice} onChange={v=>setEPrice(v.replace(/\D/g,"").slice(0,6))} type="tel" />
          <Field label="Bales needed" value={eTarget} onChange={v=>setETarget(v.replace(/\D/g,"").slice(0,4))} type="tel" />
          <div style={{ marginBottom:12 }}>
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Join deadline</label>
            <input type="date" value={eDate} onChange={e=>setEDate(e.target.value)} style={poolInput} />
          </div>
          <Btn onClick={saveEdit} disabled={busy}>Save changes</Btn>
        </div>
      )}
      <div style={{ background:T.surface,borderRadius:12,padding:12,marginBottom:14 }}>
        <div style={{ display:"flex",alignItems:"center" }}>
          <div style={{ flex:1,fontWeight:800,fontSize:13,color:T.text }}>Payment details</div>
          <button onClick={()=>setEditPay(!editPay)} style={act(T.primarySoft,T.primary)}>{editPay?"Close":pay?"Edit":"Add"}</button>
        </div>
        {!editPay && pay && <div style={{ fontSize:13,color:T.textMid,marginTop:6 }}>{poolPayLine(pay)} · {pay.account_name}</div>}
        {!editPay && pay===false && <div style={{ fontSize:13,color:T.coral,marginTop:6 }}>Not added yet. You need them before you can open payments.</div>}
        {editPay && (
          <div style={{ marginTop:10 }}>
            <PoolPayFields f={pf} set={setPf} />
            <Btn onClick={savePay} disabled={busy}>Save payment details</Btn>
          </div>
        )}
      </div>
      {live.length>0 && (()=>{ const by={}; live.forEach(m=>{ const k=m.market_text||"Not given"; by[k]=(by[k]||0)+m.qty; });
        return <div style={{ fontSize:12,color:T.textMid,marginBottom:10,lineHeight:1.6 }}>By market: {Object.keys(by).map(k=>`${k} (${by[k]})`).join(" · ")}</div>; })()}
      <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>Members ({live.length})</div>
      {live.length===0 && <div style={{ fontSize:13,color:T.textMuted,marginBottom:10 }}>Nobody has joined yet.</div>}
      {members.length>0 && (
        <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:10 }}>
          <button onClick={()=>poolDownload(pool.title, [POOL_ORDER_HEAD, ...poolOrderRows(pool,cat,members)], showToast)} style={act(T.primarySoft,T.primary)}>⬇️ Download this pool</button>
          {pool.status==="collecting" && unpaid.length>0 && <button onClick={remindUnpaid} style={act(T.primarySoft,T.primary)}>⏰ Remind unpaid ({unpaid.length})</button>}
        </div>
      )}
      {live.map(m=>{
        const ms = POOL_MEM_ST[m.status]||POOL_MEM_ST.joined;
        const due = m.qty*pool.price_per_bale;
        const mismatch = m.status==="paid_submitted" && m.paid_amount!==due;
        return (
          <div key={m.id} style={{ border:`1px solid ${T.border}`,borderRadius:12,padding:12,marginBottom:8 }}>
            <div style={{ display:"flex",gap:8,alignItems:"flex-start" }}>
              <div style={{ flex:1,minWidth:0 }}>
                <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{m.member_name} · {m.qty} bale{m.qty===1?"":"s"}</div>
                <div style={{ fontSize:12,color:T.textMid,marginTop:2 }}>{m.member_phone} · {m.market_text||"—"} · collect: {m.stage||"—"}</div>
                {m.specs && <div style={{ fontSize:12,color:T.textMid,marginTop:2 }}>Wants: {m.specs}</div>}
                <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>Due: {poolMoney(due)}</div>
              </div>
              <PoolChip st={ms} />
            </div>
            {m.status==="paid_submitted" && (
              <div style={{ background:mismatch?T.coralSoft:T.accentSoft,borderRadius:10,padding:"8px 10px",marginTop:8,fontSize:12,color:T.text }}>
                Code <b>{m.mpesa_code}</b> · says paid {poolMoney(m.paid_amount)}{mismatch?` (expected ${poolMoney(due)})`:""}. Check it in your M-Pesa messages before you confirm.
              </div>
            )}
            {m.status==="disputed" && m.pay_note && <div style={{ fontSize:12,color:T.coral,marginTop:6 }}>{m.pay_note}</div>}
            <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginTop:8 }}>
              <button onClick={()=>onChat({ listing_id:`pool-${pool.id}`, listing_title:`Pool: ${pool.title}`.slice(0,60), buyer_phone:m.member_phone, buyer_name:m.member_name, seller_phone:pool.organizer_phone, seller_name:pool.organizer_name })} style={act(T.primarySoft,T.primary)}>💬 Chat</button>
              <a href={"https://wa.me/254"+poolD9(m.member_phone)} target="_blank" rel="noreferrer" style={{ ...act(T.successSoft,T.success),textDecoration:"none",display:"inline-block" }}>WhatsApp</a>
              {m.status==="paid_submitted" && <button onClick={()=>setMember(m,"paid")} style={act(T.success,"#fff")}>Confirm payment</button>}
              {(m.status==="paid_submitted"||m.status==="paid") && <button onClick={()=>setMember(m,"disputed")} style={act(T.coralSoft,T.coral)}>Problem</button>}
              {m.status==="paid" && <button onClick={()=>setMember(m,"collected")} style={act(T.success,"#fff")}>Mark collected</button>}
              {["paid","disputed","collected"].includes(m.status) && <button onClick={()=>setMember(m,"refunded")} style={act(T.surface,T.textMid)}>Refunded</button>}
              {(m.status==="joined"||m.status==="disputed") && <button onClick={()=>setMember(m,"cancelled")} style={act(T.surface,T.textMuted)}>Remove</button>}
            </div>
          </div>
        );
      })}
      {dead.length>0 && <div style={{ fontSize:12,color:T.textMuted,marginTop:6 }}>{dead.length} cancelled or refunded: {dead.map(m=>m.member_name).join(", ")}</div>}
    </PoolSheetShell>
  );
}

function PoolWantSheet({ want, phone, name, onClose, onDone, showToast }) {
  const [qty, setQty] = useState("1");
  const [mkId, setMkId] = useState(null);
  const [mkPlace, setMkPlace] = useState("");
  const [mkCustom, setMkCustom] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const market = mkId ? mkPlace : mkCustom.trim();
  async function save() {
    if(busy) return;
    const q = poolNum(qty);
    if(q<1 || q>100) { setMsg("Enter how many bales you want (1 to 100)."); return; }
    if(market.length<2) { setMsg("Choose your market or area, or type it if it is not listed."); return; }
    setBusy(true); setMsg("");
    const base = { member_phone:phone, member_name:name, qty:q, market_text:market.slice(0,80), note:note.trim()||null };
    const row = want.cid ? { ...base, category_id:want.cid } : { ...base, item_text:String(want.text).slice(0,80) };
    const { error } = await sb.from("pool_wants").insert(row);
    setBusy(false);
    if(error) { setMsg(poolErr(error)); return; }
    showToast("Request saved ✅ You can see it under My orders");
    onDone();
  }
  return (
    <PoolSheetShell title="Request this bale" onClose={onClose}>
      <div style={{ fontWeight:800,fontSize:16,color:T.primary,marginBottom:6 }}>{want.label}</div>
      <div style={{ fontSize:12,color:T.textMuted,marginBottom:14,lineHeight:1.5 }}>No pool for this bale yet. Tell us how many bales and where you are. Organizers see how many traders want it, and can open a pool.</div>
      <Field label="How many bales?" value={qty} onChange={v=>setQty(v.replace(/\D/g,"").slice(0,3))} type="tel" placeholder="e.g. 2" />
      <MarketPicker marketId={mkId} marketName={mkPlace} label="Your market or area" onPick={(id,n,m)=>{ setMkId(id); setMkPlace(id?poolPlace(m||{ name:n }):""); }} />
      {!mkId && <Field label="Market not in the list? Type it here" value={mkCustom} onChange={v=>setMkCustom(v.slice(0,80))} placeholder="e.g. Kibuye, Kisumu" />}
      <Field label="Size, grade or other details (optional)" value={note} onChange={v=>setNote(v.slice(0,200))} placeholder="e.g. sizes S to L, plain colours" rows={2} />
      {msg && <div role="alert" style={{ color:T.coral,fontSize:13,fontWeight:600,marginBottom:10 }}>{msg}</div>}
      <Btn onClick={save} disabled={busy}>{busy?"Saving…":"Save request"}</Btn>
    </PoolSheetShell>
  );
}

function MtumbaPoolScreen({ phone, userName, showToast, onBack, onChat }) {
  const [tab, setTab] = useState("browse");
  const [cats, setCats] = useState([]);
  const [pools, setPools] = useState([]);
  const [members, setMembers] = useState([]);
  const [wants, setWants] = useState([]);
  const [demand, setDemand] = useState([]);
  const [isOrg, setIsOrg] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [catId, setCatId] = useState("");
  const [joinPool, setJoinPool] = useState(null);
  const [managePool, setManagePool] = useState(null);
  const [newPool, setNewPool] = useState(null);
  const [wantFor, setWantFor] = useState(null);
  const me = poolD9(phone);
  const name = userName || "Trader";

  async function load() {
    setErr("");
    const [c,p,m,o,w] = await Promise.all([
      sb.from("bale_categories").select("id,name,grp,synonyms").order("sort"),
      sb.from("pools").select("*").order("created_at",{ ascending:false }).limit(200),
      sb.from("pool_members").select("*").order("created_at",{ ascending:false }).limit(1000),
      sb.from("pool_organizers").select("phone,display_name").limit(1),
      sb.from("pool_wants").select("id,category_id,item_text,qty,market_text,created_at").order("created_at",{ ascending:false }),
    ]);
    if(c.error || p.error || m.error) { setErr("Could not load Mtumba Pool. Check your connection and try again."); setLoading(false); return; }
    setCats(c.data||[]); setPools(p.data||[]); setMembers(m.data||[]); setWants(w.data||[]);
    const org = !o.error && (o.data||[]).length>0;
    setIsOrg(org);
    if(org) setOrgName(o.data[0].display_name||"");
    if(org) { const d = await sb.rpc("pool_want_counts"); setDemand(d.data||[]); }
    setLoading(false);
  }
  useEffect(()=>{ load(); },[]);

  const catById = {}; cats.forEach(c=>{ catById[c.id]=c; });
  const myRows = members.filter(r=>poolD9(r.member_phone)===me);
  const myRowByPool = {}; myRows.forEach(r=>{ if(!myRowByPool[r.pool_id] || r.status!=="cancelled") myRowByPool[r.pool_id]=r; });
  const poolById = {}; pools.forEach(p=>{ poolById[p.id]=p; });
  const myOrgPools = pools.filter(p=>poolD9(p.organizer_phone)===me);
  const qn = q.trim().toLowerCase();
  const matches = qn.length>=2 ? cats.filter(c=>{
    const hay = (c.name+" "+(c.synonyms||[]).join(" ")).toLowerCase();
    return qn.split(/\s+/).every(w=>hay.includes(w)) || (c.synonyms||[]).some(s=>qn.includes(String(s).toLowerCase()));
  }).slice(0,6) : [];
  const matchIds = new Set(matches.map(c=>c.id));
  const browsePools = pools.filter(p=>{
    if(!["open","collecting"].includes(p.status)) return false;
    if(catId) return p.category_id===catId;
    if(qn.length>=2) return matchIds.has(p.category_id) || (p.title+" "+(p.grade||"")+" "+(p.description||"")).toLowerCase().includes(qn);
    return true;
  });

  function wantItem(cid, text) {
    const dup = cid ? wants.some(w=>w.category_id===cid) : wants.some(w=>String(w.item_text||"").toLowerCase()===String(text).toLowerCase());
    if(dup) { showToast("You already asked for this bale. See My orders."); setTab("mine"); return; }
    setWantFor({ cid, text, label: cid ? (catById[cid]||{}).name : text });
  }
  async function removeWant(w) {
    const ok = await askConfirm("Remove this request?", { okLabel:"Remove" });
    if(!ok) return;
    const { error } = await sb.from("pool_wants").delete().eq("id", w.id);
    if(error) { showToast(poolErr(error),"error"); return; }
    showToast("Request removed"); load();
  }
  const mineCount = myRows.filter(r=>r.status!=="cancelled").length + wants.length;
  const tabs = [["browse","Pools"],["mine","My orders"+(mineCount?` (${mineCount})`:"")]];
  if(isOrg) tabs.push(["org","Organizer"]);
  const mgPool = managePool ? poolById[managePool] : null;
  const demandSorted = [...demand].sort((a,b)=>b.bales-a.bales);
  const demandName = (d)=>d.category_id ? ((catById[d.category_id]||{}).name||"Category") : d.item_text;
  const myOrders = members.filter(m=>poolById[m.pool_id] && poolD9(poolById[m.pool_id].organizer_phone)===me);
  function downloadAll() {
    const rows = [];
    if(demandSorted.length) rows.push(["BALE REQUESTS (waiting for a pool)"], ["Bale","Traders","Bales","Main market"],
      ...demandSorted.map(d=>[demandName(d), d.people, d.bales, d.top_market]));
    if(myOrders.length) rows.push([], ["ORDERS IN YOUR POOLS"], POOL_ORDER_HEAD,
      ...myOrders.flatMap(m=>poolOrderRows(poolById[m.pool_id], catById[poolById[m.pool_id].category_id], [m])));
    poolDownload("mtumba-pool-requests", rows, showToast);
  }

  return (
    <div>
      <BackHeader title="Mtumba Pool" onBack={onBack} />
      <div style={{ display:"flex",background:T.card,borderBottom:`1px solid ${T.border}` }}>
        {tabs.map(([k,l])=>(
          <div key={k} onClick={()=>setTab(k)} style={{ flex:1,textAlign:"center",padding:"12px 4px",fontSize:13,fontWeight:700,cursor:"pointer",color:tab===k?T.primary:T.textMuted,borderBottom:tab===k?`3px solid ${T.primary}`:"3px solid transparent" }}>{l}</div>
        ))}
      </div>
      <div style={{ padding:16 }}>
        {loading ? <ChatSkeleton count={3} /> : err ? (
          <StateMessage icon="⚠️" tone="error" title="Mtumba Pool did not load" text={err} actionLabel="Try again" onAction={()=>{ setLoading(true); load(); }} />
        ) : tab==="browse" ? (
          <>
            <div style={{ background:T.primarySoft,borderRadius:14,padding:"12px 14px",fontSize:13,color:T.textMid,lineHeight:1.5,marginBottom:12 }}>
              <b style={{ color:T.text }}>Buy bales together.</b> Join a pool, and when it is full the organizer buys in bulk. You pay the organizer directly. KaziApa never holds your money.
            </div>
            <input value={q} onChange={e=>setQ(e.target.value)} placeholder="What bale do you need? e.g. chupi, shirts za boys" style={{ ...poolInput,marginBottom:10 }} />
            {(matches.length>0 || catId) && (
              <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:12 }}>
                {catId && <span onClick={()=>setCatId("")} style={{ ...poolSmallBtn(T.primary,"#fff"),cursor:"pointer" }}>{(catById[catId]||{}).name} ✕</span>}
                {matches.filter(c=>c.id!==catId).map(c=>(
                  <span key={c.id} onClick={()=>{ setCatId(c.id); setQ(""); }} style={{ ...poolSmallBtn(T.primarySoft,T.primary),cursor:"pointer" }}>{c.name}</span>
                ))}
              </div>
            )}
            {qn.length>=2 && !catId && (
              <div onClick={()=>wantItem(null,q.trim())} style={{ border:`1.5px dashed ${T.primary}`,borderRadius:12,padding:"11px 13px",marginBottom:12,fontSize:13,fontWeight:700,color:T.primary,cursor:"pointer" }}>
                Not in the list? Request “{q.trim()}” →
              </div>
            )}
            {browsePools.length===0 ? (
              catId ? (
                <StateMessage icon="🧺" title="No pool for this bale yet" text="Tell the organizers you want it. When enough people ask, a pool opens." actionLabel="I want this bale" onAction={()=>wantItem(catId)} />
              ) : qn.length>=2 ? (
                <StateMessage icon="🧺" title={`No pool for “${q.trim()}” yet`} text="Send a request. Organizers see how many traders want it and can open a pool." actionLabel={`Request “${q.trim()}”`} onAction={()=>wantItem(null,q.trim())} />
              ) : (
                <StateMessage icon="🧺" title="No pools open right now" text="Search for the bale you need and tell organizers you want it. New pools open when enough traders ask." />
              )
            ) : browsePools.map(p=>(
              <PoolCard key={p.id} pool={p} cat={catById[p.category_id]} mineRow={myRowByPool[p.id]} onOpen={()=>setJoinPool(p)} />
            ))}
            <div style={{ fontSize:11,color:T.textMuted,textAlign:"center",marginTop:14,lineHeight:1.5 }}>Broker or wholesaler? Email hello@kaziapa.co.ke to run pools on KaziApa.</div>
          </>
        ) : tab==="mine" ? (
          (myRows.length===0 && wants.length===0) ? (
            <StateMessage icon="📦" title="Nothing here yet" text="Join a pool, or search for a bale and send a request. Your pools and requests show here." actionLabel="Browse pools" onAction={()=>setTab("browse")} />
          ) : (
            <>
              {wants.length>0 && (
                <div style={{ marginBottom:16 }}>
                  <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>My bale requests</div>
                  {wants.map(w=>{
                    const nm = w.category_id ? ((catById[w.category_id]||{}).name||"Bale") : w.item_text;
                    const openPool = w.category_id && pools.some(p=>p.category_id===w.category_id && p.status==="open");
                    return (
                      <div key={w.id} style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"11px 13px",marginBottom:8 }}>
                        <div style={{ display:"flex",gap:8,alignItems:"flex-start" }}>
                          <div style={{ flex:1,minWidth:0 }}>
                            <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{nm}</div>
                            <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{w.qty} bale{w.qty===1?"":"s"}{w.market_text?" · "+w.market_text:""} · asked {new Date(w.created_at).toLocaleDateString("en-KE",{ day:"numeric",month:"short" })}</div>
                          </div>
                          <PoolChip st={openPool?POOL_ST.collecting:POOL_MEM_ST.joined} />
                        </div>
                        <div style={{ fontSize:12,color:T.textMid,marginTop:6 }}>{openPool?"A pool is open for this bale.":"Waiting for an organizer to open a pool."}</div>
                        <div style={{ display:"flex",gap:6,marginTop:8 }}>
                          {openPool && <button onClick={()=>{ setCatId(w.category_id); setQ(""); setTab("browse"); }} style={poolSmallBtn(T.primary,"#fff")}>View pool</button>}
                          <button onClick={()=>removeWant(w)} style={poolSmallBtn(T.surface,T.textMid)}>Remove</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {myRows.length>0 && <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>My pools</div>}
              {myRows.filter(r=>poolById[r.pool_id]).map(r=>(
                <PoolMineCard key={r.id} row={r} pool={poolById[r.pool_id]} phone={phone} name={name} onChat={onChat} reload={load} showToast={showToast} />
              ))}
            </>
          )
        ) : (
          <>
            <Btn onClick={()=>setNewPool({ cat:"" })} style={{ marginBottom:14 }}>+ New pool</Btn>
            {(demand.length>0 || myOrders.length>0) && (
              <button onClick={downloadAll} style={{ ...poolSmallBtn(T.primarySoft,T.primary),width:"100%",padding:"11px 12px",marginBottom:14 }}>⬇️ Download all requests and orders</button>
            )}
            {demand.length>0 && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>What traders are asking for ({demandSorted.reduce((s,d)=>s+Number(d.bales),0)} bales)</div>
                {demandSorted.map(d=>(
                  <div key={d.category_id||("t:"+d.item_text)} style={{ display:"flex",alignItems:"center",gap:8,background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:"10px 12px",marginBottom:6 }}>
                    <div style={{ flex:1,minWidth:0 }}>
                      <div style={{ fontSize:13,fontWeight:700,color:T.text }}>{d.category_id ? ((catById[d.category_id]||{}).name||"Category") : d.item_text}</div>
                      <div style={{ fontSize:11,color:T.textMuted }}>{d.people} trader{Number(d.people)===1?"":"s"} · {d.bales} bale{Number(d.bales)===1?"":"s"}{d.top_market?" · mostly "+d.top_market:""}</div>
                    </div>
                    <button onClick={()=>setNewPool({ cat:d.category_id || ((cats.find(c=>String(c.name).startsWith("Other ("))||{}).id||""), title:d.category_id?"":(d.item_text||"") })} style={poolSmallBtn(T.primarySoft,T.primary)}>Open a pool</button>
                  </div>
                ))}
              </div>
            )}
            <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>Your pools</div>
            {myOrgPools.length===0 ? (
              <StateMessage icon="🧺" title="You have no pools yet" text="Create a pool for a bale category, set your price and deadline, and traders can join." />
            ) : myOrgPools.map(p=>(
              <PoolCard key={p.id} pool={p} cat={catById[p.category_id]} onOpen={()=>setManagePool(p.id)} />
            ))}
          </>
        )}
      </div>
      {joinPool && <PoolJoinSheet pool={joinPool} cat={catById[joinPool.category_id]} mineRow={myRowByPool[joinPool.id]} phone={phone} name={name} showToast={showToast}
        onClose={()=>setJoinPool(null)} onDone={()=>{ setJoinPool(null); setTab("mine"); load(); }} />}
      {wantFor && <PoolWantSheet want={wantFor} phone={phone} name={name} showToast={showToast}
        onClose={()=>setWantFor(null)} onDone={()=>{ setWantFor(null); setQ(""); setCatId(""); setTab("mine"); load(); }} />}
      {newPool && <PoolNewSheet cats={cats} startCat={newPool.cat} startTitle={newPool.title} defaultName={orgName||name} phone={phone} showToast={showToast}
        onClose={()=>setNewPool(null)} onDone={()=>{ setNewPool(null); load(); }} />}
      {mgPool && <PoolManageSheet pool={mgPool} cat={catById[mgPool.category_id]} members={members.filter(m=>m.pool_id===mgPool.id)} phone={phone} name={name}
        onChat={onChat} onClose={()=>setManagePool(null)} reload={load} showToast={showToast} />}
    </div>
  );
}

// ─── MTUMBA HUB + BALE PRICES ────────────────────────────────────────────────
// Wholesalers and brokers post their bale prices; buyers compare, lowest first.
// Prices expire after 7 days unless the seller confirms them. Payment is always outside KaziApa.
const BALE_FRESH_DAYS = 7;
const BALE_ORIGINS = ["UK","USA","Canada","Europe","China","Korea","Other"];
const BALE_REASONS = [["price_not_honoured","Price not honoured at the shop"],["scam","Looks like a scam"],["wrong_info","Wrong information"],["other","Other"]];
function baleAge(iso) {
  const d = Math.floor((Date.now()-new Date(iso))/86400000);
  return d<=0 ? "today" : d===1 ? "yesterday" : d+" days ago";
}
const baleStale = (iso)=>(Date.now()-new Date(iso))/86400000 >= BALE_FRESH_DAYS;
function baleMatchCats(cats, q) {
  const qn = String(q||"").trim().toLowerCase();
  if(qn.length<2) return [];
  return cats.filter(c=>{
    const hay = (c.name+" "+(c.synonyms||[]).join(" ")).toLowerCase();
    return qn.split(/\s+/).every(w=>hay.includes(w)) || (c.synonyms||[]).some(s=>qn.includes(String(s).toLowerCase()));
  });
}

function MtumbaHubScreen({ nav, setCatFilter, setBrowseTab, onBack }) {
  const tiles = [
    { icon:"💰", title:"Bale Prices", sub:"Compare wholesaler and broker prices, lowest first.", go:()=>nav("baleprices","browse"), hot:true },
    { icon:"🧺", title:"Mtumba Pool", sub:"Join other traders and buy bales together.", go:()=>nav("pool","browse") },
    { icon:"👕", title:"Retail Stock", sub:"Shirts, trousers and more, by piece or bundle.", go:()=>{ setCatFilter("mitumba"); nav("browse","browse"); setBrowseTab("listings"); } },
    { icon:"🙋", title:"Wanted", sub:"Post what you need and sellers reply.", go:()=>nav("requests","requests") },
    { icon:"🏪", title:"Find sellers", sub:"See their track record before you buy.", go:()=>nav("kiosks","browse") },
  ];
  return (
    <div>
      <BackHeader title="Mtumba" onBack={onBack} />
      <div style={{ padding:16 }}>
        <div style={{ background:T.primarySoft,borderRadius:14,padding:"12px 14px",fontSize:13,color:T.textMid,lineHeight:1.55,marginBottom:14 }}>
          <b style={{ color:T.text }}>Know the price before you pay.</b> Compare bale prices, buy together, and check sellers. KaziApa never holds your money. You pay sellers directly.
        </div>
        {tiles.map(t=>(
          <div key={t.title} onClick={t.go} role="button" style={{ display:"flex",alignItems:"center",gap:12,background:T.card,border:t.hot?`2px solid ${T.primary}`:`1px solid ${T.border}`,borderRadius:16,padding:"14px 14px",marginBottom:10,cursor:"pointer" }}>
            <div style={{ fontSize:30,width:46,textAlign:"center" }}>{t.icon}</div>
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontWeight:800,fontSize:15,color:T.text }}>{t.title}</div>
              <div style={{ fontSize:12,color:T.textMuted,marginTop:2,lineHeight:1.4 }}>{t.sub}</div>
            </div>
            <span style={{ color:T.textMuted,display:"flex" }}><Icon n="chevron" s={18} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BaleOfferCard({ offer, lowest, own, onChat, onReport }) {
  const diff = offer.price - lowest;
  const old = baleStale(offer.price_updated_at) || (Date.now()-new Date(offer.price_updated_at))/86400000 >= BALE_FRESH_DAYS-2;
  return (
    <div style={{ background:T.card,borderRadius:16,padding:14,marginBottom:10,border:`1px solid ${T.border}`,opacity:offer.in_stock?1:0.7 }}>
      <div style={{ display:"flex",alignItems:"flex-start",gap:8 }}>
        <div style={{ flex:1,minWidth:0 }}>
          <div style={{ display:"flex",alignItems:"baseline",gap:6 }}>
            <div style={{ fontWeight:800,fontSize:22,color:T.primary }}>{poolMoney(offer.price)}</div>
            <div style={{ fontSize:12,color:T.textMuted }}>per bale</div>
          </div>
          <div style={{ marginTop:4 }}>
            {diff===0
              ? <PoolChip st={{ l:"Lowest price", c:T.success, bg:T.successSoft }} />
              : <span style={{ fontSize:11,color:T.textMuted }}>{"+"+poolMoney(diff)} above the lowest</span>}
          </div>
        </div>
        <PoolChip st={offer.in_stock ? { l:offer.seller_role==="wholesaler"?"Wholesaler":"Broker", c:T.primary, bg:T.primarySoft } : { l:"Out of stock", c:T.coral, bg:T.coralSoft }} />
      </div>
      <div style={{ fontSize:13,color:T.text,marginTop:10,fontWeight:700 }}>{offer.seller_name}</div>
      <KioskLink phone={offer.seller_phone} />
      <div style={{ fontSize:12,color:T.textMid,marginTop:8,lineHeight:1.6 }}>
        {[offer.grade, offer.origin, offer.weight_kg?offer.weight_kg+" kg":null].filter(Boolean).join(" · ") || "Details not given"}<br />
        Minimum {offer.min_qty} bale{offer.min_qty===1?"":"s"} · 📍 {offer.market_text}
        {offer.delivery_note && <><br />🚚 {offer.delivery_note}</>}
      </div>
      <div style={{ fontSize:11,marginTop:8,color:old?T.accentDark:T.textMuted,fontWeight:old?700:400 }}>Price confirmed {baleAge(offer.price_updated_at)}</div>
      {!own && (
        <div style={{ display:"flex",gap:8,marginTop:10 }}>
          <button onClick={onChat} style={poolSmallBtn(T.primary,"#fff")}>💬 Ask seller</button>
          <button onClick={onReport} style={poolSmallBtn(T.surface,T.textMid)}>⚑ Report</button>
        </div>
      )}
    </div>
  );
}

function BalePostSheet({ cats, kioskName, phone, onClose, onDone, showToast }) {
  const [catId, setCatId] = useState("");
  const [role, setRole] = useState("broker");
  const [grade, setGrade] = useState("");
  const [origin, setOrigin] = useState("UK");
  const [weight, setWeight] = useState("");
  const [price, setPrice] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [mkId, setMkId] = useState(null);
  const [mkPlace, setMkPlace] = useState("");
  const [mkCustom, setMkCustom] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const market = mkId ? mkPlace : mkCustom.trim();
  async function save() {
    if(busy) return;
    if(!catId) { setMsg("Choose the bale category."); return; }
    const p = poolNum(price);
    if(p<500 || p>300000) { setMsg("Enter the price per bale in KSh."); return; }
    if(market.length<2) { setMsg("Choose where buyers collect, or type it if it is not listed."); return; }
    setBusy(true); setMsg("");
    const row = { seller_phone:phone, seller_name:kioskName, seller_role:role, category_id:catId,
      grade:grade.trim()||null, origin, weight_kg:poolNum(weight)||null, price:p,
      min_qty:Math.max(1, poolNum(minQty)||1), market_text:market.slice(0,80), delivery_note:note.trim()||null };
    const { error } = await sb.from("bale_offers").insert(row);
    setBusy(false);
    if(error) { setMsg(poolErr(error)); return; }
    showToast("Price posted ✅ It stays live for 7 days. Tap “Still valid” to keep it.");
    onDone();
  }
  return (
    <PoolSheetShell title="Post a bale price" onClose={onClose}>
      <div style={{ fontSize:12,color:T.textMuted,marginBottom:12,lineHeight:1.5 }}>Posting as <b style={{ color:T.text }}>{kioskName}</b>. Buyers see your kiosk and track record. Report a false price and it is hidden after 3 reports.</div>
      <div style={{ marginBottom:14 }}>
        <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Bale category</label>
        <select value={catId} onChange={e=>setCatId(e.target.value)} style={poolInput}>
          <option value="">Choose…</option>
          {cats.map(c=><option key={c.id} value={c.id}>{c.grp} · {c.name}</option>)}
        </select>
      </div>
      <div style={{ display:"flex",gap:10 }}>
        <div style={{ flex:1,marginBottom:14 }}>
          <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>You are a</label>
          <select value={role} onChange={e=>setRole(e.target.value)} style={poolInput}>
            <option value="broker">Broker</option>
            <option value="wholesaler">Wholesaler</option>
          </select>
        </div>
        <div style={{ flex:1,marginBottom:14 }}>
          <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Origin</label>
          <select value={origin} onChange={e=>setOrigin(e.target.value)} style={poolInput}>
            {BALE_ORIGINS.map(o=><option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      </div>
      <Field label="Grade or quality" value={grade} onChange={v=>setGrade(v.slice(0,60))} placeholder="e.g. Grade A, cream" />
      <Field label="Price per bale (KSh)" value={price} onChange={v=>setPrice(v.replace(/\D/g,"").slice(0,6))} type="tel" placeholder="e.g. 17000" />
      <div style={{ display:"flex",gap:10 }}>
        <div style={{ flex:1 }}><Field label="Weight in kg (optional)" value={weight} onChange={v=>setWeight(v.replace(/\D/g,"").slice(0,3))} type="tel" placeholder="e.g. 45" /></div>
        <div style={{ flex:1 }}><Field label="Minimum bales" value={minQty} onChange={v=>setMinQty(v.replace(/\D/g,"").slice(0,4))} type="tel" placeholder="1" /></div>
      </div>
      <MarketPicker marketId={mkId} marketName={mkPlace} label="Where do buyers collect?" onPick={(id,name,m)=>{ setMkId(id); setMkPlace(id?poolPlace(m||{ name }):""); }} />
      {!mkId && <Field label="Market not in the list? Type it here" value={mkCustom} onChange={v=>setMkCustom(v.slice(0,80))} placeholder="e.g. Gikomba, Nairobi" />}
      <Field label="Delivery note (optional)" value={note} onChange={v=>setNote(v.slice(0,200))} placeholder="e.g. We deliver to Kibuye stage, KSh 100 stage fee" rows={2} />
      {msg && <div role="alert" style={{ color:T.coral,fontSize:13,fontWeight:600,marginBottom:10 }}>{msg}</div>}
      <Btn onClick={save} disabled={busy}>{busy?"Posting…":"Post price"}</Btn>
    </PoolSheetShell>
  );
}

function BaleReportSheet({ offer, phone, onClose, onDone, showToast }) {
  const [reason, setReason] = useState("price_not_honoured");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function send() {
    if(busy) return;
    setBusy(true); setMsg("");
    const { error } = await sb.from("bale_offer_reports").insert({ offer_id:offer.id, reporter_phone:phone, reason, note:note.trim()||null });
    setBusy(false);
    if(error) { setMsg(/duplicate|23505|bale_offer_reports_one/i.test(String(error.message)+String(error.code)) ? "You already reported this price." : poolErr(error)); return; }
    showToast("Thanks. A price is hidden after 3 reports.");
    onDone();
  }
  return (
    <PoolSheetShell title="Report this price" onClose={onClose}>
      <div style={{ fontSize:13,color:T.textMid,marginBottom:12 }}>{offer.seller_name} · {poolMoney(offer.price)} per bale</div>
      <div style={{ marginBottom:14 }}>
        <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>What is wrong?</label>
        <select value={reason} onChange={e=>setReason(e.target.value)} style={poolInput}>
          {BALE_REASONS.map(([k,l])=><option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <Field label="Details (optional)" value={note} onChange={v=>setNote(v.slice(0,200))} placeholder="e.g. They asked for KSh 18,500 when I arrived" rows={3} />
      {msg && <div role="alert" style={{ color:T.coral,fontSize:13,fontWeight:600,marginBottom:10 }}>{msg}</div>}
      <Btn onClick={send} disabled={busy}>{busy?"Sending…":"Send report"}</Btn>
    </PoolSheetShell>
  );
}

function BaleOffersScreen({ phone, userName, showToast, onBack, onChat, onOpenKiosk }) {
  const [tab, setTab] = useState("prices");
  const [cats, setCats] = useState([]);
  const [offers, setOffers] = useState([]);
  const [mine, setMine] = useState([]);
  const [kioskName, setKioskName] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [catId, setCatId] = useState("");
  const [onlyStock, setOnlyStock] = useState(false);
  const [mkFilter, setMkFilter] = useState("");
  const [postOpen, setPostOpen] = useState(false);
  const [reportFor, setReportFor] = useState(null);
  const name = userName || "Buyer";

  async function load() {
    setErr("");
    const cut = new Date(Date.now()-BALE_FRESH_DAYS*86400000).toISOString();
    const [c,o,m,k] = await Promise.all([
      sb.from("bale_categories").select("id,name,grp,synonyms").order("sort"),
      sb.from("bale_offers").select("*").eq("status","active").gte("price_updated_at",cut).order("price",{ ascending:true }).limit(600),
      sb.from("bale_offers").select("*").eq("seller_phone",phone).order("created_at",{ ascending:false }).limit(100),
      sb.rpc("bale_my_kiosk"),
    ]);
    if(c.error || o.error) { setErr("Could not load bale prices. Check your connection and try again."); setLoading(false); return; }
    setCats(c.data||[]); setOffers(o.data||[]); setMine(m.data||[]);
    setKioskName(k.error ? null : (k.data||null));
    setLoading(false);
  }
  useEffect(()=>{ load(); },[]);

  const catById = {}; cats.forEach(c=>{ catById[c.id]=c; });
  const stats = {};
  offers.forEach(o=>{ const s = stats[o.category_id] || (stats[o.category_id]={ n:0, min:Infinity, max:0, sum:0 }); s.n++; s.min=Math.min(s.min,o.price); s.max=Math.max(s.max,o.price); s.sum+=o.price; });
  const matches = baleMatchCats(cats, q);
  const listCats = (matches.length>0 || q.trim().length>=2 ? matches : cats.filter(c=>stats[c.id])).slice().sort((a,b)=>((stats[b.id]||{}).n||0)-((stats[a.id]||{}).n||0));
  const catOffers = catId ? offers.filter(o=>o.category_id===catId && (!onlyStock||o.in_stock) && (!mkFilter.trim()||String(o.market_text).toLowerCase().includes(mkFilter.trim().toLowerCase()))).sort((a,b)=>a.price-b.price) : [];
  const lowest = catOffers.length ? Math.min(...catOffers.map(o=>o.price)) : 0;
  const highest = catOffers.length ? Math.max(...catOffers.map(o=>o.price)) : 0;
  const avg = catOffers.length ? Math.round(catOffers.reduce((s,o)=>s+o.price,0)/catOffers.length) : 0;

  const chatFor = (o)=>onChat({ listing_id:`bale-${o.id}`, listing_title:`Bale: ${(catById[o.category_id]||{}).name||"bale"} ${poolMoney(o.price)}`.slice(0,60), buyer_phone:phone, buyer_name:name, seller_phone:o.seller_phone, seller_name:o.seller_name });

  async function touch(o) {
    const { error } = await sb.rpc("bale_offer_touch", { p_id:o.id });
    if(error) { showToast(poolErr(error),"error"); return; }
    showToast("Price confirmed for 7 more days ✅"); load();
  }
  async function changePrice(o) {
    const v = await askPrompt("New price per bale (KSh)", { okLabel:"Save price" });
    if(v===null) return;
    const p = poolNum(v);
    if(p<500 || p>300000) { showToast("Enter a price between 500 and 300,000","error"); return; }
    const { error } = await sb.from("bale_offers").update({ price:p }).eq("id",o.id);
    if(error) { showToast(poolErr(error),"error"); return; }
    showToast("Price updated ✅"); load();
  }
  async function toggleStock(o) {
    const { error } = await sb.from("bale_offers").update({ in_stock:!o.in_stock }).eq("id",o.id);
    if(error) { showToast(poolErr(error),"error"); return; }
    load();
  }
  async function remove(o) {
    const ok = await askConfirm("Delete this price?", { okLabel:"Delete" });
    if(!ok) return;
    const { error } = await sb.from("bale_offers").delete().eq("id",o.id);
    if(error) { showToast(poolErr(error),"error"); return; }
    showToast("Price deleted"); load();
  }

  return (
    <div>
      <BackHeader title="Bale Prices" onBack={catId && tab==="prices" ? ()=>setCatId("") : onBack} />
      <div style={{ display:"flex",background:T.card,borderBottom:`1px solid ${T.border}` }}>
        {[["prices","Compare prices"],["mine","My prices"+(mine.length?` (${mine.length})`:"")]].map(([k,l])=>(
          <div key={k} onClick={()=>setTab(k)} style={{ flex:1,textAlign:"center",padding:"12px 4px",fontSize:13,fontWeight:700,cursor:"pointer",color:tab===k?T.primary:T.textMuted,borderBottom:tab===k?`3px solid ${T.primary}`:"3px solid transparent" }}>{l}</div>
        ))}
      </div>
      <div style={{ padding:16 }}>
        {loading ? <ChatSkeleton count={3} /> : err ? (
          <StateMessage icon="⚠️" tone="error" title="Prices did not load" text={err} actionLabel="Try again" onAction={()=>{ setLoading(true); load(); }} />
        ) : tab==="prices" ? (
          catId ? (
            <>
              <div style={{ fontWeight:800,fontSize:18,color:T.text,marginBottom:2 }}>{(catById[catId]||{}).name}</div>
              {catOffers.length>0 && (
                <div style={{ display:"flex",gap:8,margin:"10px 0 12px" }}>
                  {[["Lowest",lowest,T.success,T.successSoft],["Average",avg,T.text,T.surface],["Highest",highest,T.coral,T.coralSoft]].map(([l,v,c,bg])=>(
                    <div key={l} style={{ flex:1,background:bg,borderRadius:12,padding:"9px 10px" }}>
                      <div style={{ fontSize:10,color:T.textMuted }}>{l}</div>
                      <div style={{ fontWeight:800,fontSize:13,color:c }}>{poolMoney(v)}</div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display:"flex",gap:8,marginBottom:12,alignItems:"center" }}>
                <input value={mkFilter} onChange={e=>setMkFilter(e.target.value)} placeholder="Filter by market or town" style={{ ...poolInput,flex:1 }} />
                <span onClick={()=>setOnlyStock(!onlyStock)} style={{ ...poolSmallBtn(onlyStock?T.primary:T.surface,onlyStock?"#fff":T.textMid),cursor:"pointer",whiteSpace:"nowrap" }}>In stock</span>
              </div>
              {catOffers.length===0 ? (
                <StateMessage icon="💰" title="No prices match" text="Try clearing the filters. Sellers must confirm prices every 7 days, so old prices are not shown." />
              ) : catOffers.map(o=>(
                <BaleOfferCard key={o.id} offer={o} lowest={lowest} own={poolD9(o.seller_phone)===poolD9(phone)}
                  onChat={()=>chatFor(o)} onReport={()=>setReportFor(o)} />
              ))}
              <div style={{ fontSize:11,color:T.textMuted,textAlign:"center",marginTop:10,lineHeight:1.5 }}>Prices are posted by sellers. KaziApa does not hold money. Pay the seller directly and check the bale before you pay.</div>
            </>
          ) : (
            <>
              <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Which bale? e.g. chupi, men shirts, crop top" style={{ ...poolInput,marginBottom:12 }} />
              {listCats.length===0 ? (
                q.trim().length>=2
                  ? <StateMessage icon="💰" title="No prices for this yet" text="Try another word. If you sell it, post your price." actionLabel="Post a price" onAction={()=>setTab("mine")} />
                  : <StateMessage icon="💰" title="No prices posted yet" text="Wholesalers and brokers post their bale prices here so buyers can compare." actionLabel="Post a price" onAction={()=>setTab("mine")} />
              ) : listCats.map(c=>{
                const s = stats[c.id];
                return (
                  <div key={c.id} onClick={()=>{ setCatId(c.id); setMkFilter(""); setOnlyStock(false); }} role="button" style={{ display:"flex",alignItems:"center",gap:10,background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:"12px 14px",marginBottom:8,cursor:"pointer" }}>
                    <div style={{ flex:1,minWidth:0 }}>
                      <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{c.name}</div>
                      <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{s ? `${s.n} price${s.n===1?"":"s"}` : "No prices yet"}</div>
                    </div>
                    {s && <div style={{ textAlign:"right" }}><div style={{ fontSize:10,color:T.textMuted }}>from</div><div style={{ fontWeight:800,fontSize:14,color:T.success }}>{poolMoney(s.min)}</div></div>}
                  </div>
                );
              })}
            </>
          )
        ) : (
          kioskName===null ? (
            <StateMessage icon="🏪" title="Create your Kiosk first" text="Prices are posted from your Kiosk, so buyers can see your track record before they buy." actionLabel="Open My Kiosk" onAction={onOpenKiosk} />
          ) : (
            <>
              <Btn onClick={()=>setPostOpen(true)} style={{ marginBottom:14 }}>+ Post a bale price</Btn>
              <div style={{ fontSize:12,color:T.textMuted,marginBottom:12,lineHeight:1.5 }}>A price stays live for 7 days. Tap “Still valid” to keep it, or change it when it moves. Old prices are hidden from buyers.</div>
              {mine.length===0 ? (
                <StateMessage icon="💰" title="You have not posted a price" text="Post the bales you sell, with your price. Buyers compare prices and message you." />
              ) : mine.map(o=>{
                const stale = baleStale(o.price_updated_at);
                const chip = o.status==="hidden" ? { l:"Hidden (reports)", c:T.coral, bg:T.coralSoft } : stale ? { l:"Expired. Confirm it", c:T.accentDark, bg:T.accentSoft } : { l:"Live", c:T.success, bg:T.successSoft };
                return (
                  <div key={o.id} style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:14,padding:13,marginBottom:10 }}>
                    <div style={{ display:"flex",gap:8,alignItems:"flex-start" }}>
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ fontWeight:700,fontSize:14,color:T.text }}>{(catById[o.category_id]||{}).name||"Bale"}</div>
                        <div style={{ fontWeight:800,fontSize:18,color:T.primary,marginTop:2 }}>{poolMoney(o.price)}</div>
                        <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>{o.market_text} · confirmed {baleAge(o.price_updated_at)}{o.report_count?` · ${o.report_count} report${o.report_count===1?"":"s"}`:""}</div>
                      </div>
                      <PoolChip st={chip} />
                    </div>
                    <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginTop:10 }}>
                      {o.status==="active" && <button onClick={()=>touch(o)} style={poolSmallBtn(T.success,"#fff")}>Still valid</button>}
                      <button onClick={()=>changePrice(o)} style={poolSmallBtn(T.primarySoft,T.primary)}>Change price</button>
                      <button onClick={()=>toggleStock(o)} style={poolSmallBtn(T.surface,T.textMid)}>{o.in_stock?"Mark out of stock":"Mark in stock"}</button>
                      <button onClick={()=>remove(o)} style={poolSmallBtn(T.coralSoft,T.coral)}>Delete</button>
                    </div>
                  </div>
                );
              })}
            </>
          )
        )}
      </div>
      {postOpen && <BalePostSheet cats={cats} kioskName={kioskName} phone={phone} showToast={showToast}
        onClose={()=>setPostOpen(false)} onDone={()=>{ setPostOpen(false); load(); }} />}
      {reportFor && <BaleReportSheet offer={reportFor} phone={phone} showToast={showToast}
        onClose={()=>setReportFor(null)} onDone={()=>{ setReportFor(null); load(); }} />}
    </div>
  );
}

function KioskDirectoryScreen({ onBack }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(false);
  const [aiBusyP, setAiBusyP] = useState(false);
  const [aiNote, setAiNote] = useState("");
  async function smartFind() {
    if(aiBusyP) return;
    const text = q.trim();
    if(text.length<3) { setAiNote("Type what you need first, like “mtu wa kunyoa Kasarani”."); return; }
    setAiBusyP(true); setAiNote("");
    const j = await callAI("pro", { text });
    if(!j.ok) { setAiBusyP(false); setAiNote(j.error); return; }
    const kws = (j.keywords||[]).map(cleanKeyword).filter(Boolean).slice(0,3);
    const types = j.type ? [j.type, ""] : [""];
    for(const ty of types) {
      for(const k of kws) {
        const { data, error } = await sb.rpc("kiosk_directory", { p_q:k, p_type:ty||null, p_limit:40 });
        if(!error && Array.isArray(data) && data.length) {
          setAiBusyP(false); setAiNote(`✨ Showing results for “${k}”`); setType(ty); setQ(k); return;
        }
      }
    }
    setAiBusyP(false); setAiNote(kws.length ? "Nothing found yet for that. Try different words." : "Couldn't understand that. Try other words.");
  }
  useEffect(()=>{
    let alive = true;
    const t = setTimeout(async ()=>{
      const { data, error } = await sb.rpc("kiosk_directory", { p_q:q.trim()||null, p_type:type||null, p_limit:40 });
      if (!alive) return;
      if (error) { setErr(true); setRows([]); return; }
      setErr(false); setRows(Array.isArray(data)?data:[]);
    }, 300);
    return ()=>{ alive=false; clearTimeout(t); };
  },[q,type]);
  const chips = [["","All"],["shop","🏪 Shops"],["transport","🚗 Transport"],["worker","🛠️ Workers"],["service","💼 Services"]];
  return (
    <div>
      <BackHeader title="🔎 Find a Pro" onBack={onBack} />
      <div style={{ padding:16 }}>
        <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search: laundry, fundi, mtumba, Kasarani..." style={{ width:"100%",padding:"12px 14px",borderRadius:12,border:`1px solid ${T.border}`,fontSize:14,boxSizing:"border-box",background:T.card,color:T.text,outline:"none" }} />
        <div style={{ display:"flex",alignItems:"center",gap:10,marginTop:8,flexWrap:"wrap" }}>
          {q.trim().length>=3 && <div onClick={smartFind} style={{ background:T.primarySoft,color:T.primary,borderRadius:16,padding:"6px 12px",fontSize:12,fontWeight:800,cursor:aiBusyP?"default":"pointer",opacity:aiBusyP?0.6:1 }}>{aiBusyP?"Understanding...":"✨ Smart search"}</div>}
          {aiNote && <div style={{ fontSize:12,color:T.textMuted }}>{aiNote}</div>}
        </div>
        <div style={{ display:"flex",gap:8,overflowX:"auto",padding:"12px 0" }}>
          {chips.map(([k,l])=>(
            <div key={k||"all"} onClick={()=>setType(k)} style={{ padding:"7px 14px",borderRadius:20,fontSize:12,fontWeight:700,whiteSpace:"nowrap",cursor:"pointer",background:type===k?T.primary:T.card,color:type===k?"#fff":T.text,border:`1px solid ${type===k?T.primary:T.border}` }}>{l}</div>
          ))}
        </div>
        {rows===null && <div style={{ textAlign:"center",padding:30,color:T.textMuted }}>Loading...</div>}
        {rows && rows.length===0 && <div style={{ textAlign:"center",padding:30,color:T.textMuted,fontSize:14 }}>{err?"Couldn't load. Check your connection and try again.":"No kiosks found. Try a different word."}</div>}
        {(rows||[]).map(k=>(
          <div key={k.ident} onClick={()=>window.open(`/?kiosk=${k.ident}`,"_blank")} style={{ display:"flex",gap:12,padding:12,background:T.card,border:`1px solid ${T.border}`,borderRadius:14,marginBottom:10,cursor:"pointer" }}>
            {k.logo_url ? <img src={k.logo_url} alt="" style={{ width:56,height:56,borderRadius:14,objectFit:"cover",flexShrink:0 }} />
                        : <div style={{ width:56,height:56,borderRadius:14,background:T.primarySoft,display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,flexShrink:0 }}>🏪</div>}
            <div style={{ flex:1,minWidth:0 }}>
              <div style={{ fontSize:14,fontWeight:800,color:T.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{k.name}</div>
              <div style={{ fontSize:12,color:T.textMuted,marginTop:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>
                {KIOSK_TYPES[k.kiosk_type]?KIOSK_TYPES[k.kiosk_type].replace(/^\S+\s/,"")+" · ":""}{k.category||""}{k.location?" · 📍 "+k.location:""}
              </div>
              <div style={{ display:"flex",flexWrap:"wrap",gap:10,marginTop:6,fontSize:12,color:T.text }}>
                {k.rating_count>0 && <span style={{ fontWeight:800 }}>★ {k.rating_avg} <span style={{ color:T.textMuted,fontWeight:400 }}>({k.rating_count})</span></span>}
                {k.completed>0 && <span>✅ {k.completed} done</span>}
                {k.work_count>0 && <span>📸 {k.work_count} job{k.work_count===1?"":"s"}</span>}
                {k.years_experience>0 && <span>⏳ {k.years_experience} yr{k.years_experience===1?"":"s"}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function KioskScreen({ phone, userName, town, showToast, onBack, onAddItem, onOpenOrders }) {
  const [kiosk, setKiosk]       = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [editing, setEditing]   = useState(false);
  const [name, setName]         = useState("");
  const [desc, setDesc]         = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [acceptsNitume, setAcceptsNitume] = useState(false);
  const [logoPhotos, setLogoPhotos] = useState([]);
  const [bannerPhotos, setBannerPhotos] = useState([]);
  const [saving, setSaving]     = useState(false);
  const [kType, setKType]       = useState("");
  const [years, setYears]       = useState("");
  const [areas, setAreas]       = useState("");
  const [charges, setCharges]   = useState("");
  const [rec, setRec]           = useState(null);
  const [dash, setDash]         = useState(null);
  const [testimonials, setTestimonials] = useState([]);
  const [work, setWork]         = useState([]);
  const [workForm, setWorkForm] = useState(null);
  const [workSaving, setWorkSaving] = useState(false);

  useEffect(()=>{ load(); },[]);

  async function loadWork() {
    const { data } = await sb.from("kiosk_work").select("*").eq("kiosk_phone",phone).order("created_at",{ ascending:false });
    setWork(data||[]);
  }
  function newWork() { setWorkForm({ id:null, title:"", description:"", area:"", price_note:"", done_on:"", before:[], after:[] }); }
  function editWork(w) { setWorkForm({ id:w.id, title:w.title||"", description:w.description||"", area:w.area||"", price_note:w.price_note||"", done_on:w.done_on||"", before:w.before_photo?[w.before_photo]:[], after:w.after_photos||[] }); }
  async function saveWork() {
    const f = workForm;
    if ((f.title||"").trim().length<3) { showToast("Give the work a title (at least 3 letters).","error"); return; }
    setWorkSaving(true);
    const row = { kiosk_phone:phone, title:f.title.trim(), description:f.description.trim()||null, area:f.area.trim()||null, price_note:f.price_note.trim()||null,
      before_photo:f.before[0]||null, after_photos:f.after, done_on:f.done_on||null };
    const { error } = f.id ? await sb.from("kiosk_work").update(row).eq("id",f.id) : await sb.from("kiosk_work").insert(row);
    setWorkSaving(false);
    if (error) { showToast("Couldn't save. Try again.","error"); return; }
    setWorkForm(null); showToast("Work saved ✅"); loadWork();
  }
  async function deleteWork(w) {
    const ok = await askConfirm("Delete this work from your kiosk?");
    if (!ok) return;
    const { error } = await sb.from("kiosk_work").delete().eq("id",w.id);
    if (error) { showToast("Couldn't delete. Try again.","error"); return; }
    loadWork();
  }

  async function loadTrack() {
    const [r, d, t] = await Promise.all([
      sb.rpc("kiosk_track_record", { p_phone:phone }),
      sb.rpc("kiosk_dashboard"),
      sb.rpc("kiosk_testimonials_get", { p_phone:phone }),
    ]);
    setRec(r.data && typeof r.data==="object" ? r.data : null);
    setDash(d.data && typeof d.data==="object" ? d.data : null);
    setTestimonials(Array.isArray(t.data) ? t.data : []);
  }
  async function toggleHideTestimonial(t) {
    await sb.rpc("kiosk_testimonial_hide", { p_id:t.id, p_hidden:!t.hidden });
    loadTrack();
  }

  async function load() {
    setLoading(true);
    const { data:k } = await sb.from("kiosks").select("*").eq("phone",phone).single();
    const { data:l } = await sb.from("listings").select("*").eq("seller_phone",phone).order("created_at",{ ascending:false }).limit(20);
    if(k) {
      setKiosk(k); setName(k.name); setDesc(k.description); setLocation(k.location); setCategory(k.category);
      setLogoPhotos(k.logo_url?[k.logo_url]:[]); setBannerPhotos(k.banner_url?[k.banner_url]:[]);
      setAcceptsNitume(!!k.accepts_nitume);
      setKType(k.kiosk_type||""); setYears(k.years_experience!=null?String(k.years_experience):""); setAreas(k.areas_covered||""); setCharges(k.charges||"");
    }
    else { setName(""); setLocation(town); }
    setListings(l||[]);
    setLoading(false);
    if (k) { loadTrack(); loadWork(); }
  }

  async function save() {
    if(name.trim().length<3) { showToast("Give your kiosk a name of at least 3 letters","error"); return; }
    setSaving(true);
    const logo_url = logoPhotos[0]||null, banner_url = bannerPhotos[0]||null;
    if(kiosk) {
      const { error:upErr } = await sb.from("kiosks").update({ name:name.trim(), description:desc, location, category, logo_url, banner_url, accepts_nitume:acceptsNitume, kiosk_type:kType||null, years_experience:years===""?null:parseInt(years,10), areas_covered:areas.trim()||null, charges:charges.trim()||null, updated_at:new Date().toISOString() }).eq("phone",phone);
      if (upErr) { setSaving(false); showToast("Couldn't save your kiosk. Try again.","error"); return; }
    } else {
      const slugBase = name.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"").slice(0,40) || "kiosk";
  // random ending instead of phone digits, so no part of a phone number is in the public address
  const newSlug = ()=> slugBase+"-"+Math.random().toString(36).slice(2,6);
  const tryInsert = (slug)=>sb.from("kiosks").insert({ phone, seller_name:userName, name:name.trim(), description:desc, location, category, logo_url, banner_url, accepts_nitume:acceptsNitume, slug, kiosk_type:kType||null, years_experience:years===""?null:parseInt(years,10), areas_covered:areas.trim()||null, charges:charges.trim()||null });
  let inErr = null;
  for (let attempt=0; attempt<3; attempt++) {
    const r = await tryInsert(newSlug());
    inErr = r.error;
    if (!inErr || inErr.code!=="23505") break;
  }
  if (inErr) { setSaving(false); showToast("Couldn't save your kiosk. Try again.","error"); return; }
    }
    let pendingMarketId = null;
    try { pendingMarketId = sessionStorage.getItem("kaziapa_pending_market_join"); } catch(e) {}
    if(pendingMarketId) {
      await sb.from("kiosk_markets").upsert({ kiosk_phone:phone, market_id:pendingMarketId }, { onConflict:"kiosk_phone,market_id" });
      try { sessionStorage.removeItem("kaziapa_pending_market_join"); } catch(e) {}
      showToast("Kiosk saved and added to the market! 🏬");
    } else {
      showToast("Kiosk saved! 🏪");
    }
    setEditing(false);
    await load();
    setSaving(false);
  }

  function shareKiosk() {
    const identifier = kiosk.slug || phone;
    const url = `https://kaziapa.co.ke/?kiosk=${identifier}`;
    if (navigator.share) {
      navigator.share({ title: kiosk.name, text: `Check out ${kiosk.name} on KaziApa`, url }).catch(()=>{});
    } else {
      navigator.clipboard?.writeText(url);
      showToast("Kiosk link copied! Share it anywhere. 🔗");
    }
  }

  if(loading) return <div style={{ padding:40,textAlign:"center",color:T.textMuted }}>Loading...</div>;

  return (
    <div>
      {workForm && (
        <div onClick={()=>setWorkForm(null)} style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:998,display:"flex",alignItems:"flex-end" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.card,width:"100%",borderRadius:"18px 18px 0 0",padding:20,maxHeight:"90vh",overflowY:"auto" }}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:14 }}>{workForm.id?"Edit work":"Add work you have done"}</div>
            <Field label="What did you do? *" value={workForm.title} onChange={v=>setWorkForm({ ...workForm, title:v.slice(0,80) })} placeholder="e.g. Washed and ironed 40 school uniforms" />
            <Field label="Details (optional)" value={workForm.description} onChange={v=>setWorkForm({ ...workForm, description:v.slice(0,500) })} placeholder="How it went, what the customer needed" rows={3} />
            <Field label="Area (optional)" value={workForm.area} onChange={v=>setWorkForm({ ...workForm, area:v.slice(0,100) })} placeholder="e.g. Kasarani" />
            <Field label="Price or charge (optional)" value={workForm.price_note} onChange={v=>setWorkForm({ ...workForm, price_note:v.slice(0,100) })} placeholder="e.g. Ksh 4,000 for the whole job" />
            <Field label="Date done (optional)" value={workForm.done_on} onChange={v=>setWorkForm({ ...workForm, done_on:v })} type="date" />
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Before photo (optional)</label>
            <div style={{ marginBottom:14 }}><PhotoUploader photos={workForm.before} setPhotos={p=>setWorkForm(f=>({ ...f, before:typeof p==="function"?p(f.before):p }))} maxPhotos={1} /></div>
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Photos of the finished work (up to 4)</label>
            <div style={{ marginBottom:14 }}><PhotoUploader photos={workForm.after} setPhotos={p=>setWorkForm(f=>({ ...f, after:typeof p==="function"?p(f.after):p }))} maxPhotos={4} /></div>
            <div style={{ display:"flex",gap:8,marginTop:6 }}>
              <button onClick={()=>setWorkForm(null)} style={{ flex:1,padding:12,background:T.border,color:T.text,border:"none",borderRadius:11,fontWeight:700,cursor:"pointer" }}>Cancel</button>
              <button onClick={saveWork} disabled={workSaving} style={{ flex:2,padding:12,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:800,cursor:"pointer",opacity:workSaving?0.6:1 }}>{workSaving?"Saving...":"Save work"}</button>
            </div>
          </div>
        </div>
      )}
      <BackHeader title="🏪 My Kiosk" onBack={onBack} right={
        <button onClick={()=>setEditing(!editing)} style={{ background:T.accent,border:"none",borderRadius:20,padding:"6px 14px",fontSize:12,fontWeight:800,color:T.primary,cursor:"pointer" }}>
          {editing ? "Cancel" : "Edit"}
        </button>
      } />
      <div style={{ padding:16 }}>
        {!kiosk && !editing && (
          <div style={{ textAlign:"center",padding:"30px 0" }}>
            <div style={{ fontSize:56 }}>🏪</div>
            <div style={{ fontWeight:800,color:T.text,fontSize:17,marginTop:12 }}>Create Your Kiosk</div>
            <div style={{ fontSize:13,color:T.textMuted,marginTop:8,lineHeight:1.6 }}>Your digital market stall — show buyers who you are, what you sell and where to find you.</div>
            <button onClick={()=>setEditing(true)} style={{ marginTop:20,background:T.primary,color:"#fff",border:"none",borderRadius:13,padding:"13px 28px",fontSize:15,fontWeight:800,cursor:"pointer" }}>Set Up My Kiosk →</button>
          </div>
        )}
        {editing && (
          <div>
            <div style={{ fontWeight:800,color:T.text,fontSize:16,marginBottom:16 }}>🏪 {kiosk ? "Edit" : "Set Up"} Your Kiosk</div>
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Business photo (your shop front, stall, vehicle or your work)</label>
            <PhotoUploader photos={bannerPhotos} setPhotos={setBannerPhotos} maxPhotos={1} />
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:8 }}>Logo or profile photo</label>
            <PhotoUploader photos={logoPhotos} setPhotos={setLogoPhotos} maxPhotos={1} />
            <Field label="Kiosk name (your business or trade name)" value={name} onChange={v=>setName(v.slice(0,70))} placeholder="e.g. Araff Mtumba Bales, Mama Fua Ngumu, Tony Fundi Stima" />
            {!name.trim() && userName && (
              <div onClick={()=>setName(userName)} style={{ margin:"-6px 0 14px",fontSize:12,fontWeight:700,color:T.primary,cursor:"pointer" }}>I trade under my own name: use "{userName}"</div>
            )}
            <Field label="What You Sell" value={category} onChange={setCategory} placeholder="e.g. Second hand clothes, shoes, bags..." />
            <Field label="Location / Where to Find You" value={location} onChange={setLocation} placeholder="e.g. Nakuru Market, Stall 14, next to KCB" />
            <Field label="Your Story (Why buy from you?)" value={desc} onChange={setDesc} placeholder="e.g. 5 years experience sourcing Grade A mtumba from Nairobi. Quality guaranteed, fair prices..." rows={4} />
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>What best describes you?</label>
            <div style={{ display:"flex",flexWrap:"wrap",gap:8,marginBottom:14 }}>
              {Object.keys(KIOSK_TYPES).map(k=>(
                <div key={k} onClick={()=>setKType(kType===k?"":k)} style={{ padding:"8px 14px",borderRadius:20,fontSize:13,fontWeight:700,cursor:"pointer",background:kType===k?T.primary:T.card,color:kType===k?"#fff":T.text,border:`1px solid ${kType===k?T.primary:T.border}` }}>{KIOSK_TYPES[k]}</div>
              ))}
            </div>
            <Field label="Years of experience" value={years} onChange={v=>setYears(v.replace(/\D/g,"").slice(0,2))} placeholder="e.g. 5" type="tel" />
            <Field label="Areas you cover" value={areas} onChange={v=>setAreas(v.slice(0,200))} placeholder="e.g. Kasarani, Roysambu, Zimmerman, Ruaraka" />
            <Field label="Your charges (optional)" value={charges} onChange={v=>setCharges(v.slice(0,300))} placeholder="e.g. Washing Ksh 300 per load, ironing Ksh 20 per piece" rows={2} />
            <div onClick={()=>setAcceptsNitume(v=>!v)} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:14, marginBottom:16, cursor:"pointer" }}>
              <div>
                <div style={{ fontSize:13, fontWeight:700, color:T.text }}>🛍️ Accepts Nitume Requests</div>
                <div style={{ fontSize:11, color:T.textMuted, marginTop:2 }}>Show up as an eligible provider for fashion & photography Nitume jobs</div>
              </div>
              <div style={{ width:44, height:26, borderRadius:20, background:acceptsNitume?T.primary:T.border, position:"relative", flexShrink:0 }}>
                <div style={{ width:20, height:20, borderRadius:"50%", background:"#fff", position:"absolute", top:3, left:acceptsNitume?21:3, transition:"left 0.15s" }} />
              </div>
            </div>
            <div style={{ background:T.successSoft,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:"#145A36" }}>
              💡 A good kiosk description builds trust. Tell buyers your experience, your specialty, and why they should choose you.
            </div>
            <Btn onClick={save} disabled={saving}>{saving?"Saving...":"Save Kiosk →"}</Btn>
          </div>
        )}
        {kiosk && !editing && (
          <div>
            <div style={{ borderRadius:16,overflow:"hidden",marginBottom:16,background:T.card,border:`1px solid ${T.border}` }}>
              <div onClick={()=>{ if(!kiosk.banner_url) setEditing(true); }} style={{ position:"relative",height:170,background:kiosk.banner_url?`url(${kiosk.banner_url}) center/cover`:`linear-gradient(135deg,${T.primary},#003F8A)`,display:"flex",alignItems:"center",justifyContent:"center",cursor:kiosk.banner_url?"default":"pointer" }}>
                {!kiosk.banner_url && (
                  <div style={{ textAlign:"center",color:"#fff",padding:"0 20px" }}>
                    <div style={{ fontSize:30 }}>📷</div>
                    <div style={{ fontSize:14,fontWeight:800,marginTop:4 }}>Add a photo of your business</div>
                    <div style={{ fontSize:11,opacity:0.85,marginTop:2 }}>Shop front, stall, vehicle or your work</div>
                  </div>
                )}
                {kiosk.banner_url && (
                  <div onClick={()=>setEditing(true)} style={{ position:"absolute",top:10,right:10,background:"rgba(0,0,0,0.55)",color:"#fff",borderRadius:20,padding:"5px 12px",fontSize:11,fontWeight:700,cursor:"pointer" }}>📷 Change photo</div>
                )}
                <div onClick={e=>{ e.stopPropagation(); if(!kiosk.logo_url) setEditing(true); }} style={{ position:"absolute",bottom:-38,left:16,width:84,height:84,borderRadius:20,background:"#fff",border:"3px solid #fff",boxShadow:"0 4px 14px rgba(0,0,0,0.18)",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",cursor:kiosk.logo_url?"default":"pointer" }}>
                  {kiosk.logo_url
                    ? <img src={kiosk.logo_url} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }} />
                    : <div style={{ textAlign:"center",color:T.primary }}><div style={{ fontSize:24 }}>🏪</div><div style={{ fontSize:10,fontWeight:800 }}>+ Logo</div></div>}
                </div>
              </div>
              <div style={{ padding:"46px 16px 16px" }}>
                <div style={{ fontSize:20,fontWeight:900,color:T.text }}>{kiosk.name}</div>
                <div style={{ fontSize:13,color:T.textMid,marginTop:2 }}>📍 {kiosk.location}</div>
                {kiosk.category && <div style={{ background:T.primarySoft,color:T.primary,borderRadius:20,padding:"4px 12px",fontSize:12,fontWeight:700,display:"inline-block",marginTop:8 }}>{kiosk.category}</div>}
              </div>
            </div>
            {kiosk.description && <div style={{ fontSize:13,color:T.textMid,marginBottom:16,lineHeight:1.6,background:T.card,padding:12,borderRadius:12,border:`1px solid ${T.border}` }}>{kiosk.description}</div>}
            <button onClick={shareKiosk} style={{ width:"100%",padding:13,marginBottom:20,background:T.accent,color:T.primary,border:"none",borderRadius:12,fontWeight:800,fontSize:14,cursor:"pointer" }}>
              🔗 Share My Kiosk
            </button>
            {(()=>{
              const C = { primary:T.primary, card:T.card, border:T.border, text:T.text, muted:T.textMuted };
              const trend = dash ? (dash.views_7d - dash.views_prev_7d) : 0;
              const days = (dash && dash.views_by_day) || [];
              const maxN = Math.max(1, ...days.map(d=>d.n));
              const checks = [
                { ok:!!kiosk.banner_url, tip:"Add a photo of your business" },
                { ok:!!kiosk.logo_url, tip:"Add your logo or profile photo" },
                { ok:(kiosk.description||"").trim().length>=30, tip:"Write your story (at least a sentence or two)" },
                { ok:!!kiosk.kiosk_type, tip:"Say what best describes you" },
                { ok:kiosk.years_experience!=null && kiosk.years_experience!=="", tip:"Add your years of experience" },
                { ok:!!kiosk.areas_covered, tip:"List the areas you cover" },
                { ok:!!kiosk.charges, tip:"Add your charges" },
                { ok:listings.length>=3, tip:"Post at least 3 items or services" },
                { ok:work.length>=1, tip:"Add your first job with photos" },
                { ok:testimonials.some(t=>!t.hidden), tip:"Ask a customer for a testimonial" },
              ];
              const done = checks.filter(c=>c.ok).length;
              const pct = Math.round(done*100/checks.length);
              const todo = checks.filter(c=>!c.ok);
              return (
                <div>
                  {dash && (
                    <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12 }}>
                      <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:12 }}>
                        <div style={{ fontSize:11,color:T.textMuted,fontWeight:700 }}>Kiosk views (7 days)</div>
                        <div style={{ fontSize:22,fontWeight:900,color:T.primary }}>{dash.views_7d}</div>
                        <div style={{ fontSize:11,fontWeight:700,color:trend>=0?"#1E8E5A":"#C53030" }}>{trend>=0?"▲":"▼"} {Math.abs(trend)} vs last week</div>
                      </div>
                      <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:12 }}>
                        <div style={{ fontSize:11,color:T.textMuted,fontWeight:700 }}>Sales today</div>
                        <div style={{ fontSize:22,fontWeight:900,color:T.primary }}>Ksh {Number(dash.sales_today||0).toLocaleString()}</div>
                        <div style={{ fontSize:11,color:T.textMuted }}>{dash.completed_week} completed this week</div>
                      </div>
                      {dash.orders_to_confirm>0 && (
                        <div onClick={onOpenOrders} style={{ gridColumn:"1 / span 2",background:T.accent,borderRadius:12,padding:"12px 14px",display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer" }}>
                          <div style={{ fontSize:13,fontWeight:800,color:T.primary }}>🔔 {dash.orders_to_confirm} order{dash.orders_to_confirm===1?"":"s"} waiting for your confirmation</div>
                          <div style={{ fontSize:18,color:T.primary }}>→</div>
                        </div>
                      )}
                      {days.length>0 && (
                        <div style={{ gridColumn:"1 / span 2",background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:12 }}>
                          <div style={{ fontSize:11,color:T.textMuted,fontWeight:700,marginBottom:8 }}>Who is looking at your kiosk</div>
                          <div style={{ display:"flex",alignItems:"flex-end",gap:6,height:56 }}>
                            {days.map((d,i)=>(
                              <div key={i} style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"flex-end",height:"100%" }}>
                                <div style={{ fontSize:10,color:T.textMuted }}>{d.n}</div>
                                <div style={{ width:"100%",height:Math.max(3,Math.round(d.n*36/maxN)),background:T.primary,borderRadius:4,opacity:d.n?1:0.25 }} />
                              </div>
                            ))}
                          </div>
                          <div style={{ display:"flex",gap:6,marginTop:4 }}>{days.map((d,i)=><div key={i} style={{ flex:1,textAlign:"center",fontSize:10,color:T.textMuted }}>{d.d}</div>)}</div>
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:14,marginBottom:12 }}>
                    <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                      <div style={{ fontSize:14,fontWeight:800,color:T.text }}>Profile strength</div>
                      <div style={{ fontSize:14,fontWeight:900,color:pct>=80?"#1E8E5A":T.primary }}>{pct}%</div>
                    </div>
                    <div style={{ height:8,background:T.border,borderRadius:6,marginTop:8,overflow:"hidden" }}><div style={{ width:pct+"%",height:"100%",background:pct>=80?"#1E8E5A":T.primary }} /></div>
                    {todo.length>0
                      ? <div style={{ marginTop:10 }}>
                          <div style={{ fontSize:11,color:T.textMuted,fontWeight:700,marginBottom:4 }}>To improve your profile:</div>
                          {todo.slice(0,3).map((c,i)=><div key={i} onClick={()=>setEditing(true)} style={{ fontSize:13,color:T.primary,padding:"4px 0",cursor:"pointer" }}>• {c.tip}</div>)}
                        </div>
                      : <div style={{ fontSize:12,color:"#1E8E5A",marginTop:8,fontWeight:700 }}>Great profile! Customers can trust what they see.</div>}
                  </div>

                  <div style={{ fontWeight:800,color:T.text,fontSize:15,marginBottom:10 }}>Your track record</div>
                  <div style={{ marginBottom:16 }}><KioskTrackRecord rec={rec} kiosk={kiosk} C={C} /></div>

                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10 }}>
                    <div style={{ fontWeight:800,color:T.text,fontSize:15 }}>My work ({work.length})</div>
                    <div onClick={newWork} style={{ background:T.primary,color:"#fff",borderRadius:20,padding:"7px 14px",fontSize:12,fontWeight:800,cursor:"pointer" }}>+ Add work</div>
                  </div>
                  <div style={{ marginBottom:16 }}>
                    {work.length===0 && <div style={{ fontSize:13,color:T.textMuted,padding:"2px 0 6px" }}>Show what you have done: jobs, before and after photos, your best work. Customers trust what they can see.</div>}
                    {work.map(w=>(
                      <div key={w.id} style={{ background:T.card,border:`1px solid ${T.border}`,borderRadius:12,padding:12,marginBottom:8 }}>
                        <div style={{ display:"flex",gap:10 }}>
                          {(w.after_photos&&w.after_photos[0]) || w.before_photo
                            ? <img src={(w.after_photos&&w.after_photos[0])||w.before_photo} alt="" style={{ width:64,height:64,borderRadius:10,objectFit:"cover",flexShrink:0 }} />
                            : <div style={{ width:64,height:64,borderRadius:10,background:T.primarySoft,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0 }}>🛠️</div>}
                          <div style={{ flex:1,minWidth:0 }}>
                            <div style={{ fontSize:14,fontWeight:800,color:T.text }}>{w.title}</div>
                            <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{w.area?"📍 "+w.area:""}{w.area&&w.done_on?" · ":""}{w.done_on||""}</div>
                            <div style={{ display:"flex",gap:14,marginTop:6 }}>
                              <span onClick={()=>editWork(w)} style={{ fontSize:12,fontWeight:700,color:T.primary,cursor:"pointer" }}>Edit</span>
                              <span onClick={()=>deleteWork(w)} style={{ fontSize:12,fontWeight:700,color:"#C53030",cursor:"pointer" }}>Delete</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ fontWeight:800,color:T.text,fontSize:15,marginBottom:10 }}>Testimonials ({testimonials.filter(t=>!t.hidden).length})</div>
                  <div style={{ marginBottom:16 }}>
                    <KioskTestimonialList items={testimonials} C={C} onToggleHide={toggleHideTestimonial} />
                    <div style={{ fontSize:11,color:T.textMuted,marginTop:4 }}>Only people who chatted or traded with you can leave one. Share your kiosk link and ask happy customers.</div>
                  </div>
                </div>
              );
            })()}
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
              <div style={{ fontWeight:800,color:T.text,fontSize:15 }}>My Listings ({listings.length})</div>
              <button onClick={onAddItem} style={{ padding:"7px 14px",background:T.primary,color:"#fff",border:"none",borderRadius:20,fontSize:12,fontWeight:700,cursor:"pointer" }}>+ Add Item</button>
            </div>
            {listings.length === 0
              ? <div style={{ textAlign:"center",padding:"20px 0" }}>
                  <div style={{ color:T.textMuted,fontSize:13,marginBottom:12 }}>No listings yet.</div>
                  <button onClick={onAddItem} style={{ padding:"10px 20px",background:T.primary,color:"#fff",border:"none",borderRadius:20,fontSize:13,fontWeight:700,cursor:"pointer" }}>+ Post Your First Item</button>
                </div>
              : listings.map(l=>(
                <div key={l.id} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:10,alignItems:"center" }}>
                  {l.photos?.[0] ? <img src={l.photos[0]} alt="" style={{ width:56,height:56,borderRadius:10,objectFit:"cover",flexShrink:0 }} /> : <div style={{ width:56,height:56,borderRadius:10,background:T.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0 }}>📦</div>}
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{l.title}</div>
                    <div style={{ fontSize:12,color:T.primary,fontWeight:700 }}>{fmtListingPrice(l)}</div>
                    {l.sold && <div style={{ fontSize:11,color:T.coral,fontWeight:700 }}>SOLD</div>}
                    {l.featured && <div style={{ fontSize:11,color:T.accentDark,fontWeight:700 }}><Icon n="boost" s={11} /> Boosted</div>}
                  </div>
                </div>
              ))
            }
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MY LISTINGS (manage) ──────────────────────────────────────────────────────
function MyListingsScreen({ phone, showToast, onBack, onBoost, onViewListing }) {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // the listing currently in the edit modal
  const [eTitle, setETitle] = useState(""); const [ePrice, setEPrice] = useState(""); const [eDesc, setEDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(()=>{ load(); },[]);

  async function load() {
    setLoading(true);
    const { data } = await sb.from("listings").select("*").eq("seller_phone",phone).order("created_at",{ ascending:false });
    setListings(data||[]);
    setLoading(false);
  }

  function openEdit(l) {
    setEditing(l); setETitle(l.title||""); setEPrice(String(l.price_label || l.price || "")); setEDesc(l.description||"");
  }

  async function saveEdit() {
    if(!eTitle.trim() || !ePrice.trim()) { showToast("Title and price are required","error"); return; }
    setSaving(true);
    const priceNum = parsePriceInput(ePrice);
    if(priceNum > HIGH_PRICE_WARN) {
      const okHigh = await askConfirm(`Ksh ${priceNum.toLocaleString()} is a very high price. Is that correct?`, { okLabel:"Yes, save it" });
      if(!okHigh) { setSaving(false); return; }
    }
    const { error:upErr } = await sb.from("listings").update({ title:eTitle.trim(), price:priceNum, price_label:ePrice.trim(), description:eDesc.trim() }).eq("id",editing.id);
    if(upErr) { setSaving(false); showToast("Could not save. Try again.","error"); return; }
    setListings(ls=>ls.map(l=>l.id===editing.id ? { ...l, title:eTitle.trim(), price:priceNum, price_label:ePrice.trim(), description:eDesc.trim() } : l));
    setSaving(false); setEditing(null);
    showToast("Listing updated");
  }

  async function toggleKiosk(l) {
    const hide = !l.kiosk_hidden;
    const { error } = await sb.from("listings").update({ kiosk_hidden:hide }).eq("id",l.id);
    if(error) { showToast("Could not update. Please try again later.","error"); return; }
    setListings(ls=>ls.map(x=>x.id===l.id ? { ...x, kiosk_hidden:hide } : x));
    showToast(hide ? "Hidden from your kiosk" : "Shown on your kiosk again");
  }

  async function toggleSold(l) {
    const newSold = !l.sold;
    await sb.from("listings").update({ sold:newSold }).eq("id",l.id);
    setListings(ls=>ls.map(x=>x.id===l.id ? { ...x, sold:newSold } : x));
    showToast(newSold ? "Marked as sold" : "Marked as available again");
  }

  async function deleteListing(l) {
    await sb.from("listings").delete().eq("id",l.id);
    setListings(ls=>ls.filter(x=>x.id!==l.id));
    setConfirmDelete(null);
    showToast("Listing deleted");
  }

  return (
    <div>
      <BackHeader title={`My Listings (${listings.length})`} onBack={onBack} />
      <div style={{ padding:16 }}>
        {loading ? (
          <div style={{ textAlign:"center",padding:"40px 0",color:T.textMuted,fontSize:13 }}>Loading your listings…</div>
        ) : listings.length===0 ? (
          <div style={{ textAlign:"center",padding:"40px 0",color:T.textMuted,fontSize:13 }}>You haven't posted anything yet.</div>
        ) : listings.map(l=>(
          <div key={l.id} style={{ background:T.card,borderRadius:14,padding:12,marginBottom:12,border:`1px solid ${T.border}` }}>
            <div style={{ display:"flex",gap:10 }}>
              <div onClick={()=>onViewListing(l)} style={{ cursor:"pointer",flexShrink:0 }}>
                {l.photos?.[0] ? <img src={l.photos[0]} alt="" style={{ width:64,height:64,borderRadius:10,objectFit:"cover" }} /> : <div style={{ width:64,height:64,borderRadius:10,background:T.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:26 }}>📦</div>}
              </div>
              <div style={{ flex:1,minWidth:0 }} onClick={()=>onViewListing(l)}>
                <div style={{ fontWeight:700,color:T.text,fontSize:14,cursor:"pointer" }}>{l.title}</div>
                <div style={{ fontSize:13,color:T.primary,fontWeight:700 }}>{fmtListingPrice(l)}</div>
                <div style={{ display:"flex",gap:6,marginTop:4 }}>
                  {l.sold && <span style={{ fontSize:10,fontWeight:800,color:"#fff",background:T.coral,borderRadius:6,padding:"2px 7px" }}>SOLD</span>}
                  {l.featured && <span style={{ fontSize:10,fontWeight:800,color:T.primary,background:T.accentSoft,borderRadius:6,padding:"2px 7px" }}><Icon n="boost" s={11} /> BOOSTED</span>}
                  {l.kiosk_hidden && <span style={{ fontSize:10,fontWeight:800,color:T.textMuted,background:T.border,borderRadius:6,padding:"2px 7px" }}>HIDDEN FROM KIOSK</span>}
                </div>
              </div>
            </div>
            <div style={{ display:"flex",gap:6,marginTop:10,flexWrap:"wrap" }}>
              <button onClick={()=>openEdit(l)} style={{ flex:1,minWidth:70,padding:"8px 6px",background:T.border,color:T.text,border:"none",borderRadius:9,fontSize:12,fontWeight:700,cursor:"pointer" }}>✏️ Edit</button>
              <button onClick={()=>toggleSold(l)} style={{ flex:1,minWidth:70,padding:"8px 6px",background:l.sold?T.accentSoft:T.successSoft||T.border,color:l.sold?T.accentDark:T.success||T.text,border:"none",borderRadius:9,fontSize:12,fontWeight:700,cursor:"pointer" }}>{l.sold ? "↺ Relist" : "✓ Mark Sold"}</button>
              <button onClick={()=>toggleKiosk(l)} style={{ flex:1,minWidth:70,padding:"8px 6px",background:T.border,color:T.text,border:"none",borderRadius:9,fontSize:12,fontWeight:700,cursor:"pointer" }}>{l.kiosk_hidden ? "👁 Show on kiosk" : "🙈 Hide from kiosk"}</button>
              {!l.featured && <button onClick={()=>onBoost(l)} style={{ flex:1,minWidth:70,padding:"8px 6px",background:T.accent,color:T.primary,border:"none",borderRadius:9,fontSize:12,fontWeight:700,cursor:"pointer" }}><Icon n="boost" s={14} /> Boost</button>}
              <button onClick={()=>setConfirmDelete(l)} style={{ flex:1,minWidth:70,padding:"8px 6px",background:"transparent",color:T.coral,border:`1px solid ${T.coral}`,borderRadius:9,fontSize:12,fontWeight:700,cursor:"pointer" }}>🗑 Delete</button>
            </div>
          </div>
        ))}
      </div>

      {/* Edit modal */}
      {editing && (
        <div onClick={()=>setEditing(null)} style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:998,display:"flex",alignItems:"flex-end" }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.card,width:"100%",borderRadius:"18px 18px 0 0",padding:20,maxHeight:"85vh",overflowY:"auto" }}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:14 }}>Edit Listing</div>
            <Field label="Title" value={eTitle} onChange={setETitle} />
            <Field label="Price (Ksh)" value={ePrice} onChange={setEPrice} />
            <Field label="Description" value={eDesc} onChange={setEDesc} rows={4} />
            <div style={{ display:"flex",gap:8,marginTop:10 }}>
              <button onClick={()=>setEditing(null)} style={{ flex:1,padding:12,background:T.border,color:T.text,border:"none",borderRadius:11,fontWeight:700,cursor:"pointer" }}>Cancel</button>
              <button onClick={saveEdit} disabled={saving} style={{ flex:1,padding:12,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:700,cursor:"pointer",opacity:saving?0.6:1 }}>{saving?"Saving…":"Save Changes"}</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <div onClick={()=>setConfirmDelete(null)} style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:998,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:T.card,borderRadius:16,padding:20,maxWidth:320 }}>
            <div style={{ fontWeight:800,fontSize:15,color:T.text,marginBottom:6 }}>Delete this listing?</div>
            <div style={{ fontSize:13,color:T.textMuted,marginBottom:16 }}>"{confirmDelete.title}" will be permanently removed. This can't be undone.</div>
            <div style={{ display:"flex",gap:8 }}>
              <button onClick={()=>setConfirmDelete(null)} style={{ flex:1,padding:11,background:T.border,color:T.text,border:"none",borderRadius:10,fontWeight:700,cursor:"pointer" }}>Cancel</button>
              <button onClick={()=>deleteListing(confirmDelete)} style={{ flex:1,padding:11,background:T.coral,color:"#fff",border:"none",borderRadius:10,fontWeight:700,cursor:"pointer" }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── MY MARKET ────────────────────────────────────────────────────────────────
function priceNumbers(label) {
  return String(label ?? "").replace(/(\d),(?=\d)/g,"$1").match(/\d+(?:\.\d+)?/g) || [];
}
// First number in what the seller typed: "12,000-20,000" -> 12000, "1,200,000" -> 1200000
function parsePriceInput(v) {
  const n = priceNumbers(v);
  return n.length ? Math.round(parseFloat(n[0])) : 0;
}
// Trustworthy single price for checkout: 0 when the label is a range or no price was given
function listingPriceNumber(l) {
  const n = priceNumbers(l?.price_label);
  if(n.length >= 2) return 0;
  if(n.length === 1) return Math.round(parseFloat(n[0]));
  return Number(l?.price) || 0;
}
// What buyers see: never "Ksh 0", never a corrupted range number
function fmtListingPrice(l) {
  const label = String(l?.price_label ?? "").trim();
  if(label && /\d/.test(label)) return /^(ksh|kes|sh)\b/i.test(label) ? label.replace(/^(ksh|kes|sh)\.?\s*/i,"Ksh ") : `Ksh ${label}`;
  const n = Number(l?.price) || 0;
  return n > 0 ? `Ksh ${n.toLocaleString()}` : "Price on request";
}
const HIGH_PRICE_WARN = 5000000;

function fmtBudget(b) {
  const n = Number(b);
  return n > 0 ? `Ksh ${n.toLocaleString()}` : "Budget not specified";
}

function haversineKm(lat1,lng1,lat2,lng2) {
  const R=6371, dLat=(lat2-lat1)*Math.PI/180, dLng=(lng2-lng1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function MarketListScreen({ phone, userName, town, showToast, onBack, onOpenMarket }) {
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const [sName, setSName] = useState(""); const [sCounty, setSCounty] = useState("");
  const [sTown, setSTown] = useState(""); const [sType, setSType] = useState("");
  const [sDesc, setSDesc] = useState(""); const [submitting, setSubmitting] = useState(false);
  const [dupeWarning, setDupeWarning] = useState(null);
  const [myMarkets, setMyMarkets] = useState([]);
  const [myMarketsLoading, setMyMarketsLoading] = useState(true);

  useEffect(()=>{ load(); loadMyMarkets(); },[]);

  async function loadMyMarkets() {
    setMyMarketsLoading(true);
    const { data:memAll } = await sb.from("market_members").select("market_id,status").eq("phone",phone);
    const mem = (memAll||[]).filter(x=>x.status!=="PENDING" && x.status!=="REJECTED");
    if(mem && mem.length) {
      const { data:ms } = await sb.from("markets").select("*").in("id", mem.map(m=>m.market_id)).eq("status","ACTIVE").or("type.is.null,type.eq.market");
      setMyMarkets(ms||[]);
    } else setMyMarkets([]);
    setMyMarketsLoading(false);
  }

  async function load() {
    setLoading(true);
    const { data } = await sb.from("markets").select("*").eq("status","ACTIVE").or("type.is.null,type.eq.market").order("is_featured",{ ascending:false }).order("name");
    setMarkets(data||[]);
    setLoading(false);
  }

  function findNearMe() {
    if(!navigator.geolocation) { showToast("Location not supported on this device","error"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos)=>{ setCoords({ lat:pos.coords.latitude, lng:pos.coords.longitude }); setLocating(false); },
      ()=>{ showToast("Couldn't get your location","error"); setLocating(false); },
      { enableHighAccuracy:true, timeout:8000 }
    );
  }

  const filtered = markets.filter(m => {
    if(!search.trim()) return true;
    const q = search.toLowerCase();
    return m.name.toLowerCase().includes(q) || (m.town||"").toLowerCase().includes(q) || (m.county||"").toLowerCase().includes(q);
  });

  const withDistance = coords ? markets
    .filter(m=>m.latitude && m.longitude)
    .map(m=>({ ...m, dist:haversineKm(coords.lat,coords.lng,m.latitude,m.longitude) }))
    .sort((a,b)=>a.dist-b.dist)
    .slice(0,8)
    : [];

  const featured = markets.filter(m=>m.is_featured).slice(0,10);

  async function checkDupeAndSuggest() {
    if(!sName.trim() || !sTown.trim()) { showToast("Enter at least a market name and town","error"); return; }
    const q = sName.trim().toLowerCase();
    const possibleDupe = markets.find(m => m.name.toLowerCase().includes(q) || q.includes(m.name.toLowerCase()));
    if(possibleDupe && !dupeWarning) { setDupeWarning(possibleDupe); return; }
    setSubmitting(true);
    const slug = (sName+"-"+sTown+"-"+Date.now()).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
    await sb.from("markets").insert({
      name:sName.trim(), slug, county:sCounty.trim()||null, town:sTown.trim(),
      description:sDesc.trim()||null, market_level:"COMMUNITY",
      source_type:"COMMUNITY_SUGGESTED", status:"PENDING_REVIEW", suggested_by_phone:phone
    });
    showToast("Market suggested! We'll review it soon. 🙏");
    setShowSuggest(false); setSName(""); setSCounty(""); setSTown(""); setSType(""); setSDesc(""); setDupeWarning(null);
    setSubmitting(false);
  }

  return (
    <div>
      <BackHeader title="🏬 My Market" onBack={onBack} />
      <div style={{ padding:16 }}>
        <div style={{ background:T.card,borderRadius:13,padding:"11px 14px",display:"flex",alignItems:"center",gap:8,border:`1px solid ${T.border}`,marginBottom:16 }}>
          <span style={{ fontSize:16 }}>🔍</span>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search market, town or county..."
            style={{ border:"none",outline:"none",flex:1,fontSize:14,color:T.text,background:"transparent" }} />
          {search && <span onClick={()=>setSearch("")} style={{ color:T.textMuted,cursor:"pointer",fontSize:20 }}>×</span>}
        </div>

        {loading ? <div style={{ padding:40,textAlign:"center",color:T.textMuted }}>Loading markets...</div> : search ? (
          <div>
            <div style={{ fontSize:13,fontWeight:800,color:T.text,marginBottom:10 }}>{filtered.length} result{filtered.length!==1?"s":""}</div>
            {filtered.map(m=><MarketRow key={m.id} m={m} onClick={()=>onOpenMarket(m)} />)}
            {filtered.length===0 && <div style={{ textAlign:"center",padding:"20px 0",color:T.textMuted,fontSize:13 }}>No matching market found.</div>}
          </div>
        ) : (
          <div>
            {!myMarketsLoading && myMarkets.length>0 && (
              <>
                <div style={{ fontSize:13,fontWeight:800,color:T.text,marginBottom:10 }}>📌 My Markets</div>
                {myMarkets.map(m=><MarketRow key={m.id} m={m} onClick={()=>onOpenMarket(m)} />)}
              </>
            )}
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10,marginTop:myMarkets.length>0?20:0 }}>
              <div style={{ fontSize:13,fontWeight:800,color:T.text }}>📍 Markets Near You</div>
              {!coords && <span onClick={findNearMe} style={{ color:T.primary,fontSize:12,fontWeight:700,cursor:"pointer" }}>{locating?"Locating...":"Use my location"}</span>}
            </div>
            {coords ? (withDistance.length ? withDistance.map(m=>
              <MarketRow key={m.id} m={m} sub={`${m.dist.toFixed(1)} km away`} onClick={()=>onOpenMarket(m)} />
            ) : <div style={{ fontSize:12,color:T.textMuted,marginBottom:16 }}>No markets with location data nearby yet — try search below.</div>
            ) : <div style={{ fontSize:12,color:T.textMuted,marginBottom:16 }}>Turn on location to see markets near you.</div>}

            <div style={{ fontSize:13,fontWeight:800,color:T.text,margin:"20px 0 10px" }}>⭐ Popular Markets</div>
            {featured.map(m=><MarketRow key={m.id} m={m} onClick={()=>onOpenMarket(m)} />)}

            <div style={{ fontSize:13,fontWeight:800,color:T.text,margin:"20px 0 10px" }}>🇰🇪 All Markets ({markets.length})</div>
            {markets.slice(0,25).map(m=><MarketRow key={m.id} m={m} onClick={()=>onOpenMarket(m)} />)}
          </div>
        )}

        <div onClick={()=>setShowSuggest(true)} style={{ marginTop:20,textAlign:"center",padding:14,border:`1.5px dashed ${T.border}`,borderRadius:13,cursor:"pointer" }}>
          <div style={{ fontWeight:800,color:T.primary,fontSize:13 }}>➕ Can't find your market?</div>
          <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Suggest it — we'll review and add it</div>
        </div>
      </div>

      {showSuggest && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setShowSuggest(false)}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%",maxHeight:"85vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:16 }}>➕ Suggest a Market</div>
            <Field label="Market Name" value={sName} onChange={setSName} placeholder="e.g. Kondele Market" />
            <Field label="Town / Trading Centre" value={sTown} onChange={setSTown} placeholder="e.g. Kisumu" />
            <Field label="County" value={sCounty} onChange={setSCounty} placeholder="e.g. Kisumu" />
            <Field label="Description (optional)" value={sDesc} onChange={setSDesc} placeholder="What's it known for?" rows={3} />
            {dupeWarning && (
              <div style={{ background:T.accentSoft,borderRadius:12,padding:12,marginBottom:16,fontSize:12,color:T.accentDark }}>
                ⚠️ We may already have this market: <b>{dupeWarning.name}</b> ({dupeWarning.town}). Tap Submit again to suggest it anyway, or close this and search for it.
              </div>
            )}
            <Btn onClick={checkDupeAndSuggest} disabled={submitting}>{submitting?"Submitting...":dupeWarning?"Submit Anyway →":"Submit for Review →"}</Btn>
            <button onClick={()=>{ setShowSuggest(false); setDupeWarning(null); }} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function MarketRow({ m, sub, onClick }) {
  const levelIcon = m.market_level==="MAJOR" ? "⭐" : m.market_level==="TOWN" ? "🏬" : "🏪";
  return (
    <div onClick={onClick} style={{ background:T.card,borderRadius:13,padding:14,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:12,cursor:"pointer" }}>
      <div style={{ fontSize:24 }}>{levelIcon}</div>
      <div style={{ flex:1,minWidth:0 }}>
        <div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{m.name}</div>
        <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{sub || [m.town,m.county].filter(Boolean).join(", ")}</div>
      </div>
      <div style={{ color:T.textMuted,fontSize:16 }}>›</div>
    </div>
  );
}

function HoodRow({ h, sub, onClick }) {
  const icon = h.level==="COUNTY" ? "🗺️" : h.level==="TOWN" ? "🏘️" : "📍";
  return (
    <div onClick={onClick} style={{ background:T.card,borderRadius:13,padding:14,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:12,cursor:"pointer" }}>
      <div style={{ fontSize:22 }}>{icon}</div>
      <div style={{ flex:1,minWidth:0 }}>
        <div style={{ fontWeight:700,color:T.text,fontSize:14 }}>{h.name}</div>
        {sub && <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{sub}</div>}
      </div>
      <div style={{ color:T.textMuted,fontSize:16 }}>›</div>
    </div>
  );
}

function HoodListScreen({ phone, userName, showToast, onBack, onOpenMarket, navState, setNavState }) {
  const { view, county, town, search } = navState;
  function setView(v){ setNavState(s=>({ ...s, view:v })); }
  function setCounty(c){ setNavState(s=>({ ...s, county:c })); }
  function setTown(t){ setNavState(s=>({ ...s, town:t })); }
  function setSearch(sv){ setNavState(s=>({ ...s, search:sv })); }
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchResults, setSearchResults] = useState([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [sName, setSName] = useState("");
  const [sLevel, setSLevel] = useState("ESTATE");
  const [sCounty, setSCounty] = useState("");
  const [sTown, setSTown] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Restore whatever view (root / county / town) and search the user left off at,
  // instead of always resetting to root when this screen remounts.
  useEffect(()=>{
    if(view==="town" && town) loadEstatesForTown(town);
    else if(view==="county" && county) loadTownsForCounty(county);
    else loadRoot();
    if(search.trim()) runSearch(search);
  },[]);

  async function loadRoot() {
    setLoading(true);
    const { data } = await sb.from("markets").select("*").eq("type","hood").eq("level","COUNTY").eq("status","ACTIVE").order("name");
    setItems(data||[]); setLoading(false);
  }

  async function loadTownsForCounty(c) {
    setLoading(true);
    const { data } = await sb.from("markets").select("*").eq("type","hood").eq("level","TOWN").eq("parent_id",c.id).eq("status","ACTIVE").order("name");
    setItems(data||[]); setLoading(false);
  }

  async function loadEstatesForTown(t) {
    setLoading(true);
    const { data } = await sb.from("markets").select("*").eq("type","hood").eq("level","ESTATE").eq("parent_id",t.id).eq("status","ACTIVE").order("name");
    setItems(data||[]); setLoading(false);
  }

  function openCounty(c) { setCounty(c); setTown(null); setView("county"); loadTownsForCounty(c); }
  function openTown(t) { setTown(t); setView("town"); loadEstatesForTown(t); }

  function goBackOneLevel() {
    if(view==="town") { setView("county"); setTown(null); loadTownsForCounty(county); }
    else if(view==="county") { setView("root"); setCounty(null); loadRoot(); }
    else onBack();
  }

  async function runSearch(text) {
    setSearch(text);
    if(!text.trim()) { setSearchResults([]); return; }
    const { data } = await sb.from("markets").select("*").eq("type","hood").eq("status","ACTIVE").ilike("name",`%${text.trim()}%`).limit(20);
    setSearchResults(data||[]);
  }

  async function submitSuggestion() {
    if(!sName.trim()) { showToast("Enter the name first","error"); return; }
    const countyName = county?.name || sCounty.trim();
    const townName = town?.name || sTown.trim();
    if(sLevel!=="COUNTY" && !countyName) { showToast("Enter the county it is in","error"); return; }
    if(sLevel==="ESTATE" && !townName) { showToast("Enter the town it is in","error"); return; }
    setSubmitting(true);
    const slug = (sName+"-"+Date.now()).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
    const parent_id = sLevel==="TOWN" ? (county?.id || null) : sLevel==="ESTATE" ? (town?.id || null) : null;
    const where = sLevel==="COUNTY" ? null : [countyName, sLevel==="ESTATE" ? townName : null].filter(Boolean).join(" › ");
    const { error } = await sb.from("markets").insert({
      type:"hood", level:sLevel, name:sName.trim(), county: countyName || sName.trim(),
      parent_id, description: where ? `Suggested under: ${where}` : null,
      status:"PENDING_REVIEW", source_type:"COMMUNITY_SUGGESTED", suggested_by_phone:phone, slug
    });
    setSubmitting(false);
    if(error) { showToast("Couldn't send it: " + error.message, "error"); return; }
    showToast("Suggested! We'll review and add it soon 🙏");
    setShowSuggest(false); setSName(""); setSCounty(""); setSTown("");
  }

  const crumb = [county?.name, town?.name].filter(Boolean).join(" › ");

  return (
    <div>
      <BackHeader title={`🏘️ ${town?.name || county?.name || "My Hood"}`} onBack={goBackOneLevel} />
      <div style={{ padding:16 }}>
        {view==="root" && (
          <div style={{ background:T.card,borderRadius:13,padding:"11px 14px",display:"flex",alignItems:"center",gap:8,border:`1px solid ${T.border}`,marginBottom:16 }}>
            <span style={{ fontSize:16 }}>🔍</span>
            <input value={search} onChange={e=>runSearch(e.target.value)} placeholder="Search your estate, town or county..."
              style={{ border:"none",outline:"none",flex:1,fontSize:14,color:T.text,background:"transparent" }} />
            {search && <span onClick={()=>{ setSearch(""); setSearchResults([]); }} style={{ color:T.textMuted,cursor:"pointer",fontSize:20 }}>×</span>}
          </div>
        )}

        {crumb && <div style={{ fontSize:12,color:T.textMuted,marginBottom:14 }}>{crumb}</div>}

        {loading ? <div style={{ padding:40,textAlign:"center",color:T.textMuted }}>Loading...</div> : search.trim() ? (
          <div>
            <div style={{ fontSize:13,fontWeight:800,color:T.text,marginBottom:10 }}>{searchResults.length} result{searchResults.length!==1?"s":""}</div>
            {searchResults.map(h=>
              <HoodRow key={h.id} h={h} sub={h.level} onClick={()=>onOpenMarket(h)} />
            )}
            {searchResults.length===0 && <div style={{ textAlign:"center",padding:"20px 0",color:T.textMuted,fontSize:13 }}>No match — suggest it below.</div>}
          </div>
        ) : (
          <div>
            {items.map(h=>
              <HoodRow key={h.id} h={h}
                onClick={()=> h.level==="COUNTY" ? openCounty(h) : h.level==="TOWN" ? openTown(h) : onOpenMarket(h)} />
            )}
            {items.length===0 && (
              <div style={{ textAlign:"center",padding:"20px 0",color:T.textMuted,fontSize:13 }}>
                Nothing seeded here yet — be the first to suggest it below.
              </div>
            )}
            {view!=="root" && (
              <div onClick={()=>onOpenMarket(view==="town" ? town : county)}
                style={{ marginTop:10,textAlign:"center",padding:12,border:`1px solid ${T.border}`,borderRadius:13,cursor:"pointer",fontSize:13,fontWeight:700,color:T.primary }}>
                Use "{view==="town" ? town.name : county.name}" as my Hood →
              </div>
            )}
          </div>
        )}

        <div onClick={()=>{ setSLevel(view==="county" ? "TOWN" : "ESTATE"); setShowSuggest(true); }} style={{ marginTop:20,textAlign:"center",padding:14,border:`1.5px dashed ${T.border}`,borderRadius:13,cursor:"pointer" }}>
          <div style={{ fontWeight:800,color:T.primary,fontSize:13 }}>➕ Don't see your area?</div>
          <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>Suggest it — we'll review and add it</div>
        </div>
      </div>

      {showSuggest && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setShowSuggest(false)}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:12 }}>➕ Suggest your area</div>
            <div style={{ display:"flex",gap:8,marginBottom:14 }}>
              {[["ESTATE","Estate / Area"],["TOWN","Town"],["COUNTY","County"]].map(([v,lbl])=>(
                <div key={v} onClick={()=>setSLevel(v)} style={{ flex:1,textAlign:"center",padding:"9px 4px",borderRadius:10,fontSize:12,fontWeight:700,cursor:"pointer",
                  border:`1.5px solid ${sLevel===v ? T.primary : T.border}`, background: sLevel===v ? T.primary : "transparent", color: sLevel===v ? "#fff" : T.text }}>{lbl}</div>
              ))}
            </div>
            <Field label="Name" value={sName} onChange={setSName} placeholder={sLevel==="ESTATE" ? "e.g. Kaptembwa" : sLevel==="TOWN" ? "e.g. Nakuru Town" : "e.g. Nakuru"} />
            {sLevel!=="COUNTY" && !county && <Field label="County it is in" value={sCounty} onChange={setSCounty} placeholder="e.g. Nakuru" />}
            {sLevel==="ESTATE" && !town && <Field label="Town it is in" value={sTown} onChange={setSTown} placeholder="e.g. Nakuru Town" />}
            <Btn onClick={submitSuggestion} disabled={submitting}>{submitting?"Submitting...":"Submit for Review →"}</Btn>
            <button onClick={()=>setShowSuggest(false)} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function NitumePin({ id, mt }) {
  const [pin, setPin] = useState(null);
  useEffect(()=>{
    let alive = true;
    sb.from("nitume_pins").select("pin").eq("request_id", String(id)).limit(1).then(({ data })=>{ if(alive && data && data[0]) setPin(data[0].pin); });
    return ()=>{ alive = false; };
  },[id]);
  if(!pin) return null;
  return (
    <div style={{ marginTop:mt||10, background:T.accentSoft, borderRadius:10, padding:10, textAlign:"center" }}>
      <div style={{ fontSize:11, color:T.textMuted, marginBottom:4 }}>Give this PIN to the provider on receipt:</div>
      <div style={{ fontSize:22, fontWeight:900, color:T.accentDark, letterSpacing:4 }}>{pin}</div>
    </div>
  );
}

const MARKET_ROLES = ["Buyer","Seller","Retailer","Wholesaler","Shop Owner","Agent","Supplier","Hotel/Food Vendor","Transporter","Shopper","Service Provider","Worker","Other"];
const HOOD_ROLES = ["Resident","Buyer","Seller","Fundi/Service Provider","Landlord/Agent","Job Seeker","Employer","Shop Owner","Transporter","Other"];
const NON_KIOSK_ROLES = ["Buyer","Worker","Resident","Job Seeker"]; // roles that don't imply "I have a stall/business here"

function MarketProfileScreen({ market, phone, userName, showToast, onBack, onAddBusiness, onRequestGuide, onOpenPlace }) {
  const d9 = (x)=>String(x||"").replace(/\D/g,"").slice(-9);
  const isPlace = !!market.place_type;
  const isPlaceAdmin = isPlace && (d9(market.suggested_by_phone)===d9(phone) || ADMIN_PHONES.includes(phone));
  const maskPhone = (x)=>String(x||"").replace(/\D/g,"").replace(/^(\d{3})\d+(\d{3})$/,"$1***$2");
  const [tab, setTab] = useState(market.type==="hood" ? "notices" : "directory");
  const [kiosks, setKiosks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [joined, setJoined] = useState(false);
  const [myRoles, setMyRoles] = useState([]);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [modalStep, setModalStep] = useState("roles"); // roles | kioskOffer
  const [pickedRoles, setPickedRoles] = useState([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [existingKioskInfo, setExistingKioskInfo] = useState(null);
  const [shopListings, setShopListings] = useState([]);
  const [marketRequests, setMarketRequests] = useState([]);
  const [marketJobs, setMarketJobs] = useState([]);
  const [marketServices, setMarketServices] = useState([]);
  const [marketTransport, setMarketTransport] = useState([]);
  const [marketGuides, setMarketGuides] = useState([]);
  const [quickChat, setQuickChat] = useState(null);
  const [notices, setNotices] = useState([]);
  const [showPostNotice, setShowPostNotice] = useState(false);
  const [noticeCategory, setNoticeCategory] = useState("community");
  const [noticeMessage, setNoticeMessage] = useState("");
  const [postingNotice, setPostingNotice] = useState(false);
  const [noticeError, setNoticeError] = useState("");
  const [reportingNotice, setReportingNotice] = useState(null);
  const [noticeFilterCat, setNoticeFilterCat] = useState("all");
  const [noticeSearch, setNoticeSearch] = useState("");
  const [spaces, setSpaces] = useState([]);
  const [showPostSpace, setShowPostSpace] = useState(false);
  const [spaceType, setSpaceType] = useState("stall");
  const [spaceOwnership, setSpaceOwnership] = useState("owner");
  const [spaceSection, setSpaceSection] = useState("");
  const [spaceSize, setSpaceSize] = useState("");
  const [spaceRent, setSpaceRent] = useState("");
  const [spaceDeposit, setSpaceDeposit] = useState("");
  const [spaceDesc, setSpaceDesc] = useState("");
  const [spacePhotos, setSpacePhotos] = useState([]);
  const [spaceTemporary, setSpaceTemporary] = useState(false);
  const [postingSpace, setPostingSpace] = useState(false);
  const [spaceError, setSpaceError] = useState("");
  const [tabLoading, setTabLoading] = useState(false);
  const [loadedTabs, setLoadedTabs] = useState({});
  const [pending, setPending] = useState(false);
  const [kids, setKids] = useState([]);
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [placeName, setPlaceName] = useState("");
  const [placeType, setPlaceType] = useState("APARTMENT");
  const [placeSimilar, setPlaceSimilar] = useState([]);
  const [savingPlace, setSavingPlace] = useState(false);
  const [joinRequests, setJoinRequests] = useState([]);
  const [joinNote, setJoinNote] = useState("");

  useEffect(()=>{ load(); },[market.id]);
  useEffect(()=>{ loadTab(tab); },[tab, market.id]);
  useEffect(()=>{ if(tab==="notices") loadTab("notices"); },[noticeFilterCat]);

  async function loadTab(t) {
    if(t==="directory" || t==="info") return; // handled by load()
    setTabLoading(true);
    if(t==="shop") {
      const { data } = await sb.from("listings").select("*").eq("market_id",market.id).not("category","in","(kazi,fundi,usafiri)").order("created_at",{ ascending:false }).limit(30);
      setShopListings(data||[]);
    } else if(t==="requests") {
      const { data } = await sb.from("requests").select("*").eq("market_id",market.id).order("created_at",{ ascending:false }).limit(30);
      setMarketRequests(data||[]);
    } else if(t==="jobs") {
      const { data } = await sb.from("listings").select("*").eq("market_id",market.id).eq("category","kazi").order("created_at",{ ascending:false }).limit(30);
      setMarketJobs(data||[]);
    } else if(t==="services") {
      const { data } = await sb.from("listings").select("*").eq("market_id",market.id).eq("category","fundi").order("created_at",{ ascending:false }).limit(30);
      setMarketServices(data||[]);
    } else if(t==="transport") {
      const { data } = await sb.from("listings").select("*").eq("market_id",market.id).eq("category","usafiri").order("created_at",{ ascending:false }).limit(30);
      setMarketTransport(data||[]);
    } else if(t==="guides") {
      const { data:gm } = await sb.from("nitume_guide_markets").select("phone,knows_notes").eq("market_id",market.id);
      if(gm && gm.length) {
        const { data:us } = await sb.from("users").select("phone,name,town,nitume_rating_avg,nitume_completed_count,is_verified_shopper").in("phone", gm.map(g=>g.phone));
        const merged = (us||[]).map(u => ({ ...u, knows_notes: gm.find(g=>g.phone===u.phone)?.knows_notes }));
        setMarketGuides(merged);
      } else setMarketGuides([]);
    } else if(t==="notices") {
      let nq = sb.from("market_notices").select("*").eq("market_id",market.id).eq("status","active").gt("expires_at",new Date().toISOString()).order("created_at",{ ascending:false }).limit(50);
      if(noticeFilterCat!=="all") nq = nq.eq("category",noticeFilterCat);
      if(noticeSearch.trim()) nq = nq.ilike("message",`%${noticeSearch.trim()}%`);
      const { data } = await nq;
      setNotices(data||[]);
    } else if(t==="spaces") {
      const { data } = await sb.from("market_spaces").select("*").eq("market_id",market.id).eq("status","active").gt("expires_at",new Date().toISOString()).order("created_at",{ ascending:false }).limit(50);
      setSpaces(data||[]);
    }
    setLoadedTabs(p=>({...p,[t]:true}));
    setTabLoading(false);
  }

  async function load() {
    setLoading(true);
    const { data:km } = await sb.from("kiosk_markets").select("kiosk_phone").eq("market_id", market.id);
    if(km && km.length) {
      const { data:ks } = await sb.from("kiosks").select("*").in("phone", km.map(r=>r.kiosk_phone));
      setKiosks(ks||[]);
    } else setKiosks([]);
    const { data:mem } = await sb.from("market_members").select("id,roles,status").eq("phone",phone).eq("market_id",market.id).limit(1);
    if(mem && mem.length) { const st = mem[0].status || "APPROVED"; setPending(st==="PENDING"); setJoined(st==="APPROVED"); setMyRoles(mem[0].roles||[]); }
    else { setJoined(false); setPending(false); setMyRoles([]); }
    if(market.type==="hood" && market.level==="ESTATE" && !market.place_type) {
      const { data:ks } = await sb.from("markets").select("*").eq("parent_id",market.id).not("place_type","is",null).eq("status","ACTIVE").order("name");
      setKids(ks||[]);
    }
    if(isPlaceAdmin) {
      const { data:rq } = await sb.from("market_members").select("id,phone,roles,join_note,created_at").eq("market_id",market.id).eq("status","APPROVED").order("created_at");
      setJoinRequests((rq||[]).filter(x=>d9(x.phone)!==d9(market.suggested_by_phone) && d9(x.phone)!==d9(phone)));
    }
    setLoading(false);
  }

  function openRolePicker() {
    setPickedRoles(myRoles.length ? myRoles : []);
    setModalStep("roles");
    setShowRoleModal(true);
  }

  function toggleRole(r) {
    setPickedRoles(prev => prev.includes(r) ? prev.filter(x=>x!==r) : [...prev, r]);
  }

  async function confirmRoles() {
    if(pickedRoles.length===0) { showToast("Pick at least one role","error"); return; }
    setSavingRoles(true);
    const up = await sb.from("market_members").upsert({ phone, market_id:market.id, roles:pickedRoles, ...(isPlace && joinNote.trim() ? { join_note: joinNote.trim().slice(0,60) } : {}) }, { onConflict:"phone,market_id" }).select("status").limit(1);
    const memStatus = (up.data && up.data[0] && up.data[0].status) || (market.place_type ? "PENDING" : "APPROVED");
    if(memStatus==="PENDING" || memStatus==="REJECTED") {
      setSavingRoles(false); setShowRoleModal(false); setPending(memStatus==="PENDING");
      showToast(memStatus==="PENDING" ? "Request sent. The building admin will approve you." : "You cannot join this place.", memStatus==="PENDING" ? "success" : "error");
      return;
    }
    setJoined(true); setPending(false); setMyRoles(pickedRoles);
    showToast(`Joined ${market.name} 🏬`);
    setSavingRoles(false);

    const isBusinessRole = pickedRoles.some(r => !NON_KIOSK_ROLES.includes(r));
    if(!isBusinessRole) { setShowRoleModal(false); load(); return; }

    // Already linked a kiosk to this specific market? Skip the offer.
    const { data:existingLink } = await sb.from("kiosk_markets").select("id").eq("kiosk_phone",phone).eq("market_id",market.id).limit(1);
    if(existingLink && existingLink.length>0) { setShowRoleModal(false); load(); return; }

    const { data:existingKiosk } = await sb.from("kiosks").select("*").eq("phone",phone).limit(1);
    setExistingKioskInfo(existingKiosk && existingKiosk.length ? existingKiosk[0] : null);
    setModalStep("kioskOffer");
  }

  async function linkExistingKiosk() {
    await sb.from("kiosk_markets").upsert({ kiosk_phone:phone, market_id:market.id }, { onConflict:"kiosk_phone,market_id" });
    showToast(`${existingKioskInfo.name} added to ${market.name} 🏪`);
    setShowRoleModal(false);
    load();
  }

  function goSetupKiosk() {
    try { sessionStorage.setItem("kaziapa_pending_market_join", market.id); } catch(e) {}
    setShowRoleModal(false);
    onAddBusiness();
  }

  function skipKiosk() {
    setShowRoleModal(false);
    load();
  }

  async function addMyBusiness() {
    // Join the market first — this always succeeds, kiosk or not, so it can never dead-end.
    await sb.from("kiosk_markets").upsert({ kiosk_phone:phone, market_id:market.id }, { onConflict:"kiosk_phone,market_id" });
    const newRoles = Array.from(new Set([...(myRoles||[]), "Seller"]));
    await sb.from("market_members").upsert({ phone, market_id:market.id, roles:newRoles }, { onConflict:"phone,market_id" });
    setJoined(true); setMyRoles(newRoles);
    const { data:existingKiosk } = await sb.from("kiosks").select("phone").eq("phone",phone).limit(1);
    if(existingKiosk && existingKiosk.length>0) {
      showToast(`${market.name} added to your kiosk! 🏪`);
      load();
    } else {
      try { sessionStorage.setItem("kaziapa_pending_market_join", market.id); } catch(e) {}
      showToast(`Joined — now set up your kiosk details`);
      onAddBusiness();
    }
  }

  async function unlinkKiosk() {
    await sb.from("kiosk_markets").delete().eq("kiosk_phone",phone).eq("market_id",market.id);
    showToast(`Removed your kiosk from ${market.name}`);
    load();
  }

  async function postNotice() {
    if(!noticeMessage.trim()) { setNoticeError("Write a message first"); return; }
    if(noticeCategory==="business" && !kiosks.some(k=>k.phone===phone)) {
      setNoticeError("Business notices need a kiosk linked to this market — link one from the Directory tab first.");
      return;
    }
    setPostingNotice(true);
    const since = new Date(Date.now() - 24*60*60*1000).toISOString();
    const { count } = await sb.from("market_notices").select("id",{ count:"exact", head:true }).eq("market_id",market.id).eq("phone",phone).gt("created_at",since);
    if((count||0) >= 5) {
      setPostingNotice(false);
      setNoticeError("You've hit today's limit of 5 notices for this market — try again tomorrow.");
      return;
    }
    const expiresDays = noticeCategory==="business" ? 14 : 7;
    const { error } = await sb.from("market_notices").insert({
      market_id: market.id, phone, author_name: userName, category: noticeCategory,
      message: noticeMessage.trim(), expires_at: new Date(Date.now()+expiresDays*86400000).toISOString(),
    });
    setPostingNotice(false);
    if(error) { setNoticeError("Couldn't post: " + (error.message || "try again")); return; }
    showToast("Notice posted 📢");
    setNoticeMessage(""); setNoticeCategory("community"); setShowPostNotice(false); setNoticeError("");
    loadTab("notices");
  }

  async function reportNotice(noticeId, reason) {
    const { data: existing } = await sb.from("market_notice_reports").select("id").eq("notice_id",noticeId).eq("reporter_phone",phone).limit(1);
    if (existing && existing.length) {
      showToast("You've already reported this notice.", "error");
      setReportingNotice(null);
      return;
    }
    const { error } = await sb.from("market_notice_reports").insert({ notice_id:noticeId, reporter_phone:phone, reason, is_urgent: reason==="Hate speech / incitement" });
    if (error) {
      if (error.code === "23505") { showToast("You've already reported this notice.", "error"); }
      else { showToast("Report failed: " + error.message, "error"); }
      setReportingNotice(null);
      return;
    }
    await sb.from("notifications").insert({
      recipient_phone: phone, icon: "🚩", read: false,
      title: "Report received",
      body: "Thanks — your report on a market notice has been sent to our team for review.",
    });
    showToast("Reported — thank you for keeping this market safe.");
    setReportingNotice(null);
  }

  async function deleteMyNotice(noticeId) {
    await sb.from("market_notices").delete().eq("id",noticeId).eq("phone",phone);
    showToast("Notice removed");
    loadTab("notices");
  }

  async function postSpace() {
    if(!spaceSize.trim() && !spaceSection.trim()) { setSpaceError("Add at least a section or size so people know what they're looking at"); return; }
    setPostingSpace(true);
    const expiresDays = spaceTemporary ? 3 : 30;
    const { error } = await sb.from("market_spaces").insert({
      market_id: market.id, phone, poster_name: userName,
      space_type: spaceType, ownership_role: spaceOwnership,
      section: spaceSection.trim()||null, size_desc: spaceSize.trim()||null,
      rent: spaceRent ? parseInt(spaceRent) : null, deposit: spaceDeposit ? parseInt(spaceDeposit) : null,
      description: spaceDesc.trim()||null, photos: spacePhotos,
      expires_at: new Date(Date.now()+expiresDays*86400000).toISOString(),
    });
    setPostingSpace(false);
    if(error) { setSpaceError("Couldn't post: " + (error.message || "try again")); return; }
    showToast("Space listed 🏪");
    setSpaceSection(""); setSpaceSize(""); setSpaceRent(""); setSpaceDeposit(""); setSpaceDesc(""); setSpacePhotos([]); setSpaceTemporary(false); setSpaceType("stall"); setSpaceOwnership("owner");
    setShowPostSpace(false); setSpaceError("");
    loadTab("spaces");
  }

  async function markSpaceTaken(id) {
    await sb.from("market_spaces").update({ status:"taken" }).eq("id",id).eq("phone",phone);
    showToast("Marked as taken");
    loadTab("spaces");
  }

  async function deleteMySpace(id) {
    await sb.from("market_spaces").delete().eq("id",id).eq("phone",phone);
    showToast("Listing removed");
    loadTab("spaces");
  }

  async function findSimilar(text) {
    setPlaceName(text);
    const t = String(text||"").trim();
    if(t.length < 3) { setPlaceSimilar([]); return; }
    const w = t.replace(/[%_,()]/g," ").trim().split(/\s+/)[0];
    const { data } = await sb.from("markets").select("*").eq("parent_id",market.id).not("place_type","is",null).eq("status","ACTIVE").ilike("name",`%${w}%`).limit(5);
    setPlaceSimilar(data||[]);
  }

  async function submitPlace() {
    const name = placeName.trim();
    if(name.length < 3) { showToast("Enter the name first","error"); return; }
    setSavingPlace(true);
    const slug = (name+"-"+Date.now()).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
    const { data, error } = await sb.from("markets").insert({
      type:"hood", level:"ESTATE", name, county:market.county, town:market.name, parent_id:market.id,
      place_type:placeType, status:"ACTIVE", source_type:"COMMUNITY_SUGGESTED", market_level:"COMMUNITY",
      suggested_by_phone:phone, slug, description:`${placeType==="HOSTEL"?"Hostel":"Apartment"} in ${market.name}`
    }).select().limit(1);
    setSavingPlace(false);
    if(error) {
      const m = String(error.message||"");
      showToast(m.includes("DUPLICATE_PLACE") ? "This place already exists here. Pick it from the list." : m.includes("DAILY_LIMIT") ? "You have added 5 places today. Try again tomorrow." : m.includes("BAD_PLACE_NAME") ? "Use the plain name only: no links, phone numbers or symbols." : "Couldn't add it: "+m, "error");
      return;
    }
    const created = data && data[0];
    if(created) await sb.from("market_members").upsert({ phone, market_id:created.id, roles:["Resident"] }, { onConflict:"phone,market_id" });
    showToast("Added! Your place is live.");
    setShowAddPlace(false); setPlaceName(""); setPlaceSimilar([]);
    load();
  }

  async function removeMember(r) {
    if(!await askConfirm("Remove this member from "+market.name+"? They will not be able to rejoin.", { okLabel:"Remove" })) return;
    const { error } = await sb.from("market_members").update({ status:"REJECTED" }).eq("id", r.id);
    if(error) { showToast("Couldn't remove. Try again.","error"); return; }
    setJoinRequests(x=>x.filter(y=>y.id!==r.id));
    showToast("Member removed");
  }

  async function reportPlace() {
    if(!await askConfirm("Report this place as fake, a duplicate or inappropriate?", { okLabel:"Report" })) return;
    const { error } = await sb.from("place_reports").insert({ market_id:market.id, reporter_phone:phone });
    if(error && !String(error.message||"").includes("duplicate")) { showToast("Couldn't send the report","error"); return; }
    showToast("Thanks. We will review it.");
  }

  const myKiosk = kiosks.find(k=>k.phone===phone);

  return (
    <div>
      <BackHeader title={market.type==="hood" ? `🏘️ ${market.name}` : market.name} onBack={onBack} />
      <div style={{ padding:16 }}>
        <div style={{ background:T.card,borderRadius:13,padding:14,border:`1px solid ${T.border}`,marginBottom:16 }}>
          <div style={{ fontSize:13,color:T.textMuted }}>📍 {[market.town,market.county].filter(Boolean).join(", ")}</div>
          {market.description && <div style={{ fontSize:13,color:T.textMid,marginTop:8,lineHeight:1.5 }}>{market.description}</div>}
          {market.type==="hood" && !market.description && <div style={{ fontSize:13,color:T.textMid,marginTop:8,lineHeight:1.5 }}>Your local community space — share notices, find jobs, buy & sell, and connect with neighbors here.</div>}
          {isPlace && pending && <div style={{ marginTop:12,padding:11,background:T.successSoft,color:T.success,borderRadius:11,fontSize:13,fontWeight:700,textAlign:"center" }}>Request sent. Waiting for the building admin to approve you.</div>}
          {isPlace && !joined && !pending && <button onClick={openRolePicker} style={{ marginTop:12,width:"100%",padding:11,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:700,fontSize:13,cursor:"pointer" }}>Join this place</button>}
          {!isPlace && !joined && !pending && <button onClick={openRolePicker} style={{ marginTop:12,width:"100%",padding:11,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:700,fontSize:13,cursor:"pointer" }}>{market.type==="hood" ? "+ Join This Hood" : "+ Join This Market"}</button>}
          {joined && (
            <div style={{ marginTop:12,display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8 }}>
              <div style={{ display:"flex",flexWrap:"wrap",gap:6 }}>
                <span style={{ fontSize:11,color:T.success,fontWeight:700 }}>✅ You're in as:</span>
                {myRoles.map(r=>(
                  <span key={r} style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"3px 10px",fontSize:11,fontWeight:700 }}>{r}</span>
                ))}
              </div>
              <span onClick={openRolePicker} style={{ color:T.primary,fontSize:12,fontWeight:700,cursor:"pointer" }}>Edit</span>
            </div>
          )}
          {joined && (
            <div style={{ marginTop:10,paddingTop:10,borderTop:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8 }}>
              {myKiosk ? (
                <>
                  <div style={{ fontSize:12,color:T.textMid }}>🏪 Your kiosk here: <b>{myKiosk.name}</b></div>
                  <span onClick={unlinkKiosk} style={{ color:T.coral,fontSize:12,fontWeight:700,cursor:"pointer",flexShrink:0 }}>Remove</span>
                </>
              ) : (
                <>
                  <div style={{ fontSize:12,color:T.textMuted }}>No business linked here yet</div>
                  <span onClick={addMyBusiness} style={{ color:T.primary,fontSize:12,fontWeight:700,cursor:"pointer",flexShrink:0 }}>+ Link / Create Kiosk</span>
                </>
              )}
            </div>
          )}
        </div>

        {market.type==="hood" && market.level==="ESTATE" && !isPlace && (
          <div style={{ background:T.card,borderRadius:13,padding:14,border:`1px solid ${T.border}`,marginBottom:16 }}>
            <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>Apartments & hostels here</div>
            {kids.length===0 && <div style={{ fontSize:12,color:T.textMuted,marginBottom:8 }}>None added yet. Be the first to add yours.</div>}
            {kids.map(k=>(
              <div key={k.id} onClick={()=>onOpenPlace && onOpenPlace(k)} style={{ padding:"9px 0",borderTop:`1px solid ${T.border}`,fontSize:13,fontWeight:700,color:T.primary,cursor:"pointer" }}>{k.name} <span style={{ color:T.textMuted,fontWeight:500,fontSize:11 }}>{k.place_type==="HOSTEL" ? "Hostel" : "Apartment"}</span></div>
            ))}
            <div onClick={()=>{ setPlaceName(""); setPlaceSimilar([]); setShowAddPlace(true); }} style={{ marginTop:10,textAlign:"center",padding:11,border:`1.5px dashed ${T.border}`,borderRadius:11,cursor:"pointer",fontSize:13,fontWeight:800,color:T.primary }}>+ Add your apartment</div>
          </div>
        )}

        {isPlaceAdmin && joinRequests.length>0 && (
          <div style={{ background:T.card,borderRadius:13,padding:14,border:`1px solid ${T.border}`,marginBottom:16 }}>
            <div style={{ fontWeight:800,fontSize:14,color:T.text,marginBottom:8 }}>Members ({joinRequests.length})</div>
            {joinRequests.map(r=>(
              <div key={r.id} style={{ padding:"9px 0",borderTop:`1px solid ${T.border}`,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8 }}>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:13,color:T.text,fontWeight:700 }}>{maskPhone(r.phone)}{r.join_note ? <span style={{ fontWeight:600,color:T.primary }}> · {r.join_note}</span> : null}</div>
                  <div style={{ fontWeight:500,color:T.textMuted,fontSize:11 }}>{(r.roles||[]).join(", ")}</div>
                </div>
                <div onClick={()=>removeMember(r)} style={{ flexShrink:0,padding:"7px 12px",borderRadius:9,border:`1px solid ${T.border}`,color:T.coral,fontSize:12,fontWeight:800,cursor:"pointer" }}>Remove</div>
              </div>
            ))}
          </div>
        )}

        {isPlace && !isPlaceAdmin && <div onClick={reportPlace} style={{ textAlign:"center",fontSize:12,color:T.textMuted,margin:"-6px 0 14px",cursor:"pointer" }}>Report this place</div>}

        {showAddPlace && (
          <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setShowAddPlace(false)}>
            <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%",maxHeight:"85vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
              <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:12 }}>Add your apartment in {market.name}</div>
              <div style={{ display:"flex",gap:8,marginBottom:14 }}>
                {[["APARTMENT","Apartment / Flats"],["HOSTEL","Hostel"]].map(([v,lbl])=>(
                  <div key={v} onClick={()=>setPlaceType(v)} style={{ flex:1,textAlign:"center",padding:"9px 4px",borderRadius:10,fontSize:12,fontWeight:700,cursor:"pointer",
                    border:`1.5px solid ${placeType===v ? T.primary : T.border}`, background: placeType===v ? T.primary : "transparent", color: placeType===v ? "#fff" : T.text }}>{lbl}</div>
                ))}
              </div>
              <Field label="Name of the building" value={placeName} onChange={findSimilar} placeholder="e.g. Duke Apartments" />
              {placeSimilar.length>0 && (
                <div style={{ background:T.surface,borderRadius:11,padding:10,marginBottom:12 }}>
                  <div style={{ fontSize:12,fontWeight:800,color:T.text,marginBottom:6 }}>Is it one of these? Tap yours:</div>
                  {placeSimilar.map(k=>(
                    <div key={k.id} onClick={()=>{ setShowAddPlace(false); onOpenPlace && onOpenPlace(k); }} style={{ padding:"7px 0",fontSize:13,fontWeight:700,color:T.primary,cursor:"pointer" }}>{k.name}</div>
                  ))}
                  <div style={{ fontSize:11,color:T.textMuted,marginTop:4 }}>Not listed? Continue below.</div>
                </div>
              )}
              <Btn onClick={submitPlace} disabled={savingPlace}>{savingPlace ? "Adding..." : "Add it"}</Btn>
              <button onClick={()=>setShowAddPlace(false)} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
            </div>
          </div>
        )}

        <div style={{ display:"flex",gap:6,marginBottom:16,overflowX:"auto" }}>
          {(market.type==="hood"
            ? [{k:"notices",l:"📢 Notices"},{k:"requests",l:"📋 Requests"},{k:"jobs",l:"💼 Jobs"},{k:"services",l:"🔧 Services"},{k:"transport",l:"🚚 Transport"},{k:"shop",l:"🛒 Shop"},{k:"directory",l:"🏪 Local Businesses"},{k:"spaces",l:"🏬 Spaces"},{k:"info",l:"ℹ️ Info"}]
            : [{k:"directory",l:"🏪 Directory"},{k:"shop",l:"🛒 Shop"},{k:"requests",l:"📋 Requests"},{k:"jobs",l:"💼 Jobs"},{k:"services",l:"🔧 Services"},{k:"transport",l:"🚚 Transport"},{k:"guides",l:"🧭 Guides"},{k:"notices",l:"📢 Notices"},{k:"spaces",l:"🏬 Spaces"},{k:"info",l:"ℹ️ Info"}]
          ).map(t=>(
            <div key={t.k} onClick={()=>setTab(t.k)} style={{ flexShrink:0,textAlign:"center",padding:"9px 14px",borderRadius:11,background:tab===t.k?T.primary:T.card,color:tab===t.k?"#fff":T.textMid,fontWeight:700,fontSize:12,border:`1px solid ${tab===t.k?T.primary:T.border}`,cursor:"pointer",whiteSpace:"nowrap" }}>{t.l}</div>
          ))}
        </div>

        {tab==="directory" && (
          <div>
            {!loading && kiosks.length>0 && !kiosks.some(k=>k.phone===phone) && (
              <button onClick={addMyBusiness} style={{ width:"100%",padding:11,marginBottom:14,background:T.accentSoft,color:T.accentDark,border:`1px solid ${T.accent}`,borderRadius:11,fontWeight:700,fontSize:13,cursor:"pointer" }}>+ Add My Business to {market.name}</button>
            )}
            {loading ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : kiosks.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>🏪</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>{market.type==="hood" ? "No local businesses listed yet" : "No businesses here yet"}</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>{market.type==="hood" ? "Have a shop or business in this hood? Be the first to list it." : "Be the first business to join this market."}</div>
                <button onClick={addMyBusiness} style={{ marginTop:16,padding:"10px 20px",background:T.primary,color:"#fff",border:"none",borderRadius:20,fontSize:13,fontWeight:700,cursor:"pointer" }}>+ Add My Business</button>
              </div>
            ) : kiosks.map(k=>(
              <div key={k.phone} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:10,alignItems:"center" }}>
                {k.logo_url ? <img src={k.logo_url} alt="" style={{ width:44,height:44,borderRadius:10,objectFit:"cover" }} /> : <div style={{ width:44,height:44,borderRadius:10,background:T.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20 }}>🏪</div>}
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{k.name}</div>
                  <div style={{ fontSize:11,color:T.textMuted }}>{k.category}</div>
                </div>
                {k.phone !== phone && (
                  <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                    <button onClick={()=>setQuickChat({ chatKey:`kiosk-${k.phone}`, title:k.name, otherName:k.name, otherPhone:k.phone })} style={{ background:T.primarySoft,color:T.primary,border:"none",borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,cursor:"pointer" }}>💬 Chat</button>
                    <a href={`tel:${k.phone}`} style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,textDecoration:"none" }}>📞 Call</a>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab==="shop" && (
          <div>
            {tabLoading && !loadedTabs.shop ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : shopListings.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>🛒</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>No listings tagged to {market.name} yet</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Post a listing and tag it to this market to show up here.</div>
              </div>
            ) : shopListings.map(l=>(
              <div key={l.id} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:10,alignItems:"center" }}>
                {l.photos?.[0] ? <img src={l.photos[0]} alt="" style={{ width:48,height:48,borderRadius:10,objectFit:"cover" }} /> : <div style={{ width:48,height:48,borderRadius:10,background:T.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20 }}>🛒</div>}
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{l.title}</div>
                  <div style={{ fontSize:12,color:T.primary,fontWeight:700 }}>{fmtListingPrice(l)}</div>
                </div>
                <a href={`tel:${l.seller_phone}`} style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"6px 12px",fontSize:11,fontWeight:700,textDecoration:"none" }}>📞 Call</a>
              </div>
            ))}
          </div>
        )}

        {tab==="requests" && (
          <div>
            {tabLoading && !loadedTabs.requests ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : marketRequests.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>📋</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>No buyer requests here yet</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Post a Buyer Request and tag it to {market.name} to reach sellers here.</div>
              </div>
            ) : marketRequests.map(r=>(
              <div key={r.id} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}` }}>
                <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{r.item}</div>
                <div style={{ fontSize:12,color:T.primary,fontWeight:700,marginTop:2 }}>{Number(r.budget)>0 ? `Budget: ${fmtBudget(r.budget)}` : fmtBudget(r.budget)}</div>
                <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>{r.buyer_name} · {r.town}</div>
              </div>
            ))}
          </div>
        )}

        {tab==="jobs" && (
          <div>
            {tabLoading && !loadedTabs.jobs ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : marketJobs.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>💼</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>No jobs tagged to {market.name} yet</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Post a job or your profile from Jobs and tag it to this market.</div>
              </div>
            ) : marketJobs.map(j=>(
              <div key={j.id} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}` }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8 }}>
                  <div style={{ flex:1,minWidth:0 }}>
                    <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{j.title}</div>
                    <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{j.job_mode==="need"?"Hiring":"Available for work"} · {j.job_type}</div>
                    {j.price>0 && <div style={{ fontSize:12,color:T.primary,fontWeight:700,marginTop:2 }}>Ksh {j.price}</div>}
                  </div>
                  {j.seller_phone !== phone && (
                    <div style={{ display:"flex",gap:6,flexShrink:0 }}>
                      <button onClick={()=>setQuickChat({ chatKey:`jobs-${j.id}`, title:j.title, otherName:j.seller_name, otherPhone:j.seller_phone })} style={{ background:T.primarySoft,color:T.primary,border:"none",borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,cursor:"pointer" }}>💬 Chat</button>
                      <a href={`tel:${j.seller_phone}`} style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,textDecoration:"none" }}>📞 Call</a>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab==="services" && (
          <div>
            {tabLoading && !loadedTabs.services ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : marketServices.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>🔧</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>No services tagged to {market.name} yet</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Fundis can post their profile and tag it to this market.</div>
              </div>
            ) : marketServices.map(s=>(
              <div key={s.id} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:10,alignItems:"center" }}>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{s.title}</div>
                  <div style={{ fontSize:11,color:T.textMuted }}>{s.fundi_available?"Available now":"Currently busy"}</div>
                </div>
                {s.seller_phone !== phone && (
                  <div style={{ display:"flex",gap:6,flexShrink:0 }}>
                    <button onClick={()=>setQuickChat({ chatKey:`fundi-${s.id}`, title:s.title, otherName:s.seller_name, otherPhone:s.seller_phone })} style={{ background:T.primarySoft,color:T.primary,border:"none",borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,cursor:"pointer" }}>💬 Chat</button>
                    <a href={`tel:${s.seller_phone}`} style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,textDecoration:"none" }}>📞 Call</a>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab==="transport" && (
          <div>
            {tabLoading && !loadedTabs.transport ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : marketTransport.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>🚚</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>No transporters tagged to {market.name} yet</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Riders and drivers can register and tag their profile to this market.</div>
              </div>
            ) : marketTransport.map(v=>(
              <div key={v.id} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:10,alignItems:"center" }}>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{v.title}</div>
                  <div style={{ fontSize:11,color:T.textMuted }}>{v.usafiri_available?"Available now":"Off duty"} {v.usafiri_area && `· ${v.usafiri_area}`}</div>
                </div>
                {v.seller_phone !== phone && (
                  <div style={{ display:"flex",gap:6,flexShrink:0 }}>
                    <button onClick={()=>setQuickChat({ chatKey:`usafiri-${v.id}`, title:v.title, otherName:v.seller_name, otherPhone:v.seller_phone })} style={{ background:T.primarySoft,color:T.primary,border:"none",borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,cursor:"pointer" }}>💬 Chat</button>
                    <a href={`tel:${v.seller_phone}`} style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"6px 10px",fontSize:11,fontWeight:700,textDecoration:"none" }}>📞 Call</a>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab==="guides" && (
          <div>
            <div style={{ background:T.accentSoft,border:`1px solid ${T.accent}`,borderRadius:13,padding:12,marginBottom:14 }}>
              <div style={{ fontWeight:700,fontSize:13,color:T.accentDark }}>🧭 Need help around {market.name}?</div>
              <div style={{ fontSize:11,color:T.textMuted,marginTop:2,marginBottom:10 }}>Nitume Verified Market Guides can help you navigate, find sellers, and shop.</div>
              <button onClick={onRequestGuide} style={{ width:"100%",padding:10,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:700,fontSize:13,cursor:"pointer" }}>Request a Guide →</button>
            </div>
            {tabLoading && !loadedTabs.guides ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : marketGuides.length===0 ? (
              <div style={{ textAlign:"center",padding:"20px 0" }}>
                <div style={{ fontSize:12,color:T.textMuted }}>No registered guides for {market.name} yet — be the first from Nitume.</div>
              </div>
            ) : marketGuides.map(g=>(
              <div key={g.phone} style={{ background:T.card,borderRadius:13,padding:12,marginBottom:10,border:`1px solid ${T.border}` }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                  <div style={{ fontWeight:700,color:T.text,fontSize:13 }}>{g.name}</div>
                  {g.is_verified_shopper && <span style={{ background:T.successSoft,color:T.success,borderRadius:20,padding:"2px 8px",fontSize:10,fontWeight:700 }}>✅ Nitume Verified</span>}
                </div>
                <div style={{ fontSize:11,color:T.textMuted,marginTop:2 }}>
                  {g.nitume_rating_avg ? `⭐ ${g.nitume_rating_avg.toFixed(1)}` : "New guide"} {g.nitume_completed_count ? `· ${g.nitume_completed_count} jobs done` : ""}
                </div>
                {g.knows_notes && <div style={{ fontSize:11,color:T.textMid,marginTop:4 }}>Knows: {g.knows_notes}</div>}
              </div>
            ))}
          </div>
        )}

        {tab==="notices" && (
          <div>
            <button onClick={()=>{ setNoticeError(""); setShowPostNotice(true); }} style={{ width:"100%",padding:11,marginBottom:14,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:700,fontSize:13,cursor:"pointer" }}>+ Post a Notice</button>
            <input value={noticeSearch} onChange={e=>setNoticeSearch(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter") loadTab("notices"); }} placeholder="Search notices..."
              style={{ width:"100%",padding:11,borderRadius:11,border:`1px solid ${T.border}`,fontSize:13,marginBottom:10 }} />
            <div style={{ display:"flex",gap:8,marginBottom:14,overflowX:"auto" }}>
              {[["all","All"],["community","📋 Community"],["lost_found","🔎 Lost & Found"],["business","🏪 Business"]].map(([k,l])=>(
                <div key={k} onClick={()=>setNoticeFilterCat(k)} style={{ padding:"7px 13px",borderRadius:20,fontSize:12,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap",background:noticeFilterCat===k?T.primary:T.surface,color:noticeFilterCat===k?"#fff":T.textMid,border:`1px solid ${noticeFilterCat===k?T.primary:T.border}` }}>{l}</div>
              ))}
            </div>
            {tabLoading && !loadedTabs.notices ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : notices.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>📢</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>{noticeFilterCat!=="all"||noticeSearch.trim() ? "No notices match your filter" : `No notices for ${market.name} yet`}</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Lost & found, community info, or business updates can go here.</div>
              </div>
            ) : notices.map(n=>{
              const catInfo = { business:{icon:"🏪",label:"Business",color:T.primary,bg:T.primarySoft}, lost_found:{icon:"🔎",label:"Lost & Found",color:T.accentDark,bg:T.accentSoft}, community:{icon:"📋",label:"Community",color:T.success,bg:T.successSoft} }[n.category] || { icon:"📋",label:n.category,color:T.textMid,bg:T.card };
              return (
                <div key={n.id} style={{ background:T.card,borderRadius:13,padding:13,marginBottom:10,border:`1px solid ${T.border}` }}>
                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start" }}>
                    <span style={{ background:catInfo.bg,color:catInfo.color,borderRadius:20,padding:"3px 10px",fontSize:10,fontWeight:700 }}>{catInfo.icon} {catInfo.label}</span>
                    {n.phone===phone ? (
                      <span onClick={()=>deleteMyNotice(n.id)} style={{ color:T.coral,fontSize:11,fontWeight:700,cursor:"pointer" }}>Delete</span>
                    ) : (
                      <span onClick={()=>setReportingNotice(n)} style={{ color:T.textMuted,fontSize:16,cursor:"pointer",padding:"0 4px" }}>⋮</span>
                    )}
                  </div>
                  <div style={{ fontSize:13,color:T.text,marginTop:8,lineHeight:1.5 }}>{n.message}</div>
                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:8 }}>
                    <div style={{ fontSize:11,color:T.textMuted }}>{n.author_name||"Someone"} · {new Date(n.created_at).toLocaleDateString()}</div>
                    {n.phone!==phone && (
                      <span onClick={()=>setQuickChat({ chatKey:`notice-${n.id}`, title:catInfo.label+" Notice", otherName:n.author_name||"Someone", otherPhone:n.phone })}
                        style={{ color:T.primary,fontSize:11,fontWeight:700,cursor:"pointer" }}>💬 Reply privately</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab==="spaces" && (
          <div>
            <button onClick={()=>{ setSpaceError(""); setShowPostSpace(true); }} style={{ width:"100%",padding:11,marginBottom:14,background:T.primary,color:"#fff",border:"none",borderRadius:11,fontWeight:700,fontSize:13,cursor:"pointer" }}>+ List a Shop or Space</button>
            {tabLoading && !loadedTabs.spaces ? <div style={{ padding:30,textAlign:"center",color:T.textMuted }}>Loading...</div> : spaces.length===0 ? (
              <div style={{ textAlign:"center",padding:"30px 0" }}>
                <div style={{ fontSize:40 }}>🏬</div>
                <div style={{ fontWeight:700,color:T.text,marginTop:10,fontSize:14 }}>No shops or spaces listed yet</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:4 }}>Shop/stall for rent, temporary selling space, storage, and more.</div>
              </div>
            ) : spaces.map(s=>{
              const typeInfo = { shop:"🏪 Shop", stall:"🧺 Stall", kiosk_space:"🏬 Kiosk Space", container:"📦 Container", warehouse:"🏭 Warehouse", storage:"📥 Storage", open_space:"🌤️ Open Space", temporary:"⏳ Temporary Space" }[s.space_type] || s.space_type;
              return (
                <div key={s.id} style={{ background:T.card,borderRadius:13,padding:13,marginBottom:10,border:`1px solid ${T.border}` }}>
                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start" }}>
                    <span style={{ background:T.primarySoft,color:T.primary,borderRadius:20,padding:"3px 10px",fontSize:10,fontWeight:700 }}>{typeInfo}</span>
                    {s.phone===phone ? (
                      <div style={{ display:"flex",gap:10 }}>
                        <span onClick={()=>markSpaceTaken(s.id)} style={{ color:T.success,fontSize:11,fontWeight:700,cursor:"pointer" }}>Mark Taken</span>
                        <span onClick={()=>deleteMySpace(s.id)} style={{ color:T.coral,fontSize:11,fontWeight:700,cursor:"pointer" }}>Delete</span>
                      </div>
                    ) : null}
                  </div>
                  {s.photos?.[0] && <img src={s.photos[0]} alt="" style={{ width:"100%",height:130,objectFit:"cover",borderRadius:10,marginTop:10 }} />}
                  <div style={{ fontSize:13,color:T.text,marginTop:8,fontWeight:700 }}>{s.section||"Section not specified"} {s.size_desc && `· ${s.size_desc}`}</div>
                  {s.description && <div style={{ fontSize:12,color:T.textMid,marginTop:4,lineHeight:1.5 }}>{s.description}</div>}
                  <div style={{ display:"flex",gap:14,marginTop:8 }}>
                    {s.rent && <div style={{ fontSize:12,color:T.primary,fontWeight:700 }}>Rent: Ksh {s.rent.toLocaleString()}/mo</div>}
                    {s.deposit && <div style={{ fontSize:12,color:T.textMuted }}>Deposit: Ksh {s.deposit.toLocaleString()}</div>}
                  </div>
                  <div style={{ fontSize:11,color:T.textMuted,marginTop:6 }}>{s.poster_name||"Someone"} · {s.ownership_role}</div>
                  {s.phone!==phone && <a href={`tel:${s.phone}`} style={{ display:"block",textAlign:"center",marginTop:10,padding:10,background:T.successSoft,color:T.success,border:"none",borderRadius:11,fontSize:13,fontWeight:700,textDecoration:"none" }}>📞 Call</a>}
                </div>
              );
            })}
          </div>
        )}

        {tab==="info" && (
          <div style={{ fontSize:13,color:T.textMid,lineHeight:1.7 }}>
            <div><b>Level:</b> {market.market_level}</div>
            <div><b>County:</b> {market.county||"—"}</div>
            <div><b>Town:</b> {market.town||"—"}</div>
            {market.opening_information && <div style={{ marginTop:8 }}><b>Opening info:</b> {market.opening_information}</div>}
            <div style={{ marginTop:12,fontSize:11,color:T.textMuted }}>Transport for this market is coming in a future update.</div>
          </div>
        )}
      </div>

      {showRoleModal && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setShowRoleModal(false)}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%",maxHeight:"75vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            {modalStep==="roles" ? (
              <>
                <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:4 }}>{market.type==="hood" ? `How do you fit into ${market.name}?` : `What do you do in ${market.name}?`}</div>
                <div style={{ fontSize:12,color:T.textMuted,marginBottom:16 }}>Pick all that apply</div>
                <div style={{ display:"flex",flexWrap:"wrap",gap:8,marginBottom:20 }}>
                  {(market.type==="hood" ? HOOD_ROLES : MARKET_ROLES).map(r=>{
                    const active = pickedRoles.includes(r);
                    return (
                      <div key={r} onClick={()=>toggleRole(r)} style={{ padding:"8px 14px",borderRadius:20,fontSize:13,fontWeight:700,cursor:"pointer",background:active?T.primary:T.surface,color:active?"#fff":T.textMid,border:`1px solid ${active?T.primary:T.border}` }}>{r}</div>
                    );
                  })}
                </div>
                {isPlace && <Field label="House or floor number (optional)" value={joinNote} onChange={setJoinNote} placeholder="e.g. B4 or 3rd floor" />}
                <Btn onClick={confirmRoles} disabled={savingRoles}>{savingRoles?"Saving...":joined?"Update Roles →":(market.type==="hood"?"Join Hood →":"Join Market →")}</Btn>
                <button onClick={()=>setShowRoleModal(false)} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
              </>
            ) : (
              <>
                <div style={{ fontSize:40,textAlign:"center",marginBottom:8 }}>🏪</div>
                {existingKioskInfo ? (
                  <>
                    <div style={{ fontWeight:800,fontSize:16,color:T.text,textAlign:"center",marginBottom:6 }}>Add your kiosk to {market.name}?</div>
                    <div style={{ fontSize:13,color:T.textMuted,textAlign:"center",marginBottom:20,lineHeight:1.5 }}>You already have a kiosk — <b>{existingKioskInfo.name}</b>. Link it here so buyers browsing {market.name} can find you.</div>
                    <Btn onClick={linkExistingKiosk}>Yes, Add It →</Btn>
                  </>
                ) : (
                  <>
                    <div style={{ fontWeight:800,fontSize:16,color:T.text,textAlign:"center",marginBottom:6 }}>Set up your kiosk?</div>
                    <div style={{ fontSize:13,color:T.textMuted,textAlign:"center",marginBottom:20,lineHeight:1.5 }}>Optional — a kiosk shows buyers your name, what you sell, and lets them contact you directly. You can always do this later from your Profile.</div>
                    <Btn onClick={goSetupKiosk}>Set Up My Kiosk →</Btn>
                  </>
                )}
                <button onClick={skipKiosk} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Not now</button>
              </>
            )}
          </div>
        </div>
      )}

      {showPostNotice && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setShowPostNotice(false)}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%",maxHeight:"80vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:16 }}>📢 Post a Notice</div>
            {noticeError && (
              <div style={{ background:"#FDECEA",border:"1px solid #F5C2C0",color:"#B3261E",borderRadius:11,padding:"10px 13px",fontSize:12,fontWeight:700,marginBottom:14 }}>
                ⚠️ {noticeError}
              </div>
            )}
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Category</label>
            <div style={{ display:"flex",gap:8,marginBottom:14,flexWrap:"wrap" }}>
              {[["community","📋 Community"],["lost_found","🔎 Lost & Found"],["business","🏪 Business"]].map(([k,l])=>(
                <div key={k} onClick={()=>setNoticeCategory(k)} style={{ padding:"8px 14px",borderRadius:20,fontSize:12,fontWeight:700,cursor:"pointer",background:noticeCategory===k?T.primary:T.surface,color:noticeCategory===k?"#fff":T.textMid,border:`1px solid ${noticeCategory===k?T.primary:T.border}` }}>{l}</div>
              ))}
            </div>
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Message</label>
            <textarea value={noticeMessage} onChange={e=>setNoticeMessage(e.target.value)} rows={4} placeholder="What do you want to tell the market?"
              style={{ width:"100%",padding:12,borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,marginBottom:16,fontFamily:"inherit" }} />
            <Btn onClick={postNotice} disabled={postingNotice}>{postingNotice?"Posting...":"Post Notice →"}</Btn>
            <button onClick={()=>{ setShowPostNotice(false); setNoticeError(""); }} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
          </div>
        </div>
      )}

      {showPostSpace && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setShowPostSpace(false)}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%",maxHeight:"85vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:16 }}>🏬 List a Shop or Space</div>
            {spaceError && (
              <div style={{ background:"#FDECEA",border:"1px solid #F5C2C0",color:"#B3261E",borderRadius:11,padding:"10px 13px",fontSize:12,fontWeight:700,marginBottom:14 }}>
                ⚠️ {spaceError}
              </div>
            )}
            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>Type of space</label>
            <select value={spaceType} onChange={e=>setSpaceType(e.target.value)} style={{ width:"100%",padding:12,borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,marginBottom:14,background:"#fff" }}>
              <option value="shop">🏪 Shop</option>
              <option value="stall">🧺 Stall</option>
              <option value="kiosk_space">🏬 Kiosk Space</option>
              <option value="container">📦 Container</option>
              <option value="warehouse">🏭 Warehouse</option>
              <option value="storage">📥 Storage</option>
              <option value="open_space">🌤️ Open Selling Space</option>
              <option value="temporary">⏳ Temporary Space</option>
            </select>

            <label style={{ fontSize:12,fontWeight:700,color:T.text,display:"block",marginBottom:7 }}>You are the...</label>
            <select value={spaceOwnership} onChange={e=>setSpaceOwnership(e.target.value)} style={{ width:"100%",padding:12,borderRadius:11,border:`1px solid ${T.border}`,fontSize:14,marginBottom:14,background:"#fff" }}>
              <option value="owner">Owner</option>
              <option value="agent">Authorized Agent</option>
              <option value="tenant">Existing Tenant</option>
              <option value="market_rep">Market Representative</option>
              <option value="other">Other</option>
            </select>

            <Field label="Section / Location in Market" value={spaceSection} onChange={setSpaceSection} placeholder="e.g. Kamukunji, Row 4" />
            <Field label="Size" value={spaceSize} onChange={setSpaceSize} placeholder="e.g. 10 x 10 ft" />
            <Field label="Rent (Ksh/month, optional)" value={spaceRent} onChange={setSpaceRent} placeholder="e.g. 8000" type="number" />
            <Field label="Deposit (Ksh, optional)" value={spaceDeposit} onChange={setSpaceDeposit} placeholder="e.g. 8000" type="number" />
            <label style={{ fontSize:12, fontWeight:700, color:T.text, display:"block", marginBottom:6 }}>Description (optional)</label>
            <textarea value={spaceDesc} onChange={e=>setSpaceDesc(e.target.value)} rows={3}
              style={{ width:"100%", padding:12, borderRadius:11, border:`1px solid ${T.border}`, fontSize:14, marginBottom:14, fontFamily:"inherit" }} />
            <PhotoUploader photos={spacePhotos} setPhotos={setSpacePhotos} maxPhotos={3} />
            <div onClick={()=>setSpaceTemporary(t=>!t)} style={{ display:"flex",alignItems:"center",gap:8,marginTop:6,marginBottom:16,cursor:"pointer" }}>
              <div style={{ width:20,height:20,borderRadius:5,border:`2px solid ${spaceTemporary?T.primary:T.border}`,background:spaceTemporary?T.primary:"transparent",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:13 }}>{spaceTemporary?"✓":""}</div>
              <div style={{ fontSize:13,color:T.text }}>This is a temporary/short-term space (expires in 3 days instead of 30)</div>
            </div>
            <Btn onClick={postSpace} disabled={postingSpace}>{postingSpace?"Posting...":"List Space →"}</Btn>
            <button onClick={()=>{ setShowPostSpace(false); setSpaceError(""); }} style={{ width:"100%",padding:11,marginTop:8,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
          </div>
        </div>
      )}

      {reportingNotice && (
        <div style={{ position:"fixed",inset:0,background:T.overlay,zIndex:100,display:"flex",alignItems:"flex-end" }} onClick={()=>setReportingNotice(null)}>
          <div style={{ background:T.card,borderRadius:"20px 20px 0 0",padding:20,width:"100%" }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,fontSize:16,color:T.text,marginBottom:14 }}>Report this notice</div>
            {["Hate speech / incitement","Spam","Scam","False information","Harassment","Duplicate","Wrong market","Illegal content","Other"].map(reason=>(
              <div key={reason} onClick={()=>reportNotice(reportingNotice.id, reason)}
                style={{ padding:"12px 4px",borderBottom:`1px solid ${T.border}`,fontSize:14,cursor:"pointer",
                  color: reason==="Hate speech / incitement" ? T.coral : T.text,
                  fontWeight: reason==="Hate speech / incitement" ? 800 : 400 }}>
                {reason==="Hate speech / incitement" ? "🚩 " : ""}{reason}
              </div>
            ))}
            <button onClick={()=>setReportingNotice(null)} style={{ width:"100%",padding:11,marginTop:12,background:"transparent",border:"none",color:T.textMuted,fontSize:13,cursor:"pointer" }}>Cancel</button>
          </div>
        </div>
      )}

      {quickChat && (
        <SimpleChatThread chatKey={quickChat.chatKey} title={quickChat.title} otherName={quickChat.otherName} otherPhone={quickChat.otherPhone}
          currentPhone={phone} currentName={userName} themeColor={T.primary} onClose={()=>setQuickChat(null)} />
      )}
    </div>
  );
}

// ─── SPLASH SCREEN ────────────────────────────────────────────────────────────
function SplashScreen({ onDone }) {
  useEffect(()=>{
    const t = setTimeout(onDone, 2800);
    return ()=>clearTimeout(t);
  },[]);

  return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:"linear-gradient(160deg,#003F8A 0%,#0066CC 60%,#0A8FE0 100%)",minHeight:"100vh",maxWidth:430,margin:"0 auto",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:40,textAlign:"center" }}>
      {/* Logo */}
      <div style={{ width:96,height:96,borderRadius:24,background:"#F5A623",display:"flex",alignItems:"center",justifyContent:"center",fontSize:52,fontWeight:900,color:"#0066CC",marginBottom:24,boxShadow:"0 8px 32px rgba(0,0,0,0.25)" }}>K</div>

      {/* Brand */}
      <div style={{ fontSize:36,fontWeight:900,color:"#fff",letterSpacing:-0.5 }}>KaziApa</div>
      <div style={{ fontSize:16,color:"#F5A623",fontWeight:700,marginTop:8 }}>Opportunity is already hapa.</div>
      <div style={{ fontSize:14,color:"rgba(255,255,255,0.7)",marginTop:4 }}>We connect you.</div>

      {/* Loading dots */}
      <div style={{ display:"flex",gap:8,marginTop:48 }}>
        {[0,1,2].map(i=>(
          <div key={i} style={{ width:8,height:8,borderRadius:"50%",background:"rgba(255,255,255,0.4)",animation:`pulse 1.2s ease-in-out ${i*0.4}s infinite` }} />
        ))}
      </div>

      <div style={{ position:"absolute",bottom:32,fontSize:11,color:"rgba(255,255,255,0.4)" }}>
        Kazinasi Technologies · Kenya
      </div>

      <style>{`
        @keyframes pulse {
          0%,100%{opacity:0.3;transform:scale(1)}
          50%{opacity:1;transform:scale(1.3)}
        }
      `}</style>
    </div>
  );
}

// ─── ONBOARDING SCREEN ────────────────────────────────────────────────────────
function OnboardingScreen({ onDone }) {
  const [step, setStep] = useState(0);

  const SLIDES = [
    {
      emoji:"🌍",
      headline:"The opportunity you're looking for may already be around you.",
      body:"Every day people search for jobs, workers, customers, housing and services. Many never realize those opportunities already exist in their own communities.\n\nKaziApa helps people discover them.",
      bg:"linear-gradient(160deg,#003F8A 0%,#0066CC 100%)",
    },
    {
      emoji:"🤝",
      headline:"Communities become stronger when people connect.",
      body:"",
      community:true,
      bg:"linear-gradient(160deg,#0066CC 0%,#1E9B5A 100%)",
    },
    {
      emoji:"✨",
      headline:"Discover opportunities around you.",
      body:"",
      categories:true,
      bg:"linear-gradient(160deg,#1A5276 0%,#0066CC 100%)",
    },
  ];

  const COMMUNITY = [
    { icon:"🌽", label:"Farmer" },
    { icon:"🔧", label:"Fundi" },
    { icon:"🏠", label:"Landlord" },
    { icon:"🛒", label:"Seller" },
    { icon:"🎓", label:"Student" },
    { icon:"🏍️", label:"Boda Rider" },
    { icon:"👨‍👩‍👧", label:"Family" },
  ];

  const CATS = [
    { icon:"💼",label:"Jobs",color:"#B7410E" },
    { icon:"🏠",label:"Housing",color:"#0E6655" },
    { icon:"🛒",label:"Goods",color:"#6C3483" },
    { icon:"🏍️",label:"Transport",color:"#7D3C98" },
    { icon:"🌽",label:"Shamba",color:"#1E9B5A" },
    { icon:"🔧",label:"Fundi",color:"#1A5276" },
  ];

  const slide = SLIDES[step];

  function finish() {
    localStorage.setItem("kaziapa_onboarded","1");
    onDone();
  }

  return (
    <div style={{ fontFamily:"'Segoe UI',system-ui,sans-serif",background:slide.bg,minHeight:"100vh",maxWidth:430,margin:"0 auto",display:"flex",flexDirection:"column",padding:"48px 32px 40px",transition:"background 0.5s" }}>

      {/* Skip button */}
      <div onClick={finish} style={{ alignSelf:"flex-end",color:"rgba(255,255,255,0.5)",fontSize:13,cursor:"pointer",fontWeight:600 }}>Skip</div>

      {/* Main content */}
      <div style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center" }}>
        <div style={{ fontSize:64,marginBottom:24 }}>{slide.emoji}</div>
        <div style={{ fontSize:22,fontWeight:900,color:"#fff",lineHeight:1.3,marginBottom:16 }}>{slide.headline}</div>

        {slide.body && (
          <div style={{ fontSize:14,color:"rgba(255,255,255,0.75)",lineHeight:1.8,whiteSpace:"pre-line" }}>{slide.body}</div>
        )}

        {slide.community && (
          <div style={{ display:"flex",flexWrap:"wrap",gap:12,justifyContent:"center",marginTop:16 }}>
            {COMMUNITY.map(c=>(
              <div key={c.label} style={{ background:"rgba(255,255,255,0.12)",borderRadius:14,padding:"12px 16px",textAlign:"center",minWidth:72 }}>
                <div style={{ fontSize:28 }}>{c.icon}</div>
                <div style={{ fontSize:11,color:"rgba(255,255,255,0.85)",fontWeight:600,marginTop:4 }}>{c.label}</div>
              </div>
            ))}
          </div>
        )}

        {slide.categories && (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginTop:16,width:"100%" }}>
            {CATS.map(c=>(
              <div key={c.label} style={{ background:"rgba(255,255,255,0.12)",borderRadius:14,padding:"14px 8px",textAlign:"center" }}>
                <div style={{ fontSize:28 }}>{c.icon}</div>
                <div style={{ fontSize:11,color:"#fff",fontWeight:700,marginTop:4 }}>{c.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Progress dots */}
      <div style={{ display:"flex",gap:8,justifyContent:"center",marginBottom:24 }}>
        {SLIDES.map((_,i)=>(
          <div key={i} style={{ width:i===step?24:8,height:8,borderRadius:4,background:i===step?"#F5A623":"rgba(255,255,255,0.3)",transition:"all 0.3s" }} />
        ))}
      </div>

      {/* Button */}
      {step < SLIDES.length - 1 ? (
        <button onClick={()=>setStep(step+1)}
          style={{ width:"100%",padding:16,background:"#F5A623",color:"#0066CC",border:"none",borderRadius:14,fontSize:16,fontWeight:900,cursor:"pointer" }}>
          Next →
        </button>
      ) : (
        <button onClick={finish}
          style={{ width:"100%",padding:16,background:"#F5A623",color:"#0066CC",border:"none",borderRadius:14,fontSize:16,fontWeight:900,cursor:"pointer" }}>
          Get Started →
        </button>
      )}
    </div>
  );
}

// ─── LEGAL CONTENT ────────────────────────────────────────────────────────────
const PRIVACY_SECTIONS = [
  ["Effective Date", "08 July 2026 — Kazinasi Technologies, Nairobi, Kenya · Last updated 04 November 2026"],
  ["What We Collect", "Account: phone number (for account creation and OTP verification), name and town. Content: listings, statuses and photos you post, and messages you send inside KaziApa chat. Location: GPS coordinates only when you choose to tap 'Share Location' in a chat or to attach your location to a listing; location is optional. Transactions: orders and records of payments you make to KaziApa (for example Boost, Verified Contact Unlock and Rent Tracker Pro). Rent Tracker: if you use Rent Tracker, the properties, units, tenant names and phone numbers, rent records, maintenance and communication notes, and documents that landlords and their team enter or upload, and the records that concern a tenant. Device: device information and push notification settings needed for the app to work."],
  ["How We Use Your Data", "To create and manage your account, to send OTP verification SMS via Africa's Talking, to display your listings to other users in your town, to enable chat between users, to run Rent Tracker for landlords, caretakers and tenants, to send you notifications (including WhatsApp and push notifications) about new messages, to process payments for paid features, and to improve the app and fix bugs. We never sell your data and we do not show advertising."],
  ["Rent Tracker Data", "Rent Tracker records are visible to the landlord who owns them, to team members the landlord adds (according to their role), and to the tenant the record concerns. Landlords who enter tenant details or upload tenant documents are responsible for having the tenant's permission to do so. KaziApa does not collect or hold rent money."],
  ["Service Providers", "Supabase (database and file storage - EU West 1, Ireland), Africa's Talking (SMS OTP delivery - Kenya), Meta/WhatsApp Business Platform (message notifications), Vercel (app hosting - USA), Safaricom Daraja (M-Pesa payments for paid features - Kenya), Cloudflare (email routing for messages you send to our support and privacy addresses). These providers process data on our behalf."],
  ["Payments", "KaziApa does not hold or process payments between users. All user-to-user transactions, including rent, are made directly between the people involved via M-Pesa or cash. KaziApa is not a party to any transaction between users. Fees for paid features are paid directly to KaziApa via M-Pesa Daraja STK Push."],
  ["Location Data", "KaziApa only reads your GPS location when you use a feature that needs it, such as 'Share Location' in a chat, attaching your location to a listing, 'Near me' search or finding nearby markets. Location is never tracked in the background. Coordinates you share in a chat go only to the person you are chatting with, and coordinates you attach to a listing are saved with that listing."],
  ["Data Retention and Deletion", "Your data is kept while your account is active. You can delete your account yourself in the app (Profile > Delete my account) or by following the steps at kaziapa.co.ke/delete-account.html, or by emailing privacy@kaziapa.co.ke. Deleting your account removes your profile, listings, statuses, chats, notifications and files. A landlord must first end active tenancies in Rent Tracker. Order and payment records are kept without your phone number for accounting purposes, and a landlord's rent records about a former tenant are kept with the tenant's phone number removed. Email requests are completed within 30 days."],
  ["Children's Privacy", "KaziApa is intended for users aged 18 and above. We do not knowingly collect data from children under 18."],
  ["Your Rights", "You have the right to access, correct, or delete your personal data. Contact us at privacy@kaziapa.co.ke for any data requests."],
  ["Governing Law", "This Privacy Policy is governed by the laws of Kenya, including the Kenya Data Protection Act 2019."],
  ["Contact", "For privacy concerns: privacy@kaziapa.co.ke | Kazinasi Technologies, Nairobi, Kenya"],
];

const TERMS_SECTIONS = [
  ["1. About KaziApa", "KaziApa is a hyperlocal marketplace platform operated by Kazinasi Technologies (Business Registration Certificate BN-MJS7EOL7, issued 08 July 2026, Nairobi, Kenya). KaziApa connects buyers, sellers, job seekers, employers, tenants, housing agents, fundis, farmers, and transport providers within communities across Kenya."],
  ["2. KaziApa's Role", "KaziApa is a platform only. We connect people — we do not buy, sell, employ, rent, or hold money on behalf of any user. All transactions, agreements, and dealings are strictly between the users involved. KaziApa is not a party to any transaction between users."],
  ["3. Payments Between Users", "KaziApa does not currently hold or process payments between users automatically. All user-to-user payments are made directly via M-Pesa or cash. KaziApa is not responsible for any payment disputes, losses, or fraud between users. Always confirm the identity and trustworthiness of the person you are dealing with before sending money."],
  ["4. Paid Platform Features", "KaziApa charges fees for certain platform services, including Boost/Featured listings, Verified Contact Unlock on housing listings, and Rent Tracker Pro (Ksh 350 for 30 days or Ksh 3,500 for a year). These payments are made via M-Pesa Daraja STK Push directly to KaziApa's own Paybill — KaziApa keeps 100% of these fees and never forwards any portion to agents, sellers, or any other user. These fees are non-refundable once the service has been delivered (e.g. a listing has been boosted/featured, a contact has been unlocked, or a Rent Tracker Pro period has started)."],
  ["5. User Responsibilities", "By using KaziApa you agree to: provide accurate information about yourself and your listings, only post items, services, or jobs that you genuinely have or need, treat other users with respect and honesty, not use KaziApa for any illegal activity, meet in safe public places when completing transactions."],
  ["6. Prohibited Items & Activities", "You must NOT use KaziApa to sell or advertise: stolen goods, counterfeit or fake items, illegal drugs or substances, weapons or ammunition, adult or obscene content, or any item or service that is illegal under Kenyan law. Violations will result in immediate account suspension and may be reported to authorities."],
  ["7. Housing Listings", "Agents and landlords must only post genuine, available properties. Fake or misleading listings will result in account suspension and strikes. 3 strikes results in permanent suspension. Any viewing fee agreed between a tenant and an agent is paid directly between them — KaziApa does not hold or forward this money. Separately, KaziApa charges its own Verified Contact Unlock fee (see Section 4), which is unrelated to any viewing fee an agent may charge."],
  ["8. Rent Tracker", "Rent Tracker is a record-keeping tool for landlords, caretakers and tenants. KaziApa does not collect, hold or forward rent money: rent is paid directly between tenant and landlord, and KaziApa is not a party to any tenancy. Landlords are responsible for the accuracy of the records they enter and for having the permission of their tenants to record their details and to upload documents such as agreements or ID copies. Landlords may add caretakers or team members, who can see and change the records allowed by their role. Tenants can see the records that concern them. Reminders and receipts are a convenience only and are not legal advice or legal proof of a tenancy. Rent Tracker Pro is a paid feature (see Section 4)."],
  ["9. Jobs Listings", "Employers must only post genuine job vacancies with accurate pay and conditions. Job seekers must represent their skills and experience honestly. KaziApa is not an employment agency and is not responsible for any employment relationship between users."],
  ["10. Transport Listings", "Bodaboda riders, taxi drivers and other transport providers must maintain accurate availability status. Riders are solely responsible for their own safety, licensing, and insurance. KaziApa is not liable for any incidents during transport arranged through the platform."],
  ["11. Dispute Resolution", "KaziApa does not mediate or resolve disputes between users. For serious issues involving fraud or illegal activity, contact the Kenya Police Service or the Communications Authority of Kenya."],
  ["12. Account Suspension", "KaziApa reserves the right to suspend or delete any account that violates these Terms, posts false information, engages in fraud, or receives multiple verified complaints from other users."],
  ["13. Limitation of Liability", "KaziApa is provided as-is without any guarantees. KaziApa is not liable for any loss, damage, or harm arising from use of the platform, including financial loss, failed transactions, or incorrect information posted by other users."],
  ["14. Account Deletion", "You can delete your account at any time from Profile > Delete my account, or by following the steps at kaziapa.co.ke/delete-account.html. Your profile, listings, statuses, chats and files are deleted. A landlord must first end active tenancies in Rent Tracker. Order and payment records are kept without your phone number for accounting, and a landlord's rent records about a former tenant are kept with the tenant's phone number removed."],
  ["15. Changes to Terms", "These Terms may be updated from time to time. Continued use of KaziApa after changes are posted means you accept the updated Terms."],
  ["16. Governing Law", "These Terms are governed by the laws of Kenya. Any disputes will be resolved under Kenyan jurisdiction."],
];

const ABOUT_SECTIONS = [
  ["Our Story", "KaziApa was built in Nairobi, Kenya to solve a simple problem: the opportunity people are looking for is often already nearby — the problem is that people don't know where to find each other. KaziApa bridges that gap. We believe every community already has jobs, customers, skilled workers, houses, farmers, and transport. People simply need a way to discover them."],
  ["Our Mission", "To connect people with opportunities already around them through trusted technology that strengthens communities and improves lives."],
  ["Our Vision", "To become Africa's most trusted hyperlocal community platform."],
  ["Brand Promise", "Opportunity is already hapa. We connect you."],
  ["Our Philosophy", "KaziApa is NOT just another marketplace. KaziApa exists to strengthen communities by connecting people with opportunities that already exist around them. The word 'Hapa' means 'Here.' Technology should strengthen communities, not replace them. Trust is more important than growth. Every feature should help communities become stronger."],
  ["What KaziApa Offers", "Marketplace for goods and mitumba, job listings (employers and job seekers), housing and rentals with agent model, farm produce, land and equipment, fundi and professional services, transport (bodaboda, taxi, tuk-tuk), buyer requests board, and safe in-app chat with location sharing."],
  ["Our Core Beliefs", "Every community already has: Jobs · Customers · Skilled workers · Businesses · Houses · Land · Farmers · Transport · Opportunities. People simply need a way to discover them."],
  ["Our Company", "KaziApa is a product of Kazinasi Technologies, a Kenyan-registered business (Certificate BN-MJS7EOL7, issued 08 July 2026) based in Nairobi, Kenya."],
  ["Our Values", "Honesty — we never claim to do things we cannot do yet. Trust — we build features that protect users, not exploit them. Local first — we build for Kenyan communities. Accessibility — free to use, works on any Android phone with any data plan. Community — every feature must strengthen communities, not just transactions."],
  ["Contact Us", "Email: hello@kaziapa.co.ke | Website: kaziapa.co.ke | Location: Nairobi, Kenya"],
];

// ─── LEGAL SCREEN ─────────────────────────────────────────────────────────────
function LegalScreen({ title, onBack, sections }) {
  return (
    <div>
      <BackHeader title={title} onBack={onBack} />
      <div style={{ padding:16 }}>
        <div style={{ background:T.primarySoft,borderRadius:12,padding:"10px 14px",marginBottom:16,fontSize:12,color:T.primary }}>
          Kazinasi Technologies · kaziapa.co.ke · Nairobi, Kenya
        </div>
        {sections.map(([heading, body])=>(
          <div key={heading} style={{ marginBottom:20 }}>
            <div style={{ fontWeight:800,color:T.primary,fontSize:13,marginBottom:6 }}>{heading}</div>
            <div style={{ fontSize:13,color:T.textMid,lineHeight:1.8 }}>{body}</div>
          </div>
        ))}
        <div style={{ marginTop:16,padding:16,background:T.surface,borderRadius:12,fontSize:12,color:T.textMuted,textAlign:"center" }}>
          © 2026 Kazinasi Technologies. All rights reserved.
        </div>
      </div>
    </div>
  );
}

// ─── CONTACT SCREEN ───────────────────────────────────────────────────────────
function ContactScreen({ onBack }) {
  const CONTACTS = [
    { icon:"📧", label:"General Enquiries",  value:"hello@kaziapa.co.ke",     href:"mailto:hello@kaziapa.co.ke" },
    { icon:"🔒", label:"Privacy & Data",     value:"privacy@kaziapa.co.ke",   href:"mailto:privacy@kaziapa.co.ke" },
    { icon:"🌐", label:"Website",            value:"kaziapa.co.ke",           href:"https://kaziapa.co.ke" },
    { icon:"💚", label:"WhatsApp Support",   value:"Chat with us",            href:"https://wa.me/254768761424?text=Hi KaziApa support" },
    { icon:"📍", label:"Location",           value:"Nairobi, Kenya",           href:null },
  ];
  return (
    <div>
      <BackHeader title="📧 Contact Us" onBack={onBack} />
      <div style={{ padding:16 }}>
        <div style={{ background:T.primarySoft,borderRadius:14,padding:16,marginBottom:16 }}>
          <div style={{ fontWeight:800,color:T.text,fontSize:15,marginBottom:4 }}>We're here to help</div>
          <div style={{ fontSize:13,color:T.textMid,lineHeight:1.6 }}>KaziApa is built by a small team in Nairobi. We read every message and respond as fast as we can.</div>
        </div>
        {CONTACTS.map(c=>(
          <div key={c.label} onClick={()=>c.href&&window.open(c.href,"_blank")}
            style={{ background:T.card,borderRadius:13,padding:14,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:14,cursor:c.href?"pointer":"default" }}>
            <div style={{ width:44,height:44,borderRadius:12,background:T.primarySoft,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0 }}>{c.icon}</div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:11,color:T.textMuted,fontWeight:600 }}>{c.label}</div>
              <div style={{ fontSize:14,fontWeight:700,color:c.href?T.primary:T.text,marginTop:2 }}>{c.value}</div>
            </div>
            {c.href && <div style={{ color:T.textMuted,fontSize:16 }}>→</div>}
          </div>
        ))}
        <div style={{ background:T.successSoft,borderRadius:12,padding:14,marginTop:8,fontSize:12,color:"#145A36",lineHeight:1.6 }}>
          🕐 We typically respond within 24 hours on business days (Monday–Friday).
        </div>
      </div>
    </div>
  );
}

// ─── NOTIFICATIONS PANEL ─────────────────────────────────────────────────────
function NotificationsPanel({ notifications, onClose, onClear, onOpen }) {
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:250,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={onClose}>
      <div style={{ background:T.card,borderRadius:"22px 22px 0 0",width:"100%",maxWidth:430,maxHeight:"75vh",overflowY:"auto",padding:"20px 0 36px" }} onClick={e=>e.stopPropagation()}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"0 16px 14px",borderBottom:`1px solid ${T.border}` }}>
          <div style={{ fontWeight:800,color:T.text,fontSize:16 }}>🔔 Notifications</div>
          <div style={{ display:"flex",gap:12 }}>
            {notifications.length>0 && <div onClick={onClear} style={{ fontSize:12,color:T.coral,fontWeight:600,cursor:"pointer" }}>Clear all</div>}
            <div onClick={onClose} style={{ fontSize:20,color:T.textMuted,cursor:"pointer" }}>×</div>
          </div>
        </div>
        {notifications.length===0
          ? <div style={{ textAlign:"center",padding:"40px 0",color:T.textMuted }}>
              <div style={{ fontSize:44 }}>🔔</div>
              <div style={{ marginTop:12,fontWeight:700,color:T.text }}>No notifications yet</div>
              <div style={{ fontSize:13,marginTop:6 }}>We'll notify you when something happens</div>
            </div>
          : notifications.map((n,i)=>(
            <div key={i} onClick={()=>{ if(onOpen && /^New order/.test(n.title||"")) onOpen("chats"); }} style={{ padding:"12px 16px",borderBottom:`1px solid ${T.border}`,background:n.read?"transparent":T.primarySoft,display:"flex",gap:12,alignItems:"flex-start",cursor:/^New order/.test(n.title||"")?"pointer":"default" }}>
              <div style={{ fontSize:24,flexShrink:0 }}>{n.icon||"🔔"}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:n.read?400:700,color:T.text,fontSize:13 }}>{n.title}</div>
                <div style={{ fontSize:12,color:T.textMuted,marginTop:2 }}>{n.body}</div>
                <div style={{ fontSize:10,color:T.textMuted,marginTop:4 }}>{new Date(n.created_at).toLocaleDateString("en-KE",{ day:"numeric",month:"short",hour:"2-digit",minute:"2-digit" })}</div>
              </div>
              {!n.read && <div style={{ width:8,height:8,borderRadius:"50%",background:T.primary,flexShrink:0,marginTop:4 }} />}
            </div>
          ))
        }
      </div>
    </div>
  );
}

// ─── COMMUNITY GUIDELINES SCREEN ─────────────────────────────────────────────
// ─── MY ORDERS ────────────────────────────────────────────────────────────
// Marks an order as paid (seller side) and tells the buyer via chat, bell and push/SMS.
async function markOrderPaid(sb, o, sellerPhone) {
  const { error } = await sb.from("orders").update({ status:"seller_confirmed_paid" }).eq("id",o.id);
  if(error) return { error };
  try {
    const { data:l } = await sb.from("listings").select("title,seller_name").eq("id",o.listing_id).single();
    const title = l?.title || "your order";
    await sb.from("chats").insert({ listing_id:String(o.listing_id||""), listing_title:title, buyer_phone:o.buyer_phone, buyer_name:o.buyer_name, seller_phone:sellerPhone, seller_name:l?.seller_name||"Seller", sender_phone:sellerPhone, sender_name:l?.seller_name||"Seller", message:`✅ I received your payment of Ksh ${(o.amount||0).toLocaleString()} for "${title}". Thank you!`, read:false });
    await sb.from("notifications").insert({ recipient_phone:o.buyer_phone, icon:"✅", read:false, title:"Seller confirmed your payment", body:`Your payment for "${title}" was confirmed. After you get your item, rate the seller in My Orders.` });
    fetch("/api/notify-message", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token:getLoginToken(), phone:o.buyer_phone, senderName:l?.seller_name||"Seller", message:`✅ Seller confirmed your payment for "${title}".` }) }).catch(()=>{});
  } catch(e) {}
  return { error:null };
}

function OrdersScreen({ sb, phone, onBack }) {
  const [tab, setTab] = useState("purchases");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [note, setNote] = useState("");
  const [dlg, setDlg] = useState(null);

  useEffect(()=>{ load(); },[tab]);

  function confirmPaid(o) {
    if(busyId) return;
    setDlg({ title:"Did you receive the money?", text:"Confirm that you received Ksh "+(o.amount||0).toLocaleString()+" in your M-Pesa.", okLabel:"Yes, received", onOk:()=>doConfirmPaid(o) });
  }
  async function doConfirmPaid(o) {
    setDlg(null);
    setBusyId(o.id);
    const { error } = await markOrderPaid(sb, o, phone);
    setBusyId(null);
    if(error) { setNote("Couldn't update. Try again."); return; }
    setNote("Payment confirmed ✓ — buyer notified"); load();
  }
  async function rateSeller(o, star) {
    if(busyId) return;
    setBusyId(o.id);
    const { data:l } = await sb.from("listings").select("title").eq("id",o.listing_id).single();
    // The database works out the new average and marks the order rated, only for the buyer of a confirmed order
    const { error } = await sb.rpc("rate_order", { p_order_id:String(o.id), p_stars:star });
    setBusyId(null);
    setNote(error ? "Couldn't save your rating. Try again." : `Rated ${star} stars. Thank you!`);
    load();
    if(error) return;
    try {
      await sb.from("notifications").insert({ recipient_phone:o.seller_phone, icon:"⭐", read:false, title:`New ${star}-star rating`, body:`A buyer rated you ${star} out of 5 for "${l?.title||"an order"}".` });
    } catch(e) {}
  }
  const statusOf = (o) => o.status==="rated" ? { t:"✓ Completed · rated", c:"#16a34a" }
    : o.status==="seller_confirmed_paid" ? { t:"✓ Seller confirmed payment", c:"#16a34a" }
    : { t:"⏳ Awaiting seller confirmation", c:"#B7791F" };

  async function load() {
    setLoading(true);
    const col = tab==="purchases" ? "buyer_phone" : "seller_phone";
    const { data } = await sb.from("orders").select("*").eq(col, phone).order("created_at",{ ascending:false });
    setOrders(data||[]);
    setLoading(false);
  }

  const T2 = { primary:"#0d6efd", success:"#16a34a", border:"#e2e8f0", text:"#1a1a1a", muted:"#718096", bg:"#f7f9fc" };

  return (
    <div style={{ minHeight:"100vh",background:T2.bg,paddingBottom:40 }}>
      {dlg && <ConfirmDialog {...dlg} onCancel={()=>setDlg(null)} />}
      <div style={{ background:T2.primary,padding:"16px 16px 0",color:"#fff" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:14 }}>
          <span onClick={onBack} style={{ cursor:"pointer",fontSize:20 }}>←</span>
          <span style={{ fontWeight:800,fontSize:18 }}>🛒 My Orders</span>
        </div>
        <div style={{ display:"flex",gap:4 }}>
          {[["purchases","Purchases"],["sales","Sales"]].map(([key,label])=>(
            <button key={key} onClick={()=>setTab(key)}
              style={{ padding:"10px 16px",background:tab===key?"#fff":"transparent",color:tab===key?T2.primary:"#fff",border:"none",borderRadius:"10px 10px 0 0",fontSize:13,fontWeight:700,cursor:"pointer" }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ padding:16 }}>
        {note && <div style={{ background:"#E7F6EC",color:"#145A36",borderRadius:10,padding:"9px 12px",fontSize:12,marginBottom:10 }}>{note}</div>}
        {loading && <div style={{ textAlign:"center",padding:30,color:T2.muted }}>Loading...</div>}
        {!loading && orders.length===0 && (
          <div style={{ textAlign:"center",padding:40,color:T2.muted }}>
            <div style={{ fontSize:36,marginBottom:10 }}>{tab==="purchases"?"🛍️":"📦"}</div>
            <div style={{ fontWeight:700,color:T2.text,marginBottom:4 }}>No {tab} yet</div>
            <div style={{ fontSize:13 }}>{tab==="purchases" ? "Items you buy will show up here." : "Sales you make will show up here."}</div>
          </div>
        )}
        {!loading && orders.map(o=>(
          <div key={o.id} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start" }}>
              <div>
                <div style={{ fontWeight:700,color:T2.text,fontSize:14 }}>
                  {tab==="purchases" ? `Seller: ${o.seller_phone}` : `Buyer: ${o.buyer_name||o.buyer_phone}`}
                </div>
                <div style={{ fontSize:11,color:T2.muted,marginTop:2 }}>{new Date(o.created_at).toLocaleDateString()}</div>
                {o.mpesa_code && <div style={{ fontSize:11,color:T2.muted,marginTop:2 }}>M-Pesa code: {o.mpesa_code}</div>}
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontWeight:800,color:T2.primary,fontSize:15 }}>Ksh {(o.amount||0).toLocaleString()}</div>
                <div style={{ fontSize:10,color:statusOf(o).c,fontWeight:700,marginTop:4 }}>{statusOf(o).t}</div>
              </div>
            </div>
            {tab==="sales" && o.status!=="seller_confirmed_paid" && o.status!=="rated" && (
              <button disabled={busyId===o.id} onClick={()=>confirmPaid(o)} style={{ marginTop:10,width:"100%",padding:"10px 0",background:T2.success,color:"#fff",border:"none",borderRadius:10,fontSize:13,fontWeight:700,cursor:"pointer" }}>
                {busyId===o.id ? "Saving..." : "✓ I received the payment"}
              </button>
            )}
            {tab==="purchases" && o.status==="seller_confirmed_paid" && (
              <div style={{ marginTop:10,textAlign:"center" }}>
                <div style={{ fontSize:12,color:T2.muted,marginBottom:6 }}>Got your item? Rate the seller</div>
                <div style={{ display:"flex",gap:6,justifyContent:"center" }}>
                  {[1,2,3,4,5].map(st=>(
                    <span key={st} onClick={()=>rateSeller(o,st)} style={{ fontSize:28,cursor:"pointer",color:"#C98A1B" }}>★</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── ADMIN PANEL ──────────────────────────────────────────────────────────
function AdminPanel({ sb, onBack, showToast }) {
  const [tab, setTab] = useState("ceo");
  const [ceo, setCeo] = useState(null);
  const [ceoErr, setCeoErr] = useState(false);
  const [reports, setReports] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [revenueTotals, setRevenueTotals] = useState({});
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState([]);
  const [strikedProps, setStrikedProps] = useState([]);
  const [noticeReports, setNoticeReports] = useState([]);
  const [statusReports, setStatusReports] = useState([]);
  const [hoodSuggestions, setHoodSuggestions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(()=>{ loadTab(); },[tab]);

  async function loadTab() {
    setLoading(true);
    if (tab==="ceo") {
      const { data, error } = await sb.rpc("ceo_dashboard");
      setCeoErr(!!error || !data);
      setCeo(error ? null : data);
    } else if (tab==="reports") {
      const { data } = await sb.from("listings").select("*").gt("reports",0).order("reports",{ ascending:false });
      setReports(data||[]);
      const { data: stReps } = await sb.from("statuses").select("*").gt("reports",0).gt("expires_at", new Date().toISOString()).order("reports",{ ascending:false });
      setStatusReports(stReps||[]);
    } else if (tab==="notices") {
      const { data: reps } = await sb.from("market_notice_reports").select("*").order("created_at",{ ascending:false });
      const noticeIds = [...new Set((reps||[]).map(r=>r.notice_id))];
      let noticesById = {};
      if (noticeIds.length) {
        const { data: notices } = await sb.from("market_notices").select("*").in("id",noticeIds);
        (notices||[]).forEach(n=>{ noticesById[n.id]=n; });
      }
      setNoticeReports((reps||[]).map(r=>({ ...r, notice: noticesById[r.notice_id] || null })));
    } else if (tab==="revenue") {
      const { data } = await sb.from("purchases").select("*").eq("status","paid").order("created_at",{ ascending:false }).limit(50);
      setPurchases(data||[]);
      const totals = {};
      let grand = 0;
      (data||[]).forEach(p=>{ totals[p.type]=(totals[p.type]||0)+p.amount; grand+=p.amount; });
      totals._grand = grand;
      setRevenueTotals(totals);
    } else if (tab==="housing") {
      const { data } = await sb.from("properties").select("id,created_at,title,description,rent,type,town,area,bedrooms,bathrooms,agent_name,agent_rating,agent_viewings,verified,available,strikes,photos").gt("strikes",0).order("strikes",{ ascending:false });
      const { data:ph } = await sb.rpc("housing_admin_phones");
      const phoneById = {}; (ph||[]).forEach(r=>{ phoneById[r.id]=r.agent_phone; });
      setStrikedProps((data||[]).map(p=>({ ...p, agent_phone:phoneById[p.id]||"" })));
    } else if (tab==="hoods") {
      const { data: pending } = await sb.from("markets").select("*").eq("type","hood").eq("status","PENDING_REVIEW").order("created_at",{ ascending:false });
      const parentIds = [...new Set((pending||[]).map(h=>h.parent_id).filter(Boolean))];
      let parentsById = {};
      if (parentIds.length) {
        const { data: parents } = await sb.from("markets").select("id,name,level").in("id",parentIds);
        (parents||[]).forEach(p=>{ parentsById[p.id]=p; });
      }
      setHoodSuggestions((pending||[]).map(h=>({ ...h, parent: parentsById[h.parent_id] || null })));
    }
    setLoading(false);
  }

  async function searchUsers() {
    if(!userQuery.trim()) { setUserResults([]); return; }
    const { data } = await sb.from("users").select("*")
      .or(`phone.ilike.%${userQuery}%,name.ilike.%${userQuery}%`).limit(20);
    setUserResults(data||[]);
  }

  async function dismissReport(id) {
    // report_dismissed_at lets reporters see the result; fall back if the column isn't added yet
    const up = await sb.from("listings").update({ reports:0, report_dismissed_at:new Date().toISOString() }).eq("id",id);
    if(up.error) await sb.from("listings").update({ reports:0 }).eq("id",id);
    setReports(prev=>prev.filter(r=>r.id!==id));
    showToast("Report dismissed.");
  }
  async function dismissStatusReport(id) {
    const { error } = await sb.from("statuses").update({ reports:0 }).eq("id",id);
    if(error) { showToast("Couldn't dismiss: " + error.message, "error"); return; }
    setStatusReports(prev=>prev.filter(r=>r.id!==id));
    showToast("Status report dismissed.");
  }
  async function removeStatusAdmin(id) {
    if(!await askConfirm("Permanently delete this status?")) return;
    const { error } = await sb.from("statuses").delete().eq("id",id);
    if(error) { showToast("Delete failed: " + error.message, "error"); return; }
    setStatusReports(prev=>prev.filter(r=>r.id!==id));
    showToast("Status removed.");
  }
  async function removeListing(id) {
    if(!await askConfirm("Permanently delete this listing?")) return;
    const { error } = await sb.from("listings").delete().eq("id",id);
    if (error) { showToast("Delete failed: " + error.message, "error"); return; }
    setReports(prev=>prev.filter(r=>r.id!==id));
    showToast("Listing removed.");
  }
  async function toggleBan(u) {
    const next = !u.banned;
    await sb.from("users").update({ banned:next }).eq("phone",u.phone);
    setUserResults(prev=>prev.map(x=>x.phone===u.phone?{...x,banned:next}:x));
    showToast(next?`${u.name||u.phone} banned.`:`${u.name||u.phone} unbanned.`);
  }
  async function toggleVerifiedShopper(u) {
    const next = !u.is_verified_shopper;
    await sb.from("users").update({ is_verified_shopper:next }).eq("phone",u.phone);
    setUserResults(prev=>prev.map(x=>x.phone===u.phone?{...x,is_verified_shopper:next}:x));
    showToast(next?`${u.name||u.phone} is now a Verified Shopper.`:`Verified Shopper status removed for ${u.name||u.phone}.`);
  }
  async function suspendAgent(prop) {
    if(!await askConfirm(`Suspend ${prop.agent_name}? This hides all their property listings.`)) return;
    const { error:susErr } = await sb.rpc("housing_admin_suspend", { p_id:prop.id });
    if (susErr) { showToast("Couldn't suspend. Try again.","error"); return; }
    showToast(`${prop.agent_name} suspended — listings hidden.`);
    loadTab();
  }
  async function resetStrikes(id) {
    await sb.from("properties").update({ strikes:0 }).eq("id",id);
    setStrikedProps(prev=>prev.filter(p=>p.id!==id));
    showToast("Strikes reset.");
  }
  async function dismissNoticeReport(reportId) {
    const report = noticeReports.find(r=>r.id===reportId);
    const { error } = await sb.from("market_notice_reports").delete().eq("id",reportId);
    if (error) { showToast("Dismiss failed: " + error.message, "error"); return; }
    if (report) {
      await sb.from("notifications").insert({
        recipient_phone: report.reporter_phone, icon: "✅", read: false,
        title: "Report reviewed",
        body: "We reviewed your report on a market notice and found no violation — no action was needed.",
      });
    }
    setNoticeReports(prev=>prev.filter(r=>r.id!==reportId));
    showToast("Report dismissed.");
  }
  async function removeNotice(noticeId) {
    if(!await askConfirm("Permanently remove this notice?")) return;
    const reporterPhones = [...new Set(noticeReports.filter(r=>r.notice_id===noticeId).map(r=>r.reporter_phone))];
    const { error } = await sb.from("market_notices").delete().eq("id",noticeId);
    if (error) { showToast("Remove failed: " + error.message, "error"); return; }
    await sb.from("market_notice_reports").delete().eq("notice_id",noticeId);
    if (reporterPhones.length) {
      await sb.from("notifications").insert(reporterPhones.map(p=>({
        recipient_phone: p, icon: "✅", read: false,
        title: "Report reviewed",
        body: "We reviewed your report and removed the notice. Thanks for helping keep this market safe.",
      })));
    }
    setNoticeReports(prev=>prev.filter(r=>r.notice_id!==noticeId));
    showToast("Notice removed.");
  }
  async function approveHood(h) {
    // A town or estate suggested from the Hood home screen has no parent yet: its location is written in the
    // description ("Suggested under: County › Town"). Look the parent up by name and attach it.
    let parentId = null, parentMissing = "";
    if ((h.level==="TOWN" || h.level==="ESTATE") && !h.parent_id) {
      const parts = String(h.description || "").replace(/^Suggested under:\s*/i,"").split("›").map(x=>x.trim()).filter(Boolean);
      const countyName = parts[0] || "", townName = h.level==="ESTATE" ? (parts[1] || "") : "";
      let countyRow = null;
      if (countyName) {
        const { data:cs } = await sb.from("markets").select("id,name").eq("type","hood").eq("level","COUNTY").eq("status","ACTIVE").ilike("name", countyName).limit(1);
        countyRow = cs && cs[0] || null;
      }
      if (h.level==="TOWN") {
        if (countyRow) parentId = countyRow.id; else parentMissing = countyName || "county";
      } else {
        if (townName) {
          let tq = sb.from("markets").select("id,name").eq("type","hood").eq("level","TOWN").eq("status","ACTIVE").ilike("name", townName);
          if (countyRow) tq = tq.eq("parent_id", countyRow.id);
          const { data:ts } = await tq.limit(1);
          if (ts && ts[0]) parentId = ts[0].id;
        }
        if (!parentId) parentMissing = townName || "town";
      }
    }
    const { error } = await sb.from("markets").update({ status:"ACTIVE", ...(parentId ? { parent_id: parentId } : {}) }).eq("id",h.id);
    if (error) { showToast("Approve failed: " + error.message, "error"); return; }
    if (h.suggested_by_phone) {
      await sb.from("notifications").insert({
        recipient_phone: h.suggested_by_phone, icon: "🎉", read: false,
        title: "Your Hood suggestion was approved!",
        body: `"${h.name}" is now live on KaziApa. Thanks for helping grow the map!`,
      });
    }
    setHoodSuggestions(prev=>prev.filter(x=>x.id!==h.id));
    if (parentMissing) showToast(`Approved, but I couldn't find "${parentMissing}" to attach it to. Approve that first, or set its parent in Supabase.`, "error");
    else showToast(parentId ? "Hood approved and attached to its parent." : "Hood approved and published.");
  }
  async function rejectHood(h) {
    if(!await askConfirm(`Reject "${h.name}"? It won't be published.`)) return;
    const { error } = await sb.from("markets").update({ status:"REJECTED" }).eq("id",h.id);
    if (error) { showToast("Reject failed: " + error.message, "error"); return; }
    if (h.suggested_by_phone) {
      await sb.from("notifications").insert({
        recipient_phone: h.suggested_by_phone, icon: "🙏", read: false,
        title: "Your Hood suggestion wasn't added",
        body: `We reviewed "${h.name}" and decided not to add it right now — it may be a duplicate or need more detail.`,
      });
    }
    setHoodSuggestions(prev=>prev.filter(x=>x.id!==h.id));
    showToast("Suggestion rejected.");
  }

  const T2 = { primary:"#0d6efd", coral:"#e53e3e", border:"#e2e8f0", text:"#1a1a1a", muted:"#718096", bg:"#f7f9fc" };

  return (
    <div style={{ minHeight:"100vh",background:T2.bg,paddingBottom:40 }}>
      <div style={{ background:T2.primary,padding:"16px 16px 0",color:"#fff" }}>
        <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:14 }}>
          <span onClick={onBack} style={{ cursor:"pointer",fontSize:20 }}>←</span>
          <span style={{ fontWeight:800,fontSize:18 }}>🛠️ Admin Panel</span>
        </div>
        <div style={{ display:"flex",gap:4,overflowX:"auto" }}>
          {[["ceo","📊 CEO"],["reports","🚩 Reports"],["notices","📢 Notices"],["hoods","🏘️ Hoods"],["revenue","💰 Revenue"],["users","👤 Users"],["housing","🏠 Housing"]].map(([key,label])=>(
            <button key={key} onClick={()=>setTab(key)}
              style={{ padding:"10px 14px",background:tab===key?"#fff":"transparent",color:tab===key?T2.primary:"#fff",border:"none",borderRadius:"10px 10px 0 0",fontSize:13,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap" }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding:16 }}>
        {loading && <div style={{ textAlign:"center",padding:30,color:T2.muted }}>Loading...</div>}

        {!loading && tab==="ceo" && (
          ceoErr || !ceo ? <div style={{ textAlign:"center",padding:30,color:T2.muted }}>Couldn't load the dashboard. Check that the CEO SQL was run, then reopen.</div> : (()=>{
            const t = ceo.totals || {};
            const pct = (a,b)=> b>0 ? Math.round((a-b)*100/b) : (a>0?100:0);
            const trend = (a,b)=>{ const p=pct(a,b); return <span style={{ fontSize:11,fontWeight:700,color:p>=0?"#1E8E5A":"#C53030" }}>{p>=0?"▲":"▼"} {Math.abs(p)}% vs last week</span>; };
            const Card = ({ label, big, sub, onClick })=>(
              <div onClick={onClick} style={{ background:"#fff",border:`1px solid ${T2.border}`,borderRadius:12,padding:12,cursor:onClick?"pointer":"default" }}>
                <div style={{ fontSize:11,color:T2.muted,fontWeight:700 }}>{label}</div>
                <div style={{ fontSize:22,fontWeight:900,color:T2.primary,marginTop:2 }}>{big}</div>
                <div style={{ marginTop:2 }}>{sub}</div>
              </div>
            );
            const days = ceo.per_day || [];
            const Bars = ({ title, k, color })=>{
              const mx = Math.max(1, ...days.map(d=>Number(d[k])||0));
              return (
                <div style={{ background:"#fff",border:`1px solid ${T2.border}`,borderRadius:12,padding:12,marginBottom:10 }}>
                  <div style={{ fontSize:12,fontWeight:800,color:T2.text,marginBottom:8 }}>{title}</div>
                  <div style={{ display:"flex",alignItems:"flex-end",gap:3,height:64 }}>
                    {days.map((d,i)=>(
                      <div key={i} title={d.d+": "+d[k]} style={{ flex:1,height:Math.max(2,Math.round((Number(d[k])||0)*60/mx)),background:color,borderRadius:3,opacity:(Number(d[k])||0)?1:0.25 }} />
                    ))}
                  </div>
                  <div style={{ display:"flex",justifyContent:"space-between",fontSize:10,color:T2.muted,marginTop:4 }}><span>{days[0]?.d}</span><span>Today: {days.length?days[days.length-1][k]:0}</span></div>
                </div>
              );
            };
            const att = ceo.attention || {};
            const attItems = [
              [att.reported_listings,"reported listings","reports"],[att.reported_statuses,"reported statuses","reports"],[att.reported_notices,"reported notices","notices"],
              [att.struck_properties,"houses with strikes","housing"],[att.pending_hoods,"hoods waiting for review","hoods"],
            ].filter(x=>x[0]>0);
            const List = ({ title, rows })=>(
              <div style={{ background:"#fff",border:`1px solid ${T2.border}`,borderRadius:12,padding:12,marginBottom:10 }}>
                <div style={{ fontSize:12,fontWeight:800,color:T2.text,marginBottom:6 }}>{title}</div>
                {(rows||[]).length===0 ? <div style={{ fontSize:12,color:T2.muted }}>Nothing yet.</div> : rows.map((r,i)=>(
                  <div key={i} style={{ display:"flex",justifyContent:"space-between",fontSize:13,padding:"4px 0",borderBottom:i<rows.length-1?`1px solid ${T2.border}`:"none" }}><span>{r.name}</span><b>{r.total!=null?"Ksh "+Number(r.total).toLocaleString()+" ("+r.n+")":r.n}</b></div>
                ))}
              </div>
            );
            return (
              <div>
                <div style={{ fontSize:13,fontWeight:800,color:T2.text,marginBottom:8 }}>How KaziApa is doing</div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12 }}>
                  <Card label="People signed up" big={t.users} sub={<span style={{ fontSize:11,color:T2.muted }}>+{t.users_7d} this week · {trend(t.users_7d,t.users_prev_7d)}</span>} />
                  <Card label="Active in last 7 days" big={t.active_7d} sub={<span style={{ fontSize:11,color:T2.muted }}>{t.active_today} today</span>} />
                  <Card label="Listings" big={t.listings} sub={<span style={{ fontSize:11,color:T2.muted }}>+{t.listings_7d} this week · {trend(t.listings_7d,t.listings_prev_7d)}</span>} />
                  <Card label="Messages (7 days)" big={t.messages_7d} sub={<span style={{ fontSize:11,color:T2.muted }}>{trend(t.messages_7d,t.messages_prev_7d)}</span>} />
                  <Card label="Money in (7 days)" big={"Ksh "+Number(t.revenue_7d||0).toLocaleString()} sub={<span style={{ fontSize:11,color:T2.muted }}>{trend(Number(t.revenue_7d||0),Number(t.revenue_prev_7d||0))}</span>} onClick={()=>setTab("revenue")} />
                  <Card label="Total money in" big={"Ksh "+Number(t.revenue_total||0).toLocaleString()} sub={<span style={{ fontSize:11,color:T2.muted }}>{t.paid_orders_7d} paid orders this week</span>} />
                  <Card label="Kiosks" big={t.kiosks} sub={<span style={{ fontSize:11,color:T2.muted }}>{t.kiosk_views_7d} views · {t.testimonials} testimonials</span>} />
                  <Card label="Chat threads" big={t.chat_threads} sub={<span style={{ fontSize:11,color:T2.muted }}>people talking to each other</span>} />
                </div>

                {attItems.length>0 && (
                  <div style={{ background:"#FFF7E6",border:"1px solid #F5C36B",borderRadius:12,padding:12,marginBottom:12 }}>
                    <div style={{ fontSize:12,fontWeight:800,color:"#8A5A00",marginBottom:6 }}>Needs your attention</div>
                    {attItems.map((x,i)=>(<div key={i} onClick={()=>setTab(x[2])} style={{ fontSize:13,color:"#8A5A00",padding:"3px 0",cursor:"pointer" }}>• {x[0]} {x[1]} →</div>))}
                  </div>
                )}

                <Bars title="New people per day (14 days)" k="users" color="#0d6efd" />
                <Bars title="New listings per day" k="listings" color="#1E8E5A" />
                <Bars title="Messages per day" k="messages" color="#F5A623" />
                <Bars title="Money in per day (Ksh)" k="revenue" color="#6B4EFF" />
                <List title="Top categories this week (new listings)" rows={ceo.top_categories} />
                <List title="Top towns this week (new listings)" rows={ceo.top_towns} />
                <List title="Where the money came from (last 30 days)" rows={ceo.revenue_by_type} />
                <div style={{ fontSize:11,color:T2.muted,textAlign:"center",marginTop:6 }}>Downloads: check Google Play Console. This page counts real people who signed up and used the app.</div>
              </div>
            );
          })()
        )}

        {!loading && tab==="reports" && (
          reports.length===0 ? <div style={{ textAlign:"center",padding:30,color:T2.muted }}>No reported listings. ✅</div> :
          reports.map(r=>(
            <div key={r.id} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
              <div style={{ fontWeight:700,color:T2.text,fontSize:14 }}>{r.title}</div>
              <div style={{ fontSize:12,color:T2.muted,marginTop:2 }}>Seller: {r.seller_name} · {r.seller_phone}</div>
              <div style={{ fontSize:12,color:T2.coral,fontWeight:700,marginTop:4 }}>🚩 {r.reports} report{r.reports>1?"s":""}</div>
              <div style={{ display:"flex",gap:8,marginTop:10 }}>
                <button onClick={()=>dismissReport(r.id)} style={{ flex:1,padding:9,background:"transparent",border:`1px solid ${T2.border}`,borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Dismiss</button>
                <button onClick={()=>removeListing(r.id)} style={{ flex:1,padding:9,background:T2.coral,color:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Remove Listing</button>
              </div>
            </div>
          ))
        )}

        {!loading && tab==="reports" && statusReports.length>0 && (
          <>
            <div style={{ fontWeight:800,fontSize:13,color:T2.text,margin:"16px 0 8px" }}>🕒 Reported statuses</div>
            {statusReports.map(r=>(
              <div key={r.id} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
                <div style={{ display:"flex",gap:10 }}>
                  {r.image_url && <img src={r.image_url} style={{ width:64,height:64,objectFit:"cover",borderRadius:8,flexShrink:0 }} />}
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontWeight:700,color:T2.text,fontSize:14 }}>{r.caption || "(no caption)"}</div>
                    <div style={{ fontSize:12,color:T2.muted,marginTop:2 }}>By {r.seller_name} · {r.seller_phone}</div>
                    <div style={{ fontSize:12,color:T2.coral,fontWeight:700,marginTop:4 }}>🚩 {r.reports} report{r.reports>1?"s":""}{r.reports>=3 ? " · hidden from the app" : ""}</div>
                  </div>
                </div>
                <div style={{ display:"flex",gap:8,marginTop:10 }}>
                  <button onClick={()=>dismissStatusReport(r.id)} style={{ flex:1,padding:9,background:"transparent",border:`1px solid ${T2.border}`,borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Dismiss</button>
                  <button onClick={()=>removeStatusAdmin(r.id)} style={{ flex:1,padding:9,background:T2.coral,color:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Remove Status</button>
                </div>
              </div>
            ))}
          </>
        )}

        {!loading && tab==="notices" && (
          noticeReports.length===0 ? <div style={{ textAlign:"center",padding:30,color:T2.muted }}>No reported notices. ✅</div> :
          noticeReports.map(r=>(
            <div key={r.id} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
              {r.notice ? (
                <>
                  <div style={{ fontSize:11,color:T2.muted,textTransform:"capitalize" }}>{r.notice.category} notice · {r.notice.author_name} · {r.notice.phone}</div>
                  <div style={{ fontWeight:700,color:T2.text,fontSize:14,marginTop:4 }}>{r.notice.message}</div>
                </>
              ) : (
                <div style={{ fontSize:13,color:T2.muted,fontStyle:"italic" }}>Notice already removed.</div>
              )}
              <div style={{ fontSize:12,color:T2.coral,fontWeight:700,marginTop:8 }}>🚩 Reported by {r.reporter_phone}{r.reason ? ` · "${r.reason}"` : ""}</div>
              <div style={{ display:"flex",gap:8,marginTop:10 }}>
                <button onClick={()=>dismissNoticeReport(r.id)} style={{ flex:1,padding:9,background:"transparent",border:`1px solid ${T2.border}`,borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Dismiss Report</button>
                {r.notice && (
                  <button onClick={()=>removeNotice(r.notice_id)} style={{ flex:1,padding:9,background:T2.coral,color:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Remove Notice</button>
                )}
              </div>
            </div>
          ))
        )}

        {!loading && tab==="hoods" && (
          hoodSuggestions.length===0 ? <div style={{ textAlign:"center",padding:30,color:T2.muted }}>No pending Hood suggestions. ✅</div> :
          hoodSuggestions.map(h=>(
            <div key={h.id} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
              <div style={{ fontSize:11,color:T2.muted,textTransform:"capitalize" }}>{h.level}{h.parent ? ` · under ${h.parent.name}` : ""}</div>
              <div style={{ fontWeight:700,color:T2.text,fontSize:14,marginTop:4 }}>{h.name}</div>
              {h.county && <div style={{ fontSize:12,color:T2.muted,marginTop:2 }}>{h.county}</div>}
              {h.description && <div style={{ fontSize:12,color:T2.text,marginTop:2 }}>{h.description}</div>}
              <div style={{ fontSize:12,color:T2.muted,marginTop:4 }}>Suggested by {h.suggested_by_phone||"unknown"}</div>
              <div style={{ display:"flex",gap:8,marginTop:10 }}>
                <button onClick={()=>rejectHood(h)} style={{ flex:1,padding:9,background:"transparent",border:`1px solid ${T2.border}`,borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Reject</button>
                <button onClick={()=>approveHood(h)} style={{ flex:1,padding:9,background:T2.primary,color:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>✅ Approve</button>
              </div>
            </div>
          ))
        )}

        {!loading && tab==="revenue" && (
          <>
            <div style={{ background:T2.primary,borderRadius:14,padding:18,marginBottom:14,color:"#fff" }}>
              <div style={{ fontSize:12,opacity:0.8 }}>Total revenue (last 50 payments)</div>
              <div style={{ fontSize:28,fontWeight:800 }}>Ksh {revenueTotals._grand||0}</div>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:16 }}>
              {["boost","verified_badge","subscription","chat_pass"].map(t=>(
                <div key={t} style={{ background:"#fff",borderRadius:10,padding:12,border:`1px solid ${T2.border}` }}>
                  <div style={{ fontSize:11,color:T2.muted,textTransform:"capitalize" }}>{t.replace("_"," ")}</div>
                  <div style={{ fontSize:16,fontWeight:800,color:T2.text }}>Ksh {revenueTotals[t]||0}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize:13,fontWeight:700,color:T2.text,marginBottom:8 }}>Recent payments</div>
            {purchases.length===0 ? <div style={{ textAlign:"center",padding:20,color:T2.muted }}>No payments yet.</div> :
              purchases.map(p=>(
                <div key={p.id} style={{ display:"flex",justifyContent:"space-between",padding:"10px 0",borderBottom:`1px solid ${T2.border}` }}>
                  <div>
                    <div style={{ fontSize:13,fontWeight:600,color:T2.text,textTransform:"capitalize" }}>{p.type.replace("_"," ")} · {p.tier}</div>
                    <div style={{ fontSize:11,color:T2.muted }}>{p.phone} · {new Date(p.created_at).toLocaleDateString()}</div>
                  </div>
                  <div style={{ fontWeight:700,color:T2.primary }}>Ksh {p.amount}</div>
                </div>
              ))
            }
          </>
        )}

        {!loading && tab==="users" && (
          <>
            <div style={{ display:"flex",gap:8,marginBottom:14 }}>
              <input value={userQuery} onChange={e=>setUserQuery(e.target.value)} placeholder="Search by name or phone..."
                style={{ flex:1,padding:11,borderRadius:10,border:`1px solid ${T2.border}`,fontSize:14 }}
                onKeyDown={e=>{ if(e.key==="Enter") searchUsers(); }} />
              <button onClick={searchUsers} style={{ padding:"0 16px",background:T2.primary,color:"#fff",border:"none",borderRadius:10,fontWeight:700,cursor:"pointer" }}>Search</button>
            </div>
            {userResults.map(u=>(
              <div key={u.phone} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
                <div style={{ fontWeight:700,color:T2.text,fontSize:14 }}>{u.name} {u.is_verified && "✓"} {u.is_verified_shopper && "🛍️✓"} {u.banned && <span style={{ color:T2.coral }}>🚫 BANNED</span>}</div>
                <div style={{ fontSize:12,color:T2.muted,marginTop:2 }}>{u.phone} · {u.town}</div>
                <div style={{ fontSize:12,color:T2.muted }}>Plan: {u.chat_plan_tier||"free"} · Free boosts: {u.free_boosts_remaining||0}</div>
                <div style={{ fontSize:12,color:T2.muted }}>Nitume: {(u.nitume_rating_avg||0).toFixed(1)}⭐ · {u.nitume_completed_count||0} completed</div>
                <div style={{ display:"flex",gap:8,marginTop:10 }}>
                  <button onClick={()=>toggleBan(u)} style={{ flex:1,padding:9,background:u.banned?T2.primary:T2.coral,color:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>
                    {u.banned?"Unban User":"Ban User"}
                  </button>
                  <button onClick={()=>toggleVerifiedShopper(u)} style={{ flex:1,padding:9,background:u.is_verified_shopper?"#e5e7eb":T2.primary,color:u.is_verified_shopper?T2.text:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>
                    {u.is_verified_shopper?"Remove Verified Shopper":"🛍️ Verify as Shopper"}
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {!loading && tab==="housing" && (
          strikedProps.length===0 ? <div style={{ textAlign:"center",padding:30,color:T2.muted }}>No agents with strikes. ✅</div> :
          strikedProps.map(p=>(
            <div key={p.id} style={{ background:"#fff",borderRadius:12,padding:14,marginBottom:10,border:`1px solid ${T2.border}` }}>
              <div style={{ fontWeight:700,color:T2.text,fontSize:14 }}>{p.title}</div>
              <div style={{ fontSize:12,color:T2.muted,marginTop:2 }}>Agent: {p.agent_name} · {p.agent_phone} · {p.town}</div>
              <div style={{ fontSize:12,color:T2.coral,fontWeight:700,marginTop:4 }}>⚠ {p.strikes} strike{p.strikes>1?"s":""}</div>
              <div style={{ display:"flex",gap:8,marginTop:10 }}>
                <button onClick={()=>resetStrikes(p.id)} style={{ flex:1,padding:9,background:"transparent",border:`1px solid ${T2.border}`,borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Reset Strikes</button>
                <button onClick={()=>suspendAgent(p)} style={{ flex:1,padding:9,background:T2.coral,color:"#fff",border:"none",borderRadius:8,fontSize:12,fontWeight:700,cursor:"pointer" }}>Suspend Agent</button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function GuidelinesScreen({ onBack }) {
  const RULES = [
    { icon:"✅", title:"Be Honest", body:"Only post items, jobs, houses, or services that genuinely exist. Fake listings harm the entire community and will result in immediate account suspension." },
    { icon:"🤝", title:"Treat Everyone with Respect", body:"KaziApa is a community platform. Treat every buyer, seller, employer, and job seeker with dignity and respect. Harassment, insults, or offensive language will not be tolerated." },
    { icon:"🔒", title:"Protect Your Privacy", body:"Never share your National ID, bank account details, M-Pesa PIN, or passwords with anyone on KaziApa. Legitimate sellers and buyers will never ask for this." },
    { icon:"💰", title:"Be Fair with Prices", body:"List items at fair and honest prices. Do not bait-and-switch — if you agree on a price in chat, honor it. KaziApa tracks disputes and repeated complaints will lead to suspension." },
    { icon:"📸", title:"Use Real Photos", body:"Only upload genuine photos of the actual item, property, or service you are offering. Stolen or misleading photos are a serious violation." },
    { icon:"🚫", title:"Prohibited Items", body:"You must NOT post: stolen goods, counterfeit items, illegal drugs, weapons, adult content, or anything illegal under Kenyan law. Violations are reported to authorities." },
    { icon:"🏠", title:"Housing Agents — Be Genuine", body:"Only list properties that are actually available. Collecting viewing fees for fake properties is fraud. Three strikes results in permanent ban and potential legal action." },
    { icon:"🏍️", title:"Transport Providers", body:"Keep your availability status accurate. Do not accept rides you cannot complete. Your rating reflects your reliability — treat every client professionally." },
    { icon:"🌱", title:"Strengthen Your Community", body:"KaziApa exists to strengthen communities. Every listing you post, every deal you complete honestly, and every review you leave makes your community stronger." },
    { icon:"🚩", title:"Report Bad Actors", body:"If you see a fake listing, a scam, or inappropriate behaviour — report it immediately. Use the Report button on any listing or contact support@kaziapa.co.ke. We investigate every report." },
  ];

  return (
    <div>
      <BackHeader title="📜 Community Guidelines" onBack={onBack} />
      <div style={{ padding:16 }}>
        <div style={{ background:"linear-gradient(135deg,#003F8A,#0066CC)",borderRadius:16,padding:20,marginBottom:16,textAlign:"center" }}>
          <div style={{ fontSize:32,marginBottom:8 }}>🤝</div>
          <div style={{ fontWeight:800,color:"#fff",fontSize:16,marginBottom:6 }}>Our Community Standards</div>
          <div style={{ fontSize:13,color:"rgba(255,255,255,0.8)",lineHeight:1.6 }}>
            KaziApa is built on trust. These guidelines exist to protect every member of our community.
          </div>
        </div>
        {RULES.map((r,i)=>(
          <div key={i} style={{ background:T.card,borderRadius:14,padding:16,marginBottom:10,border:`1px solid ${T.border}`,display:"flex",gap:14,alignItems:"flex-start" }}>
            <div style={{ fontSize:26,flexShrink:0 }}>{r.icon}</div>
            <div>
              <div style={{ fontWeight:800,color:T.text,fontSize:14,marginBottom:4 }}>{r.title}</div>
              <div style={{ fontSize:12,color:T.textMid,lineHeight:1.7 }}>{r.body}</div>
            </div>
          </div>
        ))}
        <div style={{ background:T.coralSoft,borderRadius:14,padding:16,marginTop:8,border:`1px solid ${T.coral}` }}>
          <div style={{ fontWeight:800,color:T.coral,fontSize:14,marginBottom:6 }}>⚠️ Consequences of Violations</div>
          <div style={{ fontSize:12,color:T.textMid,lineHeight:1.7 }}>
            First violation: Warning and listing removal.<br/>
            Second violation: Temporary account suspension.<br/>
            Third violation: Permanent ban.<br/>
            Illegal activity: Reported to Kenya Police Service.
          </div>
        </div>
        <div style={{ textAlign:"center",padding:"16px 0",fontSize:12,color:T.textMuted }}>
          Questions? Contact us at support@kaziapa.co.ke
        </div>
      </div>
    </div>
  );
}

// ─── TERMS & CONDITIONS MODAL ─────────────────────────────────────────────────
function TermsModal({ setShowTerms }) {
  const TERMS = TERMS_SECTIONS;
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,51,102,0.6)",zIndex:200,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>setShowTerms(false)}>
      <div style={{ background:"#fff",borderRadius:"22px 22px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:430,maxHeight:"85vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
        <div style={{ fontWeight:900,color:"#0A1628",fontSize:18,marginBottom:4 }}>📋 Terms & Conditions</div>
        <div style={{ fontSize:11,color:"#6B7A90",marginBottom:20 }}>Last updated: 4 November 2026 · KaziApa Kenya</div>
        {TERMS.map(([title,body])=>(
          <div key={title} style={{ marginBottom:18 }}>
            <div style={{ fontWeight:800,color:"#0066CC",fontSize:13,marginBottom:5 }}>{title}</div>
            <div style={{ fontSize:13,color:"#3A4A5C",lineHeight:1.7 }}>{body}</div>
          </div>
        ))}
        <div style={{ background:"#F0F7FF",borderRadius:12,padding:12,marginBottom:20,fontSize:12,color:"#0066CC",lineHeight:1.5 }}>
          By using KaziApa you confirm that you have read, understood, and agree to these Terms & Conditions.
        </div>
        <button onClick={()=>setShowTerms(false)} style={{ width:"100%",padding:13,background:"#0066CC",color:"#fff",border:"none",borderRadius:12,fontSize:14,fontWeight:700,cursor:"pointer" }}>I Understand — Close</button>
      </div>
    </div>
  );
}

// ─── PRIVACY MODAL ────────────────────────────────────────────────────────────
function PrivacyModal({ setShowPrivacy }) {
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(0,51,102,0.6)",zIndex:200,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>setShowPrivacy(false)}>
      <div style={{ background:"#fff",borderRadius:"22px 22px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:430,maxHeight:"80vh",overflowY:"auto" }} onClick={e=>e.stopPropagation()}>
        <div style={{ fontWeight:800,color:"#0A1628",fontSize:18,marginBottom:16 }}>Privacy Policy — KaziApa</div>
        {PRIVACY_SECTIONS.map(([title,body])=>(
          <div key={title} style={{ marginBottom:16 }}>
            <div style={{ fontWeight:700,color:"#0A1628",fontSize:14,marginBottom:4 }}>{title}</div>
            <div style={{ fontSize:13,color:"#3A4A5C",lineHeight:1.6 }}>{body}</div>
          </div>
        ))}
        <button onClick={()=>setShowPrivacy(false)} style={{ width:"100%",padding:13,background:"#0066CC",color:"#fff",border:"none",borderRadius:12,fontSize:14,fontWeight:700,cursor:"pointer" }}>Close</button>
      </div>
    </div>
  );
}

// ─── REQUEST BOARD ────────────────────────────────────────────────────────────
function RequestBoard({ userName,phone,town,requests,setRequests,showToast }) {
  const [showForm,setShowForm] = useState(false);
  const [activeReq,setActiveReq] = useState(null);
  const [replyText,setReplyText] = useState("");
  const [replies,setReplies]   = useState({});
  const [form,setForm]         = useState({ item:"",budget:"",area:"",town:town!=="All"?town:"",category:"mitumba" });
  const filtered = town==="All"?requests:requests.filter(r=>r.town===town);

  const [postingReq,setPostingReq] = useState(false);
  const postingReqRef = useRef(false);
  async function postRequest() {
    if(!form.item.trim() || postingReqRef.current) return;
    postingReqRef.current = true; setPostingReq(true);
    const { data, error:reqErr } = await sb.from("requests").insert({ buyer_name:userName,buyer_phone:phone,item:form.item.trim(),budget:parseInt(form.budget)||0,category:form.category,town:form.town||town,area:form.area,market_id:form.market_id||null,market_name:form.market_name||null }).select();
    if(data?.[0]) { setRequests(p=>[data[0],...p]); setShowForm(false); setForm({ item:"",budget:"",area:"",town:"",category:"mitumba",market_id:null,market_name:"" }); showToast("Request posted! Sellers can see it now."); }
    else if(reqErr) showToast("Could not post. Try again.","error");
    postingReqRef.current = false; setPostingReq(false);
  }

  async function postReply(reqId) {
    if(!replyText.trim()) return;
    const { data } = await sb.from("request_replies").insert({ request_id:reqId,seller_name:userName,seller_phone:phone,message:replyText }).select();
    if(data?.[0]) { setReplies(p=>({...p,[reqId]:[...(p[reqId]||[]),data[0]]})); setReplyText(""); showToast("Response sent!"); }
  }

  async function loadReplies(reqId) {
    const { data } = await sb.from("request_replies").select("*").eq("request_id",reqId).order("created_at");
    setReplies(p=>({...p,[reqId]:data||[]}));
  }

  if(activeReq) {
    const req = requests.find(r=>r.id===activeReq);
    const reqReplies = replies[activeReq]||[];
    return (
      <div>
        <BackHeader title="Request Details" onBack={()=>setActiveReq(null)} right={<div style={{ background:CAT_COLOR[req.category]||"#0066CC",borderRadius:8,padding:"3px 10px",fontSize:11,color:"#fff",fontWeight:700 }}>{CAT_ICON[req.category]||"📦"} {req.category}</div>} />
        <div style={{ padding:16 }}>
          <div style={{ background:"#FFF8E7",borderRadius:16,padding:16,marginBottom:16,border:"1px solid #F5A623" }}>
            <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}>
              <div style={{ fontWeight:800,color:"#0A1628",fontSize:16,flex:1 }}>{req.item}</div>
              <div style={{ fontSize:Number(req.budget)>0?15:12,fontWeight:800,color:"#0066CC" }}>{fmtBudget(req.budget)}</div>
            </div>
            <div style={{ fontSize:12,color:"#7A8A9C" }}>📍 {req.area&&req.area+", "}{req.town} · {req.buyer_name}</div>
            {req.market_id && <div style={{ marginTop:6,display:"inline-block",background:"#E8F5EE",color:"#145A36",borderRadius:20,padding:"3px 10px",fontSize:11,fontWeight:700 }}>🏬 Tagged to {req.market_name||"a market"}</div>}
          </div>
          <div style={{ fontSize:13,fontWeight:800,color:"#0A1628",marginBottom:12 }}>Seller Responses ({reqReplies.length})</div>
          {reqReplies.length===0
            ? <div style={{ textAlign:"center",padding:"30px 0",color:"#7A8A9C" }}><div style={{ fontSize:36 }}>💬</div><div style={{ marginTop:8 }}>No responses yet. Be the first!</div></div>
            : reqReplies.map((r,i)=>(
              <div key={i} style={{ background:"#fff",borderRadius:14,padding:14,marginBottom:10,border:"1px solid #DCE8F5" }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8 }}>
                  <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                    <div style={{ width:36,height:36,borderRadius:"50%",background:"#0066CC",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800 }}>{r.seller_name?.[0]}</div>
                    <div style={{ fontWeight:700,color:"#0A1628",fontSize:13 }}>{r.seller_name}</div>
                  </div>
                </div>
                <div style={{ fontSize:13,color:"#3A4A5C",lineHeight:1.5 }}>{r.message}</div>
              </div>
            ))
          }
          <div style={{ background:"#fff",borderRadius:16,padding:16,marginTop:8,border:"1.5px solid #3385D6" }}>
            <div style={{ fontSize:13,fontWeight:700,color:"#0A1628",marginBottom:10 }}>Respond to this Request</div>
            <textarea value={replyText} onChange={e=>setReplyText(e.target.value)} placeholder="Describe what you have, your price, and location..." rows={3}
              style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:"1px solid #DCE8F5",fontSize:14,resize:"none",boxSizing:"border-box",color:"#0A1628" }} />
            <button onClick={()=>postReply(activeReq)} style={{ width:"100%",padding:12,background:"#0066CC",color:"#fff",border:"none",borderRadius:11,fontSize:14,fontWeight:700,cursor:"pointer",marginTop:10 }}>
              Send Response →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ background:"#0066CC",padding:"16px 16px 0",borderRadius:"0 0 18px 18px" }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12 }}>
          <div>
            <div style={{ color:"#F5A623",fontSize:10,fontWeight:700,letterSpacing:1 }}>LIVE BOARD</div>
            <div style={{ color:"#fff",fontWeight:800,fontSize:18 }}>Buyer Requests</div>
          </div>
          <button onClick={()=>setShowForm(true)} style={{ background:"#F5A623",border:"none",borderRadius:22,padding:"8px 16px",fontSize:13,fontWeight:800,color:"#0066CC",cursor:"pointer" }}>
            + Post Need
          </button>
        </div>
        <div style={{ paddingBottom:14 }} />
      </div>

      {showForm && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,51,102,0.6)",zIndex:150,display:"flex",alignItems:"flex-end",justifyContent:"center" }} onClick={()=>setShowForm(false)}>
          <div style={{ background:"#fff",borderRadius:"22px 22px 0 0",padding:"24px 20px 36px",width:"100%",maxWidth:430 }} onClick={e=>e.stopPropagation()}>
            <div style={{ fontWeight:800,color:"#0A1628",fontSize:17,marginBottom:16 }}>I Need...</div>
            <div style={{ marginBottom:12 }}>
              <label style={{ fontSize:12,fontWeight:700,color:"#0A1628",display:"block",marginBottom:6 }}>What do you need?</label>
              <input value={form.item} onChange={e=>setForm({...form,item:e.target.value})} placeholder="e.g. Newborn socks size 0-3 months"
                style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:"1px solid #DCE8F5",fontSize:14,boxSizing:"border-box",color:"#0A1628" }} />
            </div>
            <div style={{ display:"flex",gap:10,marginBottom:12 }}>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12,fontWeight:700,color:"#0A1628",display:"block",marginBottom:6 }}>Budget (Ksh) · optional</label>
                <input value={form.budget} onChange={e=>setForm({...form,budget:e.target.value})} type="number" placeholder="300"
                  style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:"1px solid #DCE8F5",fontSize:14,boxSizing:"border-box",color:"#0A1628" }} />
              </div>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12,fontWeight:700,color:"#0A1628",display:"block",marginBottom:6 }}>Your Area</label>
                <input value={form.area} onChange={e=>setForm({...form,area:e.target.value})} placeholder="e.g. Kondele"
                  style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:"1px solid #DCE8F5",fontSize:14,boxSizing:"border-box",color:"#0A1628" }} />
              </div>
            </div>
            <div style={{ display:"flex",gap:10,marginBottom:18 }}>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12,fontWeight:700,color:"#0A1628",display:"block",marginBottom:6 }}>Town</label>
                <input value={form.town} onChange={e=>setForm({...form,town:e.target.value})} placeholder="e.g. Kisumu"
                  style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:"1px solid #DCE8F5",fontSize:14,boxSizing:"border-box",color:"#0A1628" }} />
              </div>
              <div style={{ flex:1 }}>
                <label style={{ fontSize:12,fontWeight:700,color:"#0A1628",display:"block",marginBottom:6 }}>Category</label>
                <select value={form.category} onChange={e=>setForm({...form,category:e.target.value})} style={{ width:"100%",padding:"11px 13px",borderRadius:11,border:"1px solid #DCE8F5",fontSize:14,color:"#0A1628",background:"#fff" }}>
                  {CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.icon} {c.en}</option>)}
                </select>
              </div>
            </div>
            <MarketPicker marketId={form.market_id} marketName={form.market_name||""} onPick={(id,name)=>setForm({...form,market_id:id,market_name:name})} />
            <button onClick={postRequest} disabled={postingReq} style={{ width:"100%",padding:14,background:"#0066CC",color:"#fff",border:"none",borderRadius:13,fontSize:15,fontWeight:800,cursor:"pointer",opacity:postingReq?0.6:1 }}>
              {postingReq ? "Posting..." : "Post Request →"}
            </button>
          </div>
        </div>
      )}

      <div style={{ margin:"14px 16px 0",background:"#E8F5EE",borderRadius:13,padding:"10px 14px",border:"1px solid #1E9B5A",fontSize:12,color:"#145A36" }}>
        💡 Sellers see these requests and respond directly. You pick the best offer.
      </div>
      <div style={{ padding:"14px 16px" }}>
        {filtered.length===0
          ? <div style={{ textAlign:"center",padding:"50px 0",color:"#7A8A9C" }}>
              <div style={{ fontSize:44 }}>📋</div>
              <div style={{ fontWeight:700,fontSize:15,marginTop:12,color:"#0A1628" }}>No requests yet.</div>
              <button onClick={()=>setShowForm(true)} style={{ marginTop:16,background:"#0066CC",color:"#fff",border:"none",borderRadius:11,padding:"11px 24px",fontSize:14,fontWeight:700,cursor:"pointer" }}>+ Post a Need</button>
            </div>
          : filtered.map(req=>(
            <div key={req.id} onClick={()=>{ setActiveReq(req.id); loadReplies(req.id); }}
              style={{ background:"#fff",borderRadius:14,marginBottom:10,overflow:"hidden",border:`1px solid #DCE8F5`,cursor:"pointer" }}>
              <div style={{ height:4,background:CAT_COLOR[req.category]||"#0066CC" }} />
              <div style={{ padding:"12px 14px" }}>
                <div style={{ display:"flex",justifyContent:"space-between",gap:8 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700,color:"#0A1628",fontSize:14 }}>{req.item}</div>
                    <div style={{ fontSize:11,color:"#7A8A9C",marginTop:3 }}>📍 {req.area&&req.area+", "}{req.town} · {req.buyer_name}</div>
                  </div>
                  <div style={{ textAlign:"right",flexShrink:0 }}>
                    <div style={{ fontSize:Number(req.budget)>0?15:12,fontWeight:800,color:"#0066CC" }}>{fmtBudget(req.budget)}</div>
                  </div>
                </div>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:10 }}>
                  <div style={{ background:CAT_COLOR[req.category]||"#0066CC",borderRadius:6,padding:"2px 9px",fontSize:10,color:"#fff",fontWeight:700 }}>{CAT_ICON[req.category]||"📦"} {req.category}</div>
                  <div style={{ background:"#FFF8E7",borderRadius:20,padding:"3px 10px",fontSize:11,fontWeight:700,color:"#C4841A" }}>Tap to respond →</div>
                </div>
              </div>
            </div>
          ))
        }
      </div>
    </div>
  );
}
