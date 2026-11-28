import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes } from 'node:crypto';

const root = path.resolve('dist');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const server = http.createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) throw new Error('invalid path');
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff'}); res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
const wss = new WebSocketServer({server, path:'/online', maxPayload: 256 * 1024});
const rooms = new Map(); let queue = null;
const send = (ws, data) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); };
function code() { let c; do { c = randomBytes(4).toString('hex').toUpperCase().slice(0,6); } while (rooms.has(c)); return c; }
function remove(ws) {
  if (queue === ws) queue = null;
  const r = ws.room;
  if (!r) return;
  ws.room = null;
  if (r.code) rooms.delete(r.code);
  const other = r.host === ws ? r.guest : r.host;
  if (other) { other.room = null; send(other, {type:'peer_left'}); }
}
function pair(host, guest, room) {
  if (!host.cfg?.teams?.[0] || !guest.cfg?.teams?.[0]) { send(guest,{type:'error',message:'Configuração de time inválida.'}); return; }
  room.host = host; room.guest = guest; host.room = room; guest.room = room;
  const cfg = {...host.cfg, mode:'2p', teams:[host.cfg.teams[0],guest.cfg.teams[0]]};
  send(host,{type:'start',side:0,cfg}); send(guest,{type:'start',side:1,cfg});
}
wss.on('connection', ws => {
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m; try { m=JSON.parse(raw.toString()); } catch {return;}
    if (!m || typeof m.type !== 'string') return;
    if (m.type === 'create' && !ws.room && ws !== queue) {
      ws.cfg=m.cfg; if (!ws.cfg?.teams?.[0]) return;
      const c=code(), r={code:c,host:ws,guest:null}; rooms.set(c,r); ws.room=r; send(ws,{type:'created',code:c});
    } else if (m.type === 'join' && !ws.room && ws !== queue) {
      const r=rooms.get(String(m.code || '').toUpperCase());
      if (!r || r.guest || r.host.readyState !== WebSocket.OPEN) return send(ws,{type:'error',message:'Sala não encontrada ou já ocupada.'});
      ws.cfg=m.cfg; pair(r.host,ws,r);
    } else if (m.type === 'queue' && !ws.room && ws !== queue) {
      ws.cfg=m.cfg; if (!ws.cfg?.teams?.[0]) return;
      if (queue && queue.readyState === WebSocket.OPEN) { const host=queue; queue=null; pair(host,ws,{code:null}); }
      else { queue=ws; send(ws,{type:'queued'}); }
    } else if (m.type === 'input' && ws.room?.guest === ws) {
      send(ws.room.host,{type:'input',input:m.input});
    } else if (m.type === 'snapshot' && ws.room?.host === ws && ws.room.guest) {
      send(ws.room.guest,{type:'snapshot',snapshot:m.snapshot});
    }
  });
  ws.on('close', () => remove(ws));
});
const port = Number(process.env.PORT || 3000);
server.listen(port,'0.0.0.0',() => console.log(`Golaço Arena ouvindo na porta ${port}`));
