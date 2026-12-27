#!/usr/bin/env node
'use strict';
/**
 * Makes `dist/engine.js`: the app's own JavaScript (app/main.js, app/lib, src, providers, bin) unchanged, with the stand-ins for Node and Electron in front of it. Nothing is translated or renamed; with
 * esbuild at hand only blanks and comments go. `node tiny/build.js [--out <file>]`
 */
const fs = require('fs'); const path = require('path'); const ROOT = path.join(__dirname, '..'); const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(__dirname, 'dist', 'engine.js');
let small = (t) => t; for (const d of [path.join(ROOT, 'node_modules', 'esbuild'), process.env.ESBUILD].filter(Boolean)) if (fs.existsSync(d)) { const e = require(d); small = (t, f) => e.transformSync(t, { minifyWhitespace: true, minifySyntax: false, loader: 'js', legalComments: 'none', charset: 'utf8', sourcefile: f }).code; break; }
const walk = (d) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const posix = (f) => f.split(path.sep).join('/'); const files = ['index.js', 'package.json', 'app/main.js', 'app/package.json', ...['src', 'providers', 'bin', 'app/lib'].flatMap(walk)].filter((f) => /\.(?:js|json)$/.test(f)).map(posix); const kit = walk('tiny/js').filter((f) => f.endsWith('.js')).map((f) => posix(path.relative('tiny/js', f)));
const wrap = (f, name) => { const t = fs.readFileSync(f, 'utf8').replace(/^#!.*/, ''); return name.endsWith('.json') ? `${JSON.stringify(name)}(m){m.exports=${JSON.stringify(JSON.parse(t))}}` : `${JSON.stringify(name)}(module,exports,require,__dirname,__filename){${small(t, name)}\n}`; };
const page = `(()=>{'use strict';
const K={__proto__:null,
${kit.map((f) => wrap(path.join(ROOT, 'tiny', 'js', f), f)).join(',\n')}
};
const A={__proto__:null,
${files.map((f) => wrap(path.join(ROOT, f), f)).join(',\n')}
};
const had={};const tidy=(p)=>{const o=[];for(const x of p.split('/')){if(x==='..')o.pop();else if(x&&x!=='.')o.push(x)}return o.join('/')};
const kit=(id)=>{if(had[id])return had[id].exports;const m=had[id]={exports:{}};K[id](m,m.exports,(r)=>{const n=tidy(id.replace(/[^/]*$/,'')+r);const f=[n,n+'.js'].find((x)=>K[x])||(K[r+'.js']?r+'.js':K['vendor/'+r+'.js']&&'vendor/'+r+'.js');if(!f)throw new Error('stand-in '+r);return kit(f)},'','');return m.exports};
const boot=kit('boot.js');const{modules,hello}=kit('node.js');const{path,fs}=modules;const root=hello.root;const mods={};
// where the work of a file is done in Rust: what stands in for it, or is put round it
const rust={__proto__:null,'app/lib/updates.js':()=>kit('updates.js'),'app/lib/swap.js':()=>kit('updates.js'),'app/lib/hear-window.js':()=>kit('hear-window.js'),'app/lib/linux.js':(x)=>kit('linux.js')(x),'app/lib/models.js':(x)=>kit('speech.js')(x)};
const missing=(r,from)=>Object.assign(new Error("Cannot find module '"+r+"'"+(from?' from '+from:'')),{code:'MODULE_NOT_FOUND'});
const find=(p)=>{const inside=path.relative(root,p).split(path.sep).join('/');if(!inside.startsWith('..')&&!path.isAbsolute(inside))for(const x of [inside,inside+'.js',inside+'.json',inside?inside+'/index.js':'index.js'])if(A[x])return{id:path.join(root,x),f:A[x],own:x};for(const x of [p,p+'.js',p+'.json',path.join(p,'index.js')]){try{if(fs.statSync(x).isFile())return{id:x}}catch(_){}}return null};
const requireFrom=(dir)=>{const q=(r)=>{const b=boot.builtin(r);if(b)return b;if(!/^\\.{1,2}(?:[\\\\/]|$)/.test(r)&&!path.isAbsolute(r))throw missing(r,dir);const x=find(path.resolve(dir,r));if(!x)throw missing(r,dir);return load(x)};q.resolve=(r)=>{const x=find(path.resolve(dir,r));if(!x)throw missing(r,dir);return x.id};q.main=main;q.cache={};return q};
const main={exports:{},filename:''};
const load=(x)=>{if(mods[x.id])return mods[x.id].exports;const first=!main.filename&&!Object.keys(mods).length;const m=mods[x.id]=first?main:{exports:{}};m.filename=m.id=x.id;m.loaded=false;const dir=path.dirname(x.id);let f=x.f;if(!f){const t=fs.readFileSync(x.id,'utf8');if(x.id.endsWith('.json')){m.exports=JSON.parse(t);return m.exports}f=new Function('module','exports','require','__dirname','__filename',t.replace(/^#!.*/,'')+'\\n//# sourceURL='+x.id)}const r=x.own&&!hello.main&&rust[x.own];try{if(!r||r.length)f.call(m.exports,m,m.exports,requireFrom(dir),dir,x.id);if(r)m.exports=r(m.exports)}catch(e){delete mods[x.id];throw e}m.loaded=true;return m.exports};
const seen=fs.existsSync;const own=(p)=>{if(typeof p!=='string')return false;const i=path.relative(root,p).split(path.sep).join('/');return !!A[i]};fs.existsSync=(p)=>own(p)||seen(p);
boot.run((p)=>{const x=find(p);if(!x)throw missing(p);return load(x)});
})();
`;
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, page); console.log(`${files.length} files of the app, ${kit.length} stand-ins, ${(page.length / 1e6).toFixed(2)} MB`);
