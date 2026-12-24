/* Leitura da carteirinha no próprio celular (Tesseract). A foto não sai do aparelho para ser lida. */
const Leitor=(()=>{
  const N=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const base=()=>new URL('.',location.href).href;
  let motor=null;
  const lib=()=>window.Tesseract?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='tesseract.min.js';s.onload=ok;s.onerror=()=>{s.remove();no(new Error('sem o leitor'))};document.head.appendChild(s)});
  const abre=()=>motor||(motor=(async()=>{await lib();const b=base();
    const w=await Tesseract.createWorker('por',1,{workerPath:b+'worker.min.js',corePath:b,langPath:b.replace(/\/$/,''),workerBlobURL:false,gzip:true});
    await w.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1',user_defined_dpi:'300'});return w})().catch(e=>{motor=null;throw e}));
  /* imagem em cinza, girada; mede nitidez e luz */
  async function cinza(f,max){const b=await createImageBitmap(f),r=Math.min(2,max/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*r);c.height=Math.round(b.height*r);
    const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(b,0,0,c.width,c.height);b.close?.();
    const im=g.getImageData(0,0,c.width,c.height),d=im.data,a=new Uint8ClampedArray(c.width*c.height);for(let i=0,j=0;i<d.length;i+=4)a[j++]=d[i]*.299+d[i+1]*.587+d[i+2]*.114;return{a,w:c.width,h:c.height}}
  function qualidade({a,w,h}){let s=0,n=0,l=0,l2=0;for(let y=1;y<h-1;y+=1)for(let x=1;x<w-1;x+=1){const i=y*w+x,v=4*a[i]-a[i-1]-a[i+1]-a[i-w]-a[i+w];s+=a[i];l+=v;l2+=v*v;n++}return{luz:s/n,nitidez:l2/n-(l/n)**2}}
  function tela({a,w,h},g){const c=document.createElement('canvas'),q=g%180!==0;c.width=q?h:w;c.height=q?w:h;const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d'),im=x.createImageData(w,h);for(let i=0,j=0;j<a.length;i+=4,j++){im.data[i]=im.data[i+1]=im.data[i+2]=a[j];im.data[i+3]=255}x.putImageData(im,0,0);
    const k=c.getContext('2d');k.translate(c.width/2,c.height/2);k.rotate(g*Math.PI/180);k.drawImage(t,-w/2,-h/2);return c}
  /* contraste local: ajuda em cartão colorido, com degradê ou reflexo */
  function local({a,w,h},inv){const S=new Float64Array((w+1)*(h+1));for(let y=0;y<h;y++){let r=0;for(let x=0;x<w;x++){r+=a[y*w+x];S[(y+1)*(w+1)+x+1]=S[y*(w+1)+x+1]+r}}
    const o=new Uint8ClampedArray(w*h),R=Math.round(Math.max(w,h)/40);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.max(0,x-R),x1=Math.min(w,x+R+1),y0=Math.max(0,y-R),y1=Math.min(h,y+R+1),m=(S[y1*(w+1)+x1]-S[y0*(w+1)+x1]-S[y1*(w+1)+x0]+S[y0*(w+1)+x0])/((x1-x0)*(y1-y0)),v=inv?m-a[y*w+x]:a[y*w+x]-m;o[y*w+x]=Math.max(0,Math.min(255,235+v*3))}return{a:o,w,h}}

  /* ---------- do texto aos campos ---------- */
  const cpfV=s=>{if(!/^\d{11}$/.test(s)||/^(\d)\1+$/.test(s))return false;for(const n of [9,10]){let t=0;for(let i=0;i<n;i++)t+=+s[i]*(n+1-i);if((t*10%11)%10!==+s[n])return false}return true};
  const cnsV=s=>/^[1-2789]\d{14}$/.test(s)&&[...s].reduce((t,d,i)=>t+ +d*(15-i),0)%11===0;
  const DT=/\b(?:([0-3]?\d)\s?[\/.]\s?)?([01]?\d)\s?\/\s?((?:19|20)\d{2}|\d{2})\b/g;
  const datas=t=>[...t.matchAll(DT)].map(m=>{const a=+m[3]<100?2000+ +m[3]:+m[3],M=+m[2],D=m[1]?+m[1]:0;return M>=1&&M<=12&&D<=31?{t:(D?String(D).padStart(2,'0')+'/':'')+String(M).padStart(2,'0')+'/'+a,f:new Date(a,D?M-1:M,D||0,23,59,59)}:null}).filter(Boolean);
  const NR=/carteir|benefici|matric|cartao|codigo|identific|associad|segurad|inscric|\bn[o°º.:]/,PULA=/\bans\b|registro|0800|telefone|central|\bsac\b|\bfone|whats|cnpj|\bcep\b/;
  const NAOME=/unimed|saude|plano|segur|cartao|carteir|nacional|central|brasil|assist|medic|hospital|valid|nasc|benefic|titular|depend|acomod|enferm|apart|cobert|rede|empresa|contrat|produto|ambul|obstet|abrang|estad|municip|regional|coletiv|individual|adesao|ltda|s\/a|caixa|sul|america|bradesco|amil|cassi|geap|codigo|matric|identific|nome|atend|carenc|\bans\b|segmenta|via\b|cooperativa|odonto|demonstr/;
  const limpaDig=t=>t.replace(/\S+/g,p=>{const d=(p.match(/\d/g)||[]).length;return d>=3&&d>=p.length*.6?p.replace(/[Oo]/g,'0').replace(/[Il|]/g,'1'):p});
  const abaixo=(L,l)=>{const h=l.b.y1-l.b.y0;return L.filter(o=>o!==l&&o.b.y0>=l.b.y1-h*.4&&o.b.y0-l.b.y1<h*4&&o.b.x0<l.b.x1+h&&o.b.x1>l.b.x0-h&&Math.abs(o.b.x0-l.b.x0)<h*8).sort((a,b)=>a.b.y0-b.b.y0||Math.abs(a.b.x0-l.b.x0)-Math.abs(b.b.x0-l.b.x0))[0]};
  const acima=(L,l)=>{const h=l.b.y1-l.b.y0;return L.filter(o=>o!==l&&o.b.y1<=l.b.y0+h*.4&&l.b.y0-o.b.y1<h*3&&o.b.x0<l.b.x1&&o.b.x1>l.b.x0).sort((a,b)=>b.b.y1-a.b.y1)[0]};
  /* junta na mesma linha os pedaços que o leitor separou (ex.: o 0 solto antes do número da Unimed) */
  function fileiras(L){const ws=L.flatMap(l=>l.w).filter(w=>w.c>20).sort((a,b)=>(b.b.y1-b.b.y0)-(a.b.y1-a.b.y0)),F=[];
    for(const w of ws){const m=(w.b.y0+w.b.y1)/2,f=F.find(f=>m>f.y0&&m<f.y1&&Math.abs(m-(f.y0+f.y1)/2)<(f.y1-f.y0)*.35);if(f)f.w.push(w);else F.push({y0:w.b.y0,y1:w.b.y1,w:[w]})}
    return F.map(f=>{f.w.sort((a,b)=>a.b.x0-b.b.x0);const h=f.y1-f.y0;let t='';const pos=[];f.w.forEach((w,i)=>{if(i)t+=w.b.x0-f.w[i-1].b.x1>h*2.6?' ; ':' ';for(let k=0;k<w.t.length;k++)pos[t.length+k]=w;t+=w.t});
      return{t,pos,w:f.w,b:{x0:f.w[0].b.x0,x1:Math.max(...f.w.map(w=>w.b.x1)),y0:f.y0,y1:f.y1}}})}
  function campos(linhas,pac){const c=[];let nomes=[],val=null,plano='',ds=[];
    linhas.forEach(l=>{const t=l.t.trim(),n=N(t),sup=acima(linhas,l),ant=sup?N(sup.t):'';
      const dd=datas(t),lbV=/valid|venc|\bval\b/.test(n)||/valid|venc/.test(ant);if(!(/nasc/.test(n)&&!lbV))for(const d of dd){ds.push(d);if(lbV&&(!val||d.f>val.f))val=d}
      const mp=t.match(/^\W*(?:plano|produto)\b\s*[:\-]?\s*(.*)$/i);if(mp&&!plano){const r=mp[1].trim();if(r.length>2){if(!/^de\s+sa/i.test(r)&&/[a-z]{3}/i.test(r))plano=r}else{const o=abaixo(linhas,l);if(o&&!/\d{6}/.test(o.t)&&!datas(o.t).length&&!NR.test(N(o.t)))plano=o.t.trim()}}
      let z=t.replace(/^.*?(?:nome(?:\s+do\s+\S+)?|benefici[aá]ri[oa]|titular|usu[aá]ri[oa]|segurad[oa])\s*[:\-]?\s*/i,'').trim();const rot=z!==t;
      if(/^[A-Za-zÀ-ÿ' .]+$/.test(z)&&z.split(/\s+/).filter(x=>x.length>1).length>=2&&z.length>=7&&!NAOME.test(N(z))&&l.c>60)nomes.push({z:z.replace(/\s+/g,' '),p:l.c/20+(rot?4:0)+(/nome|benefici|titular|usuari|segurad/.test(ant)?4:0)+(z===z.toUpperCase()?2:0)+(pac&&igual(z,pac)?10:0)})});
    for(const f of fileiras(linhas)){const orig=f.t,tira=orig.replace(DT,x=>';'.repeat(x.length)),s=limpaDig(tira),sup=acima(linhas,f),ant=sup?N(sup.t):'';
      for(const m of s.matchAll(/\d(?:[ .\-\/]{0,3}\d){6,21}/g)){const dig=m[0].replace(/\D/g,'');if(dig.length<7||dig.length>20)continue;const antes=N(s.slice(0,m.index));
        if(/^(0800|4004|3003|0300)/.test(dig)||/\(\s*\d{2}\s*\)?\s*$/.test(s.slice(Math.max(0,m.index-6),m.index+3))||PULA.test(antes.slice(-26))||/\bcpf\b/.test(antes.slice(-12))||(cpfV(dig)&&/\bcpf\b/.test(ant)))continue;
        if(cnsV(dig)&&/\bcns\b|cartao nacional|\bsus\b/.test(antes+' '+ant))continue;
        const ws=[...new Set(f.pos.slice(m.index,m.index+m[0].length).filter(Boolean))],cf=Math.min(...ws.map(w=>w.c)),b={x0:ws[0].b.x0,x1:ws[ws.length-1].b.x1,y0:Math.min(...ws.map(w=>w.b.y0)),y1:Math.max(...ws.map(w=>w.b.y1))};
        let p=cf/20+Math.min(dig.length,17)/4+Math.min(3,(b.y1-b.y0)/20);if(NR.test(antes))p+=5;else if(NR.test(ant))p+=4;if(s!==tira)p-=1;c.push({num:dig,conf:cf,p,b})}}
    if(!val){const f=ds.filter(d=>d.f>new Date()).sort((a,b)=>b.f-a.f)[0];if(f)val=f}
    const u=new Map();c.sort((a,b)=>b.p-a.p).forEach(x=>{if(!u.has(x.num))u.set(x.num,x)});nomes.sort((a,b)=>b.p-a.p);
    return{cands:[...u.values()].slice(0,3),nome:nomes[0]?.z||'',validade:val?.t||'',plano:plano.slice(0,60)}}
  const lev=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]};
  const par=(x,y)=>x===y||(x.length>3&&y.length>3&&lev(x,y)<=1);
  function igual(a,b){const A=N(a).split(/[^a-z]+/).filter(Boolean),B=N(b).split(/[^a-z]+/).filter(Boolean);if(!A.length||!B.length)return true;if(!par(A[0],B[0]))return false;
    if(A.length<2||B.length<2)return true;const [s,g]=A.length<=B.length?[A,B]:[B,A];const u=s[s.length-1];return g.slice(1).some(x=>par(u,x)||(u.length<=3&&x.startsWith(u)))||g[g.length-1].startsWith(u)||u.startsWith(g[g.length-1])}
  function vencida(v,ref){const d=datas(v||'')[0];return!!d&&d.f<(ref?new Date(ref+'T00:00:00'):new Date())}

  /* segunda leitura, só da faixa do número e só com algarismos: as duas têm de bater */
  async function rele(w,cv,b,mg){const h=b.y1-b.y0,x=Math.max(0,b.x0-h*mg),y=Math.max(0,b.y0-h*.45),W=Math.min(cv.width,b.x1+h*mg)-x,H=Math.min(cv.height,b.y1+h*.45)-y,z=Math.min(4,52/h),c=document.createElement('canvas');c.width=Math.round(W*z);c.height=Math.round(H*z);
    const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cv,x,y,W,H,0,0,c.width,c.height);
    await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});
    try{const {data}=await w.recognize(c);const ws=(data.words||[]).filter(p=>/\d/.test(p.text));return ws.map(p=>p.text.replace(/\D/g,'')).join('')}
    finally{await w.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''})}}
  const LIM=.003;
  async function ler(f,pac){
    const g0=await cinza(f,500),q=qualidade(g0),av=[];
    if(q.luz<55)av.push('A foto está escura.');if(q.nitidez/q.luz**2<LIM)return{num:'',nome:'',plano:'',validade:'',cands:[],certo:false,tremida:true,q,avisos:[...av,'A foto está tremida ou fora de foco.']};
    const g=await cinza(f,1800),w=await abre(),nota=r=>(r.cands[0]?r.cands[0].p+5:0)+(r.nome?2:0)+(r.validade?1:0);
    const um=async(img,gr)=>{const cv=tela(img,gr),{data}=await w.recognize(cv);const L=(data.lines||[]).map(l=>({t:l.text,c:l.confidence,b:l.bbox,w:l.words.map(w=>({t:w.text,c:w.confidence,b:w.bbox}))})).filter(l=>l.t.trim().length>1&&l.c>25);
      return{cv,r:campos(L,pac),txt:L.map(l=>l.t.trim()),boas:L.filter(l=>l.c>70).length}};
    let m=null;const bom=x=>x.r.cands[0]&&x.r.cands[0].conf>=75&&x.r.cands[0].p>=8;
    const passos=[[g,0],[()=>local(g),0],[g,90],[g,270],[g,180],[()=>local(g,true),0]];
    for(const [im,gr] of passos){if(m&&bom(m))break;if(m&&m.boas>=6&&gr)continue;const x=await um(typeof im==='function'?im():im,gr);if(!m||nota(x.r)>nota(m.r)){const o=m;m=x;if(o)for(const k of ['nome','validade','plano'])m.r[k]=m.r[k]||o.r[k]}else for(const k of ['nome','validade','plano'])m.r[k]=m.r[k]||x.r[k]}
    let num=m.r.cands[0]?.num||'',conf=m.r.cands[0]?.conf||0,certo=false;
    if(num){const b=m.r.cands[0].b,pri=num,ok=n=>n.length>=7&&n.length<=20;let d=await rele(w,m.cv,b,2.6);
      if(d===num)certo=conf>=50;
      else if(ok(d)){const e=await rele(w,m.cv,b,6);m.r.cands.push({num:d},{num:e});
        if(d===e&&(d.includes(num)||num.includes(d)||lev(d,num)<=2)){num=d;certo=d.includes(pri)}
        else if(ok(e)&&e.includes(d)&&d.includes(num))num=e;else if(d.includes(num))num=d}}
    m.r.cands=m.r.cands.filter(c=>c.num.length>=7&&c.num.length<=20);
    return{...m.r,cands:[...new Map(m.r.cands.map(c=>[c.num,{num:c.num}])).values()].slice(0,3),num,certo,conf:Math.round(conf),avisos:av,q,txt:m.txt}}
  return{ler,campos,igual,vencida,aquece:()=>abre().catch(()=>{})}
})();
