// Apex — Questions: the AI mixed quiz (later also the chapter quizzes and past papers).
// Loaded by Apex-App.html before app-code.js. app-code.js opens it at #quiz with show(APEX_Q.page(fonts, notesCss)):
// like a notes page, it runs inside the page frame, so the notes look, dark mode and text size all apply.
//   QUIZ_CSS  the quiz's own styles (on top of the notes theme)
//   quizApp   everything the quiz does; it is turned into the frame's <script>, so it must not use anything
//             from this file outside itself. It reads the chapter list from the app (parent.APEX_NOTES).
// Saved in this browser: nvMqPrefs (the builder), nvMqPaper (the paper in progress), nvMqHistory (past scores),
// nvAIKey (the free Groq key, shared with the AI tutor).
(function(){
'use strict';

var QUIZ_CSS = String.raw`
/* Mixed quiz: the student builds a paper from the notes, the free AI writes and checks it.
   Looks: the notes theme from app-style.css (.nv hero, numbered section badges, yellow QUESTION pills, option buttons). */
body{margin:0;background:var(--v2-cream);font-family:var(--v2-font-body);color:var(--v2-ink)}
.nv{max-width:1040px;margin:0 auto;padding:26px 20px 140px}
.nv .hero{grid-template-columns:1fr 210px}
.hide{display:none!important}
.btn{font:inherit;font-family:var(--v2-font-display);font-weight:800;font-size:15px;padding:10px 18px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);cursor:pointer;box-shadow:var(--pop);transition:transform .15s,box-shadow .15s}
.btn:hover{transform:translate(-1px,-1px)}
.btn:active{transform:translate(2px,2px);box-shadow:none}
.btn.go{background:var(--vio);color:#fff}
.btn.yel{background:var(--yel);color:#1B1530}
.btn.ghost{box-shadow:none;border-color:var(--soft)}
.btn.big{font-size:18px;padding:13px 24px;border-radius:16px}
.btn:disabled{opacity:.45;cursor:not-allowed;transform:none;box-shadow:none}
.mk{font-size:13px;font-weight:600;color:var(--muted)}

/* hero art: a little stack of paper that fills up as the student picks */
.stack{position:relative;height:190px}
.sheet-a{position:absolute;inset:18px 18px 6px 26px;background:#FBF6EC;border:2px solid var(--line);border-radius:16px;transform:rotate(5deg)}
.sheet-b{position:absolute;inset:8px 30px 16px 12px;background:#fff;border:2px solid var(--line);border-radius:16px;transform:rotate(-3deg);box-shadow:var(--pop);padding:14px 14px 0;overflow:hidden}
.sheet-b i{display:block;height:9px;border-radius:9px;background:var(--soft);margin:0 0 9px;transition:width .4s var(--v2-ease),background .4s}
.sheet-b b{position:absolute;right:12px;bottom:10px;font-family:var(--v2-font-display);font-size:30px;font-weight:800;color:var(--vio)}

/* exam pills */
.exam-pills{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 0}
.pill{font:inherit;font-family:var(--v2-font-display);font-weight:700;font-size:14px;padding:7px 15px;border:2px solid var(--line);border-radius:99px;background:var(--card);color:var(--ink);cursor:pointer;transition:transform .15s}
.pill:hover{transform:translateY(-1px)}
.pill.on{background:var(--ink);color:var(--card)}
.pill[disabled]{opacity:.5;cursor:not-allowed;border-style:dashed}

/* builder sections reuse the notes "sec-head" look */
.step{background:var(--card);border:2px solid var(--line);border-radius:26px;padding:22px 22px 20px;margin:0 0 22px;box-shadow:var(--pop)}
.step-h{display:flex;align-items:center;gap:14px;margin:0 0 16px}
.step-h .sec-num{width:46px;height:46px;font-size:21px;border-radius:14px}
.step-h h2{font-family:var(--v2-font-display);font-size:23px;margin:0;line-height:1.1}
.step-h small{display:block;font-size:13px;font-weight:600;color:var(--muted);margin:2px 0 0}
.step-h .side{margin-left:auto}
.sn1{background:#C9B8FF}.sn2{background:#FDE3A6}.sn3{background:#C9F3E8}.sn4{background:#FFD3E2}.sn5{background:#ECE7FF}

/* subjects */
.subjects{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.subj{position:relative;font:inherit;text-align:left;border:2px solid var(--line);border-radius:20px;padding:16px 16px 14px;background:var(--bg);color:var(--ink);cursor:pointer;transition:transform .18s var(--v2-ease),box-shadow .18s}
.subj:hover{transform:translate(-1px,-2px);box-shadow:var(--pop)}
.subj .ic{font-size:28px;line-height:1}
.subj b{display:block;font-family:var(--v2-font-display);font-size:19px;margin:8px 0 2px}
.subj span{font-size:13px;font-weight:600;color:var(--muted)}
.subj.on{box-shadow:var(--pop)}
.subj.on[data-s="Physics"]{background:#ECE7FF}.subj.on[data-s="Chemistry"]{background:#C9F3E8}.subj.on[data-s="Maths"]{background:#FDE3A6}.subj.on[data-s="Biology"]{background:#FFD3E2}
.subj .tick{position:absolute;top:12px;right:12px;width:26px;height:26px;border-radius:50%;border:2px solid var(--line);background:var(--card);display:grid;place-items:center;font-weight:800;font-size:14px;transform:scale(0);transition:transform .25s var(--v2-ease)}
.subj.on .tick{transform:scale(1)}

/* chapters */
.ch-tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 14px}
.ch-tools input{font:inherit;font-size:15px;padding:9px 14px;border:2px solid var(--soft);border-radius:12px;background:var(--bg);color:var(--ink);min-width:240px}
.ch-tools input:focus{outline:none;border-color:var(--vio)}
.grp-h{font-family:var(--v2-font-display);font-weight:800;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:16px 0 8px;display:flex;align-items:center;gap:8px}
.grp-h .dot{width:12px;height:12px;border-radius:50%;border:2px solid var(--line)}
.chs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.ch{position:relative;display:flex;align-items:stretch;border:2px solid var(--soft);border-radius:16px;background:var(--bg);transition:border-color .15s,transform .18s var(--v2-ease),box-shadow .18s;min-height:64px}
.ch:hover{border-color:var(--line)}
.ch .pick{flex:1;font:inherit;text-align:left;background:none;border:0;padding:11px 8px 11px 14px;cursor:pointer;color:var(--ink);display:flex;gap:10px;align-items:center}
.ch .box{flex:none;width:24px;height:24px;border-radius:8px;border:2px solid var(--line);background:var(--card);display:grid;place-items:center;font-size:14px;font-weight:900;color:transparent;transition:background .15s}
.ch .t{font-weight:700;font-size:14.5px;line-height:1.3}
.ch .t small{display:block;font-weight:600;font-size:12px;color:var(--muted);margin-top:1px}
.ch .more{flex:none;width:42px;font:inherit;font-size:18px;font-weight:800;border:0;border-left:2px solid var(--soft);background:none;border-radius:0 14px 14px 0;cursor:pointer;color:var(--muted);transition:background .15s,color .15s}
.ch .more:hover{background:var(--sand);color:var(--ink)}
.ch.on{border-color:var(--line);box-shadow:3px 3px 0 var(--line)}
.ch.on .box{background:var(--vio);color:#fff}
.ch.part .box{background:var(--yel);color:#1B1530}
.ch.open{border-color:var(--line);transform:translateY(-1px)}
.ch.open .more{background:var(--ink);color:var(--card)}
.ch.pop{animation:mqPop .35s var(--v2-ease)}
@keyframes mqPop{0%{transform:scale(1)}40%{transform:scale(1.04)}100%{transform:scale(1)}}

/* extended topic view */
.topics{grid-column:1/-1;border:2px solid var(--line);border-radius:20px;background:var(--card);padding:14px 16px;box-shadow:var(--pop);animation:mqDrop .28s var(--v2-ease)}
@keyframes mqDrop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.topics-h{display:flex;align-items:center;gap:10px;margin:0 0 10px;flex-wrap:wrap}
.topics-h b{font-family:var(--v2-font-display);font-size:17px}
.linkb{font:inherit;font-size:13px;font-weight:700;color:var(--vio);background:none;border:0;cursor:pointer;padding:2px 4px}
.tp{border-top:1.5px solid var(--soft)}
.tp-row{display:flex;align-items:center;gap:10px;padding:8px 0}
.tp-row .tbox{flex:none;width:22px;height:22px;border-radius:7px;border:2px solid var(--line);background:var(--card);cursor:pointer;display:grid;place-items:center;font-size:12px;font-weight:900;color:transparent}
.tp.on .tbox{background:var(--vio);color:#fff}
.tp-row .tt{flex:1;font-weight:700;font-size:15px;cursor:pointer}
.tp-row .tt small{font-weight:600;color:var(--muted);font-size:12.5px;margin-left:6px}
.tp-row .in{font:inherit;font-size:13px;font-weight:700;border:1.5px solid var(--soft);border-radius:99px;background:var(--bg);color:var(--ink);padding:3px 11px;cursor:pointer}
.tp-row .in:hover{border-color:var(--line)}
.inside{margin:0 0 10px 32px;padding:10px 14px;background:var(--sand);border-radius:14px;font-size:14px}
.inside ol{margin:0;padding-left:20px}
.inside li{margin:0 0 6px}
.inside li b{font-weight:700}
.inside li span{display:block;color:var(--muted);font-size:13px}

/* time */
.time-row{display:flex;flex-wrap:wrap;align-items:center;gap:18px}
.clockface{flex:none;width:104px;height:104px;border-radius:50%;border:3px solid var(--line);background:var(--yel);position:relative;box-shadow:var(--pop)}
.clockface i{position:absolute;left:50%;bottom:50%;width:4px;margin-left:-2px;border-radius:4px;background:#1B1530;transform-origin:50% 100%;transition:transform .35s var(--v2-ease)}
.clockface .h{height:26px}.clockface .m{height:38px;width:3px;margin-left:-1.5px}
.clockface::after{content:"";position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;background:#1B1530}
.time-main{flex:1;min-width:240px}
.time-big{font-family:var(--v2-font-display);font-weight:800;font-size:38px;line-height:1;margin:0 0 10px}
.time-big small{font-size:17px;color:var(--muted)}
input[type=range]{width:100%;accent-color:var(--v2-violet)}
.quick{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0 0}
.quick button{font:inherit;font-size:13px;font-weight:700;border:1.5px solid var(--soft);border-radius:99px;background:var(--bg);color:var(--ink);padding:4px 12px;cursor:pointer}
.quick button.on{border-color:var(--line);background:var(--ink);color:var(--card)}

/* difficulty and type cards */
.cards3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.cards2{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
.tog{position:relative;font:inherit;text-align:left;border:2px solid var(--soft);border-radius:18px;background:var(--bg);color:var(--ink);padding:14px 16px;cursor:pointer;transition:transform .18s var(--v2-ease),border-color .15s,box-shadow .18s}
.tog:hover{border-color:var(--line)}
.tog b{display:block;font-family:var(--v2-font-display);font-size:18px;margin:6px 0 2px}
.tog span{font-size:13px;color:var(--muted);font-weight:600}
.tog.on{border-color:var(--line);box-shadow:var(--pop);transform:translate(-1px,-2px)}
.tog.on[data-v="easy"]{background:#C9F3E8}.tog.on[data-v="medium"]{background:#FDE3A6}.tog.on[data-v="hard"]{background:#FFD3E2}
.tog.on[data-v="mcq"]{background:#ECE7FF}.tog.on[data-v="integer"]{background:#C9F3E8}
.tog[disabled]{opacity:.45;cursor:not-allowed}
.bars{display:flex;gap:3px;align-items:flex-end;height:20px}
.bars i{width:7px;border-radius:3px;border:1.5px solid var(--line);background:var(--card)}
.bars i:nth-child(1){height:8px}.bars i:nth-child(2){height:14px}.bars i:nth-child(3){height:20px}
.tog[data-v="easy"] .bars i:nth-child(1),.tog[data-v="medium"] .bars i:nth-child(-n+2),.tog[data-v="hard"] .bars i{background:#1B1530}
.tog .tick{position:absolute;top:10px;right:12px;width:22px;height:22px;border-radius:50%;border:2px solid var(--line);background:var(--card);display:grid;place-items:center;font-size:12px;font-weight:900;transform:scale(0);transition:transform .25s var(--v2-ease)}
.tog.on .tick{transform:scale(1)}
.ico{font-family:var(--v2-font-display);font-weight:800;font-size:14px;display:inline-block;border:1.5px solid var(--line);border-radius:8px;padding:1px 7px;background:var(--card)}

/* the sticky "your paper" bar */
.dock{position:fixed;left:0;right:0;bottom:0;z-index:30;padding:0 16px 14px;pointer-events:none}
.dock-in{pointer-events:auto;max-width:1040px;margin:0 auto;display:flex;align-items:center;gap:16px;background:var(--card);border:2px solid var(--line);border-radius:22px;padding:12px 14px 12px 18px;box-shadow:var(--pop)}
.dock-sum{flex:1;min-width:0}
.dock-n{font-family:var(--v2-font-display);font-weight:800;font-size:20px;line-height:1.1}
.dock-n .ddot{font-style:normal}
.dock-n.bump{animation:mqPop .35s var(--v2-ease)}
.blocks{display:flex;flex-wrap:wrap;gap:3px;margin:6px 0 0;min-height:14px}
.blocks i{width:12px;height:14px;border-radius:4px;border:1.5px solid var(--line);animation:mqIn .3s var(--v2-ease) both}
@keyframes mqIn{from{transform:scale(0)}to{transform:scale(1)}}
.c-Physics{background:#C9B8FF}.c-Chemistry{background:#8FE3CD}.c-Maths{background:#F9CF6A}.c-Biology{background:#FF9DBF}
.blocks i.l-easy{opacity:.55}.blocks i.l-hard{box-shadow:inset 0 -5px 0 rgba(27,21,48,.55)}
.dock .why{font-size:13px;font-weight:700;color:#E33A77;margin:4px 0 0}

/* AI key card */
.keycard{background:#FFF6D9;border:2px solid var(--line);border-radius:22px;padding:18px 20px;margin:0 0 22px;box-shadow:var(--pop);color:#1B1530}
.keycard h3{font-family:var(--v2-font-display);margin:0 0 6px;font-size:19px}
.keycard ol{margin:6px 0 10px;padding-left:20px}
.keycard .row{display:flex;gap:8px;flex-wrap:wrap}
.keycard input{flex:1;min-width:220px;font:inherit;padding:10px 14px;border:2px solid #1B1530;border-radius:12px}
.keycard a{color:#5438D6;font-weight:700}
.keyok{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600;color:var(--muted);margin:0 0 18px}
.keyok i{width:10px;height:10px;border-radius:50%;background:#17C8A2;border:1.5px solid var(--line)}

/* making screen */
.make{background:var(--card);border:2px solid var(--line);border-radius:26px;padding:24px;box-shadow:var(--pop)}
.make h2{font-family:var(--v2-font-display);font-size:28px;margin:0 0 4px}
.meter{height:18px;border:2px solid var(--line);border-radius:99px;background:var(--bg);overflow:hidden;margin:16px 0 8px}
.meter i{display:block;height:100%;width:0;background:repeating-linear-gradient(-45deg,var(--vio) 0 12px,#8B74FF 12px 24px);transition:width .5s var(--v2-ease);animation:mqStripe 1s linear infinite;background-size:34px 34px}
@keyframes mqStripe{to{background-position:34px 0}}
.say{font-size:15px;font-weight:600;min-height:22px}
.say b{color:var(--vio)}
.qgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:18px 0}
.qb{border:2px solid var(--soft);border-radius:16px;padding:10px 12px;background:var(--bg);position:relative;transition:border-color .2s,transform .3s var(--v2-ease)}
.qb .n{font-family:var(--v2-font-display);font-weight:800;font-size:13px}
.qb .tp2{font-size:12px;font-weight:600;color:var(--muted);line-height:1.3;margin:3px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.qb .st{position:absolute;top:8px;right:10px;font-size:12px;font-weight:800}
.qb .sw{display:block;height:5px;border-radius:5px;margin:8px 0 0;border:1.5px solid var(--line)}
.qb.writing,.qb.checking{border-color:var(--line)}
.qb.writing .st::after{content:"✎ writing";animation:mqBlink 1s infinite}
.qb.checking .st::after{content:"🔍 checking";animation:mqBlink 1s infinite}
.qb.wait .st::after{content:"waiting";color:var(--muted)}
.qb.redo .st::after{content:"↻ rewriting";color:#E33A77;animation:mqBlink 1s infinite}
.qb.ready{border-color:var(--line);background:#C9F3E8;color:#1B1530}
.qb.ready .tp2{color:#0B3D30}
.qb.ready .st::after{content:"✓ ready"}
.qb.ready{animation:mqPop .4s var(--v2-ease)}
.qb.dropped{opacity:.5;border-style:dashed}
.qb.dropped .st::after{content:"✕ left out"}
@keyframes mqBlink{50%{opacity:.35}}
.make-acts{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.make-acts .sp{flex:1}
.err{background:#FFD3E2;border:2px solid var(--line);border-radius:16px;padding:12px 16px;margin:12px 0 0;font-weight:600;color:#7A1036}

/* test screen */
.bar{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;align-items:center;gap:10px;background:var(--card);border:2px solid var(--line);border-radius:18px;padding:10px 12px;margin:0 0 16px;box-shadow:var(--pop)}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tab{font:inherit;font-family:var(--v2-font-display);font-weight:700;font-size:14px;padding:6px 14px;border:2px solid var(--soft);border-radius:99px;background:var(--bg);color:var(--ink);cursor:pointer}
.tab.on{background:var(--vio);border-color:var(--line);color:#fff}
.tclock{margin-left:auto;font-family:var(--v2-font-display);font-weight:800;font-size:20px;padding:4px 14px;border:2px solid var(--line);border-radius:12px;background:var(--yel);color:#1B1530;font-variant-numeric:tabular-nums}
.fr{white-space:nowrap;font-size:1.05em}.fr sup,.fr sub{font-size:.72em}.fr sup{vertical-align:.45em}.fr sub{vertical-align:-.1em}
.tclock.low{background:#FF4D8D;color:#fff}
.exam{display:grid;grid-template-columns:1fr 250px;gap:16px;align-items:start}
.pal{position:sticky;top:84px;background:var(--card);border:2px solid var(--line);border-radius:20px;padding:14px;box-shadow:var(--pop)}
.pal h4{font-family:var(--v2-font-display);margin:0 0 10px;font-size:15px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(36px,1fr));gap:7px;margin:0 0 12px}
.pq{padding:0;min-width:0;line-height:1;font:inherit;font-weight:800;font-size:13.5px;height:36px;border:2px solid var(--soft);border-radius:10px;background:var(--bg);color:var(--ink);cursor:pointer;position:relative}
.pq.seen{background:#FFD3E2;border-color:#E33A77;color:#7A1036}
.pq.ans{background:#C9F3E8;border-color:#0FA986;color:#0B3D30}
.pq.idk{background:#E7DFD0;border-color:#8a8170;color:#3d382f}
.pq.mark{background:#ECE7FF;border-color:#6A4CF5;color:#3B2A99}
.pq.mark.ans::after{content:"";position:absolute;right:3px;bottom:3px;width:7px;height:7px;border-radius:50%;background:#0FA986}
.pq.notyet{border-style:dashed;color:var(--muted);animation:mqBlink 1.4s infinite}
.pq.cur{outline:3px solid var(--line);outline-offset:1px}
.key{list-style:none;margin:0;padding:0;font-size:12.5px;color:var(--muted);display:grid;gap:5px}
.key i{display:inline-block;width:14px;height:14px;border-radius:4px;border:2px solid;vertical-align:-3px;margin-right:6px}
.nv .q{box-shadow:var(--pop)}
.nv .q .q-t{font-family:var(--v2-font-body);font-weight:600;font-size:17px;line-height:1.6}
.nv .opt{line-height:1.5}
.nv .opt.sel{border-color:var(--line);background:var(--v2-violet-soft);box-shadow:inset 0 0 0 1px var(--line)}
.nv .opt b{font-family:var(--v2-font-display);margin-right:8px}
.qmeta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 6px}
.lvl{font-size:11.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:2px 9px;border-radius:99px;border:1.5px solid #1B1530;color:#1B1530}
.lvl.easy{background:#C9F3E8}.lvl.medium{background:#FDE3A6}.lvl.hard{background:#FFD3E2}
.int{font:inherit;font-size:20px;font-weight:700;width:190px;padding:10px 14px;border:2px solid var(--line);border-radius:14px;background:var(--bg);color:var(--ink)}
.work{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:15px;min-height:70px;padding:10px 14px;border:2px dashed var(--soft);border-radius:14px;background:var(--bg);color:var(--ink);margin:12px 0 0;resize:vertical}
.work:focus,.int:focus{outline:none;border-color:var(--vio)}
.idk-on{margin:12px 0 0;padding:9px 14px;border-radius:12px;background:var(--sand);font-weight:700;font-size:14px}
.acts{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0 0}
.acts .sp{flex:1}
.wait-q{padding:30px;text-align:center;font-weight:700;color:var(--muted)}
.dots::after{content:"";animation:mqDots 1.2s steps(4) infinite}
@keyframes mqDots{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}

/* results */
.score-card{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:0 0 18px}
.sc{background:var(--card);border:2px solid var(--line);border-radius:20px;padding:14px 16px;box-shadow:var(--pop)}
.sc .n{font-family:var(--v2-font-display);font-weight:800;font-size:30px;line-height:1.1}
.sc .l{font-size:12.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.sc.big{background:var(--yel);color:#1B1530}.sc.big .l{color:#1B1530}
table.tb{width:100%;border-collapse:separate;border-spacing:0;background:var(--card);border:2px solid var(--line);border-radius:20px;overflow:hidden;box-shadow:var(--pop);margin:0 0 22px}
table.tb th,table.tb td{padding:9px 14px;text-align:left;border-bottom:1.5px solid var(--soft);font-size:14.5px;vertical-align:top}
table.tb tr:last-child td{border-bottom:0}
table.tb th{font-family:var(--v2-font-display);background:var(--sand)}
table.tb a{color:var(--vio);font-weight:700}
.st-ok{color:#0FA986;font-weight:800}.st-no{color:#E33A77;font-weight:800}.st-mid{color:#D99A0E;font-weight:800}
h2.sec{font-family:var(--v2-font-display);font-size:26px;margin:26px 0 12px}
.filt{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}
.res{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 10px;border-radius:99px;border:1.5px solid #1B1530}
.res.ok{background:#C9F3E8;color:#0B3D30}.res.no{background:#FFD3E2;color:#7A1036}.res.skip{background:var(--sand);color:var(--ink)}
.nv .opt.right,.nv .opt.wrong{cursor:default}
.yours{font-size:15px;margin:10px 0 0}
.sol{margin:14px 0 0;border:2px solid var(--line);border-radius:18px;background:#DDF7EF;color:#1B1530;padding:14px 16px}
.sol .idea{font-weight:700;margin:0 0 10px}
.sol .idea span{display:inline-block;font-family:var(--v2-font-display);font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:#1B1530;color:#fff;border-radius:99px;padding:2px 9px;margin-right:8px}
.sol ol{list-style:none;margin:0;padding:0;counter-reset:st}
.sol li{counter-increment:st;position:relative;padding:0 0 10px 38px}
.sol li::before{content:counter(st);position:absolute;left:0;top:0;width:26px;height:26px;border-radius:9px;border:2px solid #1B1530;background:#fff;display:grid;place-items:center;font-family:var(--v2-font-display);font-weight:800;font-size:13px}
.sol li b{display:block;font-size:14px}
.sol li div{font-size:15.5px;line-height:1.55}
.sol .result{font-weight:800;font-size:16px;border-top:1.5px dashed #1B1530;padding:8px 0 0;margin:2px 0 0}
.sol .trap{font-size:14.5px;margin:8px 0 0;background:#FFF6D9;border-radius:12px;padding:8px 12px}
.fb{margin:12px 0 0;border:2px solid var(--line);border-radius:16px;background:#ECE7FF;color:#1B1530;padding:12px 14px;font-size:15px}
.fb b{font-family:var(--v2-font-display)}
.fbbtn{margin:12px 0 0}
.flagnote{font-size:13px;color:var(--muted);margin:8px 0 0}
sup,sub{line-height:0;font-size:.75em}
/* pop-up */
.mq-modal{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:20px;background:rgba(27,21,48,.45);opacity:0;transition:opacity .18s}
.mq-modal.show{opacity:1}
.mq-card{width:min(420px,100%);background:var(--card);color:var(--ink);border:2px solid var(--line);border-radius:22px;padding:20px 22px;box-shadow:var(--pop);transform:translateY(8px) scale(.97);transition:transform .22s var(--v2-ease)}
.mq-modal.show .mq-card{transform:none}
.mq-card h3{font-family:var(--v2-font-display);font-size:21px;margin:0 0 8px}
.mq-card ul{margin:0 0 4px;padding-left:20px;font-weight:600;color:var(--muted)}
.mq-acts{display:flex;justify-content:flex-end;gap:10px;margin:16px 0 0}

/* inside the app: leave room for its floating buttons */
body.nv-tuck .bar{top:56px}body.nv-tuck .pal{top:140px}
body.mq-phone .nv{padding-bottom:180px}body.mq-phone .dock{bottom:64px}

/* dark mode: the pastel cards keep dark text */
body.dark-mode .subj.on,body.dark-mode .tog.on,body.dark-mode .step-h .sec-num{color:#1B1530}
body.dark-mode .subj.on span,body.dark-mode .tog.on span{color:#4A4366}
body.dark-mode .tog.on .bars i,body.dark-mode .tog.on .ico{border-color:#1B1530}
body.dark-mode .tog.on .ico{background:#fff}
body.dark-mode .sheet-a{background:var(--sand)}body.dark-mode .sheet-b{background:var(--card)}
body.dark-mode .clockface i,body.dark-mode .clockface::after{background:#1B1530}

@media (max-width:900px){.chs{grid-template-columns:1fr 1fr}}
@media (max-width:820px){.exam{grid-template-columns:1fr 200px}.key{font-size:11.5px}.score-card{grid-template-columns:1fr 1fr}}
@media (max-width:680px){.exam{grid-template-columns:1fr}.pal{position:static}.nv .hero{grid-template-columns:1fr}.stack{display:none}.cards3{grid-template-columns:1fr}}
@media (max-width:600px){.chs,.cards2{grid-template-columns:1fr}.dock-in{gap:10px;padding:10px 10px 10px 14px}.dock-n{font-size:17px}.dock-n .ddot{display:none}.dock-n .dd{display:block;font-family:var(--v2-font-body);font-size:13px;font-weight:600;color:var(--muted)}.dock .btn.big{font-size:15px;padding:10px 14px;flex:none}.bar{flex-wrap:nowrap;gap:6px;padding:8px}.bar .tabs{flex-wrap:nowrap;overflow-x:auto;min-width:0;scrollbar-width:none}.bar .tabs::-webkit-scrollbar{display:none}.tclock{font-size:17px;padding:3px 9px}.bar .btn{padding:6px 11px;font-size:13px;flex:none}}
`;

function quizApp(){
  'use strict';
  /* ====================================================================================
     Mixed quiz
     1. The student picks exam, subjects, chapters (and topics), time, difficulty and type.
     2. A paper plan is made from simple minutes-per-question numbers, one slot per question,
        each slot tied to one section of the notes.
     3. The student's free Groq key writes the questions (4 per request) and a second, blind
        request solves them. A question is kept only if both agree and the checker finds no flaw;
        otherwise it is rewritten once, then left out. The blind solve is also the solution shown later.
     4. The test: free movement, "I don't know", mark for review, rough working for integer answers.
     5. Marking happens here, instantly (+4 / −1). The AI is only used again to explain a student's
        own mistakes: by itself after a short paper, on request after a long one.
     ==================================================================================== */
  var PW = window.parent && window.parent !== window ? window.parent : window;      /* the app around this page */
  var N = PW.APEX_NOTES || window.APEX_NOTES || {data: []};
  var app = document.getElementById('app');
  var AI_API = 'https://api.groq.com/openai/v1/chat/completions', AI_MODEL = 'openai/gpt-oss-120b';
  var EXAMS = {
    'JEE Main': {subjects: ['Physics', 'Chemistry', 'Maths'], types: ['mcq', 'integer']},
    'NEET':     {subjects: ['Physics', 'Chemistry', 'Biology'], types: ['mcq']}
  };
  var SUBJ_IC = {Physics: '⚛︎', Chemistry: '⚗︎', Maths: '∑', Biology: '❦'};
  var MIN = {mcq: {easy: 1.5, medium: 2.5, hard: 4}, integer: {easy: 2, medium: 3.5, hard: 5}};
  var LEVELS = ['easy', 'medium', 'hard'], MAXQ = 30, BATCH = 4;
  var SKIP_SEC = /summary|one-page|practice|quick check|quiz|test yourself|reference|beyond the syllabus|exam corner|formula sheet/i;

  /* ---------- small helpers ---------- */
  function $(id){ return document.getElementById(id); }
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function get(k, d){ try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } }
  function put(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
  function aiKey(){ try { return localStorage.getItem('nvAIKey') || ''; } catch(e){ return ''; } }
  /* the app's AI tutor button sits where the paper bar is; hide it while building and during a test, show it with the results */
  function noFab(on){ try { PW.document.body.classList.toggle('mq-nofab', !!on); } catch(e){} }
  /* the app has a bottom bar on phones: keep the paper bar above it */
  function phoneCheck(){ try { document.body.classList.toggle('mq-phone', PW.matchMedia('(max-width:860px)').matches); } catch(e){} }
  phoneCheck(); window.addEventListener('resize', phoneCheck);
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function shuffle(a){ for (var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fmtT(s){ s = Math.max(0, Math.round(s)); var h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return (h ? h + ':' + (m<10?'0':'') : '') + m + ':' + (x<10?'0':'') + x; }
  function L(i){ return 'ABCD'[i]; }
  var CH = N.data, byKey = {}; CH.forEach(function(c){ byKey[c.key] = c; });
  var byTopic = {}; CH.forEach(function(c){ c.topics.forEach(function(t){ byTopic[t.id] = {c: c, t: t}; }); });

  /* ---------- maths text: the AI writes plain text with ^ and _; anything LaTeX-like that slips through is repaired ---------- */
  var GREEK = {alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',varepsilon:'ε',theta:'θ',lambda:'λ',mu:'μ',nu:'ν',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',phi:'φ',varphi:'φ',omega:'ω',eta:'η',kappa:'κ',chi:'χ',psi:'ψ',zeta:'ζ',xi:'ξ',
    Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Pi:'Π',Sigma:'Σ',Phi:'Φ',Omega:'Ω',Psi:'Ψ',
    times:'×',cdot:'·',div:'÷',pm:'±',mp:'∓',leq:'≤',le:'≤',geq:'≥',ge:'≥',neq:'≠',ne:'≠',approx:'≈',sim:'∼',propto:'∝',infty:'∞',to:'→',rightarrow:'→',Rightarrow:'⇒',leftarrow:'←',leftrightarrow:'↔',rightleftharpoons:'⇌',
    circ:'°',degree:'°',angle:'∠',perp:'⊥',parallel:'∥',sum:'Σ',int:'∫',partial:'∂',nabla:'∇',in:'∈',notin:'∉',subset:'⊂',cup:'∪',cap:'∩',forall:'∀',exists:'∃',therefore:'∴',because:'∵',ell:'ℓ',hbar:'ħ',
    quad:' ',qquad:'  ',left:'',right:'',displaystyle:'',limits:'',
    sin:'sin',cos:'cos',tan:'tan',cot:'cot',sec:'sec',csc:'cosec',log:'log',ln:'ln',exp:'exp',lim:'lim',max:'max',min:'min',arg:'arg'};
  function delatex(s){
    if (!/\\|\$/.test(s)) return s;
    s = s.replace(/\$\$?/g, '');
    for (var k = 0; k < 4; k++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, function(m, a, b){ return (a.length > 1 ? '(' + a + ')' : a) + '/' + (b.length > 1 ? '(' + b + ')' : b); });
    s = s.replace(/\\sqrt\s*\[(\d)\]\s*\{([^{}]*)\}/g, function(m, n, a){ return ({3:'∛',4:'∜'}[n] || n + '√') + '(' + a + ')'; })
         .replace(/\\sqrt\s*\{([^{}]*)\}/g, function(m, a){ return a.length > 1 ? '√(' + a + ')' : '√' + a; })
         .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|textbf|boldsymbol|bf|rm)\s*\{([^{}]*)\}/g, '$1')
         .replace(/\\hat\s*\{?([ijk])\}?/g, function(m, a){ return {i:'î',j:'ĵ',k:'k̂'}[a]; })
         .replace(/\\(?:vec|overrightarrow)\s*\{([^{}]*)\}/g, '$1⃗').replace(/\\(?:vec)\s*([A-Za-z])/g, '$1⃗')
         .replace(/\\(?:bar|overline)\s*\{([^{}]*)\}/g, '$1̄')
         .replace(/\^\s*\{?\\circ\}?/g, '°')
         .replace(/\\([A-Za-z]+)/g, function(m, w){ return GREEK[w] != null ? GREEK[w] : w; })
         .replace(/\\[,;:! ]/g, ' ').replace(/\\\\/g, ' ').replace(/\\([{}%&#_])/g, '$1');
    return s;
  }
  function repairEscapes(s){   /* JSON turns "\frac" into a form-feed + "rac", "\theta" into a tab + "heta": put the backslash back */
    return String(s).replace(/\f/g, '\\f').replace(/\x08/g, '\\b').replace(/\t(?=[a-z])/g, '\\t').replace(/\r(?=[a-z])/g, '\\r')
      .replace(/\n(?=(?:eq|eg|abla|u\b|ot|ewline|i\b|e\b|leq|geq|parallel)\b)/g, '\\n');
  }
  var EL1 = 'He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Mn|Fe|Co|Ni|Cu|Zn|Br|Ag|Ba|Hg|Pb|Sn|Cr|Ti|Au|Pt|H|B|C|N|O|F|P|S|K|I';
  var FORMULA = new RegExp('(^|[^A-Za-z0-9_&;])(\\d*)((?:(?:' + EL1 + ')\\d*){2,}|(?:H|O|N|Cl|F|Br|I)\\d)(?![A-Za-z0-9])', 'g');
  function chem(s){   /* C2H4 -> C₂H₄ style: only for runs of element symbols that contain a digit */
    return s.replace(FORMULA, function(m, pre, coef, f){ return /\d/.test(f) ? pre + coef + f.replace(/([A-Za-z])(\d+)/g, '$1<sub>$2</sub>') : m; });
  }
  function M(s){
    s = delatex(repairEscapes(s == null ? '' : s));
    s = s.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|\s)#{1,4}\s/g, '$1').replace(/`/g, '');
    s = chem(esc(s));
    s = s.replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>')
         .replace(/\^\(([^()]{1,12})\)/g, '<sup>$1</sup>')
         .replace(/\^([−\-+]?\d+(?:\.\d+)?|[A-Za-zα-ωΑ-Ω∞])/g, '<sup>$1</sup>')
         .replace(/([A-Za-zα-ωΑ-ΩΔ\)\]])_(\d+|[A-Za-zα-ω]+)/g, '$1<sub>$2</sub>')
         .replace(/(^|[\s(+\-−‑–=,:;×·])(\d{1,3})\/(\d{1,3})(?=$|[\s)+\-−‑–=,.;:×·iπ√]|[a-zA-Z](?![a-zA-Z]))/g, '$1<span class="fr"><sup>$2</sup>⁄<sub>$3</sub></span>')
         .replace(/\n/g, '<br>');
    return s;
  }
  function safeCalc(expr){       /* the AI's "calc" line: only numbers and + - * / ^ ( ) sqrt pi are allowed */
    if (!expr) return null;
    var e = String(expr).split('=')[0].replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt').replace(/π/g, 'pi').trim();
    if (!/^[\d\s.+\-*/^()]*(?:(?:sqrt|pi)[\d\s.+\-*/^()]*)*$/.test(e) || !/\d/.test(e)) return null;
    try { var v = Function('"use strict";return (' + e.replace(/\^/g, '**').replace(/sqrt/g, 'Math.sqrt').replace(/pi/g, 'Math.PI') + ')')(); return isFinite(v) ? v : null; } catch(err){ return null; }
  }

  /* ---------- notes: load a chapter file, unpack a topic page, cut it into sections ---------- */
  var pages = {}, chapLoads = {}, secMem = {};
  window.APEX_NOTES_CHAPTER = function(key, p){ Object.keys(p).forEach(function(id){ pages[id] = p[id]; }); };
  function loadChapter(c){
    if (chapLoads[c.key]) return chapLoads[c.key];
    return chapLoads[c.key] = new Promise(function(ok, no){
      var s = document.createElement('script'); s.src = 'notes/' + c.file + (PW.APEX_V ? '?v=' + PW.APEX_V : '');
      s.onload = function(){ s.remove(); ok(); };
      s.onerror = function(){ s.remove(); delete chapLoads[c.key]; no(new Error('The notes for ' + c.title + ' are missing.')); };
      document.head.appendChild(s);
    });
  }
  function unzip(b64){
    var bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  function clean(el){ return el.textContent.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim(); }
  function topicSections(tid){   /* -> [{id, title, points:[...], text}] */
    if (secMem[tid]) return secMem[tid];
    var h = byTopic[tid];
    return secMem[tid] = loadChapter(h.c).then(function(){
      if (!pages[tid]) throw new Error('topic missing');
      return unzip(pages[tid]);
    }).then(function(html){
      var doc = new DOMParser().parseFromString(html, 'text/html');
      return [].map.call(doc.querySelectorAll('section.sec'), function(sec){
        var h2 = sec.querySelector('h2'); var title = h2 ? clean(h2) : sec.id;
        var points = [].map.call(sec.querySelectorAll('h3'), function(h){ [].forEach.call(h.children, function(x){ x.insertAdjacentText('afterend', ' '); }); return clean(h).replace(/\s+/g, ' '); }).filter(Boolean).slice(0, 6);
        if (!points.length) points = [].map.call(sec.querySelectorAll('.def p, ul.pts li'), clean).map(function(t){ return t.split(/(?<=\.)\s/)[0]; }).slice(0, 3);
        sec.querySelectorAll('svg,button,script,style,.interactive,.try,.ctl,.readout,.slider,input,select,.sec-head small').forEach(function(x){ x.remove(); });
        [].forEach.call(sec.querySelectorAll('p,li,h3,h4,tr,div.def,div.formula,div.card,div.wex'), function(x){ x.insertAdjacentText('afterend', '\n'); });
        var text = clean(sec).replace(/^\d+\s*/, '');
        return {id: sec.id, title: title, points: points, text: text.slice(0, 1900)};
      }).filter(function(s){ return !SKIP_SEC.test(s.title) && s.text.length > 200; });
    }).catch(function(e){ delete secMem[tid]; throw e; });
  }

  /* ====================================================================================
     1. Builder
     ==================================================================================== */
  var ME = get('nvStudent', null) || {};
  var B = Object.assign({exam: ME.exam === 'NEET' ? 'NEET' : 'JEE Main', subjects: [], chapters: {}, minutes: 60, diff: ['medium'], types: ['mcq']}, get('nvMqPrefs', {}));
  var open = null, filter = '', insideOpen = {};
  function saveB(){ put('nvMqPrefs', B); }
  function exam(){ return EXAMS[B.exam]; }
  function chSel(k){ return B.chapters[k]; }          /* undefined, or {topics:[ids]} ([] = every topic) */
  function chTopics(k){ var s = chSel(k), c = byKey[k]; if (!s) return []; return s.topics.length ? s.topics : c.topics.map(function(t){ return t.id; }); }
  function fixB(){
    var ex = exam();
    B.subjects = B.subjects.filter(function(s){ return ex.subjects.indexOf(s) >= 0; });
    Object.keys(B.chapters).forEach(function(k){ if (!byKey[k] || B.subjects.indexOf(byKey[k].subject) < 0) delete B.chapters[k]; });
    B.types = B.types.filter(function(t){ return ex.types.indexOf(t) >= 0; }); if (!B.types.length) B.types = ['mcq'];
    if (!B.diff.length) B.diff = ['medium'];
  }

  /* the basic calculation: walk through the mix (levels in turn, every 5th question an integer one when both
     types are on, as in JEE Main) adding each question's minutes until the time is used up */
  function mixPlan(){
    var mix = [], used = 0, lv = LEVELS.filter(function(l){ return B.diff.indexOf(l) >= 0; });
    var both = B.types.length > 1, onlyInt = B.types[0] === 'integer' && !both;
    for (var i = 0; i < MAXQ; i++){
      var type = onlyInt ? 'integer' : (both && i % 5 === 4 ? 'integer' : 'mcq');
      var level = lv[i % lv.length], m = MIN[type][level];
      if (used + m > B.minutes + m / 2) break;
      used += m; mix.push({type: type, level: level, min: m});
    }
    return {mix: mix, minutes: used};
  }
  function chosenTopics(){   /* topics in paper order: subjects in exam order, chapters in book order */
    var out = [];
    exam().subjects.forEach(function(s){
      CH.forEach(function(c){ if (c.subject === s && chSel(c.key)) chTopics(c.key).forEach(function(id){ out.push(id); }); });
    });
    return out;
  }

  function builder(){
    fixB(); noFab(true);
    var ex = exam();
    app.innerHTML =
     '<header class="hero"><div><p class="eyebrow">Mixed quiz · made for you by the AI</p><h1>Build your own paper</h1>' +
     '<p class="lead">Pick what to test, how long and how hard. The AI writes every question from your notes, checks each one, and marks you the moment you finish.</p>' +
     '<div class="exam-pills" id="exams">' + Object.keys(EXAMS).map(function(e){ return '<button class="pill' + (e === B.exam ? ' on' : '') + '" data-e="' + e + '">' + e + '</button>'; }).join('') +
     '<button class="pill" disabled title="Coming later: written answers marked step by step, board style">State board · soon</button></div></div>' +
     '<div class="stack" aria-hidden="true"><div class="sheet-a"></div><div class="sheet-b" id="art"></div></div></header>' +
     '<div id="keyBox"></div>' +
     step(1, 'Pick your subjects', 'Tap one or more', '<div class="subjects" id="subjs"></div>') +
     step(2, 'Pick your chapters', 'Tap a chapter for all of it, or open › to choose topics', '<div class="ch-tools"><input id="chq" placeholder="Find a chapter…" value="' + esc(filter) + '"><span class="mk" id="chCount"></span><span style="flex:1"></span><button class="linkb" id="chNone">Clear all</button></div><div id="chList"></div>') +
     step(3, 'How long?', 'The number of questions follows from the time', '<div class="time-row"><div class="clockface"><i class="h" id="hh"></i><i class="m" id="mh"></i></div><div class="time-main"><p class="time-big" id="tBig"></p>' +
       '<input type="range" id="tRange" min="10" max="180" step="5" value="' + B.minutes + '"><div class="quick" id="tQuick">' + [15, 30, 45, 60, 90, 120, 180].map(function(m){ return '<button data-m="' + m + '">' + (m < 60 ? m + ' min' : (m / 60) + (m === 60 ? ' hour' : ' hours')) + '</button>'; }).join('') + '</div></div></div>') +
     step(4, 'How hard?', 'Pick one or mix them', '<div class="cards3" id="diffs">' +
       [['easy', 'Easy', 'One idea, a step or two'], ['medium', 'Medium', 'Two or three steps, like most of the paper'], ['hard', 'Hard', 'The toughest ' + B.exam + ' level']].map(function(d){
         return '<button class="tog" data-v="' + d[0] + '"><span class="tick">✓</span><span class="bars"><i></i><i></i><i></i></span><b>' + d[1] + '</b><span>' + d[2] + '</span></button>'; }).join('') + '</div>') +
     step(5, 'Type of questions', B.exam === 'NEET' ? 'NEET has only single-correct questions' : 'Pick one or both', '<div class="cards2" id="types">' +
       '<button class="tog" data-v="mcq"><span class="tick">✓</span><span class="ico">A B C D</span><b>Single correct</b><span>Four options, one right</span></button>' +
       '<button class="tog" data-v="integer"' + (ex.types.indexOf('integer') < 0 ? ' disabled' : '') + '><span class="tick">✓</span><span class="ico">1 2 3</span><b>Integer answer</b><span>Type a whole number</span></button></div>') +
     '<div class="dock"><div class="dock-in"><div class="dock-sum"><div class="dock-n" id="dN"></div><div class="blocks" id="dBlocks"></div><div class="why" id="dWhy"></div></div>' +
     '<button class="btn go big" id="makeBtn">Make my paper →</button></div></div>';
    [].forEach.call(app.querySelectorAll('#exams [data-e]'), function(b){ b.onclick = function(){ B.exam = b.dataset.e; saveB(); builder(); }; });
    var tr = $('tRange'); tr.oninput = function(){ B.minutes = +tr.value; saveB(); drawTime(); drawDock(); };
    [].forEach.call(app.querySelectorAll('#tQuick button'), function(b){ b.onclick = function(){ B.minutes = +b.dataset.m; tr.value = B.minutes; saveB(); drawTime(); drawDock(); }; });
    [].forEach.call(app.querySelectorAll('#diffs .tog'), function(b){ b.onclick = function(){ toggleArr(B.diff, b.dataset.v); saveB(); drawToggles(); drawDock(); }; });
    [].forEach.call(app.querySelectorAll('#types .tog'), function(b){ b.onclick = function(){ if (b.disabled) return; toggleArr(B.types, b.dataset.v); saveB(); drawToggles(); drawDock(); }; });
    $('chq').oninput = function(){ filter = this.value; drawChapters(); };
    $('chNone').onclick = function(){ B.chapters = {}; open = null; saveB(); drawChapters(); drawDock(); };
    $('makeBtn').onclick = startMaking;
    drawKey(); drawSubjects(); drawChapters(); drawTime(); drawToggles(); drawDock();
  }
  function step(n, h, sub, body){ return '<section class="step"><div class="step-h"><span class="sec-num sn' + n + '">' + n + '</span><div><h2>' + h + '</h2><small>' + sub + '</small></div></div>' + body + '</section>'; }
  function toggleArr(a, v){ var i = a.indexOf(v); if (i >= 0){ if (a.length > 1) a.splice(i, 1); } else a.push(v); }

  function drawKey(){
    var box = $('keyBox'); if (!box) return;
    if (aiKey()){ box.innerHTML = '<p class="keyok"><i></i>Your free AI key is saved in this browser. <button class="linkb" id="keyChange">Change it</button></p>'; $('keyChange').onclick = function(){ box.innerHTML = keyForm(); wireKey(); }; return; }
    box.innerHTML = keyForm(); wireKey();
  }
  function keyForm(){
    return '<div class="keycard"><h3>First, add your free AI key (one time)</h3>The AI that writes your paper runs on your own free Groq key. It costs nothing.' +
     '<ol><li>Open <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> and sign in (Google sign-in works).</li><li>Click <b>Create API Key</b>, give it any name, and copy it.</li><li>Paste it here. It is saved only in this browser and sent only to Groq.</li></ol>' +
     '<div class="row"><input type="password" id="keyIn" placeholder="Paste your key (gsk_…)" autocomplete="off" spellcheck="false"><button class="btn go" id="keySave">Save key</button></div><p class="mk" id="keyMsg" style="margin:8px 0 0"></p></div>';
  }
  function wireKey(){
    $('keySave').onclick = function(){
      var v = $('keyIn').value.trim();
      if (!/^gsk_\w{20,}$/.test(v)){ $('keyMsg').textContent = 'That does not look like a Groq key. Groq keys start with gsk_.'; return; }
      try { localStorage.setItem('nvAIKey', v); } catch(e){}
      drawKey(); drawDock();
    };
  }

  function drawSubjects(){
    var ex = exam();
    $('subjs').innerHTML = ex.subjects.map(function(s){
      var all = CH.filter(function(c){ return c.subject === s; }), n = all.filter(function(c){ return chSel(c.key); }).length;
      return '<button class="subj' + (B.subjects.indexOf(s) >= 0 ? ' on' : '') + '" data-s="' + s + '"><span class="tick">✓</span><span class="ic">' + SUBJ_IC[s] + '</span><b>' + s + '</b><span>' + (n ? n + ' chapter' + (n > 1 ? 's' : '') + ' picked' : all.length + ' chapters') + '</span></button>';
    }).join('');
    [].forEach.call(app.querySelectorAll('#subjs .subj'), function(b){ b.onclick = function(){
      var s = b.dataset.s, i = B.subjects.indexOf(s);
      if (i >= 0){ B.subjects.splice(i, 1); Object.keys(B.chapters).forEach(function(k){ if (byKey[k].subject === s) delete B.chapters[k]; }); }
      else B.subjects.push(s);
      saveB(); drawSubjects(); drawChapters(); drawDock();
    }; });
  }
  function drawChapters(){
    var box = $('chList'), q = filter.trim().toLowerCase();
    if (!B.subjects.length){ box.innerHTML = '<p class="mk">Pick a subject above to see its chapters.</p>'; $('chCount').textContent = ''; return; }
    var h = '';
    exam().subjects.forEach(function(s){
      if (B.subjects.indexOf(s) < 0) return;
      var groups = {};
      CH.forEach(function(c){ if (c.subject === s && (!q || c.title.toLowerCase().indexOf(q) >= 0 || c.topics.some(function(t){ return t.title.toLowerCase().indexOf(q) >= 0; }))) (groups[c.group] = groups[c.group] || []).push(c); });
      Object.keys(groups).forEach(function(g){
        h += '<div class="grp-h"><span class="dot c-' + s + '"></span>' + s + ' · ' + esc(g) + '</div><div class="chs">';
        groups[g].forEach(function(c){
          var sel = chSel(c.key), part = sel && sel.topics.length && sel.topics.length < c.topics.length;
          h += '<div class="ch' + (sel ? ' on' : '') + (part ? ' part' : '') + (open === c.key ? ' open' : '') + '" data-k="' + esc(c.key) + '">' +
            '<button class="pick"><span class="box">' + (part ? '–' : '✓') + '</span><span class="t">' + esc(c.title) + '<small>' + (part ? sel.topics.length + ' of ' + c.topics.length + ' topics' : c.topics.length + ' topics') + '</small></span></button>' +
            '<button class="more" title="Choose topics">' + (open === c.key ? '×' : '›') + '</button></div>';
          if (open === c.key) h += topicPanel(c);
        });
        h += '</div>';
      });
    });
    box.innerHTML = h || '<p class="mk">No chapter matches “' + esc(filter) + '”.</p>';
    var n = Object.keys(B.chapters).length; $('chCount').textContent = n ? n + ' picked' : '';
    [].forEach.call(box.querySelectorAll('.ch'), function(el){
      var k = el.dataset.k;
      el.querySelector('.pick').onclick = function(){ if (chSel(k)) delete B.chapters[k]; else B.chapters[k] = {topics: []}; saveB(); bump(el); drawChapters(); drawSubjects(); drawDock(); };
      el.querySelector('.more').onclick = function(){ open = open === k ? null : k; drawChapters(); };
    });
    var tp = box.querySelector('.topics');
    if (tp){   /* move the topic panel to just after the last card on the open chapter's row, whatever the column count */
      tp.style.display = 'none';
      var card = tp.previousElementSibling, last = card, top = card.offsetTop;
      for (var n = tp.nextElementSibling; n && n.offsetTop === top; n = n.nextElementSibling) last = n;
      if (last !== card) last.after(tp);
      tp.style.display = '';
      wireTopics(tp);
    }
  }
  function ask(title, lines, yes, no){   /* a pop-up in the notes look; resolves true for yes */
    return new Promise(function(done){
      var m = document.createElement('div'); m.className = 'mq-modal';
      m.innerHTML = '<div class="mq-card" role="dialog" aria-modal="true"><h3>' + esc(title) + '</h3>' + (lines.length ? '<ul>' + lines.map(function(l){ return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="mq-acts"><button class="btn ghost" data-a="0">' + esc(no || 'Not yet') + '</button><button class="btn go" data-a="1">' + esc(yes) + '</button></div></div>';
      app.appendChild(m);      /* inside .nv, where the notes colours are defined */
      requestAnimationFrame(function(){ m.classList.add('show'); });
      function end(v){ m.remove(); document.removeEventListener('keydown', key); done(v); }
      function key(e){ if (e.key === 'Escape') end(false); }
      document.addEventListener('keydown', key);
      m.onclick = function(e){ var b = e.target.closest('[data-a]'); if (b) end(b.dataset.a === '1'); else if (e.target === m) end(false); };
      m.querySelector('[data-a="1"]').focus();
    });
  }
  function bump(el){ el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  function topicPanel(c){
    var sel = chSel(c.key), ids = sel ? (sel.topics.length ? sel.topics : c.topics.map(function(t){ return t.id; })) : [];
    return '<div class="topics" data-k="' + esc(c.key) + '"><div class="topics-h"><b>' + esc(c.title) + '</b><span class="mk">' + c.topics.length + ' topics · open “What’s inside” to see the sections</span><span style="flex:1"></span>' +
      '<button class="linkb" data-all="1">All topics</button><button class="linkb" data-all="0">None</button></div>' +
      c.topics.map(function(t){ var on = ids.indexOf(t.id) >= 0;
        return '<div class="tp' + (on ? ' on' : '') + '" data-t="' + esc(t.id) + '"><div class="tp-row"><span class="tbox">✓</span><span class="tt">' + esc(t.title) + (t.min ? '<small>' + t.min + ' min read</small>' : '') + '</span>' +
          '<button class="in">' + (insideOpen[t.id] ? 'Hide' : 'What’s inside') + ' ▾</button></div>' + (insideOpen[t.id] ? '<div class="inside" data-in="' + esc(t.id) + '"><span class="dots">Opening the notes</span></div>' : '') + '</div>';
      }).join('') + '</div>';
  }
  function wireTopics(panel){
    var c = byKey[panel.dataset.k];
    function setTopics(ids){
      if (!ids.length) delete B.chapters[c.key];
      else B.chapters[c.key] = {topics: ids.length === c.topics.length ? [] : ids};
      saveB(); drawChapters(); drawSubjects(); drawDock();
    }
    [].forEach.call(panel.querySelectorAll('[data-all]'), function(b){ b.onclick = function(){ setTopics(b.dataset.all === '1' ? c.topics.map(function(t){ return t.id; }) : []); }; });
    [].forEach.call(panel.querySelectorAll('.tp'), function(row){
      var id = row.dataset.t;
      function flip(){ var ids = chTopics(c.key).slice(), i = ids.indexOf(id); if (i >= 0) ids.splice(i, 1); else ids.push(id); ids = c.topics.map(function(t){ return t.id; }).filter(function(x){ return ids.indexOf(x) >= 0; }); setTopics(ids); }
      row.querySelector('.tbox').onclick = flip; row.querySelector('.tt').onclick = flip;
      row.querySelector('.in').onclick = function(){ insideOpen[id] = !insideOpen[id]; drawChapters(); };
    });
    [].forEach.call(panel.querySelectorAll('[data-in]'), function(box){
      topicSections(box.dataset.in).then(function(secs){
        box.innerHTML = '<ol>' + secs.map(function(s){ return '<li><b>' + esc(s.title) + '</b>' + (s.points.length ? '<span>' + s.points.map(esc).join(' · ') + '</span>' : '') + '</li>'; }).join('') + '</ol>';
      }, function(e){ box.textContent = e.message; });
    });
  }
  function drawTime(){
    var m = B.minutes;
    $('tBig').innerHTML = (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60 ? m % 60 + ' min' : '') : m + ' min') + ' <small>for the whole paper</small>';
    $('mh').style.transform = 'rotate(' + (m % 60) * 6 + 'deg)'; $('hh').style.transform = 'rotate(' + (m / 60 * 30) + 'deg)';
    [].forEach.call(app.querySelectorAll('#tQuick button'), function(b){ b.classList.toggle('on', +b.dataset.m === m); });
  }
  function drawToggles(){
    [].forEach.call(app.querySelectorAll('#diffs .tog'), function(b){ b.classList.toggle('on', B.diff.indexOf(b.dataset.v) >= 0); });
    [].forEach.call(app.querySelectorAll('#types .tog'), function(b){ b.classList.toggle('on', B.types.indexOf(b.dataset.v) >= 0); });
  }
  var lastN = -1;
  function drawDock(){
    var p = mixPlan(), topics = chosenTopics(), n = p.mix.length;
    var why = !B.subjects.length ? 'Pick a subject to start.' : !topics.length ? 'Pick at least one chapter.' : !aiKey() ? 'Add your free AI key at the top first.' : '';
    var subjOf = topics.map(function(id){ return byTopic[id].c.subject; });
    var mins = Math.round(p.minutes);
    $('dN').innerHTML = n + ' questions<span class="dd"><i class="ddot"> · </i>' + (mins >= 60 ? Math.floor(mins / 60) + ' h' + (mins % 60 ? ' ' + mins % 60 + ' min' : '') : mins + ' min') + (topics.length ? ' · ' + topics.length + ' topic' + (topics.length > 1 ? 's' : '') : '') + '</span>' +
      (n === MAXQ ? ' <span class="mk">(the most per paper)</span>' : '');
    if (n !== lastN){ var d = $('dN'); d.classList.remove('bump'); void d.offsetWidth; d.classList.add('bump'); lastN = n; }
    $('dBlocks').innerHTML = p.mix.map(function(x, i){ var s = subjOf.length ? subjOf[Math.floor(i * subjOf.length / n)] : 'none'; return '<i class="c-' + s + ' l-' + x.level + '" style="animation-delay:' + (i * 12) + 'ms" title="' + x.level + ' · ' + (x.type === 'mcq' ? 'single correct' : 'integer') + '"></i>'; }).join('');
    $('dWhy').textContent = why;
    $('makeBtn').disabled = !!why;
    var art = $('art'); if (art) art.innerHTML = Array.apply(null, {length: 7}).map(function(_, i){ var on = i < Math.ceil(n / 4.3); return '<i style="width:' + (on ? 55 + (i * 37 % 40) : 30) + '%;background:' + (on ? 'var(--vio)' : 'var(--soft)') + '"></i>'; }).join('') + '<b>' + n + '</b>';
  }
  window.addEventListener('resize', function(){ if ($('chList')) drawChapters(); });

  /* ====================================================================================
     2. The paper plan and the AI pipeline
     ==================================================================================== */
  var P = null;               /* the current paper, saved in localStorage as nvMqPaper */
  function saveP(){ if (P) put('nvMqPaper', P); }

  async function startMaking(){
    var p = mixPlan(), topics = chosenTopics(); if (!p.mix.length || !topics.length) return;
    /* spread the questions over the topics: interleave so every chapter is hit before any topic repeats */
    var byCh = {}; topics.forEach(function(id){ var k = byTopic[id].c.key; (byCh[k] = byCh[k] || []).push(id); });
    Object.keys(byCh).forEach(function(k){ shuffle(byCh[k]); });
    var order = [], keys = Object.keys(byCh), more = true;
    for (var r = 0; more; r++){ more = false; keys.forEach(function(k){ if (byCh[k][r]){ order.push(byCh[k][r]); more = true; } }); }
    var mix = shuffle(p.mix.slice()), picked = [];
    for (var i = 0; i < mix.length; i++) picked.push(order[i % order.length]);
    var subjOrder = exam().subjects;
    var slots = picked.map(function(tid, i){ var h = byTopic[tid]; return {topicId: tid, topic: h.t.title, chKey: h.c.key, chapter: h.c.title, subject: h.c.subject, level: mix[i].level, type: mix[i].type, min: mix[i].min}; });
    slots.sort(function(a, b){ return subjOrder.indexOf(a.subject) - subjOrder.indexOf(b.subject) || CH.indexOf(byKey[a.chKey]) - CH.indexOf(byKey[b.chKey]); });
    slots.forEach(function(s, i){ s.n = i + 1; s.status = 'wait'; s.tries = 0; });
    P = {id: Date.now().toString(36), exam: B.exam, made: Date.now(), slots: slots, phase: 'making', ans: {}, idk: {}, mark: {}, work: {}, seen: {}, fb: {}, cur: 0};
    saveP(); making(); runPipeline();
  }

  /* ---------- Groq: one request, waiting out the free speed limit ---------- */
  var tokLog = [];             /* [time, tokens] over the last minute, to stay under 8,000 tokens a minute */
  function tokRecent(){ var t = Date.now() - 61000; tokLog = tokLog.filter(function(x){ return x[0] > t; }); return tokLog.reduce(function(a, x){ return a + x[1]; }, 0); }
  function waitFor(sec, say){ return new Promise(function(ok){ var end = Date.now() + sec * 1000; (function tick(){ var left = Math.ceil((end - Date.now()) / 1000); if (left <= 0) return ok(); say(left); setTimeout(tick, 400); })(); }); }
  function retryAfter(res, msg){
    var h = res && res.headers && +res.headers.get('retry-after'); if (h) return h + 1;
    var m = /try again in\s+(?:(\d+)m)?\s*([\d.]+)(ms|s)/i.exec(msg || '');
    if (m) return (m[1] ? +m[1] * 60 : 0) + (m[3] === 'ms' ? +m[2] / 1000 : +m[2]) + 1;
    return 20;
  }
  async function groq(body, estimate, say){
    var key = aiKey(); if (!key) throw new Error('nokey');
    while (tokLog.length && tokRecent() + estimate > 7600){ var oldest = tokLog[0][0]; await waitFor(Math.max(1, (oldest + 61000 - Date.now()) / 1000), function(s){ say('The free AI allows about 8,000 words a minute. Next batch in <b>' + s + ' s</b>'); }); }
    for (var attempt = 0; attempt < 6; attempt++){
      var res, data;
      try { res = await fetch(AI_API, {method: 'POST', headers: {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)}); }
      catch(e){ throw new Error(navigator.onLine === false ? 'You are offline. Connect to the internet and try again.' : 'Could not reach the AI. Check your internet, or a school network may be blocking api.groq.com.'); }
      try { data = await res.json(); } catch(e){ data = {}; }
      var msg = (data.error && data.error.message) || '';
      if (res.ok){ tokLog.push([Date.now(), (data.usage && data.usage.total_tokens) || estimate]); return data; }
      if (res.status === 401) throw new Error('Groq says your AI key is wrong or was deleted. Paste a working key below.');
      if (res.status === 429){
        if (/per day|RPD|TPD/i.test(msg)) throw new Error('Your free AI has used up today’s allowance (about 100 requests a day). It refills over the next hours. The questions already made are kept.');
        tokLog.push([Date.now(), 3000]);
        await waitFor(retryAfter(res, msg), function(s){ say('The free AI asked us to slow down. Trying again in <b>' + s + ' s</b>'); });
        continue;
      }
      if (res.status === 400 && /json|schema|validate/i.test(msg) && attempt < 2) continue;   /* the model broke the format: ask again */
      if (res.status >= 500 && attempt < 3){ await waitFor(5, function(s){ say('Groq is busy. Trying again in <b>' + s + ' s</b>'); }); continue; }
      throw new Error('The AI said: ' + (msg || ('error ' + res.status)));
    }
    throw new Error('The AI kept asking us to wait. Try again in a minute.');
  }

  var MATH_RULES = '\nHow to write maths (very important: the app shows your text directly to a student)\n' +
    '- Plain text with Unicode symbols: θ ω α β γ λ μ ρ σ π Δ Σ √ × · ÷ ± ≈ ≠ ≤ ≥ ∞ → ⇌ ° ∠ î ĵ k̂ z̄ ℝ ∈ ∪ ∩.\n' +
    '- Powers with ^ and subscripts with _: v^2, 10^{-3}, m s^{-1}, v_0, T_{top}, x_{max}. Use { } whenever the power or subscript is longer than one character.\n' +
    '- Fractions as a/b with brackets when needed: (1/2)mv^2, (u^2 sin 2θ)/g. Roots as √(2gh) or √3.\n' +
    '- Chemistry: CH_3COOH, H_2O(l), ΔH°, kJ mol^{-1}.\n' +
    '- NEVER use a backslash, LaTeX, $ signs, markdown (** or #), HTML or code. Never put JSON inside a field.';

  var GEN_SYS = 'You write exam questions for Indian students preparing for {exam}. You are careful and exact: a wrong answer key, or a question with two defensible answers, is the worst possible mistake.\n\n' +
    'You get a list of SLOTS. Each slot gives the subject, chapter, topic, one section of the student\'s notes (the syllabus for that question), a difficulty and a type. Write exactly one question per slot.\n\n' +
    'A good question\n' +
    '- Tests the idea of THAT section, at the level of the notes. Nothing the notes extract does not cover.\n' +
    '- Reads like a real exam paper: never mention "the notes", "the passage" or "the section". Do not ask to count facts or recall wording; ask the student to apply an idea or compute something.\n' +
    '- easy: one idea, one or two steps, about 1.5 minutes. medium: two or three steps or two ideas together, about 2.5 minutes. hard: the hardest {exam} level, several steps or a subtle trap, about 4 minutes, never beyond {exam}. A hard question must NOT be a one-formula plug-in (a single division of complex numbers, a single f(g(x)) value is medium at most): combine two ideas, add a condition to work out, or hide the trap a topper would catch.\n' +
    '- Self-contained, with every number and constant needed (for example "take g = 10 m/s^2"). No figures: describe every setup fully in words. Data must be consistent (check conservation laws hold for the numbers you give).\n' +
    '- The stem must not give the answer away.\n' +
    '- Avoid comparisons whose accepted answer differs between standard Indian textbooks (for example allyl vs tert-butyl carbocation, basicity of amines in water).\n' +
    '- Original wording, realistic numbers, arithmetic clean enough to do without a calculator.\n' +
    '- type mcq: exactly 4 options, exactly ONE correct. No other option may also be true or defensible (never offer both "inelastic" and "perfectly inelastic"). Each wrong option is the result of one specific student mistake. Never "none of these" or "all of these". Short options.\n' +
    '- type integer: NO options at all (options must be []). The answer is one whole number from 0 to 9999 that comes out exactly. Choose the unit so it is that small (for example "in kJ", "in MJ", "in cm") and say the unit in the question.\n\n' +
    'Before writing each question, solve it fully and check the answer a second way.\n\n' +
    'Fields\n- slot: the slot number.\n- q: the question.\n- options: 4 strings for mcq, [] for integer.\n- answer: "A", "B", "C" or "D" for mcq; the number as digits for integer.\n' +
    '- calc: when the answer is a number, a plain arithmetic expression that gives it using only numbers, + - * / ^, brackets, sqrt(), pi (example "0.5*2*4^2"); otherwise "".\n' +
    '- check: one short line: why the answer is right, and the mistake behind each wrong option.\n' + MATH_RULES;
  var GEN_SCHEMA = {type: 'object', additionalProperties: false, required: ['questions'], properties: {questions: {type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['slot', 'q', 'options', 'answer', 'calc', 'check'],
    properties: {slot: {type: 'integer'}, q: {type: 'string'}, options: {type: 'array', items: {type: 'string'}}, answer: {type: 'string'}, calc: {type: 'string'}, check: {type: 'string'}}}}}};

  var SOLVE_SYS = 'You are a strict senior {exam} examiner and a patient teacher. You get questions WITHOUT their answer key. For each one:\n' +
    '1. Solve it yourself, carefully, and check your answer a second way.\n' +
    '2. Review the question itself. Flag it if ANY of these hold: data missing or inconsistent, two options defensible, no option correct, a fact in the question is wrong, the accepted answer differs between standard Indian textbooks, or it is beyond {exam}. If you catch yourself picking the "intended" or "textbook" answer while another option could also be argued, that IS a flaw: say so. It is also a flaw if the answer can be read straight off the question with no thinking (for example the question lists the facts and only asks to count them).\n' +
    '3. Write a solution a class 11-12 student can follow alone.\n\n' +
    'Fields\n- slot: the slot number.\n- answer: "A"-"D" for mcq, the whole number as digits for integer. Your own answer.\n- flaw: "" if the question is sound, otherwise one short sentence saying what is wrong.\n' +
    '- idea: one sentence: the key idea or law that unlocks the question.\n- steps: 2 to 5 steps. Each has a short title (3-6 words, like "Write the energy equation") and work: the working for that step, one or two lines, with the numbers put in.\n' +
    '- result: the final answer with its unit, in one line.\n- trap: one sentence on the most tempting wrong answer and why it is wrong ("" if none).\n' + MATH_RULES;
  var SOLVE_SCHEMA = {type: 'object', additionalProperties: false, required: ['solutions'], properties: {solutions: {type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['slot', 'answer', 'flaw', 'idea', 'steps', 'result', 'trap'],
    properties: {slot: {type: 'integer'}, answer: {type: 'string'}, flaw: {type: 'string'}, idea: {type: 'string'},
      steps: {type: 'array', items: {type: 'object', additionalProperties: false, required: ['title', 'work'], properties: {title: {type: 'string'}, work: {type: 'string'}}}},
      result: {type: 'string'}, trap: {type: 'string'}}}}}};

  var FB_SYS = 'You are a kind, exact {exam} teacher. For each item you get a question, its correct answer and worked solution, and what the student did: their option or number, or "I don\'t know", and their rough working if they wrote any.\n' +
    'Say what most likely went wrong for THIS student, in 1-3 sentences, using their actual answer (for example "Option B is what you get if you forget the 1/2 in kinetic energy"). If they did not know how to start, name the first move. Then one short "next time" tip. Never just repeat the full solution.\n\n' +
    'Fields: slot, wrong (what went wrong), tip (next time).\n' + MATH_RULES;
  var FB_SCHEMA = {type: 'object', additionalProperties: false, required: ['items'], properties: {items: {type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['slot', 'wrong', 'tip'], properties: {slot: {type: 'integer'}, wrong: {type: 'string'}, tip: {type: 'string'}}}}}};

  function parseJSON(data){
    var c = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!c) throw new Error('empty');
    return JSON.parse(c.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  }

  /* make sure every slot has a notes section (picked at random from its topic, no section used twice) */
  async function attachSections(list){
    for (var i = 0; i < list.length; i++){
      var s = list[i]; if (s.section) continue;
      var secs = await Promise.race([topicSections(s.topicId), sleep(20000).then(function(){ throw new Error('Opening the notes for ' + s.topic + ' took too long. Try again.'); })]);
      var used = P.slots.filter(function(x){ return x.topicId === s.topicId && x.sid; }).map(function(x){ return x.sid; });
      var free = secs.filter(function(x){ return used.indexOf(x.id) < 0; }); if (!free.length) free = secs;
      if (!free.length) throw new Error('No notes text found for ' + s.topic);
      var pick = free[Math.floor(Math.random() * free.length)];
      s.sid = pick.id; s.section = pick.title; s.notes = pick.text;
    }
  }
  function slotText(s){
    return 'SLOT ' + s.n + '\nsubject: ' + s.subject + ' | chapter: ' + s.chapter + ' | topic: ' + s.topic + '\nsection: ' + s.section +
      '\ndifficulty: ' + s.level + ' | type: ' + (s.type === 'integer' ? 'integer (NO options; the answer is one whole number)' : 'mcq (4 options, one correct)') +
      (s.avoid ? '\nA previous question for this slot was rejected because: ' + s.avoid + ' Write a different, sound question.' : '') +
      '\nnotes extract:\n' + s.notes + '\n';
  }
  /* tidy and test what the writer returned; returns a reason string when the question must be thrown away */
  function vet(s, g){
    if (!g || !g.q) return 'no question came back';
    var raw = JSON.stringify(g);
    if (/\{\s*\\?"(q|slot|options)\\?"\s*:/.test(g.q + (g.options || []).join(' '))) return 'the text had JSON in it';
    if (/\b(?:according to|as per|stated in|from|in) the (?:notes|passage|section|text|table below)\b/i.test(g.q)) return 'the question mentioned the notes; write it like a real exam question';
    g.options = (g.options || []).map(function(o){ return String(o).replace(/^\s*\(?[A-Da-d][).:]\s+/, '').trim(); });
    if (g.options.length === 4 && g.options.every(function(o, i){ return new RegExp('^' + 'ABCD'[i] + '\\s+\\S', 'i').test(o); }))
      g.options = g.options.map(function(o){ return o.replace(/^[A-Da-d]\s+/, ''); });
    var ans = String(g.answer || '').trim().replace(/^\(?([A-Da-d])\)?\.?$/, '$1').toUpperCase();
    if (s.type === 'integer'){
      if (g.options.length){                       /* it wrote options for an integer slot: keep it only if the right option is a plain number */
        var k = 'ABCD'.indexOf(ans), num = k >= 0 ? /^\s*(-?\d+)\b/.exec(g.options[k]) : null;
        if (!num) return 'it wrote options for an integer question';
        ans = num[1]; g.options = [];
      }
      ans = ans.replace(/[^\d\-.]/g, '');
      if (!/^\d+$/.test(ans)) return 'the answer is not a whole number';
      if (+ans > 9999) return 'the answer ' + ans + ' is too big to type; use a unit that makes it 0 to 9999';
      var v = safeCalc(g.calc); if (v != null && Math.abs(v - +ans) > 0.5) return 'its own calculation gives ' + (Math.round(v * 100) / 100) + ', not ' + ans;
    } else {
      if (g.options.length !== 4) return 'it did not give exactly 4 options';
      if (new Set(g.options.map(function(o){ return o.toLowerCase(); })).size < 4) return 'two options were the same';
      if (!/^[ABCD]$/.test(ans)) return 'no clear answer letter';
      if (g.options.some(function(o){ return /^(none|all) of (these|the above)/i.test(o); })) return 'it used none/all of these';
    }
    s.q = g.q; s.options = g.options; s.answer = s.type === 'integer' ? +ans : 'ABCD'.indexOf(ans); s.check = g.check || '';
    return '';
  }
  function same(s, solved){
    var a = String(solved.answer || '').trim();
    if (s.type === 'integer') return +a.replace(/[^\d\-.]/g, '') === s.answer;
    return a.replace(/[^A-Da-d]/g, '').toUpperCase().charAt(0) === L(s.answer);
  }

  var running = false;
  async function runPipeline(){
    if (running || !P) return; running = true;
    var say = function(t){ var e = $('say'); if (e) e.innerHTML = t; };
    try {
      for (;;){
        var todo = P.slots.filter(function(s){ return s.status === 'wait' || s.status === 'redo'; });
        if (!todo.length) break;
        var batch = todo.slice(0, BATCH);
        say('Reading your notes for the next questions<span class="dots"></span>');
        await attachSections(batch);
        batch.forEach(function(s){ s.status = 'writing'; }); saveP(); drawMaking();
        say('Writing questions <b>' + batch.map(function(s){ return s.n; }).join(', ') + '</b> from your notes<span class="dots"></span>');
        var est = 800 + batch.length * 1200;
        var data = await groq({model: AI_MODEL, temperature: 0.7, reasoning_effort: 'medium', max_completion_tokens: 1200 + batch.length * 900,
          messages: [{role: 'system', content: GEN_SYS.replace(/\{exam\}/g, P.exam)}, {role: 'user', content: batch.map(slotText).join('\n')}],
          response_format: {type: 'json_schema', json_schema: {name: 'questions', strict: true, schema: GEN_SCHEMA}}}, est, say);
        var got = {}; try { parseJSON(data).questions.forEach(function(g){ got[g.slot] = g; }); } catch(e){}
        var toCheck = [];
        batch.forEach(function(s){ var why = vet(s, got[s.n]); if (why) reject(s, why); else { s.status = 'checking'; toCheck.push(s); } });
        saveP(); drawMaking();
        if (toCheck.length){
          say('Checking questions <b>' + toCheck.map(function(s){ return s.n; }).join(', ') + '</b>: a second AI solves them without the answers<span class="dots"></span>');
          var user = toCheck.map(function(s){ return 'SLOT ' + s.n + ' (' + s.type + ')\n' + s.q + s.options.map(function(o, i){ return '\n(' + L(i) + ') ' + o; }).join(''); }).join('\n\n');
          var d2 = await groq({model: AI_MODEL, temperature: 0.2, reasoning_effort: 'medium', max_completion_tokens: 1200 + toCheck.length * 900,
            messages: [{role: 'system', content: SOLVE_SYS.replace(/\{exam\}/g, P.exam)}, {role: 'user', content: user}],
            response_format: {type: 'json_schema', json_schema: {name: 'solutions', strict: true, schema: SOLVE_SCHEMA}}}, 300 + toCheck.length * 1000, say);
          var sol = {}; try { parseJSON(d2).solutions.forEach(function(x){ sol[x.slot] = x; }); } catch(e){}
          toCheck.forEach(function(s){
            var x = sol[s.n];
            if (!x) return reject(s, 'the checker did not answer');
            if (x.flaw) return reject(s, 'the checker found a problem: ' + x.flaw);
            if (!same(s, x)) return reject(s, 'the checker got ' + x.answer + ' but the key said ' + (s.type === 'integer' ? s.answer : L(s.answer)));
            var talk = [x.idea, x.result, x.trap].concat((x.steps || []).map(function(t){ return t.work; })).join(' ');
            if (/intended answer|less obvious|arguabl|could also be|also (?:be )?(?:correct|true|right|valid)|ambiguous|debatable|slightly (?:non-)?spontaneous/i.test(talk)) return reject(s, 'the checker was not sure only one option is right');
            s.sol = {idea: x.idea, steps: x.steps || [], result: x.result, trap: x.trap};
            s.status = 'ready'; delete s.notes; delete s.avoid;
          });
        }
        saveP(); drawMaking(); if (P.phase === 'test') drawTest();
      }
      say(P.slots.some(function(s){ return s.status === 'dropped'; }) ? 'Done. A question that failed the check twice was left out, and the time was cut to match.' : 'All questions written and checked.');
    } catch(e){
      var msg = e.message === 'nokey' ? 'Add your free AI key first.' : e.message;
      P.error = msg; saveP();
      say('Stopped.'); showErr();
      P.slots.forEach(function(s){ if (s.status === 'writing' || s.status === 'checking') s.status = 'wait'; });
      saveP(); drawMaking(); if (P.phase === 'test') drawTest();
    }
    running = false;
    if (P && P.phase === 'making') drawMaking();
  }
  function reject(s, why){
    s.tries++; delete s.q; delete s.options; delete s.answer;
    if (s.tries >= 2){ s.status = 'dropped'; delete s.notes; }
    else { s.status = 'redo'; s.avoid = why; delete s.section; delete s.sid; delete s.notes; }   /* the retry uses another section of the topic */
  }

  /* ====================================================================================
     3. The making screen
     ==================================================================================== */
  var FUN = ['Reading your notes like a topper the night before', 'Making the wrong options tempting (sorry)', 'Asking a second AI to solve them blind', 'Throwing out anything with two right answers', 'Choosing numbers that work without a calculator', 'Making sure every question has one right answer'];
  var funI = 0, funT;
  function making(){
    noFab(true);
    app.innerHTML = '<div class="make"><p class="eyebrow">Your ' + esc(P.exam) + ' paper</p><h2>Writing your paper</h2>' +
      '<p class="mk">Each question is written from your notes, then solved by a second AI that has not seen the answer. Only questions where both agree are kept.</p>' +
      '<div class="meter"><i id="meter"></i></div><p class="say" id="say">Getting ready<span class="dots"></span></p><p class="mk" id="fun"></p>' +
      '<div class="err hide" id="makeErr"></div><div class="qgrid" id="qgrid"></div>' +
      '<div class="make-acts"><button class="btn ghost" id="mkBack">← Change the paper</button><span class="sp"></span><span class="mk" id="mkNote"></span><button class="btn go big" id="mkStart" disabled>Start the test</button></div></div>';
    $('mkBack').onclick = function(){ ask('Throw this paper away?', ['The questions written so far are lost, and you go back to your choices.'], 'Yes, go back', 'Keep it').then(function(y){ if (y){ P = null; localStorage.removeItem('nvMqPaper'); clearInterval(funT); builder(); } }); };
    $('mkStart').onclick = startTest;
    showErr();
    clearInterval(funT); funT = setInterval(function(){ var f = $('fun'); if (!f) return clearInterval(funT); f.textContent = FUN[funI++ % FUN.length] + '…'; }, 3500);
    drawMaking();
  }
  function showErr(){       /* the error box on the making screen: try again, or fix the key right here */
    var box = $('makeErr'); if (!box || !P) return;
    if (!P.error){ box.classList.add('hide'); return; }
    clearInterval(funT); if ($('fun')) $('fun').textContent = '';
    var keyBad = /AI key/.test(P.error);
    box.innerHTML = esc(P.error) + (keyBad ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0"><input type="password" id="keyIn2" class="int" style="flex:1;min-width:200px;font-size:15px" placeholder="Paste your key (gsk_…)" autocomplete="off" spellcheck="false"><button class="btn go" id="mkRetry">Save and try again</button></div>'
      : ' <button class="linkb" id="mkRetry">Try again</button>');
    box.classList.remove('hide');
    $('mkRetry').onclick = function(){
      var k = $('keyIn2');
      if (k){ var v = k.value.trim(); if (!/^gsk_\w{20,}$/.test(v)){ k.value = ''; k.placeholder = 'Groq keys start with gsk_'; k.focus(); return; } try { localStorage.setItem('nvAIKey', v); } catch(e){} }
      P.error = null; saveP(); box.classList.add('hide'); making(); runPipeline();
    };
  }
  function drawMaking(){
    var g = $('qgrid'); if (!g || P.phase !== 'making') return;
    var S = P.slots, ready = S.filter(function(s){ return s.status === 'ready'; }).length, dropped = S.filter(function(s){ return s.status === 'dropped'; }).length;
    var live = S.length - dropped;
    g.innerHTML = S.map(function(s){ return '<div class="qb ' + s.status + '"><span class="n">Q' + s.n + '</span><span class="st"></span><div class="tp2">' + esc(s.topic) + '</div><span class="sw c-' + s.subject + '"></span></div>'; }).join('');
    $('meter').style.width = Math.round(100 * (ready + dropped) / S.length) + '%';
    var first = Math.min(BATCH, live), can = ready >= first && ready > 0;
    var btn = $('mkStart'); btn.disabled = !can;
    btn.textContent = ready === live ? 'Start the test →' : 'Start now (' + ready + ' ready) →';
    $('mkNote').textContent = ready === live ? '' : can ? 'The rest keep coming while you work.' : '';
  }

  /* ====================================================================================
     4. The test
     ==================================================================================== */
  var tick;
  function live(){ return P.slots.filter(function(s){ return s.status !== 'dropped'; }); }
  function duration(){ return live().reduce(function(a, s){ return a + s.min; }, 0) * 60; }
  function left(){ return duration() - (Date.now() - P.started) / 1000; }
  function startTest(){ P.phase = 'test'; P.started = Date.now(); P.cur = 0; P.seen = {}; saveP(); clearInterval(funT); test(); }
  function test(){
    var subs = []; P.slots.forEach(function(s){ if (subs.indexOf(s.subject) < 0) subs.push(s.subject); });
    app.innerHTML = '<div class="bar"><div class="tabs" id="tabs"></div><span class="tclock" id="tclock"></span><button class="btn yel" id="sub">Submit</button></div>' +
      '<div class="exam"><div id="qbox"></div><aside class="pal"><h4 id="palh"></h4><div class="grid" id="grid"></div>' +
      '<ul class="key"><li><i style="background:#C9F3E8;border-color:#0FA986"></i>Answered</li><li><i style="background:#E7DFD0;border-color:#8a8170"></i>I don’t know</li><li><i style="background:#ECE7FF;border-color:#6A4CF5"></i>Marked to come back</li><li><i style="background:#FFD3E2;border-color:#E33A77"></i>Seen, not answered</li><li><i style="border-color:var(--soft);border-style:dashed"></i>Still being written</li></ul>' +
      '<p class="mk" id="count" style="margin:12px 0 0"></p></aside></div>';
    $('sub').onclick = askSubmit; noFab(true);
    clearInterval(tick); tick = setInterval(clock, 1000); clock();
    if (!running && P.slots.some(function(s){ return s.status === 'wait' || s.status === 'redo'; })) runPipeline();
    drawTest();
  }
  function clock(){ var c = $('tclock'); if (!c) return; var s = left(); if (s <= 0){ finish(); return; } c.textContent = fmtT(s); c.className = 'tclock' + (s < 300 ? ' low' : ''); }
  function drawTest(){
    if (!P || P.phase !== 'test' || !$('qbox')) return;
    var S = P.slots, i = P.cur; if (S[i].status === 'dropped'){ var nx = S.findIndex(function(s){ return s.status !== 'dropped'; }); P.cur = i = nx; }
    var s = S[i], sub = s.subject;
    P.seen[i] = 1;
    var subs = []; S.forEach(function(x){ if (subs.indexOf(x.subject) < 0 && x.status !== 'dropped') subs.push(x.subject); });
    $('tabs').innerHTML = subs.map(function(x){ var j = S.findIndex(function(y){ return y.subject === x && y.status !== 'dropped'; }); return '<button class="tab' + (x === sub ? ' on' : '') + '" data-j="' + j + '">' + x + '</button>'; }).join('');
    $('palh').textContent = sub;
    $('grid').innerHTML = S.map(function(x, j){
      if (x.subject !== sub || x.status === 'dropped') return '';
      var c = 'pq' + (x.status !== 'ready' ? ' notyet' : P.ans[j] != null ? ' ans' : P.idk[j] ? ' idk' : P.seen[j] ? ' seen' : '') + (P.mark[j] ? ' mark' : '') + (j === i ? ' cur' : '');
      return '<button class="' + c + '" data-j="' + j + '">' + x.n + '</button>';
    }).join('');
    var L2 = live(), nAns = L2.filter(function(x){ return P.ans[S.indexOf(x)] != null; }).length;
    $('count').textContent = nAns + ' of ' + L2.length + ' answered · ' + Object.keys(P.idk).length + ' don’t know · ' + Object.keys(P.mark).length + ' marked';
    var head = '<div class="qmeta"><span class="q-n">Question ' + s.n + '</span><span class="lvl ' + s.level + '">' + s.level + '</span><span class="mk">' + esc(s.subject) + ' · ' + esc(s.topic) + ' · ' + (s.type === 'mcq' ? 'Single correct' : 'Integer answer') + ' · +4 / −1</span></div>';
    var body;
    if (s.status !== 'ready'){
      body = '<div class="wait-q">This question is still being written and checked<span class="dots"></span><br><span class="mk">Carry on with another one; it will appear here by itself.</span></div>';
    } else if (s.type === 'mcq'){
      body = '<div class="q-t">' + M(s.q) + '</div><div class="opts">' + s.options.map(function(o, k){ return '<button class="opt' + (P.ans[i] === k ? ' sel' : '') + '" data-k="' + k + '"><b>' + L(k) + '</b>' + M(o) + '</button>'; }).join('') + '</div>';
    } else {
      body = '<div class="q-t">' + M(s.q) + '</div><input class="int" id="int" inputmode="numeric" placeholder="Your answer" value="' + (P.ans[i] != null ? P.ans[i] : '') + '">' +
        '<textarea class="work" id="work" placeholder="Optional: how far did you get? Write your steps or where you got stuck. The AI uses this to explain your mistake.">' + esc(P.work[i] || '') + '</textarea>';
    }
    if (P.idk[i]) body += '<p class="idk-on">You marked this “I don’t know”. It scores 0, and you can still answer it before you submit.</p>';
    $('qbox').innerHTML = '<div class="q">' + head + body + '<div class="acts"><button class="btn ghost" id="prev">← Previous</button>' +
      (s.status === 'ready' ? '<button class="btn ghost" id="idk">' + (P.idk[i] ? 'I’ll answer it' : 'I don’t know') + '</button><button class="btn ghost" id="clr">Clear</button><button class="btn ghost" id="mrk">' + (P.mark[i] ? 'Unmark' : 'Mark to come back') + '</button>' : '') +
      '<span class="sp"></span><button class="btn go" id="next">Save &amp; next →</button></div></div>';
    [].forEach.call(app.querySelectorAll('[data-j]'), function(b){ b.onclick = function(){ keep(); go(+b.dataset.j); }; });
    [].forEach.call(app.querySelectorAll('.opt[data-k]'), function(b){ b.onclick = function(){ P.ans[i] = +b.dataset.k; delete P.idk[i]; saveP(); drawTest(); }; });
    $('prev').onclick = function(){ keep(); go(nextIdx(-1)); };
    $('next').onclick = function(){ keep(); go(nextIdx(1)); };
    if ($('idk')) $('idk').onclick = function(){ keep(); if (P.idk[i]) delete P.idk[i]; else { P.idk[i] = 1; delete P.ans[i]; } saveP(); if (P.idk[i]) go(nextIdx(1)); else drawTest(); };
    if ($('clr')) $('clr').onclick = function(){ delete P.ans[i]; delete P.idk[i]; var w = $('int'); if (w) w.value = ''; saveP(); drawTest(); };
    if ($('mrk')) $('mrk').onclick = function(){ keep(); if (P.mark[i]) delete P.mark[i]; else P.mark[i] = 1; saveP(); drawTest(); };
    var inp = $('int'); if (inp){ inp.oninput = function(){ inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 7); }; inp.onkeydown = function(e){ if (e.key === 'Enter') $('next').click(); }; }
  }
  function nextIdx(d){ var S = P.slots, j = P.cur; do { j += d; } while (j >= 0 && j < S.length && S[j].status === 'dropped'); return j < 0 || j >= S.length ? P.cur : j; }
  function keep(){
    var i = P.cur, inp = $('int'), w = $('work');
    if (inp){ if (inp.value === '') delete P.ans[i]; else { P.ans[i] = parseInt(inp.value, 10); delete P.idk[i]; } }
    if (w){ if (w.value.trim()) P.work[i] = w.value.trim().slice(0, 1500); else delete P.work[i]; }
    saveP();
  }
  function go(j){ P.cur = j; saveP(); drawTest(); window.scrollTo({top: 0}); }
  function askSubmit(){
    keep();
    var L2 = live(), S = P.slots, blank = 0, idk = 0, marked = 0, notyet = 0;
    L2.forEach(function(s){ var j = S.indexOf(s); if (s.status !== 'ready') notyet++; else if (P.idk[j]) idk++; else if (P.ans[j] == null) blank++; if (P.mark[j]) marked++; });
    var lines = [];
    if (marked) lines.push(marked + ' marked to come back');
    if (blank) lines.push(blank + ' not answered');
    if (idk) lines.push(idk + ' “I don’t know”');
    if (notyet) lines.push(notyet + ' still being written (left out of your score)');
    ask('Submit your paper now?', lines, 'Submit', 'Keep going').then(function(y){ if (y && P && P.phase === 'test') finish(); });
  }

  /* ====================================================================================
     5. Results, solutions and "explain my mistake"
     ==================================================================================== */
  function finish(){
    if (P.phase === 'test') keep();
    clearInterval(tick);
    P.phase = 'done'; P.ended = P.ended || Math.min(Date.now(), P.started + duration() * 1000);
    P.slots.forEach(function(s){ if (s.status !== 'ready' && s.status !== 'dropped'){ s.status = 'dropped'; s.late = 1; } });
    var r = tally(); var hist = get('nvMqHistory', []);
    hist.unshift({id: P.id, when: P.ended, exam: P.exam, marks: r.tot, max: r.max, n: r.n, chapters: unique(P.slots.map(function(s){ return s.chapter; }))});
    put('nvMqHistory', hist.slice(0, 50));
    saveP(); results('all');
    if (live().length <= 10) explain(mistakes());      /* short paper: the AI looks at every mistake straight away */
  }
  function unique(a){ return a.filter(function(x, i){ return a.indexOf(x) === i; }); }
  function state(j){ var s = P.slots[j]; if (P.ans[j] == null) return P.idk[j] ? 'idk' : 'skip'; return P.ans[j] === s.answer ? 'ok' : 'no'; }
  function tally(){
    var r = {tot: 0, ok: 0, no: 0, idk: 0, skip: 0, n: 0, max: 0, bySubj: {}, byTopic: {}};
    P.slots.forEach(function(s, j){
      if (s.status !== 'ready') return;
      var st = state(j), m = st === 'ok' ? 4 : st === 'no' ? -1 : 0;
      r.n++; r.max += 4; r.tot += m; r[st]++;
      var a = r.bySubj[s.subject] = r.bySubj[s.subject] || {m: 0, ok: 0, no: 0, idk: 0, skip: 0, n: 0}; a.m += m; a[st]++; a.n++;
      var t = r.byTopic[s.topicId] = r.byTopic[s.topicId] || {s: s, ok: 0, n: 0, secs: []}; t.n++; if (st === 'ok') t.ok++; else t.secs.push(s.section);
    });
    return r;
  }
  function mistakes(){ return P.slots.map(function(s, j){ return j; }).filter(function(j){ var st = state(j); return P.slots[j].status === 'ready' && (st === 'no' || st === 'idk' || (st === 'skip' && P.work[j])); }); }
  function results(view){
    noFab(false);
    var r = tally(), used = (P.ended - P.started) / 1000, frac = r.max ? r.tot / r.max : 0;
    var h = '<header class="hero"><div><p class="eyebrow">Your result · ' + esc(P.exam) + ' mixed quiz</p><h1>' + r.tot + ' / ' + r.max + '</h1><p class="lead">' + verdict(frac) + '</p>' +
      '<div class="exam-pills"><button class="pill" id="newP">Make another paper</button><button class="pill" id="sameP">Same choices, new questions</button></div></div></header>' +
      '<div class="score-card"><div class="sc big"><div class="n">' + r.tot + '</div><div class="l">Marks</div></div><div class="sc"><div class="n">' + r.ok + '</div><div class="l">Right (+' + r.ok * 4 + ')</div></div>' +
      '<div class="sc"><div class="n">' + r.no + '</div><div class="l">Wrong (−' + r.no + ')</div></div><div class="sc"><div class="n">' + (r.idk + r.skip) + '</div><div class="l">Don’t know / blank</div></div></div>' +
      '<p class="mk">Time used: ' + fmtT(used) + ' of ' + fmtT(duration()) + '. Marking: +4 right, −1 wrong, 0 for “I don’t know” or blank.' + (P.slots.some(function(s){ return s.status === 'dropped'; }) ? ' Questions that failed the AI check were left out and do not count.' : '') + '</p>' +
      '<h2 class="sec">What to revise</h2><table class="tb"><tr><th>Topic</th><th>Score</th><th>Go back to</th></tr>' +
      Object.keys(r.byTopic).map(function(id){ var t = r.byTopic[id], cls = t.ok === t.n ? 'st-ok' : t.ok ? 'st-mid' : 'st-no';
        return '<tr><td><b>' + esc(t.s.topic) + '</b><br><span class="mk">' + esc(t.s.subject) + ' · ' + esc(t.s.chapter) + '</span></td><td class="' + cls + '">' + t.ok + ' / ' + t.n + '</td><td>' +
          (t.secs.length ? '<a href="t/' + encodeURIComponent(id) + '">' + unique(t.secs).map(esc).join('<br>') + '</a>' : '<span class="st-ok">All right</span>') + '</td></tr>'; }).join('') + '</table>' +
      '<h2 class="sec">Every question, with the full solution</h2><div class="filt">' +
      [['all', 'All'], ['no', 'Wrong'], ['idk', 'Don’t know / blank'], ['ok', 'Right']].map(function(f){ return '<button class="tab' + (view === f[0] ? ' on' : '') + '" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
    var mis = mistakes();
    if (mis.length && live().length > 10) h += '<p class="mk" style="margin:-4px 0 14px">Want the AI to look at your own mistakes? Press <b>Explain my mistake</b> on any question; it explains up to 4 at once to save your free AI.</p>';
    P.slots.forEach(function(s, j){
      if (s.status !== 'ready') return;
      var st = state(j), grp = st === 'skip' ? 'idk' : st;
      if (view !== 'all' && view !== grp) return;
      var badge = {ok: '<span class="res ok">Right +4</span>', no: '<span class="res no">Wrong −1</span>', idk: '<span class="res skip">Didn’t know 0</span>', skip: '<span class="res skip">Blank 0</span>'}[st];
      var body = s.type === 'mcq' ? '<div class="opts">' + s.options.map(function(o, k){ var c = k === s.answer ? ' right' : (k === P.ans[j] ? ' wrong' : ''); return '<button class="opt' + c + '" disabled><b>' + L(k) + '</b>' + M(o) + '</button>'; }).join('') + '</div>'
        : '<p class="yours">Your answer: <b>' + (P.ans[j] == null ? '—' : P.ans[j]) + '</b> · Correct answer: <b>' + s.answer + '</b></p>' + (P.work[j] ? '<p class="mk">Your working: ' + esc(P.work[j]) + '</p>' : '');
      var so = s.sol || {};
      var sol = '<div class="sol"><p class="idea"><span>Key idea</span>' + M(so.idea) + '</p><ol>' + (so.steps || []).map(function(x){ return '<li><b>' + M(x.title) + '</b><div>' + M(x.work) + '</div></li>'; }).join('') + '</ol>' +
        '<p class="result">Answer: ' + M(so.result) + '</p>' + (so.trap ? '<p class="trap"><b>The trap:</b> ' + M(so.trap) + '</p>' : '') + '</div>';
      var fb = P.fb[j];
      var fbh = fb === 'wait' ? '<div class="fb"><span class="dots">The AI is looking at your answer</span></div>'
        : fb && fb.wrong ? '<div class="fb"><b>What went wrong for you:</b> ' + M(fb.wrong) + '<br><b>Next time:</b> ' + M(fb.tip) + '</div>'
        : fb && fb.err ? '<div class="fb">' + esc(fb.err) + '</div><button class="btn ghost fbbtn" data-fb="' + j + '">Try again</button>'
        : mis.indexOf(j) >= 0 ? '<button class="btn ghost fbbtn" data-fb="' + j + '">Explain my mistake</button>' : '';
      h += '<div class="q rev"><div class="qmeta"><span class="q-n">Question ' + s.n + '</span>' + badge + '<span class="lvl ' + s.level + '">' + s.level + '</span><span class="mk">' + esc(s.subject) + ' · ' + esc(s.topic) + ' · <a href="t/' + encodeURIComponent(s.topicId) + '">notes: ' + esc(s.section) + '</a></span></div>' +
        '<div class="q-t">' + M(s.q) + '</div>' + body + sol + fbh + '<p class="flagnote">Made by the AI and checked by a second AI. If something looks wrong, tell your teacher.</p></div>';
    });
    app.innerHTML = h;
    [].forEach.call(app.querySelectorAll('[data-v]'), function(b){ b.onclick = function(){ results(b.dataset.v); }; });
    [].forEach.call(app.querySelectorAll('[data-fb]'), function(b){ b.onclick = function(){ queueFb(+b.dataset.fb); }; });
    $('newP').onclick = function(){ P = null; localStorage.removeItem('nvMqPaper'); builder(); window.scrollTo({top: 0}); };
    $('sameP').onclick = function(){ P = null; localStorage.removeItem('nvMqPaper'); startMaking(); window.scrollTo({top: 0}); };
  }
  function verdict(f){
    if (f >= .75) return 'Excellent. You really know these topics.';
    if (f >= .5) return 'Good. The table below shows exactly which sections to look at again.';
    if (f >= .25) return 'A fair start. Go back to the sections listed below, then try a new paper.';
    return 'These topics need more work. Read the solutions below, revise the sections listed, and try again.';
  }
  var fbQueue = [], fbTimer;
  function queueFb(j){ if (fbQueue.indexOf(j) < 0) fbQueue.push(j); P.fb[j] = 'wait'; redraw(); clearTimeout(fbTimer); fbTimer = setTimeout(function(){ var b = fbQueue.splice(0, 4); explain(b); }, 1500); }
  function redraw(){ var on = app.querySelector('.filt .tab.on'); results(on ? on.dataset.v : 'all'); }
  async function explain(list){
    if (!list.length) return;
    for (var k = 0; k < list.length; k += 4){
      var part = list.slice(k, k + 4);
      part.forEach(function(j){ P.fb[j] = 'wait'; }); redraw();
      var user = part.map(function(j){ var s = P.slots[j];
        var did = P.ans[j] != null ? (s.type === 'mcq' ? 'chose (' + L(P.ans[j]) + ') ' + s.options[P.ans[j]] : 'answered ' + P.ans[j]) : P.idk[j] ? 'said "I don\'t know"' : 'left it blank';
        return 'SLOT ' + s.n + '\nQuestion: ' + s.q + s.options.map(function(o, i){ return '\n(' + L(i) + ') ' + o; }).join('') +
          '\nCorrect answer: ' + (s.type === 'mcq' ? '(' + L(s.answer) + ') ' + s.options[s.answer] : s.answer) +
          '\nSolution: ' + (s.sol ? s.sol.idea + ' ' + s.sol.steps.map(function(x){ return x.title + ': ' + x.work; }).join(' ') : '') +
          '\nThe student ' + did + '.' + (P.work[j] ? '\nTheir rough working: ' + P.work[j] : ''); }).join('\n\n');
      try {
        var d = await groq({model: AI_MODEL, temperature: 0.3, reasoning_effort: 'low', max_completion_tokens: 600 + part.length * 350,
          messages: [{role: 'system', content: FB_SYS.replace(/\{exam\}/g, P.exam)}, {role: 'user', content: user}],
          response_format: {type: 'json_schema', json_schema: {name: 'feedback', strict: true, schema: FB_SCHEMA}}}, 600 + part.length * 700, function(){});
        var got = {}; parseJSON(d).items.forEach(function(x){ got[x.slot] = x; });
        part.forEach(function(j){ var x = got[P.slots[j].n]; P.fb[j] = x ? {wrong: x.wrong, tip: String(x.tip).replace(/^\s*next time[,:]?\s*/i, '').replace(/^./, function(c){ return c.toUpperCase(); })} : {err: 'The AI did not answer for this one. Try again later.'}; });
      } catch(e){
        var em = /AI key/.test(e.message) ? 'Your free AI key did not work, so the AI could not look at this answer. Fix the key on the “Make another paper” screen, then press Try again.' : e.message;
        part.forEach(function(j){ P.fb[j] = {err: em}; });
      }
      saveP(); if (P.phase === 'done') redraw();
    }
  }

  /* ---------- start: carry on with a paper in progress, or show the builder ---------- */
  P = get('nvMqPaper', null);
  if (P && P.phase === 'making'){ P.error = null; P.slots.forEach(function(s){ if (s.status === 'writing' || s.status === 'checking') s.status = s.tries ? 'redo' : 'wait'; }); making(); runPipeline(); }
  else if (P && P.phase === 'test'){ if (left() <= 0) finish(); else { P.slots.forEach(function(s){ if (s.status === 'writing' || s.status === 'checking') s.status = 'wait'; }); test(); } }
  else if (P && P.phase === 'done'){ Object.keys(P.fb).forEach(function(j){ if (P.fb[j] === 'wait') delete P.fb[j]; }); results('all'); }
  else { P = null; builder(); }
}

/* ---- the app side: open the page, mark the sidebar button, hide the AI tutor while a test is on ---- */
window.APEX_Q = {
  page: function(fonts, notesCss){
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Make a quiz</title>' +
      (fonts || '') + '<style>' + (notesCss || '') + QUIZ_CSS + '</style></head><body><div class="nv" id="app"></div>' +
      '<script>(' + quizApp.toString() + ')();</scr' + 'ipt></body></html>';
  }
};
var st = document.createElement('style');
st.textContent = 'body.mq-nofab #aiFab{display:none!important}.shell .side-btn.on{background:var(--v2-violet-soft,#ECE7FF);border-color:var(--v2-line,#1B1530)}';
document.head.appendChild(st);
function mark(){
  var b = document.getElementById('quizBtn'); if (b) b.classList.toggle('on', location.hash === '#quiz');
  if (location.hash !== '#quiz') document.body.classList.remove('mq-nofab');
}
window.addEventListener('hashchange', mark);
document.addEventListener('DOMContentLoaded', mark);
})();
