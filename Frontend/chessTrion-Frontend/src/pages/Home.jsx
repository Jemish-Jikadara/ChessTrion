import { useEffect, useState, useRef } from 'react';
import useGlobalChat from '../hooks/useGlobalChat';
import { Link } from 'react-router-dom';
import { getSocket } from '../lib/socket';
import api from '../api/axios';
import useChessGame, { buildBots } from '../hooks/useChessGame';

const pageStyles = `
@import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap');

.h-page{
  --h-bg:#050510;
  --h-bg-2:#08081a;
  --h-panel:#0c0c20;
  --h-panel-2:#12122e;
  --h-line:rgba(0,229,255,0.14);
  --h-line-soft:rgba(255,255,255,0.06);
  --h-text:#e8f4ff;
  --h-muted:#7d8ba8;
  --h-soft:#b8c6dd;
  --h-cyan:#00e5ff;
  --h-cyan-2:#5cf0ff;
  --h-cyan-3:#a8f8ff;
  --h-pink:#ff2d95;
  --h-pink-2:#ff6bb0;
  --h-acid:#b6ff3c;
  --h-purple:#8b5cf6;
  --h-font-display:'Orbitron', system-ui, sans-serif;
  --h-font-tech:'Chakra Petch', system-ui, sans-serif;
  --h-font-body:'Inter', system-ui, sans-serif;

  position:relative;
  background:var(--h-bg);
  color:var(--h-text);
  font-family:var(--h-font-body);
  overflow-x:hidden;
  min-height:100vh;
}

.h-page::before{
  content:'';
  position:fixed;
  inset:0;
  background-image:
    linear-gradient(rgba(0,229,255,0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0,229,255,0.045) 1px, transparent 1px);
  background-size:52px 52px;
  mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
  -webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
  pointer-events:none;
  z-index:0;
  animation:h-grid 24s linear infinite;
}

.h-page::after{
  content:'';
  position:fixed;
  inset:0;
  background:
    radial-gradient(700px 400px at 12% 8%, rgba(0,229,255,0.14), transparent 60%),
    radial-gradient(600px 400px at 92% 20%, rgba(255,45,149,0.10), transparent 60%),
    radial-gradient(800px 500px at 50% 110%, rgba(139,92,246,0.12), transparent 60%);
  pointer-events:none;
  z-index:0;
}

@keyframes h-grid{
  0%{ background-position:0 0, 0 0; }
  100%{ background-position:52px 52px, 52px 52px; }
}

.h-page > *{ position:relative; z-index:1; }
.h-page *{ box-sizing:border-box; }

.h-wrap{
  width:min(1240px, calc(100% - 40px));
  margin:0 auto;
}

.h-ticker{
  border-bottom:1px solid var(--h-line);
  background:rgba(5,5,16,0.85);
  backdrop-filter:blur(10px);
  overflow:hidden;
  height:36px;
  display:flex;
  align-items:center;
  position:relative;
}

.h-ticker::before,
.h-ticker::after{
  content:'';
  position:absolute;
  top:0; bottom:0;
  width:80px;
  z-index:2;
  pointer-events:none;
}
.h-ticker::before{ left:0; background:linear-gradient(90deg, var(--h-bg), transparent); }
.h-ticker::after{ right:0; background:linear-gradient(270deg, var(--h-bg), transparent); }

.h-ticker-track{
  display:flex;
  gap:44px;
  white-space:nowrap;
  animation:h-ticker 38s linear infinite;
  font-family:var(--h-font-tech);
  font-size:12px;
  font-weight:600;
  letter-spacing:.14em;
  text-transform:uppercase;
  padding-left:20px;
}

.h-ticker-item{
  display:inline-flex;
  align-items:center;
  gap:9px;
  color:var(--h-soft);
}
.h-ticker-item .live{
  color:var(--h-pink);
  font-weight:800;
}
.h-ticker-item .live::before{
  content:'';
  display:inline-block;
  width:6px; height:6px;
  border-radius:50%;
  background:var(--h-pink);
  box-shadow:0 0 8px var(--h-pink);
  margin-right:6px;
  animation:h-blink 1.2s ease-in-out infinite;
}
.h-ticker-item strong{ color:var(--h-cyan); font-weight:700; }

@keyframes h-ticker{
  0%{ transform:translateX(0); }
  100%{ transform:translateX(-50%); }
}
@keyframes h-blink{
  0%,100%{ opacity:1; }
  50%{ opacity:.25; }
}

.h-nav{
  position:sticky;
  top:0;
  z-index:50;
  backdrop-filter:blur(14px);
  background:rgba(5,5,16,0.78);
  border-bottom:1px solid var(--h-line);
}

.h-nav-inner{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:20px;
  padding:14px 0;
}

.h-logo{
  display:inline-flex;
  align-items:center;
  gap:11px;
  color:var(--h-text);
  text-decoration:none;
  font-family:var(--h-font-display);
  font-weight:800;
  font-size:19px;
  letter-spacing:.06em;
  text-transform:uppercase;
}

.h-logo-mark{
  width:36px;
  height:36px;
  border-radius:8px;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  position:relative;
  background:linear-gradient(135deg, var(--h-cyan), var(--h-purple));
  color:#050510;
  font-size:18px;
  font-weight:900;
  box-shadow:
    0 0 18px rgba(0,229,255,.55),
    0 0 32px rgba(139,92,246,.35),
    inset 0 0 10px rgba(255,255,255,.35);
}

.h-logo-mark::after{
  content:'';
  position:absolute;
  inset:-3px;
  border-radius:10px;
  border:1px solid rgba(0,229,255,.35);
  pointer-events:none;
}

.h-nav-links{
  display:flex;
  align-items:center;
  gap:26px;
  list-style:none;
  margin:0;
  padding:0;
}

.h-nav-links a{
  color:var(--h-soft);
  text-decoration:none;
  font-family:var(--h-font-tech);
  font-size:13px;
  font-weight:600;
  letter-spacing:.14em;
  text-transform:uppercase;
  position:relative;
  padding:4px 0;
  transition:color .18s ease, text-shadow .18s ease;
}

.h-nav-links a::before{
  content:'>';
  position:absolute;
  left:-14px;
  opacity:0;
  color:var(--h-cyan);
  transition:opacity .18s ease;
}

.h-nav-links a:hover{
  color:var(--h-cyan);
  text-shadow:0 0 12px rgba(0,229,255,.7);
}
.h-nav-links a:hover::before{ opacity:1; }

.h-nav-actions{
  display:flex;
  align-items:center;
  gap:10px;
}

.h-btn{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:9px;
  min-height:46px;
  padding:0 22px;
  border-radius:6px;
  font-family:var(--h-font-tech);
  font-size:13px;
  font-weight:700;
  letter-spacing:.14em;
  text-transform:uppercase;
  text-decoration:none;
  border:1px solid transparent;
  cursor:pointer;
  position:relative;
  transition:transform .18s ease, box-shadow .22s ease, background .22s ease, color .22s ease;
  white-space:nowrap;
  overflow:hidden;
}

.h-btn:hover{ transform:translateY(-2px); }

.h-btn-sm{ min-height:38px; padding:0 16px; font-size:11.5px; }

.h-btn-cyber{
  color:#050510;
  background:linear-gradient(90deg, var(--h-cyan), var(--h-cyan-3));
  box-shadow:
    0 0 20px rgba(0,229,255,.55),
    0 0 44px rgba(0,229,255,.25),
    inset 0 0 10px rgba(255,255,255,.4);
}
.h-btn-cyber:hover{
  box-shadow:
    0 0 30px rgba(0,229,255,.8),
    0 0 60px rgba(0,229,255,.4),
    inset 0 0 12px rgba(255,255,255,.55);
}

.h-btn-cyber::after{
  content:'';
  position:absolute;
  inset:0;
  background:linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent);
  transform:translateX(-100%);
  transition:transform .5s ease;
}
.h-btn-cyber:hover::after{ transform:translateX(100%); }

.h-btn-outline{
  color:var(--h-cyan);
  background:rgba(0,229,255,0.05);
  border-color:rgba(0,229,255,.35);
  box-shadow:inset 0 0 12px rgba(0,229,255,.12);
}
.h-btn-outline:hover{
  background:rgba(0,229,255,0.12);
  border-color:var(--h-cyan);
  color:var(--h-cyan-3);
  box-shadow:
    inset 0 0 20px rgba(0,229,255,.2),
    0 0 22px rgba(0,229,255,.35);
}

.h-btn-pink{
  color:#050510;
  background:linear-gradient(90deg, var(--h-pink), var(--h-pink-2));
  box-shadow:
    0 0 20px rgba(255,45,149,.5),
    0 0 44px rgba(255,45,149,.22);
}
.h-btn-pink:hover{
  box-shadow:
    0 0 30px rgba(255,45,149,.75),
    0 0 60px rgba(255,45,149,.35);
}

.h-corners{
  position:relative;
}
.h-corners::before,
.h-corners::after{
  content:'';
  position:absolute;
  width:8px; height:8px;
  border:1px solid currentColor;
  opacity:.5;
  pointer-events:none;
}
.h-corners::before{
  top:3px; left:3px;
  border-right:0; border-bottom:0;
}
.h-corners::after{
  bottom:3px; right:3px;
  border-left:0; border-top:0;
}

.h-hero{
  position:relative;
  padding:80px 0 60px;
}

.h-hero-grid{
  display:grid;
  grid-template-columns:minmax(0, 1.05fr) minmax(340px, 0.95fr);
  gap:56px;
  align-items:center;
  position:relative;
}

.h-hero::before{
  content:'';
  position:absolute;
  top:8%;
  left:52%;
  width:1px;
  height:84%;
  background:linear-gradient(180deg, transparent, rgba(0,229,255,.35), rgba(255,45,149,.35), transparent);
  transform:rotate(14deg);
  transform-origin:top center;
  pointer-events:none;
  opacity:.5;
}

.h-hero-copy{ max-width:640px; }

.h-hud{
  display:flex;
  gap:10px;
  flex-wrap:wrap;
  margin-bottom:24px;
}

.h-hud-chip{
  display:inline-flex;
  align-items:center;
  gap:9px;
  padding:6px 12px;
  border-radius:4px;
  background:rgba(0,229,255,.06);
  border:1px solid rgba(0,229,255,.28);
  font-family:var(--h-font-tech);
  font-size:11px;
  font-weight:600;
  letter-spacing:.14em;
  text-transform:uppercase;
  color:var(--h-cyan-2);
  box-shadow:inset 0 0 10px rgba(0,229,255,.12);
}
.h-hud-chip strong{ color:#fff; font-weight:800; }
.h-hud-chip.pink{
  color:var(--h-pink-2);
  background:rgba(255,45,149,.06);
  border-color:rgba(255,45,149,.3);
  box-shadow:inset 0 0 10px rgba(255,45,149,.12);
}

.h-hud-dot{
  position:relative;
  display:inline-flex;
  width:8px; height:8px;
}
.h-hud-dot::before{
  content:'';
  position:absolute; inset:0;
  border-radius:50%;
  background:currentColor;
  animation:h-ping 1.4s cubic-bezier(0,0,.2,1) infinite;
}
.h-hud-dot::after{
  content:'';
  position:relative;
  width:8px; height:8px;
  border-radius:50%;
  background:currentColor;
  box-shadow:0 0 12px currentColor;
}
@keyframes h-ping{
  75%,100%{ transform:scale(2.6); opacity:0; }
}

.h-eyebrow{
  display:inline-flex;
  align-items:center;
  gap:10px;
  color:var(--h-cyan);
  font-family:var(--h-font-tech);
  font-size:12px;
  font-weight:700;
  text-transform:uppercase;
  letter-spacing:.22em;
  margin-bottom:18px;
}

.h-eyebrow::before{
  content:'[';
  color:var(--h-cyan-2);
  font-family:var(--h-font-display);
  font-weight:900;
}
.h-eyebrow::after{
  content:']';
  color:var(--h-cyan-2);
  font-family:var(--h-font-display);
  font-weight:900;
}

.h-h1{
  margin:0;
  font-family:var(--h-font-display);
  font-size:clamp(2.6rem, 6vw, 5.4rem);
  line-height:.94;
  font-weight:900;
  letter-spacing:-0.01em;
  text-transform:uppercase;
}

.h-h1 .accent{
  background:linear-gradient(90deg, var(--h-cyan), var(--h-cyan-3), var(--h-pink));
  -webkit-background-clip:text;
  background-clip:text;
  color:transparent;
  filter:drop-shadow(0 0 24px rgba(0,229,255,.35));
}

.h-h1 .sage{ color:#b8c6dd; }

.h-h1 .outline{
  color:transparent;
  -webkit-text-stroke:1.5px rgba(0,229,255,.6);
}

.h-sub{
  max-width:600px;
  margin:26px 0 0;
  color:var(--h-soft);
  font-size:16px;
  line-height:1.75;
}

.h-hero-btns{
  display:flex;
  gap:12px;
  flex-wrap:wrap;
  margin-top:34px;
}

.h-hero-stats{
  display:grid;
  grid-template-columns:repeat(4, minmax(90px, 1fr));
  gap:0;
  max-width:600px;
  margin-top:46px;
  border-top:1px solid var(--h-line);
  border-bottom:1px solid var(--h-line);
}

.h-hstat{
  padding:18px 12px;
  position:relative;
  border-right:1px solid var(--h-line);
  transition:background .22s ease;
}
.h-hstat:last-child{ border-right:0; }
.h-hstat:hover{
  background:rgba(0,229,255,.05);
}

.h-hstat strong{
  display:block;
  font-family:var(--h-font-display);
  color:#fff;
  font-size:24px;
  line-height:1;
  font-weight:800;
  margin-bottom:8px;
  text-shadow:0 0 14px rgba(0,229,255,.45);
}

.h-hstat span{
  display:block;
  color:var(--h-muted);
  font-family:var(--h-font-tech);
  font-size:9.5px;
  font-weight:600;
  text-transform:uppercase;
  letter-spacing:.16em;
}

.h-board-frame{
  position:relative;
  padding:18px;
  border-radius:6px;
  background:
    linear-gradient(180deg, rgba(0,229,255,.06), rgba(0,229,255,.015)),
    #0a0a1e;
  border:1px solid rgba(0,229,255,.28);
  box-shadow:
    0 0 40px rgba(0,229,255,.2),
    0 0 90px rgba(139,92,246,.12),
    inset 0 0 40px rgba(0,229,255,.05);
}

.h-board-frame::before,
.h-board-frame::after{
  content:'';
  position:absolute;
  width:22px; height:22px;
  border:2px solid var(--h-cyan);
  pointer-events:none;
  filter:drop-shadow(0 0 8px rgba(0,229,255,.7));
}
.h-board-frame::before{
  top:-2px; left:-2px;
  border-right:0; border-bottom:0;
}
.h-board-frame::after{
  bottom:-2px; right:-2px;
  border-left:0; border-top:0;
}

.h-board-top{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:14px;
  margin-bottom:14px;
}

.h-board-tag{
  display:block;
  color:var(--h-cyan);
  font-family:var(--h-font-tech);
  font-size:10px;
  font-weight:700;
  text-transform:uppercase;
  letter-spacing:.22em;
  margin-bottom:5px;
}

.h-board-title{
  margin:0;
  font-family:var(--h-font-display);
  font-size:15px;
  color:#fff;
  font-weight:700;
  letter-spacing:.06em;
  text-transform:uppercase;
}

.h-board-live{
  display:inline-flex;
  align-items:center;
  gap:7px;
  padding:6px 11px;
  border-radius:4px;
  background:rgba(182,255,60,.08);
  border:1px solid rgba(182,255,60,.32);
  color:var(--h-acid);
  font-family:var(--h-font-tech);
  font-size:10.5px;
  font-weight:700;
  letter-spacing:.14em;
  text-transform:uppercase;
  white-space:nowrap;
}
.h-board-live .dot{
  width:7px; height:7px;
  border-radius:50%;
  background:var(--h-acid);
  box-shadow:0 0 10px var(--h-acid);
  animation:h-blink 1.4s ease-in-out infinite;
}

.h-board-outer{
  display:grid;
  grid-template-columns:20px 1fr;
  grid-template-rows:1fr 20px;
  gap:5px;
}

.h-ranks{
  display:grid;
  grid-template-rows:repeat(8,1fr);
  color:var(--h-cyan);
  font-family:var(--h-font-tech);
  font-size:10px;
  font-weight:700;
  opacity:.65;
}
.h-ranks span, .h-files span{
  display:flex; align-items:center; justify-content:center;
}

.h-files{
  grid-column:2;
  display:grid;
  grid-template-columns:repeat(8,1fr);
  color:var(--h-cyan);
  font-family:var(--h-font-tech);
  font-size:10px;
  font-weight:700;
  opacity:.65;
}

.h-board-8{
  grid-column:2;
  grid-row:1;
  display:grid;
  grid-template-columns:repeat(8,1fr);
  grid-template-rows:repeat(8,1fr);
  overflow:hidden;
  aspect-ratio:1;
  border-radius:4px;
  border:1px solid rgba(0,229,255,.4);
  box-shadow:
    inset 0 0 40px rgba(0,229,255,.14),
    0 0 30px rgba(0,229,255,.2);
}

.h-board-8 .lt{
  background:#141a2e;
  box-shadow:inset 0 0 8px rgba(0,229,255,.08);
}
.h-board-8 .dk{
  background:#0a0d1c;
  box-shadow:inset 0 0 8px rgba(139,92,246,.08);
}
.h-board-8 .sq{
  appearance:none;
  border:0;
  padding:0;
  display:flex; align-items:center; justify-content:center; position:relative;
  cursor:pointer;
}
.h-board-8 .sq:focus-visible{
  outline:2px solid var(--h-cyan);
  outline-offset:-3px;
  z-index:2;
}
.h-board-8 .sq.selected{
  box-shadow:inset 0 0 0 3px rgba(0,229,255,.9);
}
.h-board-8 .sq.last-move{
  background:#665b27;
}
.h-board-8 .sq.legal-move::after{
  content:'';
  position:absolute;
  width:18%;
  aspect-ratio:1;
  border-radius:50%;
  background:rgba(0,229,255,.75);
  pointer-events:none;
}
.h-board-8 .sq.legal-capture::after{
  content:'';
  position:absolute;
  inset:4px;
  border:3px solid rgba(255,45,149,.8);
  border-radius:50%;
  pointer-events:none;
}

.h-board-8 .sq img{
  width:80%; height:80%; object-fit:contain;
  position:relative;
  z-index:1;
  user-select:none;
  -webkit-user-drag:none;
  filter:
    drop-shadow(0 0 6px rgba(0,229,255,.55))
    drop-shadow(0 2px 3px rgba(0,0,0,.6));
}

.h-board-8 .sq.animate-knight img{
  animation:h-float 3.4s ease-in-out infinite;
}
@keyframes h-float{
  0%, 100%{ transform:translateY(0); }
  50%{ transform:translateY(-4px); }
}

.h-board-bottom{
  display:grid;
  grid-template-columns:repeat(3,1fr);
  gap:6px;
  margin-top:14px;
}
.h-board-bottom > div{
  padding:10px 8px;
  border-radius:4px;
  text-align:center;
  background:rgba(0,229,255,.05);
  border:1px solid rgba(0,229,255,.22);
}
.h-board-bottom span{
  display:block;
  color:var(--h-cyan);
  font-family:var(--h-font-tech);
  font-size:9px;
  font-weight:700;
  text-transform:uppercase;
  letter-spacing:.18em;
  margin-bottom:4px;
  opacity:.75;
}
.h-board-bottom strong{
  color:#fff;
  font-family:var(--h-font-display);
  font-size:12px;
  font-weight:700;
  letter-spacing:.04em;
}
.h-board-actions{
  display:flex;
  justify-content:center;
  margin-top:12px;
}
.h-board-action{
  border:1px solid rgba(0,229,255,.4);
  border-radius:4px;
  padding:9px 16px;
  color:var(--h-cyan);
  background:rgba(0,229,255,.08);
  font-family:var(--h-font-tech);
  font-size:11px;
  font-weight:700;
  letter-spacing:.14em;
  text-transform:uppercase;
  cursor:pointer;
}
.h-board-action:hover{
  background:rgba(0,229,255,.16);
  box-shadow:0 0 16px rgba(0,229,255,.22);
}
.h-board-action:disabled{
  cursor:wait;
  opacity:.65;
}
.h-promotion-options{
  display:flex;
  justify-content:center;
  align-items:center;
  flex-wrap:wrap;
  gap:8px;
  margin-top:12px;
  color:var(--h-soft);
  font-family:var(--h-font-tech);
  font-size:11px;
  text-transform:uppercase;
}

.h-section{
  padding:100px 0;
  position:relative;
}

.h-section-head{
  max-width:680px;
  margin-bottom:52px;
}
.h-section-head.center{
  margin-left:auto;
  margin-right:auto;
  text-align:center;
}

.h-h2{
  margin:0;
  font-family:var(--h-font-display);
  font-size:clamp(1.9rem, 4vw, 3.4rem);
  line-height:1.02;
  font-weight:800;
  letter-spacing:-0.005em;
  text-transform:uppercase;
}

.h-h2 .accent{
  background:linear-gradient(90deg, var(--h-cyan), var(--h-pink));
  -webkit-background-clip:text;
  background-clip:text;
  color:transparent;
  filter:drop-shadow(0 0 20px rgba(0,229,255,.35));
}

.h-h3{
  margin:0 0 10px;
  font-family:var(--h-font-display);
  font-size:17px;
  font-weight:700;
  line-height:1.25;
  letter-spacing:.02em;
  text-transform:uppercase;
}

.h-p{
  margin:20px 0 0;
  color:var(--h-soft);
  font-size:16px;
  line-height:1.75;
}

.h-section-label{
  display:flex;
  align-items:center;
  gap:14px;
  margin-bottom:24px;
  font-family:var(--h-font-tech);
  font-size:11px;
  font-weight:700;
  letter-spacing:.24em;
  text-transform:uppercase;
  color:var(--h-cyan);
}
.h-section-label .num{
  color:var(--h-pink);
  font-family:var(--h-font-display);
  font-weight:900;
}
.h-section-label::after{
  content:'';
  flex:1;
  height:1px;
  background:linear-gradient(90deg, rgba(0,229,255,.5), transparent);
}

.h-modes{
  display:grid;
  grid-template-columns:repeat(3, 1fr);
  gap:20px;
}

.h-mode{
  position:relative;
  padding:32px 26px 28px;
  border-radius:6px;
  background:
    linear-gradient(180deg, rgba(0,229,255,.06), rgba(0,229,255,.015)),
    #0a0a1e;
  border:1px solid rgba(0,229,255,.25);
  text-decoration:none;
  color:inherit;
  display:flex;
  flex-direction:column;
  transition:transform .3s cubic-bezier(.2,.8,.2,1), box-shadow .3s ease, border-color .3s ease;
  overflow:hidden;
}

.h-mode::before{
  content:'';
  position:absolute;
  top:0; left:0; right:0;
  height:2px;
  background:linear-gradient(90deg, var(--h-cyan), var(--h-pink));
  transform:scaleX(0);
  transform-origin:left;
  transition:transform .3s ease;
}
.h-mode:hover::before{ transform:scaleX(1); }

.h-mode:hover{
  transform:translateY(-8px) rotate(-0.5deg);
  border-color:rgba(0,229,255,.7);
  box-shadow:
    0 0 30px rgba(0,229,255,.35),
    0 0 60px rgba(139,92,246,.18),
    0 20px 40px rgba(0,0,0,.55);
}

.h-mode:nth-child(2):hover{
  transform:translateY(-8px) rotate(0.5deg);
  border-color:rgba(255,45,149,.7);
  box-shadow:
    0 0 30px rgba(255,45,149,.35),
    0 0 60px rgba(139,92,246,.18),
    0 20px 40px rgba(0,0,0,.55);
}

.h-mode-corner{
  position:absolute;
  width:16px; height:16px;
  border:1.5px solid var(--h-cyan);
  opacity:.6;
  pointer-events:none;
}
.h-mode-corner.tl{ top:10px; left:10px; border-right:0; border-bottom:0; }
.h-mode-corner.br{ bottom:10px; right:10px; border-left:0; border-top:0; }

.h-mode-icon{
  width:54px;
  height:54px;
  border-radius:6px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:26px;
  margin-bottom:22px;
  background:rgba(0,229,255,.08);
  border:1px solid rgba(0,229,255,.35);
  box-shadow:inset 0 0 20px rgba(0,229,255,.15);
}

.h-mode p{
  color:var(--h-soft);
  font-size:14.5px;
  line-height:1.65;
  margin:0 0 22px;
  flex-grow:1;
}

.h-mode-link{
  display:inline-flex;
  align-items:center;
  gap:8px;
  color:var(--h-cyan);
  font-family:var(--h-font-tech);
  font-size:12.5px;
  font-weight:700;
  letter-spacing:.14em;
  text-transform:uppercase;
}

.h-mode-badge{
  position:absolute;
  top:16px;
  right:16px;
  padding:4px 9px;
  border-radius:3px;
  font-family:var(--h-font-tech);
  font-size:9.5px;
  font-weight:800;
  letter-spacing:.16em;
  text-transform:uppercase;
  background:rgba(182,255,60,.1);
  border:1px solid rgba(182,255,60,.4);
  color:var(--h-acid);
}
.h-mode-badge.hot{
  background:rgba(255,45,149,.12);
  border-color:rgba(255,45,149,.45);
  color:var(--h-pink-2);
}

.h-marquee{
  position:relative;
  padding:22px 0;
  margin-bottom:56px;
  border-top:1px solid var(--h-line);
  border-bottom:1px solid var(--h-line);
  overflow:hidden;
  background:rgba(0,229,255,.02);
}

.h-marquee-track{
  display:flex;
  gap:52px;
  white-space:nowrap;
  animation:h-ticker 40s linear infinite;
  font-family:var(--h-font-display);
  font-size:15px;
  font-weight:700;
  letter-spacing:.18em;
  text-transform:uppercase;
  color:rgba(184,198,221,.5);
  padding-left:20px;
}

.h-marquee-track .star{
  color:var(--h-cyan);
  filter:drop-shadow(0 0 8px rgba(0,229,255,.7));
}

.h-features{
  display:grid;
  grid-template-columns:repeat(3, 1fr);
  gap:14px;
}

.h-feature{
  padding:22px 20px;
  border-radius:6px;
  background:rgba(0,229,255,.025);
  border:1px solid rgba(0,229,255,.14);
  transition:transform .22s ease, border-color .22s ease, background .22s ease, box-shadow .22s ease;
  position:relative;
}

.h-feature:hover{
  transform:translateY(-4px);
  border-color:rgba(0,229,255,.55);
  background:rgba(0,229,255,.06);
  box-shadow:
    0 0 24px rgba(0,229,255,.22),
    inset 0 0 20px rgba(0,229,255,.08);
}

.h-feature-icon{
  width:40px;
  height:40px;
  border-radius:5px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:18px;
  margin-bottom:14px;
  background:rgba(0,229,255,.08);
  border:1px solid rgba(0,229,255,.3);
}

.h-feature h3{
  margin:0 0 8px;
  font-family:var(--h-font-display);
  font-size:14px;
  font-weight:700;
  letter-spacing:.04em;
  text-transform:uppercase;
  color:#fff;
}

.h-feature p{
  color:var(--h-muted);
  font-size:13.5px;
  line-height:1.65;
  margin:0;
}

.h-how{
  background:rgba(8,8,26,.65);
  border-top:1px solid var(--h-line);
  border-bottom:1px solid var(--h-line);
  backdrop-filter:blur(10px);
}

.h-steps{
  display:grid;
  grid-template-columns:repeat(3,1fr);
  gap:18px;
  position:relative;
}

.h-steps::before{
  content:none;
}

.h-step{
  position:relative;
  z-index:1;
  padding:30px 22px;
  border-radius:6px;
  background:rgba(0,229,255,.035);
  border:1px solid rgba(0,229,255,.22);
  text-align:center;
  transition:transform .22s ease, border-color .22s ease, box-shadow .22s ease;
}
.h-step:hover{
  transform:translateY(-4px);
  border-color:rgba(0,229,255,.55);
  box-shadow:0 0 28px rgba(0,229,255,.25);
}

.h-step-num{
  width:56px;
  height:56px;
  margin:0 auto 20px;
  border-radius:6px;
  display:flex;
  align-items:center;
  justify-content:center;
  color:#050510;
  background:linear-gradient(135deg, var(--h-cyan), var(--h-cyan-3));
  font-family:var(--h-font-display);
  font-size:22px;
  font-weight:900;
  box-shadow:
    0 0 22px rgba(0,229,255,.6),
    inset 0 0 12px rgba(255,255,255,.35);
}

.h-step h3{
  margin:0 0 10px;
  font-family:var(--h-font-display);
  font-size:15px;
  font-weight:700;
  letter-spacing:.04em;
  text-transform:uppercase;
  color:#fff;
}

.h-step p{
  color:var(--h-muted);
  font-size:13.5px;
  line-height:1.65;
  margin:0;
}

.h-cta-section{ padding:110px 0 120px; position:relative; }

.h-cta{
  position:relative;
  padding:64px 44px;
  border-radius:8px;
  text-align:center;
  overflow:hidden;
  background:
    linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.05)),
    #08081a;
  border:1px solid rgba(0,229,255,.35);
  box-shadow:
    0 0 60px rgba(0,229,255,.18),
    0 0 120px rgba(255,45,149,.1),
    inset 0 0 60px rgba(0,229,255,.06);
}

.h-cta::before,
.h-cta::after{
  content:'';
  position:absolute;
  width:28px; height:28px;
  border:2px solid var(--h-cyan);
  filter:drop-shadow(0 0 10px rgba(0,229,255,.8));
  pointer-events:none;
}
.h-cta::before{ top:-2px; left:-2px; border-right:0; border-bottom:0; }
.h-cta::after{ bottom:-2px; right:-2px; border-left:0; border-top:0; }

.h-cta-inner{ position:relative; z-index:1; max-width:640px; margin:0 auto; }

.h-cta-btns{
  display:flex;
  justify-content:center;
  gap:12px;
  flex-wrap:wrap;
  margin-top:34px;
}

.h-btn-pulse{
  animation:h-pulse-glow 2.4s ease-in-out infinite;
}
@keyframes h-pulse-glow{
  0%, 100%{
    box-shadow:
      0 0 20px rgba(0,229,255,.5),
      0 0 44px rgba(0,229,255,.22),
      inset 0 0 10px rgba(255,255,255,.4);
  }
  50%{
    box-shadow:
      0 0 32px rgba(0,229,255,.9),
      0 0 70px rgba(0,229,255,.5),
      inset 0 0 14px rgba(255,255,255,.55);
  }
}

.h-footer{
  border-top:1px solid var(--h-line);
  background:rgba(3,3,10,.9);
  padding:64px 0 24px;
  position:relative;
}

.h-status-bar{
  display:flex;
  align-items:center;
  justify-content:center;
  gap:10px;
  padding:10px 16px;
  margin-bottom:44px;
  border:1px solid rgba(182,255,60,.28);
  border-radius:4px;
  background:rgba(182,255,60,.05);
  font-family:var(--h-font-tech);
  font-size:10.5px;
  font-weight:700;
  letter-spacing:.24em;
  text-transform:uppercase;
  color:var(--h-acid);
  width:max-content;
  margin-left:auto;
  margin-right:auto;
  box-shadow:inset 0 0 14px rgba(182,255,60,.1);
}
.h-status-bar .dot{
  width:8px; height:8px;
  border-radius:50%;
  background:var(--h-acid);
  box-shadow:0 0 10px var(--h-acid);
  animation:h-blink 1.4s ease-in-out infinite;
}

.h-footer-grid{
  display:grid;
  grid-template-columns:1.4fr 1fr 1fr 1fr;
  gap:40px;
  margin-bottom:48px;
}

.h-footer-brand{
  max-width:300px;
  color:var(--h-muted);
  font-size:13.5px;
  line-height:1.75;
  margin-top:16px;
}

.h-footer-col h4{
  margin:0 0 18px;
  font-family:var(--h-font-tech);
  font-size:11px;
  font-weight:700;
  letter-spacing:.24em;
  text-transform:uppercase;
  color:var(--h-cyan);
}

.h-footer-col ul{
  list-style:none;
  margin:0; padding:0;
  display:flex;
  flex-direction:column;
  gap:12px;
}

.h-footer-col a{
  color:var(--h-soft);
  font-family:var(--h-font-tech);
  font-size:13px;
  text-decoration:none;
  letter-spacing:.06em;
  transition:color .18s ease, text-shadow .18s ease;
}
.h-footer-col a:hover{
  color:var(--h-cyan);
  text-shadow:0 0 10px rgba(0,229,255,.6);
}

.h-footer-bottom{
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:20px;
  flex-wrap:wrap;
  padding-top:26px;
  border-top:1px solid var(--h-line);
  color:#5a6684;
  font-family:var(--h-font-tech);
  font-size:11.5px;
  letter-spacing:.14em;
  text-transform:uppercase;
}

.h-socials{ display:flex; gap:10px; }
.h-social{
  width:38px;
  height:38px;
  border-radius:6px;
  display:flex;
  align-items:center;
  justify-content:center;
  background:rgba(0,229,255,.04);
  border:1px solid rgba(0,229,255,.22);
  color:var(--h-cyan);
  text-decoration:none;
  transition:background .18s ease, color .18s ease, transform .18s ease, box-shadow .18s ease;
}
.h-social:hover{
  background:rgba(0,229,255,.14);
  color:var(--h-cyan-3);
  transform:translateY(-3px);
  box-shadow:0 0 20px rgba(0,229,255,.4);
}

@media (max-width:1024px){
  .h-hero::before{ display:none; }
  .h-hero-grid{ grid-template-columns:1fr; gap:52px; }
  .h-hero-copy{ max-width:none; }
}

@media (max-width:820px){
  .h-nav-links{ display:none; }
  .h-section{ padding:72px 0; }
  .h-modes,
  .h-features,
  .h-steps{ grid-template-columns:1fr; }
  .h-steps::before{ display:none; }
  .h-footer-grid{ grid-template-columns:1fr 1fr; gap:32px; }
  .h-h1{ font-size:clamp(2.2rem, 9vw, 3.6rem); }
}

@media (max-width:560px){
  .h-wrap{ width:calc(100% - 24px); }
  .h-hero{ padding:52px 0 44px; }
  .h-hero-stats{ grid-template-columns:repeat(2, 1fr); }
  .h-hstat:nth-child(2){ border-right:0; }
  .h-hstat:nth-child(1),
  .h-hstat:nth-child(2){ border-bottom:1px solid var(--h-line); }
  .h-board-frame{ padding:14px; }
  .h-cta{ padding:44px 22px; }
  .h-footer-grid{ grid-template-columns:1fr; }
  .h-nav-inner .h-btn{ padding:0 12px; font-size:10.5px; letter-spacing:.1em; }
  .h-ticker-item{ font-size:10px; }
}
        /* ✅ Live Games FAB (Global Chat ke upar) */
.gc-fab-live {
  bottom: 156px !important;
  background: linear-gradient(135deg, #c81a6f, #e65596) !important;
  box-shadow:
    0 0 16px rgba(200,26,111,.45),
    0 0 32px rgba(230,85,150,.28),
    inset 0 0 8px rgba(255,255,255,.3) !important;
}

.gc-fab-live:hover {
  box-shadow:
    0 0 22px rgba(200,26,111,.65),
    0 0 44px rgba(230,85,150,.4),
    inset 0 0 10px rgba(255,255,255,.4) !important;
}
/* =========================================================
   GLOBAL CHAT (floating left-bottom)
   ========================================================= */
.gc-fab {
  position:fixed;
  bottom:24px;
  left:24px;
  width:56px;
  height:56px;
  border-radius:50%;
  background:linear-gradient(135deg, #0a9ebd, #6b46c1);
  border:none;
  cursor:pointer;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:24px;
  color:#050510;
  box-shadow:
    0 0 16px rgba(10,158,189,.45),
    0 0 32px rgba(107,70,193,.28),
    inset 0 0 8px rgba(255,255,255,.3);
  z-index:90;
  transition:transform .2s ease, box-shadow .2s ease;
}

.gc-fab:hover {
  transform:translateY(-3px) scale(1.05);
  box-shadow:
    0 0 22px rgba(10,158,189,.65),
    0 0 44px rgba(107,70,193,.4),
    inset 0 0 10px rgba(255,255,255,.4);
}

.gc-fab:active {
  animation:fab-morph .45s cubic-bezier(.34, 1.56, .64, 1);
}

@keyframes fab-morph {
  0%   { transform:translateY(-3px) scale(1.05, 1.05); }
  20%  { transform:translateY(-3px) scale(1.3, .72); }
  45%  { transform:translateY(-3px) scale(.88, 1.18); }
  70%  { transform:translateY(-3px) scale(1.1, .94); }
  88%  { transform:translateY(-3px) scale(.98, 1.03); }
  100% { transform:translateY(-3px) scale(1.05, 1.05); }
}

.gc-fab-badge-wrap {
  position:absolute;
  top:-4px;
  right:-4px;
  min-width:22px;
  height:22px;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  pointer-events:none;
}

.gc-fab-badge-goo {
  position:absolute;
  inset:0;
  filter:url(#badge-goo);
  z-index:0;
}

.gc-fab-badge-shape {
  position:absolute;
  inset:0;
  border-radius:11px;
  background:linear-gradient(135deg, #c9186d, #ef4d92);
  box-shadow:0 0 10px rgba(201, 24, 109, .55);
}

.gc-fab-badge-drip {
  position:absolute;
  top:100%;
  left:50%;
  width:7px;
  height:7px;
  background:#ef4d92;
  border-radius:50%;
  transform:translateX(-50%);
  opacity:0;
  animation:badge-drip 2.6s ease-in-out infinite;
}

.gc-fab-badge-drip.drip-2 {
  animation-delay:1.3s;
  width:5px;
  height:5px;
  background:#c9186d;
}

.gc-fab-badge-text {
  position:relative;
  z-index:1;
  color:#fff;
  font-family:'Chakra Petch', sans-serif;
  font-size:10px;
  font-weight:800;
  padding:0 5px;
  line-height:1;
  text-shadow:0 1px 2px rgba(0,0,0,.45);
}

@keyframes badge-drip {
  0%, 55% { opacity:0; transform:translateX(-50%) translateY(-6px) scale(.3); }
  65%     { opacity:1; transform:translateX(-50%) translateY(-4px) scale(1); }
  78%     { opacity:.95; transform:translateX(-50%) translateY(2px) scale(.95); }
  88%     { opacity:.65; transform:translateX(-50%) translateY(8px) scale(.7); }
  96%     { opacity:.3; transform:translateX(-50%) translateY(13px) scale(.4); }
  100%    { opacity:0; transform:translateX(-50%) translateY(16px) scale(.15); }
}

.gc-panel {
  position:fixed;
  bottom:24px;
  left:92px;
  width:340px;
  max-height:480px;
  background:
    linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.04)),
    #08081a;
  border:1px solid rgba(0,229,255,.35);
  border-radius:10px;
  box-shadow:
    0 0 40px rgba(0,229,255,.25),
    0 0 80px rgba(255,45,149,.1);
  display:flex;
  flex-direction:column;
  z-index:91;
  overflow:hidden;
  animation:gc-slide-up .25s ease both;
}

@keyframes gc-slide-up {
  from { opacity:0; transform:translateY(20px); }
  to { opacity:1; transform:translateY(0); }
}

.gc-head {
  display:flex;
  align-items:center;
  justify-content:space-between;
  padding:12px 16px;
  border-bottom:1px solid rgba(0,229,255,.2);
}

.gc-head-left {
  display:flex;
  align-items:center;
  gap:8px;
}

.gc-status-dot {
  width:8px;
  height:8px;
  border-radius:50%;
  background:#b6ff3c;
  box-shadow:0 0 8px rgba(182,255,60,.8);
}

.gc-status-dot.offline {
  background:#7d8ba8;
  box-shadow:none;
}

.gc-head span {
  font-family:'Chakra Petch', sans-serif;
  font-size:11px;
  color:#00e5ff;
  text-transform:uppercase;
  letter-spacing:0.22em;
  font-weight:700;
  text-shadow:0 0 10px rgba(0,229,255,.5);
}

.gc-close {
  background:transparent;
  border:none;
  color:#7d8ba8;
  cursor:pointer;
  font-size:16px;
  line-height:1;
}

.gc-close:hover {
  color:#ff6bb0;
}

.gc-messages {
  flex:1;
  overflow-y:auto;
  padding:12px 16px;
  display:flex;
  flex-direction:column;
  gap:10px;
  min-height:180px;
  max-height:320px;
}

.gc-messages::-webkit-scrollbar {
  width:5px;
}

.gc-messages::-webkit-scrollbar-thumb {
  background:rgba(0,229,255,.3);
  border-radius:3px;
}

.gc-empty {
  color:#5a6684;
  font-family:'Chakra Petch', sans-serif;
  font-size:11px;
  text-align:center;
  padding:24px 0;
  letter-spacing:0.1em;
  text-transform:uppercase;
}

.gc-msg {
  display:flex;
  gap:8px;
  align-items:flex-start;
}

.gc-msg.mine {
  flex-direction:row-reverse;
}

.gc-msg-avatar {
  width:26px;
  height:26px;
  border-radius:6px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-family:'Orbitron', sans-serif;
  font-size:11px;
  font-weight:800;
  flex-shrink:0;
  background:linear-gradient(135deg, #8b5cf6, #ff2d95);
  color:#fff;
}

.gc-msg.mine .gc-msg-avatar {
  background:linear-gradient(135deg, #00e5ff, #a8f8ff);
  color:#050510;
}

.gc-msg-body {
  display:flex;
  flex-direction:column;
  gap:2px;
  max-width:80%;
}

.gc-msg.mine .gc-msg-body {
  align-items:flex-end;
}

.gc-msg-sender {
  font-family:'Chakra Petch', sans-serif;
  font-size:10px;
  color:#7d8ba8;
  letter-spacing:0.08em;
  text-transform:uppercase;
}

.gc-msg-bubble {
  padding:7px 11px;
  border-radius:6px;
  font-size:13px;
  line-height:1.4;
  word-wrap:break-word;
  font-family:'Inter', sans-serif;
  background:rgba(255,255,255,.08);
  color:#e8f4ff;
  border:1px solid rgba(255,255,255,.1);
}

.gc-msg.mine .gc-msg-bubble {
  background:linear-gradient(90deg, #00e5ff, #a8f8ff);
  color:#050510;
  font-weight:600;
  border:none;
}

.gc-input-row {
  display:flex;
  gap:6px;
  padding:10px 12px;
  border-top:1px solid rgba(0,229,255,.2);
}

.gc-input {
  flex:1;
  padding:8px 12px;
  background:rgba(0,229,255,.04);
  border:1px solid rgba(0,229,255,.25);
  border-radius:4px;
  color:#fff;
  font-size:13px;
  outline:none;
  font-family:'Inter', sans-serif;
}

.gc-input:focus {
  border-color:#00e5ff;
  box-shadow:0 0 0 2px rgba(0,229,255,.15);
}

.gc-send {
  padding:8px 14px;
  background:linear-gradient(90deg, #00e5ff, #a8f8ff);
  border:none;
  border-radius:4px;
  color:#050510;
  font-family:'Chakra Petch', sans-serif;
  font-size:11px;
  font-weight:800;
  letter-spacing:0.1em;
  text-transform:uppercase;
  cursor:pointer;
}

.gc-send:disabled {
  opacity:0.4;
  cursor:not-allowed;
}

@media (max-width: 560px) {
  .gc-panel {
    left:8px;
    right:8px;
    width:auto;
    bottom:200px;
    max-height:60vh;
  }
  .gc-fab {
    bottom:18px;
    left:18px;
    width:50px;
    height:50px;
    font-size:22px;
  }
  .gc-fab-notif { bottom:78px !important; }
  .gc-fab-live  { bottom:138px !important; }
}

/* ── NOTIFICATION FAB ── */
.gc-fab-notif {
  bottom: 90px !important;
  background: linear-gradient(135deg, #c9a227, #9e7a0f) !important;
  box-shadow:
    0 0 16px rgba(201,162,39,.45),
    0 0 32px rgba(158,122,15,.28),
    inset 0 0 8px rgba(255,255,255,.3) !important;
}

.gc-fab-notif:hover {
  box-shadow:
    0 0 22px rgba(201,162,39,.65),
    0 0 44px rgba(158,122,15,.4),
    inset 0 0 10px rgba(255,255,255,.4) !important;
}

/* ── NOTIFICATION GOOEY POPUP ANIMATIONS ── */
@keyframes notif-gooey-drop {
  0%   { transform: translate3d(0, -220px, 0) scale(0.35, 1.5); opacity: 0; }
  20%  { opacity: 1; }
  55%  { transform: translate3d(0, 14px, 0) scale(1.06, 0.88); }
  72%  { transform: translate3d(0, -6px, 0) scale(0.97, 1.04); }
  86%  { transform: translate3d(0, 4px, 0) scale(1.02, 0.98); }
  100% { transform: translate3d(0, 0, 0) scale(1, 1); }
}

@keyframes notif-droplet-lead {
  0%   { transform: translate(-50%, -180px) scale(0.35); opacity: 0; }
  25%  { opacity: 1; transform: translate(-50%, -60px) scale(1.2); }
  50%  { transform: translate(-50%, -6px) scale(1.05); }
  78%  { transform: translate(-50%, -2px) scale(0.75); opacity: 0.7; }
  100% { transform: translate(-50%, -2px) scale(0.15); opacity: 0; }
}

@keyframes notif-content-fade {
  from { opacity: 0; transform: translateY(-12px); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (max-width: 560px) {
  .gc-fab-notif { bottom: 84px !important; }
  .gc-fab-live  { bottom: 144px !important; }
}
`;

const GAME_MODES = [
  { icon: '⚔', title: 'Local Duel', desc: 'Pass-and-play on one screen. Two players, one board, zero lag. Perfect for settling disputes.', link: '/play', linkText: 'Initialize', badge: null },
  { icon: '⬢', title: 'Bot Arena', desc: '32 AI opponents from 100 to 3200 rating. Test your limits against Stockfish-powered engines.', link: '/play', linkText: 'Select Bot', badge: { text: 'Popular', hot: true } },
  { icon: '◈', title: 'Online PvP', desc: 'Live multiplayer over Socket.IO. Real opponents, real ratings, real consequences.', link: '/online', linkText: 'Match Now', badge: null },
];

const MARQUEE_ITEMS = ['Interactive Board', '32 AI Bots', 'Online Multiplayer', 'Friends', 'Time Controls', 'Game Replay', 'Leaderboard', 'Ratings', 'Board Themes', 'Player Profiles', 'Stockfish Engine', 'Live Matchmaking'];

const FEATURES = [
  { icon: '♟', title: 'Interactive Board', desc: 'Click or drag pieces, see legal move hints, captures, and check highlights in real time.' },
  { icon: '⬢', title: '32 AI Bots', desc: 'From rating 100 to 3200, all powered by Stockfish for practice at every level.' },
  { icon: '◈', title: 'Online Multiplayer', desc: 'Live games over Socket.IO — create a room, share it, or match with a friend.' },
  { icon: '⟐', title: 'Friends System', desc: 'Search players by username, send friend requests, and build your rivals list.' },
  { icon: '⏱', title: 'Time Controls', desc: 'Rapid, Blitz, or Bullet — clocks tick, increment applies, timeout ends the game.' },
  { icon: '▶', title: 'Game Replay', desc: 'Every game is auto-saved and fully replayable so you can review each move.' },
  { icon: '▲', title: 'Leaderboard', desc: 'Wins, losses, draws, and an Elo-style rating saved for every player.' },
  { icon: '◐', title: 'Board Themes', desc: 'Six board themes saved to your profile so your setup follows you.' },
  { icon: '◉', title: 'Player Profiles', desc: 'Your stats, history, and rating live in one profile you can update anytime.' },
];

const STEPS = [
  { n: '01', title: 'Register', desc: 'Create a free account. No card, no commitment, no nonsense. Stats saved from move one.' },
  { n: '02', title: 'Select Opponent', desc: 'Choose your mode: friend, bot, or online. Set your time control and enter the arena.' },
  { n: '03', title: 'Dominate', desc: 'Play, replay, review. Climb the leaderboard, sharpen your game, return stronger.' },
];

const HOME_BOT = buildBots()[11];
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_NAMES = { b: 'bishop', k: 'king', n: 'knight', p: 'pawn', q: 'queen', r: 'rook' };

const Home = ({ currentUser }) => {
  const [onlineCount, setOnlineCount] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const chess = useChessGame({
    moveSoundsEnabled: currentUser?.moveSoundsEnabled !== false,
    multiplePremove: false,
    persistGame: false,
  });
  const { setupGame: setupChessGame, startGame } = chess;
  const startGameRef = useRef(startGame);

  // ✅ Global Chat
  const globalChat = useGlobalChat({ user: currentUser });
  const [globalChatInput, setGlobalChatInput] = useState('');
  const globalChatEndRef = useRef(null);
  // Notification state
const [notifications, setNotifications] = useState([]);
const [notifPanelOpen, setNotifPanelOpen] = useState(false);
const [currentNotifPopup, setCurrentNotifPopup] = useState(null);
const notifPopupTimerRef = useRef(null);

  useEffect(() => {
    const socket = getSocket();
    const onUpdate = (count) => setOnlineCount(count);
    socket.on('activeUsersUpdate', onUpdate);
    return () => socket.off('activeUsersUpdate', onUpdate);
  }, []);

  useEffect(() => {
    api.get('/api/stats')
      .then((res) => setTotalUsers(res.data.totalUsers || 0))
      .catch(() => setTotalUsers(0));
  }, []);

  useEffect(() => {
    if (globalChat.isOpen && globalChatEndRef.current) {
      globalChatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [globalChat.messages, globalChat.isOpen]);

  useEffect(() => {
    startGameRef.current = startGame;
  }, [startGame]);

  // ── Notification socket ──
useEffect(() => {
  if (!currentUser) return;
  const socket = getSocket();

  const onList = (list) => setNotifications(list || []);
  const onReceived = (notif) => {
    setNotifications((prev) => [...prev, notif]);
    setCurrentNotifPopup(notif);
    if (notifPopupTimerRef.current) clearTimeout(notifPopupTimerRef.current);
    notifPopupTimerRef.current = setTimeout(() => {
      setCurrentNotifPopup(null);
    }, 4500);
  };
  const onConnect = () => socket.emit('getNotifications');

  socket.on('notificationsList', onList);
  socket.on('notificationReceived', onReceived);
  socket.on('connect', onConnect);

  if (socket.connected) socket.emit('getNotifications');

  return () => {
    socket.off('notificationsList', onList);
    socket.off('notificationReceived', onReceived);
    socket.off('connect', onConnect);
    if (notifPopupTimerRef.current) clearTimeout(notifPopupTimerRef.current);
  };
}, [currentUser]);

  const handleSendGlobalChat = () => {
    if (!globalChatInput.trim()) return;
    globalChat.sendMessage(globalChatInput);
    setGlobalChatInput('');
  };

  const handleGlobalChatKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendGlobalChat();
    }
  };

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

const handleToggleNotifPanel = () => {
  if (!notifPanelOpen && globalChat.isOpen) globalChat.closeChat();
  const willOpen = !notifPanelOpen;
  setNotifPanelOpen(willOpen);
  if (willOpen && unreadNotifCount > 0) getSocket().emit('markAllNotificationsRead');
};

const handleCloseNotifPanel = () => setNotifPanelOpen(false);

const handleClearNotifications = () => getSocket().emit('clearNotifications');

const handleToggleGlobalChat = () => {
  if (!globalChat.isOpen && notifPanelOpen) setNotifPanelOpen(false);
  globalChat.toggleChat();
};

  const handleResetBoard = () => {
    setupChessGame({
      minutes: 10,
      increment: 0,
      isBot: true,
      bot: HOME_BOT,
      playerColor: 'w',
    });
    startGameRef.current();
  };

  useEffect(() => {
    const startTimeout = window.setTimeout(() => {
      setupChessGame({
        minutes: 10,
        increment: 0,
        isBot: true,
        bot: HOME_BOT,
        playerColor: 'w',
      });
      startGameRef.current();
    }, 0);

    return () => window.clearTimeout(startTimeout);
  }, [setupChessGame]);

  const boardSquares = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const isLight = (row + col) % 2 === 0;
      const piece = chess.board[row][col];
      const square = `${FILES[col]}${8 - row}`;
      const legalMove = chess.legalMoves.find((move) => move.to === square);
      const isLastMove = chess.lastMove && (chess.lastMove.from === square || chess.lastMove.to === square);
      const colorName = piece?.color === 'w' ? 'white' : 'black';
      const pieceName = piece ? PIECE_NAMES[piece.type] : '';

      boardSquares.push(
        <button
          key={square}
          type="button"
          className={`sq ${isLight ? 'lt' : 'dk'}${chess.selectedSquare === square ? ' selected' : ''}${isLastMove ? ' last-move' : ''}${legalMove ? (legalMove.captured ? ' legal-capture' : ' legal-move') : ''}`}
          aria-label={`${square}${piece ? ` ${colorName} ${pieceName}` : ''}`}
          aria-pressed={chess.selectedSquare === square}
          draggable={Boolean(piece && chess.gameStarted)}
          onClick={() => chess.handleSquareClick(square)}
          onDragStart={(event) => chess.handleDragStart(event, square, piece)}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => chess.handleDrop(event, square)}
        >
          {piece && (
            <img
              src={`/images/pieces/${colorName}-${pieceName}.png`}
              alt={`${colorName} ${pieceName}`}
              draggable="false"
            />
          )}
        </button>
      );
    }
  }

  const boardStatus = chess.gameOver
    ? chess.gameOverInfo?.title || 'Game Over'
    : !chess.gameStarted
      ? 'Ready to Play'
      : chess.botThinking
        ? 'Bot Thinking...'
        : chess.turn === 'w'
          ? 'Your Move'
          : 'Bot to Move';

  return (
    <>
    <svg style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none' }} aria-hidden="true">
  <defs>
    <filter id="badge-goo" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="2.5" result="blur" />
      <feColorMatrix in="blur" mode="matrix"
        values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" />
    </filter>
  </defs>
</svg>
      <style dangerouslySetInnerHTML={{ __html: pageStyles }} />

      <div className="h-page">
        <section className="h-hero">
          <div className="h-wrap h-hero-grid">
            <div className="h-hero-copy">
              <div className="h-hud">
                <div className="h-hud-chip">
                  <span className="h-hud-dot" />
                  <span>Online: <strong>{onlineCount}</strong></span>
                </div>
                <div className="h-hud-chip pink">
                  <span>Members: <strong>{totalUsers || 0}</strong></span>
                </div>
              </div>

              <span className="h-eyebrow">1.e4 e5 2.Nf3 — your move</span>

              <h1 className="h-h1">
                Enter the<br />
                <span className="accent">arena.</span><br />
                <span className="outline">Claim the crown.</span>
              </h1>

              <p className="h-sub">
                Fast online matches. 32 Stockfish-powered bots. Local duels. Friends, replays, ratings, profiles — a full chess combat system built for players who take the game seriously.
              </p>

              <div className="h-hero-btns">
                <Link to="/play" className="h-btn h-btn-cyber h-corners">▶ Play Now</Link>
                {currentUser ? (
                  <Link to="/online" className="h-btn h-btn-outline h-corners">Enter Online →</Link>
                ) : (
                  <Link to="/register" className="h-btn h-btn-outline h-corners">Create Account →</Link>
                )}
              </div>

              <div className="h-hero-stats">
                <div className="h-hstat"><strong>32</strong><span>AI Bots</span></div>
                <div className="h-hstat"><strong>LIVE</strong><span>Online PvP</span></div>
                <div className="h-hstat"><strong>06</strong><span>Themes</span></div>
                <div className="h-hstat"><strong>FREE</strong><span>Forever</span></div>
              </div>
            </div>

            <div className="h-board-frame">
              <div className="h-board-top">
                <div>
                  <span className="h-board-tag">// You vs {HOME_BOT.name}</span>
                  <h3 className="h-board-title">{boardStatus}</h3>
                </div>
                <div className="h-board-live"><span className="dot" /> {chess.botThinking ? 'Thinking' : 'Engine Idle'}</div>
              </div>

              <div className="h-board-outer">
                <div className="h-ranks"><span>8</span><span>7</span><span>6</span><span>5</span><span>4</span><span>3</span><span>2</span><span>1</span></div>
                <div className="h-board-8">{boardSquares}</div>
                <div />
                <div className="h-files"><span>a</span><span>b</span><span>c</span><span>d</span><span>e</span><span>f</span><span>g</span><span>h</span></div>
              </div>

              <div className="h-board-bottom">
                <div><span>Turn</span><strong>{chess.turn === 'w' ? 'YOU' : 'BOT'}</strong></div>
                <div><span>You</span><strong>WHITE</strong></div>
                <div><span>Bot</span><strong>{HOME_BOT.rating}</strong></div>
              </div>
              <div className="h-board-actions">
                <button
                  type="button"
                  className="h-board-action"
                  onClick={handleResetBoard}
                  disabled={chess.botThinking}
                >
                  RESET BOARD
                </button>
              </div>
              {chess.promotionPending && (
                <div className="h-promotion-options" role="group" aria-label="Promote pawn to">
                  <span>Promote to:</span>
                  {['q', 'r', 'b', 'n'].map((piece) => (
                    <button
                      key={piece}
                      type="button"
                      className="h-board-action"
                      onClick={() => chess.completePromotion(piece)}
                    >
                      {PIECE_NAMES[piece]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="h-section">
          <div className="h-wrap">
            <div className="h-section-head">
              <div className="h-section-label"><span className="num">01</span><span>Select Mode</span></div>
              <h2 className="h-h2">Choose your <span className="accent">battlefield</span></h2>
              <p className="h-p">Three ways to fight. Pick your opponent, set the stakes, and enter the board.</p>
            </div>
            <div className="h-modes">
              {GAME_MODES.map((m) => (
                <Link to={m.link} key={m.title} className="h-mode">
                  <span className="h-mode-corner tl" /><span className="h-mode-corner br" />
                  {m.badge && <span className={`h-mode-badge ${m.badge.hot ? 'hot' : ''}`}>{m.badge.text}</span>}
                  <div className="h-mode-icon">{m.icon}</div>
                  <h3 className="h-h3">{m.title}</h3>
                  <p>{m.desc}</p>
                  <span className="h-mode-link">{m.linkText} →</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="h-section" style={{ paddingTop: 0 }}>
          <div className="h-wrap">
            <div className="h-marquee">
              <div className="h-marquee-track">
                {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
                  <span key={i}><span className="star">◆</span> {item}</span>
                ))}
              </div>
            </div>
            <div className="h-section-head">
              <div className="h-section-label"><span className="num">02</span><span>System Modules</span></div>
              <h2 className="h-h2">Everything <span className="accent">included</span></h2>
              <p className="h-p">All the core components a serious chess platform needs — from legal move validation to full match replays.</p>
            </div>
            <div className="h-features">
              {FEATURES.map((f) => (
                <div key={f.title} className="h-feature">
                  <div className="h-feature-icon">{f.icon}</div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="h-section h-how">
          <div className="h-wrap">
            <div className="h-section-head">
              <div className="h-section-label"><span className="num">03</span><span>Protocol</span></div>
              <h2 className="h-h2">Three steps to <span className="accent">combat</span></h2>
            </div>
            <div className="h-steps">
              {STEPS.map((s) => (
                <div key={s.n} className="h-step">
                  <div className="h-step-num">{s.n}</div>
                  <h3>{s.title}</h3>
                  <p>{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="h-cta-section">
          <div className="h-wrap">
            <div className="h-cta">
              <div className="h-cta-inner">
                <span className="h-eyebrow" style={{ display: 'flex', justifyContent: 'center' }}>Checkmate Awaits</span>
                <h2 className="h-h2" style={{ fontSize: 'clamp(2rem, 4.5vw, 3.2rem)' }}>
                  Your next move<br /><span className="accent">starts here.</span>
                </h2>
                <p className="h-p" style={{ margin: '20px auto 0' }}>Join ChessTrion — play, learn, and challenge yourself every day. Free forever.</p>
                <div className="h-cta-btns">
                  <Link to={currentUser ? '/play' : '/register'} className="h-btn h-btn-cyber h-btn-pulse h-corners">▶ {currentUser ? 'Play Now' : 'Get Started Free'}</Link>
                  <Link to="/leaderboard" className="h-btn h-btn-outline h-corners">View Rankings →</Link>
                </div>
              </div>
            </div>
          </div>
        </section>
        {/* ✅ Live Games FAB — Global Chat ke upar */}
        <Link
          to="/live-games"
          className="gc-fab gc-fab-live"
          title="Live Games"
        >
          🔴
        </Link>
        {/* ✅ GLOBAL CHAT — Floating Icon + Panel */}
        {globalChat.isOpen && (
          <div className="gc-panel">
            <div className="gc-head">
              <div className="gc-head-left">
                <span className={`gc-status-dot ${globalChat.connected ? '' : 'offline'}`} />
                <span>Global Chat</span>
              </div>
              <button className="gc-close" onClick={globalChat.closeChat}>✕</button>
            </div>

            <div className="gc-messages">
              {globalChat.messages.length === 0 ? (
                <div className="gc-empty">No messages yet — say hi! 👋</div>
              ) : (
                globalChat.messages.map((msg) => {
                  const isMine = msg.sender === currentUser?.username;
                  return (
                    <div key={msg.id} className={`gc-msg ${isMine ? 'mine' : ''}`}>
                      <div className="gc-msg-avatar">{msg.avatar || '?'}</div>
                      <div className="gc-msg-body">
                        <span className="gc-msg-sender">{isMine ? 'You' : msg.sender}</span>
                        <div className="gc-msg-bubble">{msg.message}</div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={globalChatEndRef} />
            </div>

            <div className="gc-input-row">
              <input
                type="text"
                className="gc-input"
                placeholder={currentUser ? "Type a message..." : "Login to chat"}
                value={globalChatInput}
                onChange={(e) => setGlobalChatInput(e.target.value)}
                onKeyDown={handleGlobalChatKeyDown}
                maxLength={300}
                disabled={!currentUser}
              />
              <button
                className="gc-send"
                onClick={handleSendGlobalChat}
                disabled={!globalChatInput.trim() || !currentUser}
              >
                Send
              </button>
            </div>
          </div>
        )}

        {/* ✅ NOTIFICATION PANEL */}
{notifPanelOpen && (
  <div className="gc-panel">
    <div className="gc-head">
      <div className="gc-head-left">
        <span className="gc-status-dot" />
        <span>Notifications</span>
      </div>
      <button className="gc-close" onClick={handleCloseNotifPanel}>✕</button>
    </div>
    <div className="gc-messages">
      {notifications.length === 0 ? (
        <div className="gc-empty">No notifications yet.</div>
      ) : (
        notifications.slice().reverse().map((n) => (
          <div key={n.id} style={{
            background: 'rgba(201,162,39,.06)',
            border: '1px solid rgba(201,162,39,.25)',
            borderRadius: '6px',
            padding: '10px 12px',
            opacity: n.read ? 0.65 : 1,
          }}>
            <div style={{
              fontFamily: "'Chakra Petch', sans-serif",
              fontSize: '10px',
              color: '#d4af37',
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              fontWeight: 700,
              marginBottom: '4px',
            }}>
              🔔 {n.title || n.type}
            </div>
            <div style={{ fontSize: '12.5px', color: '#e8f4ff', lineHeight: 1.5 }}>
              {n.text}
            </div>
            <div style={{
              fontSize: '10px',
              color: '#7d8ba8',
              marginTop: '4px',
              fontFamily: "'Chakra Petch', sans-serif",
              letterSpacing: '0.1em',
            }}>
              {new Date(n.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))
      )}
    </div>
    {notifications.length > 0 && (
      <div style={{ padding: '8px 12px', borderTop: '1px solid rgba(0,229,255,.2)' }}>
        <button
          onClick={handleClearNotifications}
          style={{
            width: '100%',
            padding: '8px',
            background: 'rgba(255,45,149,.06)',
            border: '1px solid rgba(255,45,149,.35)',
            borderRadius: '4px',
            color: '#ff6bb0',
            fontFamily: "'Chakra Petch', sans-serif",
            fontSize: '10.5px',
            fontWeight: 700,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            cursor: 'pointer',
          }}
        >
          Clear All
        </button>
      </div>
    )}
  </div>
)}

{/* ✅ NOTIFICATION BELL FAB */}
<button
  className="gc-fab gc-fab-notif"
  onClick={handleToggleNotifPanel}
  title="Notifications"
>
  🔔
  {unreadNotifCount > 0 && !notifPanelOpen && (
  <span className="gc-fab-badge-wrap">
    <span className="gc-fab-badge-goo">
      <span className="gc-fab-badge-shape" />
      <span className="gc-fab-badge-drip drip-1" />
      <span className="gc-fab-badge-drip drip-2" />
    </span>
    <span className="gc-fab-badge-text">
      {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
    </span>
  </span>
)}
</button>

{/* Gooey notification popup — top-right */}
{currentNotifPopup && (
  <>
    <svg style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none' }} aria-hidden="true">
      <defs>
        <filter id="notif-gooey" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
          <feColorMatrix in="blur" mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
    <div
      key={currentNotifPopup.id}
      style={{
        position: 'fixed',
        top: '20px',
        right: '20px',
        width: 'min(90vw, 340px)',
        zIndex: 901,
        pointerEvents: 'none',
      }}
    >
      <div style={{
        position: 'absolute',
        inset: 0,
        filter: 'url(#notif-gooey)',
        pointerEvents: 'none',
      }}>
        <div style={{
          position: 'absolute',
          top: '-6px',
          left: '50%',
          width: '40px',
          height: '40px',
          background: 'linear-gradient(135deg, #c9a227, #9e7a0f)',
          borderRadius: '50%',
          transform: 'translate(-50%, 0)',
          animation: 'notif-droplet-lead 0.85s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
          boxShadow: '0 0 20px rgba(201,162,39,0.55)',
        }} />
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(180deg, #c9a227, #9e7a0f)',
          borderRadius: '14px',
          animation: 'notif-gooey-drop 0.9s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
          boxShadow: '0 10px 30px rgba(201,162,39,0.35), 0 0 44px rgba(158,122,15,0.25)',
        }} />
      </div>
      <div style={{
        position: 'relative',
        padding: '14px 16px',
        borderRadius: '14px',
        background: 'linear-gradient(180deg, rgba(8,8,26,0.94), rgba(8,8,26,0.98))',
        border: '1px solid rgba(201,162,39,0.42)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        opacity: 0,
        animation: 'notif-content-fade 0.4s ease 0.4s forwards',
      }}>
        <div style={{
          fontFamily: "'Chakra Petch', sans-serif",
          fontSize: '10px',
          letterSpacing: '0.22em',
          color: '#d4af37',
          textTransform: 'uppercase',
          fontWeight: 700,
          marginBottom: '4px',
        }}>
          🔔 {currentNotifPopup.title || 'Notification'}
        </div>
        <div style={{
          fontFamily: "'Inter', sans-serif",
          fontSize: '13px',
          color: '#e8f4ff',
          lineHeight: 1.5,
        }}>
          {currentNotifPopup.text}
        </div>
      </div>
    </div>
  </>
)}

        <button
          className="gc-fab"
          onClick={handleToggleGlobalChat}
          title="Global Chat"
        >
          💬
          {globalChat.unreadCount > 0 && !globalChat.isOpen && (
  <span className="gc-fab-badge-wrap">
    <span className="gc-fab-badge-goo">
      <span className="gc-fab-badge-shape" />
      <span className="gc-fab-badge-drip drip-1" />
      <span className="gc-fab-badge-drip drip-2" />
    </span>
    <span className="gc-fab-badge-text">
      {globalChat.unreadCount > 99 ? '99+' : globalChat.unreadCount}
    </span>
  </span>
)}
        </button>
      </div>
    </>
  );
};

export default Home;