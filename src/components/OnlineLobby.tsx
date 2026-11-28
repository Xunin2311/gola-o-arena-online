import { useEffect, useRef, useState } from 'react';
import type { MatchConfig } from '../game/types';
import { OnlineConnection } from '../online/connection';

export default function OnlineLobby({cfg,onBack,onStart}:{cfg:MatchConfig;onBack:()=>void;onStart:(cfg:MatchConfig, connection:OnlineConnection)=>void}) {
  const [status,setStatus] = useState('Escolha como deseja jogar.');
  const [code,setCode] = useState('');
  const [room,setRoom] = useState('');
  const [busy,setBusy] = useState(false);
  const ref=useRef<OnlineConnection|null>(null);
  const started=useRef(false);
  useEffect(()=>()=>{if (!started.current) ref.current?.close();},[]);
  function connect(type:'create'|'join'|'queue') {
    if (type === 'join' && !/^[a-fA-F0-9]{6}$/.test(code.trim())) { setStatus('Digite o código de 6 caracteres da sala.'); return; }
    ref.current?.close();
    const c=new OnlineConnection(); ref.current=c; setBusy(true); setStatus('Conectando ao servidor...');
    c.onMessage=(m)=>{
      if (m.type==='created') { setRoom(m.code); setStatus('Sala criada! Envie o código ao seu amigo.'); }
      if (m.type==='queued') setStatus('Procurando adversário...');
      if (m.type==='error') {setStatus(m.message || 'Erro de conexão.'); if (!room) setBusy(false);}
      if (m.type==='disconnected') {setBusy(false);setStatus('Conexão encerrada. Tente novamente.');}
      if (m.type==='start') {started.current=true;onStart(m.cfg,c);}
    };
    c.begin(type,cfg,code.trim().toUpperCase());
  }
  function cancel(){ref.current?.close();ref.current=null;setBusy(false);setRoom('');setStatus('Escolha como deseja jogar.');}
  const button='w-full rounded-xl px-4 py-3 font-bold uppercase transition active:scale-95';
  return <div className="fixed inset-0 overflow-y-auto bg-[#06120c] text-white p-4 flex items-center justify-center">
    <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-slate-950 p-6 shadow-2xl">
      <p className="text-xs font-bold tracking-[.3em] text-emerald-400">GOLAÇO ARENA</p><h1 className="mt-2 text-4xl font-black italic uppercase text-yellow-300">Jogar online</h1>
      <p className="mt-2 text-sm text-white/60">Seu time: <b className="text-white">{cfg.teams[0].name}</b>. Escolha seu time no menu antes de entrar.</p>
      <div role="status" className="my-5 rounded-xl bg-white/5 p-4 text-sm">{status}{room && <div className="mt-3 text-center text-3xl tracking-[.3em] font-black text-yellow-300">{room}</div>}</div>
      {!busy ? <div className="space-y-3">
        <button className={button+' bg-yellow-400 text-emerald-950'} onClick={()=>connect('queue')}>🔎 Buscar adversário</button>
        <button className={button+' bg-emerald-600'} onClick={()=>connect('create')}>➕ Criar sala para amigo</button>
        <div className="flex gap-2"><input aria-label="Código da sala" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="CÓDIGO" className="min-w-0 flex-1 rounded-xl border border-white/20 bg-black px-4 uppercase"/><button className="rounded-xl bg-white/15 px-4 py-3 font-bold" onClick={()=>connect('join')}>Entrar</button></div>
      </div> : <button className={button+' bg-white/10'} onClick={cancel}>Cancelar espera</button>}
      <button className="mt-4 w-full py-2 text-sm text-white/60" onClick={onBack}>← Voltar ao menu</button>
      <p className="mt-4 text-xs text-white/40">A partida usa a duração escolhida pelo criador. A conexão depende da internet dos dois jogadores.</p>
    </div>
  </div>;
}
