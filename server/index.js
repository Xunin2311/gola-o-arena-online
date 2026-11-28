import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

// Without DATABASE_URL the leaderboard is explicitly temporary, not durable.
let db = null; const scores = new Map();
if (process.env.DATABASE_URL) {
  db = new pg.Pool({connectionString:process.env.DATABASE_URL, ssl:process.env.PGSSL === 'true' ? {rejectUnauthorized:true} : undefined});
  try { await db.query('CREATE TABLE IF NOT EXISTS goal_ranking (nickname_key TEXT PRIMARY KEY, nickname TEXT NOT NULL, goals INTEGER NOT NULL DEFAULT 0)'); }
  catch (e) { console.error('Falha ao conectar banco de ranking:',e.message); process.exit(1); }
}
async function addGoal(nickname) {
  const key=nickname.toLocaleLowerCase('pt-BR');
  if (db) await db.query('INSERT INTO goal_ranking (nickname_key,nickname,goals) VALUES ($1,$2,1) ON CONFLICT (nickname_key) DO UPDATE SET goals=goal_ranking.goals+1', [key,nickname]);
  else {const e=scores.get(key)||{nickname,goals:0};e.goals++;scores.set(key,e);}
}
async function ranking() {
  return db ? (await db.query('SELECT nickname, goals FROM goal_ranking ORDER BY goals DESC, nickname ASC LIMIT 100')).rows : [...scores.values()].sort((a,b)=>b.goals-a.goals || a.nickname.localeCompare(b.nickname)).slice(0,100);
}
const root=path.resolve('dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (pathname === '/api/ranking') {const entries=await ranking();res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});return res.end(JSON.stringify({entries,persistent:!!db}));}
    const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+path.sep)) throw new Error('path');
    const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(data);
  } catch(e) {res.writeHead(404);res.end('Not found');}
});
const wss=new WebSocketServer({server,path:'/online',maxPayload:256*1024});
const rooms=new Map(), queues=new Map();
const send=(ws,data)=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));};
function code(){let c;do{c=randomBytes(4).toString('hex').toUpperCase().slice(0,6);}while(rooms.has(c));return c;}
function broadcast(r,data){for(const p of r.members)send(p,data);}
function progress(r){broadcast(r,{type:'waiting',count:r.members.length,required:r.max,code:r.code});}
function remove(ws){
  const r=ws.room;if(!r)return;ws.room=null;
  if(r.started || r.members[0]===ws){
    if(r.code)rooms.delete(r.code);if(queues.get(r.max)===r)queues.delete(r.max);
    for(const p of r.members)if(p!==ws){p.room=null;send(p,{type:'peer_left'});}r.members=[];
  }else{r.members=r.members.filter(p=>p!==ws);progress(r);}
}
function join(r,ws){
  if(r.started || r.members.length>=r.max)return send(ws,{type:'error',message:'Sala já ocupada.'});
  r.members.push(ws);ws.room=r;
  if(r.members.length<r.max){progress(r);return;}
  r.started=true;if(r.code)rooms.delete(r.code);if(queues.get(r.max)===r)queues.delete(r.max);
  const host=r.members[0], opponent=r.members[1];
  const cfg={...host.cfg,mode:'2p',teams:[host.cfg.teams[0],opponent.cfg.teams[0]]};
  const names=r.members.map(p=>p.nickname);
  r.members.forEach((p,slot)=>{p.slot=slot;send(p,{type:'start',slot,side:slot%2,size:r.max,cfg,names});});
}
wss.on('connection',ws=>{
 ws.on('error',()=>{});ws.on('message',raw=>{
   let m;try{m=JSON.parse(raw.toString());}catch{return;}if(!m||typeof m.type!=='string')return;
   if(m.type==='ping' && typeof m.at==='number') {send(ws,{type:'pong',at:m.at});
   } else if(['create','join','queue'].includes(m.type)&&!ws.room){
     const nickname=typeof m.nickname==='string'?m.nickname.trim().replace(/\s+/g,' '):'';
     if(nickname.length<2||nickname.length>20||/[<>\x00-\x1f]/.test(nickname)||!m.cfg?.teams?.[0])return send(ws,{type:'error',message:'Informe um apelido válido de 2 a 20 caracteres.'});
     ws.nickname=nickname;ws.cfg=m.cfg;
     const max=m.size===8?8:2;
     if(m.type==='create'){const c=code(),r={code:c,max,members:[],started:false,goals:new Set()};rooms.set(c,r);join(r,ws);}
     if(m.type==='join'){const r=rooms.get(String(m.code||'').toUpperCase());if(!r)return send(ws,{type:'error',message:'Sala não encontrada ou já iniciada.'});join(r,ws);}
     if(m.type==='queue'){let r=queues.get(max);if(!r){r={code:null,max,members:[],started:false,goals:new Set()};queues.set(max,r);}join(r,ws);}
   } else if(m.type==='input'&&ws.room?.started&&ws.slot!==0){send(ws.room.members[0],{type:'input',slot:ws.slot,input:m.input});
   } else if(m.type==='snapshot'&&ws.room?.started&&ws.slot===0){const packet=JSON.stringify({type:'snapshot',snapshot:m.snapshot,sentAt:m.sentAt});for(const p of ws.room.members.slice(1))if(p.readyState===WebSocket.OPEN&&p.bufferedAmount<65536)p.send(packet);
   } else if(m.type==='goal'&&ws.room?.started&&ws.slot===0){
     const r=ws.room, id=m.id, slot=m.slot;
     if(Number.isInteger(id)&&id>0&&id<=1000&&!r.goals.has(id)&&Number.isInteger(slot)&&slot>=0&&slot<r.members.length){
       r.goals.add(id);const nickname=r.members[slot].nickname;addGoal(nickname).then(()=>broadcast(r,{type:'goal_recorded',nickname})).catch(e=>console.error('Falha ao registrar gol:',e.message));
     }
   }
 });ws.on('close',()=>remove(ws));
});
const port=Number(process.env.PORT||3000);server.listen(port,'0.0.0.0',()=>console.log(`Golaço Arena ouvindo na porta ${port}; ranking ${db?'persistente':'temporário (configure DATABASE_URL)'}`));
