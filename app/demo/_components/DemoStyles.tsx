// Visual system ported from Lily's prototype (PR #16, rebate-finder/index.html): warm Nunito palette,
// orange hero band, white form card, rounded cards with status tags. Light values only and a larger
// base size so it reads on a projector. Every rule is scoped under .rs so nothing leaks into Lily's "/".
const CSS = `
.rs{--bg:#fffaf3;--ink:#3a2116;--soft:#6b4a38;--hero:#ff8a4c;--heroInk:#3a2116;--sky:#ffe7b0;--card:#ffffff;--line:#f1dccb;
--panel:#fff0e1;--ok:#0b6b42;--okbg:#e3f6ec;--warn:#7a4f00;--warnbg:#fff2d1;--bad:#a3271b;--badbg:#fde5e2;--info:#8a3d12;--infobg:#ffe4d1;
background:var(--bg);color:var(--ink);font:19px/1.5 Nunito,"Trebuchet MS",system-ui,sans-serif;min-height:100vh;color-scheme:light}
.rs *{box-sizing:border-box;min-width:0}
.rs [hidden]{display:none!important}
.rs h1,.rs h2,.rs h3{font-family:Nunito,"Trebuchet MS",sans-serif;font-weight:800;line-height:1.1;margin:0}
.rs a{color:inherit}
.rs button,.rs select,.rs input{font:inherit}
.rs :focus-visible{outline:3px solid #2b7fff;outline-offset:2px}
.rs .band{padding-block:clamp(20px,3vw,40px);padding-inline:max(4vw,16px)}
.rs .wrap{max-width:1440px;margin:0 auto}
.rs header{background:linear-gradient(160deg,#ffb25c,var(--hero) 55%);color:var(--heroInk)}
.rs nav{padding:12px max(4vw,16px) 0}
.rs nav .wrap{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rs nav b{font-size:22px;margin-right:auto}
.rs nav .pill{font-weight:700;font-size:16px;padding:8px 14px;border-radius:99px;background:var(--heroInk);color:var(--hero)}
.rs nav button.pill{border:0;cursor:pointer;min-height:44px}
.rs .top{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;align-items:end}
.rs h1{font-size:clamp(34px,4.4vw,54px);margin-bottom:8px}
.rs .lede{font-size:19px;max-width:46em;margin:0 0 18px}
.rs form.intake{background:var(--card);color:var(--ink);border-radius:18px;padding:clamp(16px,2vw,24px);display:grid;gap:16px;box-shadow:0 18px 40px -24px rgba(0,0,0,.45)}
.rs .row{display:grid;grid-template-columns:minmax(150px,.7fr) repeat(4,minmax(0,1fr)) auto;gap:12px;align-items:end}
.rs label,.rs .lbl{font-weight:700;font-size:16px;display:block;margin-bottom:6px}
.rs input[type=text],.rs select{font-size:19px;padding:10px 14px;min-height:52px;border:2px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);width:100%}
.rs .fixed{font-size:19px;font-weight:700;min-height:52px;display:flex;align-items:center;padding:0 14px;border-radius:12px;background:var(--panel)}
.rs button{font-weight:700;font-size:17px;min-height:48px;border-radius:12px;cursor:pointer;padding:0 18px;border:2px solid var(--ink);background:var(--bg);color:var(--ink)}
.rs button.pri,.rs a.pri{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.rs button:disabled{opacity:.55;cursor:not-allowed}
.rs .go{min-height:52px;padding:0 26px;font-size:19px}
.rs .zipmsg{margin:0;background:var(--badbg);color:var(--bad);border-radius:12px;padding:10px 14px;font-size:17px;font-weight:700}
.rs .samples{display:flex;flex-wrap:wrap;gap:8px;font-size:16px;color:var(--soft);align-items:center}
.rs .samples button{font-size:16px;min-height:38px;padding:4px 14px;border:1px solid var(--line);background:var(--panel);border-radius:99px;font-weight:600}
.rs .seg{display:inline-grid;grid-auto-flow:column;gap:0;border:2px solid var(--ink);border-radius:12px;overflow:hidden}
.rs .seg button{border:0;border-radius:0;min-height:40px;font-size:16px;background:var(--card)}
.rs .seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.rs .layout{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);gap:28px;align-items:start}
.rs .rail{position:sticky;top:12px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:18px;display:grid;gap:12px}
.rs .rail h2{font-size:22px}
.rs .stage{display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px;align-items:start;padding:8px 0;border-top:1px solid var(--line)}
.rs .stage:first-of-type{border-top:0}
.rs .stage .l{font-weight:700;font-size:17px}
.rs .stage .m{font-size:15px;color:var(--soft)}
.rs .ico{width:26px;height:26px;border-radius:99px;display:grid;place-items:center;font-size:16px;font-weight:800}
.rs .ico.done{background:var(--okbg);color:var(--ok)}
.rs .spin{width:22px;height:22px;border:3px solid var(--line);border-top-color:var(--hero);border-radius:99px;animation:rs-spin .8s linear infinite;margin:2px}
@keyframes rs-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.rs .spin{animation:none;border-top-color:var(--ink)}}
.rs .hosts{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.rs .host{font-size:13px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid transparent}
.rs .host.ok{background:var(--okbg);color:var(--ok)}
.rs .host.no{background:var(--panel);color:var(--soft);border-color:var(--line);text-decoration:line-through}
.rs .meter{font-size:15px;background:var(--panel);border-radius:10px;padding:8px 12px}
.rs .note{font-size:15px;background:var(--warnbg);color:var(--warn);border-radius:10px;padding:8px 12px;margin:0}
.rs main .stack{display:grid;gap:30px}
.rs .hero{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:clamp(18px,2.5vw,30px);display:grid;gap:6px}
.rs .hero .big{font-size:clamp(40px,5.5vw,72px);font-weight:800;line-height:1}
.rs .hero .sub{font-size:19px;color:var(--soft);margin:0}
.rs .where{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:20px;overflow:hidden}
.rs .where div{background:var(--panel);padding:14px 16px}
.rs .where span{display:block;font-size:15px;color:var(--soft)}
.rs .where b{font-size:22px;font-weight:700}
.rs .where .zero b{color:var(--soft)}
.rs .notice{background:var(--warnbg);color:var(--warn);padding:12px 16px;border-radius:12px;font-size:17px;margin:0}
.rs h2{font-size:clamp(26px,3vw,34px);margin-bottom:6px}
.rs .subline{color:var(--soft);margin:0 0 14px;font-size:18px}
.rs .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr));gap:16px}
.rs .card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:10px}
.rs .card h3{font-size:23px}
.rs .by{font-size:16px;color:var(--soft);margin-top:-4px}
.rs .tags{display:flex;flex-wrap:wrap;gap:6px}
.rs .tag{font-size:14px;font-weight:700;padding:3px 10px;border-radius:99px;background:var(--panel);border:1px solid var(--line);white-space:nowrap}
.rs .tag.open{background:var(--okbg);color:var(--ok);border-color:transparent}
.rs .tag.check{background:var(--warnbg);color:var(--warn);border-color:transparent}
.rs .tag.closed{background:var(--badbg);color:var(--bad);border-color:transparent}
.rs .tag.info{background:var(--infobg);color:var(--info);border-color:transparent}
.rs .card p{margin:0}
.rs .amt{font-size:32px;font-weight:800;line-height:1.1}
.rs .math{font-size:17px;color:var(--soft)}
.rs .ll{background:var(--sky);border-radius:10px;padding:10px 12px;font-size:17px}
.rs .ll q{font-style:italic}
.rs .card ul{margin:0;padding-left:20px;font-size:17px}
.rs .how{font-size:17px}
.rs .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:6px;align-items:center}
.rs .acts a{font-weight:700;font-size:16px;text-decoration:none;padding:10px 14px;border-radius:10px;border:2px solid var(--ink);min-height:44px;display:inline-flex;align-items:center}
.rs .cites{display:flex;flex-wrap:wrap;gap:6px;font-size:15px;align-items:center}
.rs .cite{font-size:14px;font-weight:700;padding:3px 10px;border-radius:99px;border:1px solid var(--line);background:var(--panel);text-decoration:none}
.rs .cite.v::before{content:"✓ "}
.rs .dim .card{opacity:.88}
.rs .empty{padding:18px;border:2px dashed var(--line);border-radius:20px;color:var(--soft)}
.rs .clause{border-left:4px solid var(--bad);padding-left:10px;font-size:16px}
.rs .nfy{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.rs .nfy ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.rs .nfy li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px 12px;font-size:17px}
.rs .nfy small{display:block;color:var(--soft);font-size:14px}
.rs ol.plan{margin:0;padding-left:28px;display:grid;gap:6px;font-size:19px}
.rs .panel{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:20px;display:grid;gap:12px}
.rs .ready{background:var(--card);border:2px dashed var(--line);border-radius:24px;padding:28px;display:grid;gap:10px}
.rs .ready h2{margin:0}
.rs .errcard{background:var(--badbg);color:var(--bad);border-radius:20px;padding:22px;display:grid;gap:10px}
.rs .errcard p{margin:0;color:var(--ink)}
.rs .ep{display:inline-block;margin-left:8px;padding:0 8px;border-radius:99px;font-size:12px;font-weight:800;vertical-align:middle;line-height:20px}
.rs .ep.tavily{background:var(--ink);color:var(--bg)}
.rs .ep.claude{background:var(--infobg);color:var(--info)}
.rs .ep.local{background:var(--panel);color:var(--soft)}
.rs .cite{white-space:nowrap}
.rs .owner-fixed{display:flex;align-items:center;min-height:52px;padding:0 14px;border-radius:12px;background:var(--panel);font-weight:700}
.rs .cite .fav{vertical-align:-2px;margin-right:5px;border-radius:3px}
.rs .foot-row{position:fixed;left:0;right:0;bottom:0;z-index:20;padding:8px max(16px,calc((100vw - 1200px)/2));background:var(--panel);border-top:1px solid var(--line);box-shadow:0 -4px 14px rgba(58,33,22,.08);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
.rs .foot-row .confirm{margin:0;color:var(--ink)}
.rs .foot-mode{display:flex;align-items:center;gap:8px}
.rs footer.band{padding-bottom:84px;background:var(--panel);font-size:16px;color:var(--soft)}
.rs footer p{margin:0 0 8px;max-width:80em}
.rs .drawer{position:fixed;right:16px;bottom:16px;width:min(460px,calc(100vw - 32px));max-height:75vh;overflow:auto;background:var(--card);border:2px solid var(--ink);border-radius:20px;padding:18px;display:grid;gap:12px;box-shadow:0 20px 50px -20px rgba(0,0,0,.5);z-index:20}
.rs .drawer .item{border-top:1px solid var(--line);padding-top:10px;display:grid;gap:6px}
.rs .drawer select{min-height:44px;font-size:17px}
.rs .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:14px;color:var(--soft)}
.rs .totals b{display:block;font-size:22px;color:var(--ink)}
.rs nav .wrap>span:first-child{margin-right:auto}
.rs nav .tab{text-decoration:none;font-weight:700;font-size:16px;padding:10px 14px;border-radius:99px;min-height:44px;display:inline-flex;align-items:center;gap:6px}
.rs nav .tab[aria-current=page]{background:var(--heroInk);color:var(--hero)}
.rs .dot{background:var(--bad);color:#fff;border-radius:99px;font-size:13px;padding:1px 7px;line-height:1.4}
.rs .pagehead{display:flex;flex-wrap:wrap;gap:16px 32px;align-items:end;justify-content:space-between}
.rs .pagehead p{margin:0;max-width:40em;font-size:19px}
.rs .bigtag{font-size:17px}
.rs .tag.st-approved{background:var(--okbg);color:var(--ok);border-color:transparent}
.rs .tag.st-draft{background:var(--warnbg);color:var(--warn);border-color:transparent}
.rs .tag.st-info{background:var(--badbg);color:var(--bad);border-color:transparent}
.rs .tag.st-submitted,.rs .tag.st-review,.rs .tag.st-resubmitted{background:var(--infobg);color:var(--info);border-color:transparent}
.rs .tag.st-abandoned{background:#ece9e6;color:#5f5a55;border-color:transparent}
.rs .legend{background:var(--card);border:2px solid var(--line);border-radius:20px;padding:6px 18px 14px}
.rs .legend ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:10px 18px}
.rs .legend li{display:grid;gap:2px;font-size:17px}
.rs .legend li span:last-child{color:var(--soft)}
.rs details summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center;gap:6px}
.rs .steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;list-style:none;margin:0;padding:0;font-size:15px}
.rs .steps li{border-top:5px solid var(--line);padding-top:6px;color:var(--soft)}
.rs .steps li.dn{border-color:var(--ink);color:var(--ink)}
.rs .steps li.cur{border-color:var(--hero);color:var(--ink);font-weight:700}
.rs .path{background:var(--okbg);border-radius:14px;padding:12px 14px}
.rs .path b{color:var(--ok);display:block;margin-bottom:6px}
.rs .path ol{list-style:none;margin:0;padding:0;display:grid;gap:0}
.rs .path li{display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px;font-size:17px;position:relative;padding-bottom:10px}
.rs .path li:not(:last-child)::after{content:"";position:absolute;left:13px;top:26px;bottom:0;border-left:2px dashed var(--ok);opacity:.5}
.rs .path i{font-style:normal;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:14px;border:2px solid var(--ok);color:var(--ok);background:var(--card)}
.rs .path li.now i{background:var(--bad);border-color:var(--bad);color:#fff}
.rs .path li.end i{background:var(--ok);color:#fff}
.rs .path li.now{font-weight:700}
.rs .path small{display:block;color:var(--soft);font-size:14px;font-weight:700}
.rs .kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.rs .k span{display:block;font-size:15px;color:var(--soft)}
.rs .k b{font-weight:700}
.rs .docs,.rs .card ul.docs{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.rs .docs label{display:flex;gap:10px;align-items:flex-start;font-weight:400;margin:0;min-height:40px;font-size:17px}
.rs .docs input{width:20px;height:20px;flex:none;margin-top:4px;accent-color:var(--ink)}
.rs .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}
.rs .stats button{display:block;text-align:left;padding:12px 14px;border:2px solid var(--line);border-radius:14px;min-height:72px;background:var(--card)}
.rs .stats button[aria-pressed=true]{border-color:var(--ink)}
.rs .stats b{display:block;font-size:32px;line-height:1.1}
.rs .stats span{font-size:15px;font-weight:600;color:var(--soft)}
.rs .stats .hot b{color:var(--bad)}
.rs .toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
.rs .toolbar input{flex:1 1 200px;width:auto}
.rs .cd{display:grid;grid-template-columns:minmax(0,420px) minmax(0,1fr);gap:18px;align-items:start}
.rs .jobs{display:grid;gap:8px}
.rs .job{display:grid;gap:6px;text-align:left;padding:12px 14px;border:2px solid var(--line);border-radius:14px;background:var(--card);font-weight:400;min-height:0}
.rs .job[aria-current=true]{border-color:var(--ink)}
.rs .job .r{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
.rs .job small{color:var(--soft);font-size:15px}
.rs .pane{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:clamp(16px,2.5vw,24px);display:grid;gap:16px;position:sticky;top:12px}
.rs .back{display:none}
.rs .qv{position:fixed;z-index:60;width:min(340px,calc(100vw - 24px));background:var(--card);border:2px solid var(--ink);border-radius:16px;padding:14px 16px;box-shadow:0 18px 40px -18px rgba(0,0,0,.5);pointer-events:none;display:grid;gap:8px;font-size:16px}
.rs .qv p{margin:0}
.rs .qv .m{color:var(--soft)}
.rs .qv .nx{background:var(--badbg);color:var(--bad);border-radius:10px;padding:8px 10px;font-weight:700}
.rs .qv .gd{background:var(--okbg);color:var(--ok);border-radius:10px;padding:8px 10px;font-weight:700}
@media(max-width:900px){.rs .cd{grid-template-columns:minmax(0,1fr)}.rs .cd.sel .jobs{display:none}.rs .cd:not(.sel) .pane{display:none}.rs .back{display:inline-flex;align-items:center;justify-self:start}.rs .pane{position:static}}
@media(max-width:1100px){.rs .row{grid-template-columns:repeat(3,minmax(0,1fr))}.rs .layout{grid-template-columns:minmax(0,1fr)}.rs .rail{position:static}}
@media(max-width:600px){.rs .row{grid-template-columns:minmax(0,1fr)}.rs .top{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:no-preference){.rs .card{animation:rs-in .25s ease-out both}@keyframes rs-in{from{opacity:0;transform:translateY(6px)}}}
`;

export function DemoStyles() {
  return (
    <>
      {/* Nunito is Lily's typeface; falls back to Trebuchet/system if the font host is unreachable. */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap" />
      <style>{CSS}</style>
    </>
  );
}
