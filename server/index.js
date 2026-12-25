import express from "express";
import cors from "cors";
import session from "express-session";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "data");
import fs from "fs";
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "anfac.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS vehicles (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 trackingCode TEXT NOT NULL UNIQUE,
 driverName TEXT NOT NULL,
 nationalId TEXT NOT NULL UNIQUE,
 plateNumber TEXT NOT NULL UNIQUE,
 phone TEXT NOT NULL,
 ownerName TEXT NOT NULL,
 vehicleType TEXT NOT NULL,
 vehiclePhoto TEXT DEFAULT '',
 driverPhoto TEXT DEFAULT '',
 gpsLocation TEXT DEFAULT '',
 registrationDate TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Active',
 createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sequences (
 vehicleType TEXT PRIMARY KEY,
 nextNumber INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL UNIQUE,
 passwordHash TEXT NOT NULL,
 createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "12mb" }));
app.use(session({
  secret: process.env.SESSION_SECRET || "replace-this-session-secret-before-deployment",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 }
}));

// Create the first administrator only when no user exists. Set ADMIN_USERNAME and
// ADMIN_PASSWORD in the server environment before public deployment.
if (!db.prepare("SELECT id FROM users LIMIT 1").get()) {
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD || "Anfac@123";
  const passwordHash = await bcrypt.hash(password, 12);
  db.prepare("INSERT INTO users(username,passwordHash) VALUES(?,?)").run(username, passwordHash);
  console.log(`Initial ANFAC administrator created: ${username}`);
}
app.post("/api/auth/login", async (req, res) => {
  const username = clean(req.body.username);
  const password = String(req.body.password || "");
  const user = db.prepare("SELECT * FROM users WHERE username=?").get(username);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid username or password" });
  }
  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ ok: true, username: user.username });
});
app.get("/api/auth/me", (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
  res.json({ ok: true, username: req.session.username });
});
app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: "Could not log out" });
    res.clearCookie("connect.sid", { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" });
    res.json({ ok: true });
  });
});
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please log in" });
  next();
}
app.use("/api", (req, res, next) => {
  if (["/health", "/auth/login", "/auth/me", "/auth/logout"].includes(req.path)) return next();
  return requireAuth(req, res, next);
});

const typeCodes = { Bajaj: "BAJ", Motorcycle: "MOT", Taxi: "TAX", Minibus: "MB", Bus: "BUS", Truck: "TRK", Other: "OTH" };
function generateTrackingCode(type) {
  const prefix = typeCodes[type] || "OTH";
  const row = db.prepare("SELECT nextNumber FROM sequences WHERE vehicleType=?").get(prefix);
  const number = row?.nextNumber ?? 1;
  db.prepare(`INSERT INTO sequences(vehicleType,nextNumber) VALUES(?,?)
    ON CONFLICT(vehicleType) DO UPDATE SET nextNumber=excluded.nextNumber`).run(prefix, number + 1);
  return `ANF-${prefix}-${String(number).padStart(6, "0")}`;
}
const fields = ["driverName","nationalId","plateNumber","phone","ownerName","vehicleType","vehiclePhoto","driverPhoto","gpsLocation","registrationDate","status"];
function clean(v) { return String(v ?? "").trim(); }
function validate(body) {
  const required = ["driverName","nationalId","plateNumber","phone","ownerName","vehicleType","registrationDate"];
  for (const f of required) if (!clean(body[f])) return `${f} is required`;
  if (!Object.keys(typeCodes).includes(body.vehicleType)) return "Invalid vehicle type";
  if (body.status && !["Active","Inactive","Suspended"].includes(body.status)) return "Invalid status";
  return null;
}
app.get("/api/health", (_req,res)=>res.json({ok:true,service:"ANFAC API"}));
app.get("/api/vehicles", (req,res)=>{
  const q=clean(req.query.q);
  const type=clean(req.query.type);
  const status=clean(req.query.status);
  let sql="SELECT * FROM vehicles WHERE 1=1", args=[];
  if(q){sql+=" AND (trackingCode LIKE ? OR plateNumber LIKE ? OR driverName LIKE ? OR phone LIKE ? OR nationalId LIKE ?"; const x=`%${q}%`; args.push(x,x,x,x,x); sql+=")";}
  if(type){sql+=" AND vehicleType=?";args.push(type);}
  if(status){sql+=" AND status=?";args.push(status);}
  sql+=" ORDER BY id DESC";
  res.json(db.prepare(sql).all(...args));
});
app.get("/api/vehicles/:id", (req,res)=>{
  const row=db.prepare("SELECT * FROM vehicles WHERE id=? OR trackingCode=?").get(req.params.id,req.params.id);
  if(!row)return res.status(404).json({error:"Vehicle not found"});
  res.json(row);
});
app.post("/api/vehicles", (req,res)=>{
  const error=validate(req.body); if(error)return res.status(400).json({error});
  const b=req.body;
  const insert=db.transaction(()=>{
    const code=generateTrackingCode(b.vehicleType);
    const stmt=db.prepare(`INSERT INTO vehicles(trackingCode,driverName,nationalId,plateNumber,phone,ownerName,vehicleType,vehiclePhoto,driverPhoto,gpsLocation,registrationDate,status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
    const result=stmt.run(code,...fields.map(f=>clean(b[f]) || (f==="status"?"Active":"")));
    return db.prepare("SELECT * FROM vehicles WHERE id=?").get(result.lastInsertRowid);
  });
  try{res.status(201).json(insert());}catch(e){if(String(e).includes("UNIQUE"))return res.status(409).json({error:"National ID, plate number, or tracking code already exists"});res.status(500).json({error:"Could not register vehicle"});}
});
app.put("/api/vehicles/:id", (req,res)=>{
  const error=validate(req.body); if(error)return res.status(400).json({error});
  const b=req.body;
  try{
    const stmt=db.prepare(`UPDATE vehicles SET driverName=?,nationalId=?,plateNumber=?,phone=?,ownerName=?,vehicleType=?,vehiclePhoto=?,driverPhoto=?,gpsLocation=?,registrationDate=?,status=? WHERE id=?`);
    const result=stmt.run(...fields.map(f=>clean(b[f]) || (f==="status"?"Active":"")),req.params.id);
    if(!result.changes)return res.status(404).json({error:"Vehicle not found"});
    res.json(db.prepare("SELECT * FROM vehicles WHERE id=?").get(req.params.id));
  }catch(e){if(String(e).includes("UNIQUE"))return res.status(409).json({error:"National ID or plate number already exists"});res.status(500).json({error:"Could not update vehicle"});}
});
app.delete("/api/vehicles/:id",(req,res)=>{
  const result=db.prepare("DELETE FROM vehicles WHERE id=?").run(req.params.id);
  if(!result.changes)return res.status(404).json({error:"Vehicle not found"});
  res.json({ok:true});
});
app.get("/api/backup",(req,res)=>{
  const vehicles=db.prepare("SELECT * FROM vehicles ORDER BY id").all();
  res.json({application:"ANFAC",backupDate:new Date().toISOString(),vehicles});
});
app.post("/api/restore",(req,res)=>{
  if(!Array.isArray(req.body.vehicles))return res.status(400).json({error:"Backup must contain vehicles array"});
  const insert=db.transaction((items)=>{
    for(const b of items){
      const error=validate(b); if(error)throw new Error(error);
      db.prepare(`INSERT OR IGNORE INTO vehicles(trackingCode,driverName,nationalId,plateNumber,phone,ownerName,vehicleType,vehiclePhoto,driverPhoto,gpsLocation,registrationDate,status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(clean(b.trackingCode),...fields.map(f=>clean(b[f]) || (f==="status"?"Active":"")));
    }
  });
  try{insert(req.body.vehicles);res.json({ok:true,count:req.body.vehicles.length});}catch(e){res.status(400).json({error:e.message});}
});
const port=process.env.PORT||4000;
app.listen(port,()=>console.log(`ANFAC API running on http://localhost:${port}`));
