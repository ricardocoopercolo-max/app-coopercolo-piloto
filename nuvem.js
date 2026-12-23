/* Ligação do app com o registro central da Coopercolo (Supabase, São Paulo).
   A chave abaixo é pública por natureza: quem protege os dados é o login e a regra de acesso do banco. */
const Nuvem=(()=>{
  const URL_='https://vgxivfxfyrgxwgqmnshn.supabase.co',CH='sb_publishable_cWepgb43DN6jezfj2e6RQg_6L6q2QXF',K='coopercolo-sessao-v1';
  let s=null;
  try{s=JSON.parse(localStorage.getItem(K)||'null')}catch{}
  const guarda=v=>{s=v;try{v?localStorage.setItem(K,JSON.stringify(v)):localStorage.removeItem(K)}catch{}};
  const erro=(m,st)=>Object.assign(new Error(m),{status:st});
  async function req(cam,{metodo='POST',corpo,token,cab={}}={}){
    let r;
    try{r=await fetch(URL_+cam,{method:metodo,headers:{apikey:CH,...(token?{Authorization:'Bearer '+token}:{}),...(corpo instanceof Blob||corpo instanceof FormData?{}:{'Content-Type':'application/json'}),...cab},body:corpo===undefined?undefined:corpo instanceof Blob||corpo instanceof FormData?corpo:JSON.stringify(corpo)})}
    catch{throw erro('sem conexão com a internet',0)}
    const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}
    if(!r.ok)throw Object.assign(erro(j?.message||j?.msg||j?.error_description||'erro '+r.status,r.status),{cod:String(j?.error_code||j?.code||j?.error||''),dup:r.status===409||String(j?.statusCode)==='409'});
    return j;
  }
  const daResposta=j=>({at:j.access_token,rt:j.refresh_token,exp:Date.now()+(j.expires_in||3600)*1000,uid:j.user?.id});
  let renovando=null;
  async function token(){
    if(!s)throw erro('entre com o seu login',401);
    if(Date.now()<s.exp-60000)return s.at;
    renovando=renovando||req('/auth/v1/token?grant_type=refresh_token',{corpo:{refresh_token:s.rt}})
      .then(j=>guarda({...s,...daResposta(j)}))
      .catch(e=>{if(e.status>=400&&e.status<500&&e.status!==429){guarda(null);throw erro('seu login expirou; entre de novo',401)}throw e})
      .finally(()=>{renovando=null});
    await renovando;return s.at;
  }
  async function entrar(email,senha){
    let j;
    try{j=await req('/auth/v1/token?grant_type=password',{corpo:{email:email.trim(),password:senha}})}
    catch(e){throw e.cod==='invalid_credentials'?erro('E-mail ou senha incorretos.'):e.cod==='email_not_confirmed'?erro('Este login ainda não foi confirmado pela cooperativa.'):e}
    const n=daResposta(j);
    const m=await req('/rest/v1/cooperados?select=crm,nome&ativo=is.true&user_id=eq.'+encodeURIComponent(n.uid),{metodo:'GET',token:n.at});
    if(!m?.length||!m[0].crm)throw erro('Login certo, mas ainda não ligado ao seu cadastro de médico. Avise a cooperativa.');
    guarda({...n,crm:m[0].crm,nome:m[0].nome});
    return s;
  }
  async function sair(){const v=s;guarda(null);if(v)await req('/auth/v1/logout?scope=local',{token:v.at}).catch(()=>{})}
  const limpa=n=>n.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w.-]+/g,'_').slice(-80);
  /* Grava o relatório (tudo ou nada) e depois os arquivos. Repetir o envio não duplica. */
  async function gravar(r,pdfs,anexos){
    const {enviadoEm,enviadoComo,nuvem,...rel}=r;
    const id=await req('/rest/v1/rpc/enviar_relatorio',{token:await token(),corpo:{r:rel}});
    const v=String(r.realizada?.registradoEm||r.criadoEm).replace(/\D/g,'');
    const arqs=[...pdfs.map(f=>[f,'pdf_gerado']),...anexos.map(f=>[f,'outro'])];
    for(let i=0;i<arqs.length;i++){
      const [f,tipo]=arqs[i],cam=`${id}/${v}-${i+1}-${limpa(f.name)}`;
      try{await req('/storage/v1/object/anexos/'+cam.split('/').map(encodeURIComponent).join('/'),{token:await token(),corpo:f,cab:{'Content-Type':f.type||'application/octet-stream'}})}
      catch(e){if(!e.dup)throw erro('o relatório foi gravado, mas falta o arquivo “'+f.name+'” ('+e.message+')',e.status)}
      await req('/rest/v1/anexos?on_conflict=caminho',{token:await token(),cab:{Prefer:'resolution=ignore-duplicates,return=minimal'},corpo:{protocolo_id:id,tipo,nome_arquivo:f.name,caminho:cam}});
    }
    return id;
  }
  /* Carteiro: manda o relatório por e-mail ao cadastro e não guarda nada no banco. */
  async function mandar(r,arqs,avisos=[]){
    const {enviadoEm,enviadoComo,nuvem,autoFalhou,...rel}=r,f=new FormData();
    if(arqs.reduce((t,a)=>t+a.size,0)>16e6)throw erro('os anexos são grandes demais para o envio automático',413);
    f.append('relatorio',JSON.stringify({...rel,avisos}));for(const a of arqs)f.append('arquivo',a,a.name);
    const j=await req('/functions/v1/enviar-email',{token:await token(),corpo:f});
    if(!j?.ok)throw erro(j?.motivo==='nao_configurado'?'o envio automático ainda não foi ligado pela cooperativa':'o e-mail não saiu',502);
  }
  const T='/rest/v1/modelos';
  const modelos=async()=>req(T+'?select=id,nome,dados&order=nome',{metodo:'GET',token:await token()});
  const salvarModelo=async(nome,dados)=>(await req(T+'?on_conflict=user_id,nome&select=id',{token:await token(),cab:{Prefer:'resolution=merge-duplicates,return=representation'},corpo:{nome,dados}}))[0].id;
  const apagarModelo=async id=>req(T+'?id=eq.'+encodeURIComponent(id),{metodo:'DELETE',token:await token()});
  return {entrar,sair,gravar,mandar,modelos,salvarModelo,apagarModelo,get sessao(){return s}};
})();
