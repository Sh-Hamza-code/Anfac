import React,{useEffect,useMemo,useState} from "react";
import QRCode from "qrcode";

const API="/api";
const types=["Bajaj","Motorcycle","Taxi","Minibus","Bus","Truck","Other"];
const translations={
 en:{dashboard:"Dashboard",add:"Add New Vehicle",tracking:"Vehicle Tracking",all:"All Vehicles",overview:"Fleet overview",total:"Total vehicles",recent:"Recent registrations",bajaj:"Bajaj",motorcycle:"Motorcycles",taxi:"Taxis",bus:"Buses",truck:"Trucks",newVehicle:"Register a vehicle",driver:"Driver full name",nid:"Driver National ID",plate:"Vehicle plate number",phone:"Phone number",owner:"Vehicle owner name",type:"Vehicle type",vehiclePhoto:"Vehicle photo",driverPhoto:"Driver photo",gps:"GPS location",date:"Registration date",status:"Status",save:"Save vehicle",search:"Search by tracking code, plate, driver, phone or National ID",code:"Tracking code",actions:"Actions",view:"View",edit:"Edit",delete:"Delete",active:"Active",inactive:"Inactive",suspended:"Suspended",find:"Find vehicle",searchCode:"Enter tracking code or another identifier",notFound:"Vehicle not found",registerSuccess:"Vehicle registered successfully!",copy:"Copy code",print:"Print card",another:"Register another",cancel:"Cancel",confirmDelete:"Delete this vehicle record?",language:"Somali",empty:"No vehicles registered yet.",required:"Please fill in all required fields.",capture:"Capture GPS",export:"Export CSV",backup:"Download backup",restore:"Restore backup",details:"Vehicle details",filter:"Filter type",allTypes:"All types",national:"National ID",created:"Created",error:"Something went wrong",noLive:"GPS is a captured point, not live tracking."},
 so:{dashboard:"Guddi Maamul",add:"Diiwaangeli Gaari Cusub",tracking:"Raadraaca Gaadiidka",all:"Dhammaan Gaadiidka",overview:"Guudmarka gaadiidka",total:"Wadarta gaadiidka",recent:"Diiwaangelintii ugu dambaysay",bajaj:"Bajaaj",motorcycle:"Mootooyinka",taxi:"Taksiyada",bus:"Basaska",truck:"Gaadiidka xamuulka",newVehicle:"Diiwaangeli gaari",driver:"Magaca darawalka oo buuxa",nid:"Aqoonsiga qaranka darawalka",plate:"Lambarka taargada",phone:"Lambarka taleefanka",owner:"Magaca milkiilaha gaariga",type:"Nooca gaariga",vehiclePhoto:"Sawirka gaariga",driverPhoto:"Sawirka darawalka",gps:"Goobta GPS",date:"Taariikhda diiwaangelinta",status:"Xaaladda",save:"Kaydi gaariga",search:"Ku raadi koodh, taargo, darawal, taleefan ama aqoonsi",code:"Koodhka raadraaca",actions:"Hawlaha",view:"Eeg",edit:"Wax ka beddel",delete:"Tirtir",active:"Firfircoon",inactive:"Aan firfircoonayn",suspended:"La hakiyey",find:"Raadi gaariga",searchCode:"Geli koodhka raadraaca ama xog kale",notFound:"Gaari lama helin",registerSuccess:"Gaariga si guul leh ayaa loo diiwaangeliyey!",copy:"Nuqul koodhka",print:"Daabac kaarka",another:"Diiwaangeli mid kale",cancel:"Jooji",confirmDelete:"Ma tirtiraysaa diiwaanka gaarigan?",language:"English",empty:"Weli gaadiid lama diiwaangelin.",required:"Fadlan buuxi meelaha loo baahan yahay.",capture:"Qabso GPS",export:"Soo saar CSV",backup:"Soo dejiso kayd",restore:"Soo celi kayd",details:"Faahfaahinta gaariga",filter:"Kala shaandhee nooca",allTypes:"Dhammaan noocyada",national:"Aqoonsiga qaranka",created:"La sameeyay",error:"Waxbaa khaldamay",noLive:"GPS-ku waa goob la qabtay, ma aha raadraac toos ah."}
};
const blank={driverName:"",nationalId:"",plateNumber:"",phone:"",ownerName:"",vehicleType:"Bajaj",vehiclePhoto:"",driverPhoto:"",gpsLocation:"",registrationDate:new Date().toISOString().slice(0,10),status:"Active"};

async function api(path,opts={}){
  const r=await fetch(API+path,{headers:{"Content-Type":"application/json"},...opts});
  const text=await r.text();
  let data=null;
  try{ data=text?JSON.parse(text):null; }catch{ data=null; }
  if(!r.ok)throw new Error((data&&data.error)||"Request failed");
  return data;
}
function imageInput(file,set){if(!file)return;const reader=new FileReader();reader.onload=()=>set(reader.result);reader.readAsDataURL(file);}

function statusOf(v){ return String((v&&v.status)||"Active").toLowerCase(); }
function statusLabel(v,t){ const s=statusOf(v); return t[s]||(v&&v.status)||"Active"; }

function App(){
 const [user,setUser]=useState(null),[checkingAuth,setCheckingAuth]=useState(true),[loginUsername,setLoginUsername]=useState("admin"),[loginPassword,setLoginPassword]=useState(""),[loginError,setLoginError]=useState("");
 const [lang,setLang]=useState("en"),[page,setPage]=useState("dashboard"),[vehicles,setVehicles]=useState([]),[query,setQuery]=useState(""),[filter,setFilter]=useState(""),[form,setForm]=useState(blank),[editing,setEditing]=useState(null),[success,setSuccess]=useState(null),[trackQuery,setTrackQuery]=useState(""),[tracked,setTracked]=useState(null),[error,setError]=useState("");
 const t=translations[lang];

 async function refresh(){
   try{
     const res=await api("/vehicles");
     const list=Array.isArray(res)?res:(res&&Array.isArray(res.vehicles)?res.vehicles:(res&&Array.isArray(res.data)?res.data:[]));
     setVehicles(list);
   }catch(e){ setError(e.message); setVehicles([]); }
 }

 useEffect(()=>{
   api("/auth/me")
     .then(u=>{ setUser(u); return refresh(); })
     .catch(()=>setUser(null))
     .finally(()=>setCheckingAuth(false));
 },[]);

 // ✅ ALL hooks must run before any early return
 const filtered = useMemo(() => (vehicles||[]).filter(
  v => (!filter || v.vehicleType === filter) &&
  (!query || [v.trackingCode,v.plateNumber,v.driverName,v.phone,v.nationalId].some(x => String(x || "").toLowerCase().includes(query.toLowerCase())))
), [vehicles, query, filter]);

 const counts = useMemo(() => ({
  total: (vehicles||[]).length,
  Bajaj: (vehicles||[]).filter(v => v.vehicleType === "Bajaj").length,
  Motorcycle: (vehicles||[]).filter(v => v.vehicleType === "Motorcycle").length,
  Taxi: (vehicles||[]).filter(v => v.vehicleType === "Taxi").length,
  Bus: (vehicles||[]).filter(v => v.vehicleType === "Bus").length,
  Truck: (vehicles||[]).filter(v => v.vehicleType === "Truck").length
}), [vehicles]);

 async function login(e){
   e.preventDefault(); setLoginError("");
   try{
     const u=await api("/auth/login",{method:"POST",body:JSON.stringify({username:loginUsername,password:loginPassword})});
     setUser(u); setLoginPassword(""); await refresh();
   }catch(e){ setLoginError(e.message); }
 }
 async function logout(){
   try{ await api("/auth/logout",{method:"POST",body:"{}"}); }
   finally{ setUser(null); setVehicles([]); setPage("dashboard"); setError(""); }
 }

 // ✅ early returns AFTER all hooks
 if(checkingAuth)return <div className="authscreen"><div className="authcard"><div className="brandmark">A</div><h1>ANFAC</h1><p>Checking secure session…</p></div></div>;
 if(!user)return <div className="authscreen"><form className="authcard" onSubmit={login}><div className="brandmark">A</div><span className="eyebrow">ANFAC CORPORATION</span><h1>Administrator Login</h1><p>Sign in to manage vehicle registrations.</p>{loginError&&<div className="alert error">{loginError}</div>}<label>Username<input autoComplete="username" required value={loginUsername} onChange={e=>setLoginUsername(e.target.value)}/></label><label>Password<input type="password" autoComplete="current-password" required value={loginPassword} onChange={e=>setLoginPassword(e.target.value)}/></label><button className="primary" type="submit">Login</button></form></div>;

 function startAdd(){setForm({...blank});setEditing(null);setSuccess(null);setPage("add");}
 function startEdit(v){setForm({...v});setEditing(v.id);setSuccess(null);setPage("add");}
 async function submit(e){e.preventDefault();setError("");try{const saved=editing?await api(`/vehicles/${editing}`,{method:"PUT",body:JSON.stringify(form)}):await api("/vehicles",{method:"POST",body:JSON.stringify(form)});await refresh();setSuccess(saved);setPage("add");if(!editing)setForm(blank);}catch(e){setError(e.message);}}
 async function remove(v){if(!confirm(t.confirmDelete))return;try{await api(`/vehicles/${v.id}`,{method:"DELETE"});await refresh();}catch(e){setError(e.message);}}
 async function track(){setError("");try{const v=await api(`/vehicles/${encodeURIComponent(trackQuery.trim())}`);setTracked(v);}catch{const v=(vehicles||[]).find(x=>[x.trackingCode,x.plateNumber,x.driverName,x.phone,x.nationalId].some(s=>String(s||"").toLowerCase()===trackQuery.trim().toLowerCase()));setTracked(v||null);if(!v)setError(t.notFound);}}
 function exportCsv(){const cols=["trackingCode","plateNumber","driverName","nationalId","phone","ownerName","vehicleType","registrationDate","status","gpsLocation"];const csv=[cols.join(","),...(vehicles||[]).map(v=>cols.map(k=>`"${String(v[k]||"").replaceAll('"','""')}"`).join(","))].join("\r\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download="anfac-vehicles.csv";a.click();}
 async function backup(){const data=await api("/backup");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));a.download="anfac-backup.json";a.click();}
 async function restore(e){const f=e.target.files?.[0];if(!f)return;try{const data=JSON.parse(await f.text());await api("/restore",{method:"POST",body:JSON.stringify(data)});await refresh();alert("Restore completed");}catch(err){setError(err.message);}e.target.value="";}
 async function captureGps(){if(!navigator.geolocation){setError("Geolocation unavailable");return;}navigator.geolocation.getCurrentPosition(p=>setForm({...form,gpsLocation:`${p.coords.latitude}, ${p.coords.longitude}`}),e=>setError(e.message));}
 async function printCard(v){const qr=await QRCode.toDataURL(v.trackingCode);const w=window.open("","_blank");if(!w){setError("Allow popups to print card");return;}w.document.write(`<html><head><title>ANFAC Registration Card</title><style>body{font-family:Arial;padding:24px}.card{border:2px solid #174a83;border-radius:14px;padding:24px;max-width:700px;margin:auto}.row{display:flex;gap:24px;align-items:center}img{max-width:110px;max-height:110px;object-fit:cover}.code{font-size:24px;font-weight:bold;color:#174a83}</style></head><body><div class="card"><h2>ANFAC – Anfac Corporation and Transportation</h2><div class="row"><div><div class="code">${v.trackingCode}</div><p><b>Plate:</b> ${v.plateNumber}</p><p><b>Driver:</b> ${v.driverName}</p><p><b>National ID:</b> ${v.nationalId}</p><p><b>Type:</b> ${v.vehicleType}</p><p><b>Phone:</b> ${v.phone}</p><p><b>Owner:</b> ${v.ownerName}</p><p><b>Registered:</b> ${v.registrationDate}</p><p><b>Status:</b> ${v.status}</p></div><div>${v.driverPhoto?`<img src="${v.driverPhoto}">`:""}${v.vehiclePhoto?`<img src="${v.vehiclePhoto}">`:""}<img src="${qr}"></div></div></div><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();}
 const nav=[["dashboard",t.dashboard,"▦"],["add",t.add,"＋"],["tracking",t.tracking,"⌖"],["all",t.all,"▤"]];
 return <div className="app"><aside className="sidebar"><div className="brand"><div className="brandmark">A</div><div><b>ANFAC</b><small>TRANSPORTATION</small></div></div><nav>{nav.map(([key,label,icon])=><button key={key} className={page===key?"active":""} onClick={()=>{setPage(key);setError("");setSuccess(null);}}><span>{icon}</span>{label}</button>)}</nav><div className="sidefoot">Vehicle Registration<br/> & Tracking Management</div></aside>
 <main className="main"><header className="topbar"><div><span className="eyebrow">ANFAC CORPORATION</span><h1>{nav.find(n=>n[0]===page)?.[1]||t.details}</h1></div><div className="topactions"><span className="signedin">Signed in: <b>{user.username}</b></span><button className="secondary logout" onClick={logout}>Logout ↪</button><button className="lang" onClick={()=>setLang(lang==="en"?"so":"en")}>🌐 {t.language}</button></div></header>
 {error&&<div className="alert error">{error}<button onClick={()=>setError("")}>×</button></div>}
 {page==="dashboard"&&<><section className="welcome"><div><h2>{t.overview}</h2><p>Manage registrations, identify vehicles and review your fleet.</p></div><button className="primary" onClick={startAdd}>＋ {t.add}</button></section><div className="stats"><Stat title={t.total} value={counts.total} icon="🚘"/>{["Bajaj","Motorcycle","Taxi","Bus","Truck"].map(x=><Stat key={x} title={t[x.toLowerCase()]||x} value={counts[x]} icon="▰"/>)}</div><section className="panel"><div className="panelhead"><h2>{t.recent}</h2><button className="subtle" onClick={()=>setPage("all")}>{t.all} →</button></div><VehicleTable rows={(vehicles||[]).slice(0,7)} t={t} onView={v=>{setTracked(v);setPage("tracking");setTrackQuery(v.trackingCode);}} onEdit={startEdit} onDelete={remove} onPrint={printCard}/></section></>}
 {page==="add"&&<section className="panel formpanel"><div className="panelhead"><h2>{editing?t.edit:t.newVehicle}</h2>{editing&&<span className="pill">{form.trackingCode}</span>}</div>{success&&!editing&&<div className="successbox"><h3>✓ {t.registerSuccess}</h3><div className="trackingcode">{success.trackingCode}</div><p>{success.driverName} · {success.plateNumber} · {success.vehicleType}</p><div className="actions"><button className="primary" onClick={()=>{setTracked(success);setPage("tracking");setTrackQuery(success.trackingCode);}}>{t.view}</button><button className="secondary" onClick={()=>navigator.clipboard?.writeText(success.trackingCode)}>{t.copy}</button><button className="secondary" onClick={()=>printCard(success)}>{t.print}</button><button className="secondary" onClick={startAdd}>{t.another}</button></div></div>}
 <form onSubmit={submit} className="formgrid">{[["driverName",t.driver],["nationalId",t.nid],["plateNumber",t.plate],["phone",t.phone],["ownerName",t.owner]].map(([key,label])=><label key={key}>{label} <span className="req">*</span><input required value={form[key]||""} onChange={e=>setForm({...form,[key]:e.target.value})} /></label>)}
 <label>{t.type} <span className="req">*</span><select value={form.vehicleType} onChange={e=>setForm({...form,vehicleType:e.target.value})}>{types.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>{t.date} <span className="req">*</span><input type="date" required value={form.registrationDate} onChange={e=>setForm({...form,registrationDate:e.target.value})}/></label>
 <label>{t.status}<select value={form.status||"Active"} onChange={e=>setForm({...form,status:e.target.value})}>{["Active","Inactive","Suspended"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>{t.vehiclePhoto}<input type="file" accept="image/*" onChange={e=>imageInput(e.target.files[0],v=>setForm({...form,vehiclePhoto:v}))}/>{form.vehiclePhoto&&<img className="preview" src={form.vehiclePhoto}/>}</label>
 <label>{t.driverPhoto}<input type="file" accept="image/*" onChange={e=>imageInput(e.target.files[0],v=>setForm({...form,driverPhoto:v}))}/>{form.driverPhoto&&<img className="preview" src={form.driverPhoto}/>}</label>
 <label className="wide">{t.gps}<div className="inline"><input value={form.gpsLocation||""} placeholder="Latitude, longitude" onChange={e=>setForm({...form,gpsLocation:e.target.value})}/><button type="button" className="secondary" onClick={captureGps}>{t.capture}</button></div></label>
 <div className="wide formactions"><button className="primary" type="submit">{t.save}</button><button className="secondary" type="button" onClick={()=>setPage("dashboard")}>{t.cancel}</button></div></form></section>}
 {page==="all"&&<section className="panel"><div className="toolbar"><input className="search" placeholder={t.search} value={query} onChange={e=>setQuery(e.target.value)}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{t.allTypes}</option>{types.map(x=><option key={x}>{x}</option>)}</select><button className="secondary" onClick={exportCsv}>{t.export}</button><button className="secondary" onClick={backup}>{t.backup}</button><label className="uploadbtn">{t.restore}<input type="file" accept="application/json" onChange={restore} hidden/></label></div><VehicleTable rows={filtered} t={t} onView={v=>{setTracked(v);setTrackQuery(v.trackingCode);setPage("tracking");}} onEdit={startEdit} onDelete={remove} onPrint={printCard}/></section>}
 {page==="tracking"&&<section className="panel trackpanel"><h2>{t.find}</h2><p className="muted">{t.noLive}</p><div className="tracksearch"><input value={trackQuery} placeholder={t.searchCode} onChange={e=>setTrackQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&track()}/><button className="primary" onClick={track}>{t.find}</button></div>{tracked&&<VehicleDetail v={tracked} t={t} onEdit={startEdit} onPrint={printCard}/>}</section>}
 </main></div>;
}
function Stat({title,value,icon}){return <div className="stat"><div className="staticon">{icon}</div><div><small>{title}</small><strong>{value}</strong></div></div>}
function VehicleTable({rows,t,onView,onEdit,onDelete,onPrint}){return <div className="tablewrap"><table><thead><tr><th>{t.code}</th><th>{t.plate}</th><th>{t.driver}</th><th>{t.phone}</th><th>{t.type}</th><th>{t.date}</th><th>{t.status}</th><th>{t.actions}</th></tr></thead><tbody>{rows&&rows.length?rows.map(v=><tr key={v.id}><td><b className="code">{v.trackingCode}</b></td><td>{v.plateNumber}</td><td>{v.driverName}</td><td>{v.phone}</td><td>{v.vehicleType}</td><td>{v.registrationDate}</td><td><span className={`status ${statusOf(v)}`}>{statusLabel(v,t)}</span></td><td><div className="rowactions"><button title={t.view} onClick={()=>onView(v)}>◉</button><button title={t.edit} onClick={()=>onEdit(v)}>✎</button><button title={t.print} onClick={()=>onPrint(v)}>▣</button><button title={t.delete} onClick={()=>onDelete(v)}>×</button></div></td></tr>):<tr><td colSpan="8" className="empty">{t.empty}</td></tr>}</tbody></table></div>}
function VehicleDetail({v,t,onEdit,onPrint}){return <div className="detail"><div className="detailtop"><div><span className="eyebrow">{t.code}</span><h2 className="trackingcode">{v.trackingCode}</h2><span className={`status ${statusOf(v)}`}>{statusLabel(v,t)}</span></div><div className="photos">{v.driverPhoto&&<img src={v.driverPhoto} alt="Driver"/>}{v.vehiclePhoto&&<img src={v.vehiclePhoto} alt="Vehicle"/>}</div></div><div className="detailgrid">{[[t.driver,v.driverName],[t.nid,v.nationalId],[t.plate,v.plateNumber],[t.phone,v.phone],[t.owner,v.ownerName],[t.type,v.vehicleType],[t.date,v.registrationDate],[t.gps,v.gpsLocation||"—"]].map(([a,b])=><div key={a}><small>{a}</small><b>{b||"—"}</b></div>)}</div><div className="actions"><button className="secondary" onClick={()=>onEdit(v)}>{t.edit}</button><button className="primary" onClick={()=>onPrint(v)}>{t.print}</button></div></div>}

export default App;