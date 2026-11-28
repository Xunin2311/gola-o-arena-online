/** Suaviza a imagem do convidado entre estados autoritativos recebidos.
 * O tempo usa o relógio local de chegada (não depende de relógios sincronizados).
 * Os placares e ações nunca são previstos: apenas posições e animações visuais. */
export class SnapshotBuffer {
  private frames: {at:number; state:any}[] = [];
  readonly delayMs = 70;
  push(state:any, at=performance.now()) {
    if (!state || !Array.isArray(state.players) || state.players.length !== 10 || !state.ball || !Array.isArray(state.score)) return;
    this.frames.push({at,state});
    if (this.frames.length > 30) this.frames.splice(0,this.frames.length - 30);
  }
  sample(now=performance.now()): any | null {
    const frames=this.frames;
    if (!frames.length) return null;
    const target=now-this.delayMs;
    while(frames.length>2 && frames[1].at<=target) frames.shift();
    if(frames.length===1 || target<=frames[0].at) return frames[0].state;
    const a=frames[0], b=frames[1];
    if (target>=b.at) {
      // Durante perda temporária de pacotes, avance no máximo 40 ms e então congele.
      const dt=Math.min(.04,Math.max(0,(target-b.at)/1000));
      if(!dt || b.state.phase!=='play') return b.state;
      return {...b.state,players:b.state.players.map((p:any)=>({...p,x:p.x+p.vx*dt,y:p.y+p.vy*dt})),ball:{...b.state.ball,x:b.state.ball.x+b.state.ball.vx*dt,y:b.state.ball.y+b.state.ball.vy*dt}};
    }
    const t=Math.max(0,Math.min(1,(target-a.at)/Math.max(1,b.at-a.at)));
    // Gols, reinícios e teletransportes não devem percorrer o campo interpolados.
    if(a.state.phase!==b.state.phase || a.state.half!==b.state.half) return a.state;
    const lerp=(x:number,y:number)=>typeof x==='number' && typeof y==='number' ? x+(y-x)*t : y;
    const angle=(x:number,y:number)=>typeof x==='number' && typeof y==='number' ? x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*t : y;
    const players=a.state.players.map((p:any,i:number)=>{
      const n=b.state.players[i];
      if(!n || Math.hypot(n.x-p.x,n.y-p.y)>160) return p;
      return {...p, x:lerp(p.x,n.x),y:lerp(p.y,n.y),vx:lerp(p.vx,n.vx),vy:lerp(p.vy,n.vy),face:angle(p.face,n.face),runPhase:lerp(p.runPhase,n.runPhase),kickAnim:lerp(p.kickAnim,n.kickAnim),charge:lerp(p.charge,n.charge),stamina:lerp(p.stamina,n.stamina)};
    });
    const p=a.state.ball, n=b.state.ball;
    const ball=Math.hypot(n.x-p.x,n.y-p.y)>160 ? p : {...p,x:lerp(p.x,n.x),y:lerp(p.y,n.y),vx:lerp(p.vx,n.vx),vy:lerp(p.vy,n.vy),rot:lerp(p.rot,n.rot)};
    return {...a.state,players,ball,time:lerp(a.state.time,b.state.time),clock:lerp(a.state.clock,b.state.clock)};
  }
}
