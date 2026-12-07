// Contadores locais do que foi usado nesta conversa. Só nomes e quantidades; sem rede, sem texto de mensagens.
const clean=(v,n=80)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f-\x9f‪-‮⁦-⁩]/g,' ').replace(/\b(?:sk-[\w-]{12,}|gh[pousr]_[\w-]{12,}|github_pat_[\w-]{12,}|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g,'[ocultado]').replace(/\s+/g,' ').trim().slice(0,n):''
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null
export const emptyActivity=()=>({skills:[],agents:[]})
export function restoreActivity(v){return {skills:Array.isArray(v?.skills)?v.skills.filter(x=>typeof x?.name==='string'&&num(x.n)!==null).slice(0,50):[],agents:Array.isArray(v?.agents)?v.agents.filter(x=>typeof x?.id==='string'&&typeof x.name==='string').slice(-50):[]}}
export function addSkill(a,name){const k=clean(name);if(!k)return false;const x=a.skills.find(v=>v.name===k);if(x)x.n++;else if(a.skills.length<50)a.skills.push({name:k,n:1});else return false;return true}
export function addAgent(a,id,name){if(typeof id!=='string'||!id)return false;a.agents.push({id,name:clean(name)||'Subagente',state:'em execução'});if(a.agents.length>50)a.agents.shift();return true}
export function endAgent(a,id,aborted){const x=a.agents.find(v=>v.id===id);if(!x)return false;x.state=aborted?'interrompido':'encerrado';return true}
const LIMITS={five_hour:'5 horas',seven_day:'Semana'}
export function usageItems(u){const out=[];const ctx=num(u?.context?.percent);out.push(ctx===null?{label:'Memória da conversa: não informada'}:{label:`Memória: ${Math.round(ctx)}%`,pct:ctx});const limits=(Array.isArray(u?.rateLimits)?u.rateLimits:[]).filter(v=>num(v?.percentUsed)!==null).slice(0,4);for(const v of limits)out.push({label:`${LIMITS[v.kind]||'Limite '+(clean(v.kind,40)||'do plano')}: ${Math.round(v.percentUsed)}%`,pct:v.percentUsed});if(!limits.length)out.push({label:'Limites do plano: não informados'});return out}
