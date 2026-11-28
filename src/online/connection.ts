import type { MatchConfig } from '../game/types';
import { emptyInput, type TeamInput } from '../game/input';
import { SnapshotBuffer } from './snapshotBuffer';
export type OnlineMessage = {type:string; [key:string]: any};
export class OnlineConnection {
  socket: WebSocket;
  side: 0 | 1 = 0;
  slot = 0;
  size = 2;
  names: string[] = [];
  pingMs: number | null = null;
  inputs: Record<number,{input:TeamInput; at:number}> = {};
  snapshots = new SnapshotBuffer();
  onMessage: ((msg:OnlineMessage)=>void) | null = null;
  constructor() {
    const protocol=location.protocol==='https:'?'wss:':'ws:';
    this.socket=new WebSocket(`${protocol}//${location.host}/online`);
    this.socket.onmessage=(event)=>{try{
      const m=JSON.parse(event.data);
      if(m.type==='input'&&Number.isInteger(m.slot)){
        const i=m.input||{}, n=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
        this.inputs[m.slot]={input:{x:n(i.x),y:n(i.y),sprint:i.sprint===true,shoot:i.shoot===true,pass:i.pass===true},at:Date.now()};
      }
      if(m.type==='snapshot')this.snapshots.push(m.snapshot,m.sentAt);
      if(m.type==='pong' && typeof m.at==='number') this.pingMs = Math.round(performance.now()-m.at);
      if(m.type==='start'){this.side=m.side;this.slot=m.slot;this.size=m.size;this.names=m.names;}
      this.onMessage?.(m);
    }catch{}};
    this.socket.onclose=()=>this.onMessage?.({type:'disconnected'});
    this.socket.onerror=()=>this.onMessage?.({type:'error',message:'Não foi possível conectar ao servidor online.'});
  }
  getInput(slot:number):TeamInput {const v=this.inputs[slot];return v&&Date.now()-v.at<500?{...v.input}:emptyInput();}
  send(msg:object){if(this.socket.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(msg));}
  sendSnapshot(snapshot:object) {
    // Não acumular estados velhos quando a conexão está congestionada.
    if(this.socket.readyState===WebSocket.OPEN && this.socket.bufferedAmount<65536)
      this.socket.send(JSON.stringify({type:'snapshot',snapshot,sentAt:performance.now()}));
  }
  begin(type:'create'|'join'|'queue',cfg:MatchConfig,code:string,nickname:string,size:number){
    const send=()=>this.send({type,cfg,code,nickname,size});
    if(this.socket.readyState===WebSocket.OPEN)send();else this.socket.addEventListener('open',send,{once:true});
  }
  close(){this.onMessage=null;this.socket.close();}
}
