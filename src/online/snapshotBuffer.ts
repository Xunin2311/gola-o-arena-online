/** Reprodução pelo relógio do anfitrião, não pelo instante irregular de chegada.
 * O atraso adaptativo absorve variação da rede. Apenas imagens são interpoladas;
 * gols, física e colisões permanecem de responsabilidade do anfitrião. */
export class SnapshotBuffer {
  private frames: {at:number; state:any}[]=[];
  private offsets: {at:number; offset:number}[]=[];
  private offset=0;
  private delay=80;
  private playhead:number|null=null;
  private lastSample:number|null=null;
  private lastSource=-Infinity;
  push(state:any,sourceTime:number,arrival=performance.now()) {
    if(!state||!Array.isArray(state.players)||state.players.length!==10||!state.ball||!Array.isArray(state.score)||!Number.isFinite(sourceTime)||sourceTime<=this.lastSource) return;
    this.lastSource=sourceTime;
    this.frames.push({at:sourceTime,state});
    if(this.frames.length>120)this.frames.splice(0,this.frames.length-120);
    this.offsets.push({at:arrival,offset:arrival-sourceTime});
    while(this.offsets.length>1 && (this.offsets.length>120 || this.offsets[0].at<arrival-4000)) this.offsets.shift();
    const sorted=this.offsets.map(o=>o.offset).sort((a,b)=>a-b);
    this.offset=sorted[0];
    const jitter=sorted[Math.floor((sorted.length-1)*.9)]-this.offset;
    const desired=Math.max(70,Math.min(240,70+jitter));
    // Cresce rápido na instabilidade e desce devagar para não saltar no tempo.
    this.delay=desired>this.delay ? desired : Math.max(desired,this.delay-0.5);
  }
  sample(now=performance.now()):any|null {
    const frames=this.frames;
    if(!frames.length)return null;
    const desired=now-this.offset-this.delay;
    if(this.playhead===null){this.playhead=Math.min(desired,frames[0].at);this.lastSample=now;}
    else {
      // Nunca volte no tempo nem pule quadros após rajadas de pacotes.
      const elapsed=Math.max(0,Math.min(50,now-(this.lastSample??now)));
      this.playhead=Math.max(this.playhead,Math.min(desired,this.playhead+elapsed*1.1));
      this.lastSample=now;
    }
    const target=this.playhead;
    while(frames.length>2 && frames[1].at<=target)frames.shift();
    if(frames.length===1||target<=frames[0].at)return frames[0].state;
    const a=frames[0],b=frames[1];
    if(target>=b.at){
      // Avanço visual limitado; numa interrupção longa congela em vez de derivar.
      const dt=Math.min(.04,Math.max(0,(target-b.at)/1000));
      if(!dt||b.state.phase!=='play')return b.state;
      return {...b.state,players:b.state.players.map((p:any)=>({...p,x:p.x+p.vx*dt,y:p.y+p.vy*dt})),ball:{...b.state.ball,x:b.state.ball.x+b.state.ball.vx*dt,y:b.state.ball.y+b.state.ball.vy*dt}};
    }
    const t=Math.max(0,Math.min(1,(target-a.at)/Math.max(1,b.at-a.at)));
    if(a.state.phase!==b.state.phase||a.state.half!==b.state.half)return a.state;
    const lerp=(x:number,y:number)=>typeof x==='number'&&typeof y==='number'?x+(y-x)*t:y;
    const angle=(x:number,y:number)=>typeof x==='number'&&typeof y==='number'?x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*t:y;
    const players=a.state.players.map((p:any,i:number)=>{
      const n=b.state.players[i]; if(!n||Math.hypot(n.x-p.x,n.y-p.y)>160)return p;
      return {...p,x:lerp(p.x,n.x),y:lerp(p.y,n.y),vx:lerp(p.vx,n.vx),vy:lerp(p.vy,n.vy),face:angle(p.face,n.face),runPhase:lerp(p.runPhase,n.runPhase),kickAnim:lerp(p.kickAnim,n.kickAnim),charge:lerp(p.charge,n.charge),stamina:lerp(p.stamina,n.stamina)};
    });
    const p=a.state.ball,n=b.state.ball;
    const ball=Math.hypot(n.x-p.x,n.y-p.y)>160?p:{...p,x:lerp(p.x,n.x),y:lerp(p.y,n.y),vx:lerp(p.vx,n.vx),vy:lerp(p.vy,n.vy),rot:lerp(p.rot,n.rot)};
    return {...a.state,players,ball,time:lerp(a.state.time,b.state.time),clock:lerp(a.state.clock,b.state.clock)};
  }
}
