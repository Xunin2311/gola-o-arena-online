import { useState } from 'react';
import Menu from './components/Menu';
import Match from './components/Match';
import OnlineLobby from './components/OnlineLobby';
import Ranking from './components/Ranking';
import { audio } from './game/audio';
import type { MatchConfig } from './game/types';
import type { OnlineConnection } from './online/connection';

interface Session { cfg: MatchConfig; key: number; online?: OnlineConnection }
export default function App() {
  const [session,setSession]=useState<Session|null>(null);
  const [lobby,setLobby]=useState<MatchConfig|null>(null);
  const [ranking,setRanking]=useState(false);
  if (ranking) return <Ranking onBack={()=>setRanking(false)}/>;
  if (session) return <Match key={session.key} cfg={session.cfg} online={session.online}
    onExit={()=>{session.online?.close();setSession(null);setLobby(null);}}
    onRematch={()=>setSession(s=>s ? {...s,key:s.key+1}:s)} />;
  if (lobby) return <OnlineLobby cfg={lobby} onBack={()=>setLobby(null)} onStart={(cfg,online)=>{audio.init(); setLobby(null);setSession({cfg,online,key:Date.now()});}}/>;
  return <Menu onStart={(cfg)=>{audio.init();setSession({cfg,key:Date.now()});}}
    onOnline={(cfg)=>{audio.init();setLobby(cfg);}} onRanking={()=>setRanking(true)} />;
}
