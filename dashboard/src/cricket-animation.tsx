import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import './cricket-animation.css';

/** Decorative cricket scene. Motion can be paused without affecting the auction. */
export default function CricketAnimation() {
  const [paused, setPaused] = useState(false);
  return <div className="cricket-scene" data-paused={paused}>
    <svg viewBox="0 0 500 270" aria-hidden="true" focusable="false">
      <ellipse cx="250" cy="242" rx="232" ry="85" fill="#155c58" opacity=".4"/>
      <ellipse cx="250" cy="250" rx="190" ry="68" fill="none" stroke="#7ee3cd" strokeOpacity=".16"/>
      <path d="M35 154 Q250 30 465 154" fill="none" stroke="#83c7d4" strokeOpacity=".17" strokeWidth="22" strokeDasharray="2 9"/>
      <g stroke="#b1e8e8" strokeWidth="2" opacity=".3"><path d="M53 155V53m394 102V53"/><path d="M35 53h36m358 0h36" strokeWidth="7"/></g>
      <path d="M113 232 299 166 361 188 170 260Z" fill="#cdb584" opacity=".85"/>
      <path d="m139 223 49 22m86-70 55 20" stroke="#fff6d9" strokeWidth="3"/>
      <g stroke="#f0e2b6" strokeWidth="5" strokeLinecap="round"><path d="M307 181v-49m11 53v-49m11 53v-49"/><path d="m303 131 30 10" strokeWidth="3"/></g>
      <ellipse cx="353" cy="207" rx="34" ry="8" fill="#001f33" opacity=".3"/>
      <g className="cricket-bat" transform="rotate(24 347 145)"><path d="M347 121v28" stroke="#7edbca" strokeWidth="8" strokeLinecap="round"/><path d="M337 150h20v57q-10 12-20 0Z" fill="#efd8a5"/><path d="M342 155v47" stroke="#c5a56e" strokeWidth="2"/></g>
      <g className="cricket-delivery"><circle r="10" fill="#ed6671"/><path d="M-3-9Q3 0-3 9M1-9Q7 0 1 9" stroke="#fff2dc" strokeWidth="1" fill="none"/></g>
      <g fill="#91e4cf" opacity=".75"><circle cx="392" cy="69" r="2"/><circle cx="405" cy="84" r="2"/><path d="M93 88v10m-5-5h10" stroke="#91e4cf"/></g>
      <text x="250" y="35" textAnchor="middle" fill="#a9e5da" fontSize="10" fontFamily="sans-serif" letterSpacing="3">THE NEXT BIG MOMENT</text>
    </svg>
    <span className="cricket-scene-caption">A new innings starts here.</span>
    <button type="button" className="cricket-motion-toggle" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play cricket animation' : 'Pause cricket animation'} aria-pressed={paused} title={paused ? 'Play animation' : 'Pause animation'}>{paused ? <Play size={13}/> : <Pause size={13}/>}</button>
  </div>;
}
