import { useEffect, useRef, useState } from 'react';
import type { MatchConfig } from '../game/types';
import { OnlineConnection } from '../online/connection';

export default function OnlineLobby({cfg,onBack,onStart}:{cfg:MatchConfig;onBack:()=>void;onStart:(cfg:MatchConfig, connection:OnlineConnection)=>void}) {
  const [status,setStatus]=useState('Escolha como deseja jogar.');
  const [nickname,setNickname]=useState(()=>localStorage.getItem('golaco.nickname')||'');
  const [size,setSize]=useState<2|8>(2);
  const [code,setCode]=useState(''), [room,setRoom]=useState('');
  const [busy,setBusy]=useState(false);
  const ref=useRef<OnlineConnection|null>(null), started=useRef(false);
  useEffect(()=>()=>{if(!started.current)ref.current?.close();},[]);
  function connect(type:'create'|'join'|'queue') {
    if(nickname.trim().length<2||nickname.trim().length>20){setStatus('Digite um apelido de 2 a 20 caracteres.');return;}
    if(type==='join'&&!/^[a-fA-F0-9]{6}$/.test(code.trim())){setStatus('Digite o código de 6 caracteres da sala.');return;}
    localStorage.setItem('golaco.nickname',nickname.trim());ref.current?.close();
    const c=new OnlineConnection();ref.current=c;setBusy(true);setStatus('Conectando ao servidor...');
    c.onMessage=(m)=>{
      if(m.type==='waiting'){setRoom(m.code||'');setStatus(`${m.code?'Sala criada. Compartilhe o código.':'Procurando adversários...'} ${m.count}/${m.required} jogadores.`);}
      if(m.type==='error'){setStatus(m.message||'Erro de conexão.');setBusy(false);}
      if(m.type==='peer_left'){setStatus('A sala foi encerrada pelo anfitrião.');setBusy(false);}
      if(m.type==='disconnected'){setBusy(false);setStatus('Conexão encerrada. Tente novamente.');}
      if(m.type==='start'){started.current=true;onStart(m.cfg,c);}
    };
    c.begin(type,cfg,code.trim().toUpperCase(),nickname.trim(),size);
  }
  function cancel(){ref.current?.close();ref.current=null;setBusy(false);setRoom('');setStatus('Escolha como deseja jogar.');}
  const button='w-full rounded-xl px-4 py-3 font-bold uppercase transition active:scale-95';
  return <div className="fixed inset-0 overflow-y-auto bg-[#06120c] text-white p-4 flex items-center justify-center">
    <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-slate-950 p-6 shadow-2xl">
      <p className="text-xs font-bold tracking-[.3em] text-emerald-400">GOLAÇO ARENA</p><h1 className="mt-2 text-4xl font-black italic uppercase text-yellow-300">Jogar online</h1>
      <p className="mt-2 text-sm text-white/60">Seu time: <b className="text-white">{cfg.teams[0].name}</b>. Escolha seu time no menu antes de entrar.</p>
      <label className="mt-4 block text-sm font-bold">Seu apelido<input aria-label="Seu apelido" disabled={busy} value={nickname} onChange={e=>setNickname(e.target.value)} maxLength={20} placeholder="Ex.: Craque10" className="mt-1 w-full rounded-xl border border-white/20 bg-black p-3 font-normal"/></label>
      <div className="mt-3 flex gap-2"><button disabled={busy} onClick={()=>setSize(2)} className={'flex-1 rounded-xl p-3 font-bold '+(size===2?'bg-yellow-400 text-black':'bg-white/10')}>1 contra 1</button><button disabled={busy} onClick={()=>setSize(8)} className={'flex-1 rounded-xl p-3 font-bold '+(size===8?'bg-yellow-400 text-black':'bg-white/10')}>4 contra 4</button></div>
      <div role="status" className="my-4 rounded-xl bg-white/5 p-4 text-sm">{status}{room&&<div className="mt-3 text-center text-3xl tracking-[.3em] font-black text-yellow-300">{room}</div>}</div>
      {!busy?<div className="space-y-3"><button className={button+' bg-yellow-400 text-emerald-950'} onClick={()=>connect('queue')}>🔎 Buscar partida</button><button className={button+' bg-emerald-600'} onClick={()=>connect('create')}>➕ Criar sala</button><div className="flex gap-2"><input aria-label="Código da sala" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="CÓDIGO" className="min-w-0 flex-1 rounded-xl border border-white/20 bg-black px-4 uppercase"/><button className="rounded-xl bg-white/15 px-4 py-3 font-bold" onClick={()=>connect('join')}>Entrar</button></div></div>:<button className={button+' bg-white/10'} onClick={cancel}>Cancelar espera</button>}
      <button className="mt-4 w-full py-2 text-sm text-white/60" onClick={onBack}>← Voltar ao menu</button>
      <p className="mt-4 text-xs text-white/40">4 contra 4: 8 pessoas, cada uma controla um atleta de linha; os goleiros continuam na CPU. Os dois primeiros jogadores definem os times. O criador define a duração. Apelidos não têm senha e podem ser repetidos.</p>
    </div>
  </div>;
}
