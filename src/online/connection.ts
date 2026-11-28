import type { MatchConfig } from '../game/types';
import { emptyInput, type TeamInput } from '../game/input';

export type OnlineMessage = {type:string; [key:string]: any};
export class OnlineConnection {
  socket: WebSocket;
  side: 0 | 1 = 0;
  remoteInput: TeamInput = emptyInput();
  lastInputAt = 0;
  snapshot: any = null;
  onMessage: ((msg:OnlineMessage)=>void) | null = null;
  constructor() {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket = new WebSocket(`${protocol}//${location.host}/online`);
    this.socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'input') {
          const i = msg.input || {};
          const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
          this.remoteInput = {x:n(i.x),y:n(i.y),sprint:i.sprint === true,shoot:i.shoot === true,pass:i.pass === true};
          this.lastInputAt = Date.now();
        }
        if (msg.type === 'snapshot') this.snapshot = msg.snapshot;
        if (msg.type === 'start') this.side = msg.side;
        this.onMessage?.(msg);
      } catch { /* ignora mensagens inválidas */ }
    };
    this.socket.onclose = () => this.onMessage?.({type:'disconnected'});
    this.socket.onerror = () => this.onMessage?.({type:'error', message:'Não foi possível conectar ao servidor online.'});
  }
  send(msg: object) { if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(msg)); }
  begin(type: 'create'|'join'|'queue', cfg:MatchConfig, code?:string) {
    const send = () => this.send({type,cfg,code});
    if (this.socket.readyState === WebSocket.OPEN) send(); else this.socket.addEventListener('open',send,{once:true});
  }
  close() { this.onMessage = null; this.socket.close(); }
}
