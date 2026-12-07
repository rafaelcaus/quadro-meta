// Contadores locais do que foi usado nesta conversa. Só nomes e quantidades; sem rede, sem texto de mensagens.
const clean=(v,n=80)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f-\x9f‪-‮⁦-⁩]/g,' ').replace(/\b(?:sk-[\w-]{12,}|gh[pousr]_[\w-]{12,}|github_pat_[\w-]{12,}|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g,'[ocultado]').replace(/\s+/g,' ').trim().slice(0,n):''
import { amount,dayId } from './core.mjs'
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null
export const emptyActivity=()=>({skills:[],agents:[],req:0,open:false})
// "Pedido" = o que foi usado desde o fim da resposta anterior.
export function openRequest(a){if(a.open)return false;a.open=true;a.req++;return true}
export function closeRequest(a){if(!a.open)return false;a.open=false;return true}
export function restoreActivity(v){return {skills:Array.isArray(v?.skills)?v.skills.filter(x=>typeof x?.name==='string'&&num(x.n)!==null).slice(0,50):[],agents:Array.isArray(v?.agents)?v.agents.filter(x=>typeof x?.id==='string'&&typeof x.name==='string').slice(-50):[],req:num(v?.req)??0,open:v?.open===true}}
export function addSkill(a,name){const k=clean(name);if(!k)return false;openRequest(a);const x=a.skills.find(v=>v.name===k);if(x){x.n++;x.r=a.req}else if(a.skills.length<50)a.skills.push({name:k,n:1,r:a.req});else return false;return true}
export function addAgent(a,id,name){if(typeof id!=='string'||!id)return false;a.agents.push({id,name:clean(name)||'Subagente',state:'em execução'});if(a.agents.length>50)a.agents.shift();return true}
export function endAgent(a,id,aborted){const x=a.agents.find(v=>v.id===id);if(!x)return false;x.state=aborted?'interrompido':'encerrado';return true}
const LIMITS={five_hour:'5h',seven_day:'Semana'}
const limitsOf=u=>(Array.isArray(u?.rateLimits)?u.rateLimits:[]).filter(v=>num(v?.percentUsed)!==null).slice(0,4)
// Conversa parada informa número antigo: na mesma janela fica o maior; janela mais nova vence.
export function freshest(v,saved){const next={kind:v.kind,percentUsed:v.percentUsed,resetsAt:v.resetsAt};const old=(saved||[]).find(x=>x.kind===v.kind);const a=Date.parse(old?.resetsAt),b=Date.parse(v.resetsAt);if(!old||!a||!b)return next;if(a-b>60000)return old;return Math.abs(a-b)<=60000&&old.percentUsed>v.percentUsed?old:next}
export const openLimits=(list,now)=>list.filter(v=>!v.resetsAt||Date.parse(v.resetsAt)>now)
const nameOf=v=>LIMITS[v.kind]||'Limite '+(clean(v.kind,40)||'do plano')
// Quanto falta para o limite voltar; contado em duração para não depender de fuso.
const span=min=>{const h=Math.floor(min/60);return h>=24?`${Math.floor(h/24)}d ${h%24}h`:h?`${h}h${String(min%60).padStart(2,'0')}`:`${min}min`}
function left(iso,now){const min=Math.round((Date.parse(iso)-now)/60000);return min>0?` · volta em ${span(min)}`:''}
// Projeção: ponto de partida de cada janela (percentual e tokens já contados quando a medição começou).
export function updateBases(bases,limits,totals,now){const out={...bases};for(const v of limits||[]){if(num(v?.percentUsed)===null||!Date.parse(v.resetsAt))continue;const old=bases?.[v.kind],day=dayId(now);const same=old&&Math.abs(Date.parse(old.resetsAt)-Date.parse(v.resetsAt))<=60000&&v.percentUsed>=old.pct;out[v.kind]=same?old:{resetsAt:v.resetsAt,pct:v.percentUsed,at:now,day,already:totals?.[day]||0}}return out}
// Estimativa: quantos tokens novos "custou" cada 1% desde o ponto de partida, e em quanto tempo o limite acabaria nesse ritmo.
export function projectionRows(v,base,totals,now){if(!base)return [];if(v.percentUsed>=100)return ['Limite esgotado'];const gained=v.percentUsed-base.pct;if(gained<3)return ['Projeção: medindo…'];const rows=[];const spent=Object.entries(totals||{}).reduce((sum,[day,n])=>day>=base.day?sum+n:sum,0)-base.already;const free=Math.max(0,100-v.percentUsed);if(spent>0)rows.push(`Sobram ~${amount(Math.round(free*spent/gained))} tokens`);const passed=now-base.at;if(passed>=(v.kind==='seven_day'?10800000:600000)){const ends=free*passed/gained;rows.push(now+ends<Date.parse(v.resetsAt)?`Acaba em ${span(Math.max(1,Math.round(ends/60000)))} neste ritmo`:'Neste ritmo dura até voltar')}return rows}
export function usageItems(u,now,projected){const out=[];const ctx=num(u?.context?.percent);out.push(ctx===null?{label:'Memória: não informada'}:{label:`Memória: ${Math.round(ctx)}%`,pct:ctx});const limits=limitsOf(u);for(const v of limits)out.push({label:`${nameOf(v)}: ${Math.round(v.percentUsed)}%${left(v.resetsAt,now)}`,pct:v.percentUsed},...(projected?.[v.kind]||[]).map(label=>({label})));if(limits.some(v=>(projected?.[v.kind]||[]).some(x=>x.startsWith('Sobram'))))out.push({label:'Estimativa: só conta este app'});if(!limits.length)out.push({label:'Limites: na 1ª resposta'});else if(num(u?.readAt)!==null)out.push({label:`Lido há ${span(Math.max(1,Math.round((now-u.readAt)/60000)))} · aguardando`});return out}
// Botão do card: o limite mais perto do fim; sem limites, a memória da conversa.
export function usageHeadline(u){const top=limitsOf(u).sort((x,y)=>y.percentUsed-x.percentUsed)[0];if(top)return `${nameOf(top)}: ${num(u?.readAt)!==null?'~':''}${Math.round(top.percentUsed)}% usado`;const ctx=num(u?.context?.percent);return ctx===null?'Consumo –':`Memória: ${Math.round(ctx)}% usada`}
