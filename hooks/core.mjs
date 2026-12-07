// Pure state machine. No network, shell, filesystem or model access.
export const VERSION = 1
export const STATES = ['pendente','executando','bloqueada','conferir','concluida','dispensada']
export const DONE = new Set(['concluida','dispensada'])
const copy = x => JSON.parse(JSON.stringify(x))
// Strip control characters, terminal escapes and common secret patterns.
export function clean(v, max=320) {
  return typeof v === 'string' ? v.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\b(?:sk-[\w-]{12,}|gh[pousr]_[\w-]{12,}|github_pat_[\w-]{12,}|AKIA[A-Z0-9]{16}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g,'[ocultado]').replace(/\s+/g,' ').trim().slice(0,max) : ''
}
export function initial() { return {version:VERSION, goal:null, history:[], hidden:false, auto:true} }
export function restore(v) {
  if (!v || v.version!==VERSION || !Array.isArray(v.history)) return initial()
  const g=v.goal
  if (g && (!Array.isArray(g.tasks) || g.tasks.length>200 || !Array.isArray(g.criteria) || !Number.isFinite(g.startedAt) || !Number.isInteger(g.nextId) || typeof g.title!=='string' || !['auto','native'].includes(g.source) || !['planejando','ativa','revisao','concluida','cancelada'].includes(g.status) || g.tasks.some(t=>!t||!Number.isInteger(t.id)||!STATES.includes(t.status)||typeof t.title!=='string'||typeof t.criterion!=='string'))) return initial()
  // o app pode ter ficado fechado: o intervalo não conta como trabalho
  return {...initial(),...copy(v),goal:g?{...copy(g),working:false,runningSince:null}:null}
}
export const terminal = g => !!g && ['concluida','cancelada'].includes(g.status)
function archive(s) { if(s.goal) s.history=[...s.history,copy(s.goal)].slice(-10) }
export function newNative(s,now) {
  const n=copy(s); archive(n)
  n.goal={id:String(now),source:'native',title:'Definindo a meta…',criteria:[],tasks:[],nextId:1,status:'planejando',startedAt:now,endedAt:null,working:false,validation:null,nativeCheck:null}
  return n
}
export function cancelNative(s,now) {
  const n=copy(s); if(n.goal?.source==='native'&&!terminal(n.goal)) {n.goal.status='cancelada';n.goal.endedAt=now;n.goal.working=false} return n
}
export function cancelAutomatic(s,now) {
  const n=copy(s); if(n.goal?.source==='auto'&&!terminal(n.goal)) {n.goal.status='cancelada';n.goal.endedAt=now;n.goal.working=false} return n
}
export function progress(g) {
  const tasks=(g?.tasks||[]).filter(t=>t.status!=='dispensada')
  const done=tasks.filter(t=>t.status==='concluida').length
  return {done,total:tasks.length,pct:tasks.length?Math.floor(done/tasks.length*100):null}
}
// Andamento do pedido atual (etapa): a em execução; senão a primeira aberta do último pedido registrado.
export function currentRequest(g) {
  const tasks=(g?.tasks||[]).filter(t=>t.status!=='dispensada')
  const last=(g?.lastIds||[]).map(id=>tasks.find(t=>t.id===id)).filter(Boolean)
  const name=(tasks.find(t=>t.status==='executando'&&t.group)||last.find(t=>['pendente','bloqueada'].includes(t.status)&&t.group)||(g?.lastIds?null:tasks.find(t=>['pendente','bloqueada'].includes(t.status)&&t.group))||last.at(-1)||tasks.at(-1))?.group
  if(!name)return null
  const list=tasks.filter(t=>t.group===name),done=list.filter(t=>t.status==='concluida').length
  return {name,done,total:list.length,pct:Math.floor(done/list.length*100)}
}
// Soma o tempo em que há trabalho de fato; chamado a cada mudança de estado.
export function account(g,now) {
  if(!g)return
  if(g.workedMs===undefined){if(terminal(g))return;g.workedMs=Math.max(0,(g.paused?g.pausedAt:g.blocked?g.blocked.at:now)-g.startedAt)||0}
  if(g.runningSince!=null)g.workedMs+=Math.max(0,now-g.runningSince)
  g.runningSince=g.working&&!g.paused&&!g.blocked&&!g.held&&!terminal(g)?now:null
}
export function amount(n) {
  if(n>=1e6)return (n/1e6).toFixed(1).replace('.',',')+' mi'
  return n>=1000?Math.round(n/1000)+' mil':String(n||0)
}
// Tokens novos de uma resposta: entrada fora do cache, o que foi guardado no cache e a escrita. A releitura do cache não entra.
export const tokensOf=u=>(u?.input_tokens||0)+(u?.cache_creation_input_tokens||0)+(u?.output_tokens||0)
// Soma na meta e reparte entre as tarefas em execução naquele momento (por isso o número da tarefa é aproximado).
export function addTokens(g,n) {
  g.tokens=(g.tokens||0)+n
  const now=g.tasks.filter(t=>t.status==='executando')
  if(now.length)share(now,n);else g.loose=(g.loose||0)+n
}
function share(list,n) { list.forEach((t,i)=>{t.tokens=(t.tokens||0)+Math.floor(n/list.length)+(i<n%list.length?1:0)}) }
// Dia pela hora do computador (AAAA-MM-DD).
export function dayId(ms,back=0) {
  const d=new Date(ms),two=n=>String(n).padStart(2,'0')
  d.setDate(d.getDate()-back)
  return `${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`
}
// Hoje nesta conversa e neste computador, os seis dias anteriores que têm registro e a soma dos sete.
export function dayRows(totals,now,mine=0) {
  const rows=[`Hoje nesta conversa: ${amount(mine)} tokens`,`Hoje neste PC: ${amount(totals?.[dayId(now)]||0)} tokens`];let sum=totals?.[dayId(now)]||0,before=0
  for(let i=1;i<7;i++){const id=dayId(now,i),n=totals?.[id];if(!n)continue;before++;sum+=n;rows.push(`${id.slice(8)}/${id.slice(5,7)}: ${amount(n)}`)}
  if(before)rows.push(`7 dias: ${amount(sum)} tokens`)
  return rows
}
export function elapsed(g,now) {
  // metas encerradas por versões antigas não têm o tempo de trabalho: valem do início ao fim
  const ms=g.workedMs===undefined?(g.endedAt??now)-g.startedAt:g.workedMs+(g.runningSince!=null?Math.max(0,now-g.runningSince):0)
  const sec=Math.max(0,Math.floor(ms/1000));
  return [Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60].map(x=>String(x).padStart(2,'0')).join(':')
}
// Data e hora curtas da conclusão (hora do computador). Tarefa antiga, sem registro, fica sem data.
export function stamp(ms) {
  if(!Number.isFinite(ms))return ''
  const d=new Date(ms),two=n=>String(n).padStart(2,'0')
  return `${two(d.getDate())}/${two(d.getMonth()+1)} ${two(d.getHours())}:${two(d.getMinutes())}`
}
export function statusLabel(g) {
  if(g.status==='cancelada')return 'CANCELADA'
  if(g.status==='concluida')return 'CONCLUÍDA'
  if(g.status==='planejando'&&!g.blocked)return 'PLANEJANDO'
  if(g.blocked)return 'BLOQUEADA'
  if(g.status==='revisao')return g.source==='native'?'VALIDAÇÃO /GOAL':'EM VALIDAÇÃO'
  if(progress(g).pct===100)return 'EM VALIDAÇÃO'
  if(g.tasks.some(t=>t.status==='bloqueada'))return 'COM BLOQUEIO'
  if(!g.working&&g.tasks.some(t=>t.status==='conferir'))return 'PARA CONFERIR'
  return g.working?'TRABALHANDO':'AGUARDANDO'
}
export function summary(g) {
  if(!g)return 'Nenhuma meta registrada.'
  const p=progress(g)
  return `Meta: ${g.title} | ${statusLabel(g)} | ${p.done}/${p.total} tarefas\n${g.tasks.map(t=>`#${t.id} [${t.status}] ${t.group?`${t.group}: `:''}${t.title}${t.note?` — ${t.note}`:''}`).join('\n')}`
}
function append(g,items) {
  if(!Array.isArray(items)||items.length<1||g.tasks.length+items.length>200) throw Error('Informe entre 1 e 200 tarefas no total.')
  g.loose=0
  g.lastIds=items.map((_,i)=>g.nextId+i)
  for(const x of items) {
    const title=clean(x?.titulo,180), criterion=clean(x?.aceite,300),group=clean(x?.etapa,80)
    if(!title||!criterion)throw Error('Cada tarefa exige título e critério de aceite.')
    g.tasks.push({id:g.nextId++,title,criterion,group,status:'pendente',note:''})
  }
}
export function apply(state,input,now,{working=true}={}) {
  const action=input?.acao; const fail=msg=>({ok:false,state,message:msg});
  if(action==='ver')return {ok:true,state,message:summary(state.goal)}
  const s=copy(state); let g=s.goal
  try {
    if(action==='bloquear'||action==='desbloquear') {
      if(!g||terminal(g))throw Error('Não existe meta em andamento.')
      if(action==='bloquear') {const reason=clean(input.evidencia,300);if(!reason)throw Error('Informe em evidencia o que falta para continuar.');g.blocked={reason,at:now};g.working=false}
      else {if(g.blocked&&!g.paused)g.startedAt+=Math.max(0,now-g.blocked.at);g.blocked=null;g.working=working}
      return {ok:true,state:s,message:`${g.title} | ${statusLabel(g)}`}
    }
    if(action==='planejar') {
      const title=clean(input.titulo,160),criteria=Array.isArray(input.criterios)?input.criterios.map(x=>clean(x,300)).filter(Boolean):[]
      if(!title||criteria.length<1||criteria.length>20)throw Error('Informe título reformulado e 1–20 critérios de aceite.')
      const waiting=g?.source==='native'&&g.status==='revisao'&&now-(g.validation?.at??0)<600000
      if(g&&!terminal(g)&&(waiting||!['planejando','revisao'].includes(g.status)))throw Error('Já existe meta não encerrada. Atualize ou adicione tarefas; não substitua o plano.')
      if(g?.status==='planejando'&&g.source==='native') {g.title=title;g.criteria=criteria;g.status='ativa';g.working=working}
      else {archive(s);g={id:String(now),source:'auto',title,criteria,tasks:[],nextId:1,status:'ativa',startedAt:now,endedAt:null,working,validation:null,nativeCheck:null};s.goal=g}
      append(g,input.tarefas)
    } else {
      // Uma meta por projeto: tarefa nova numa meta concluída reabre a mesma meta, sem contar o tempo parado.
      if(action==='adicionar'&&g?.status==='concluida'&&g.source!=='native'&&Array.isArray(input.tarefas)&&input.tarefas.length) {g.startedAt+=Math.max(0,now-(g.endedAt??now));Object.assign(g,{endedAt:null,source:'auto',status:'ativa',working,validation:null,nativeCheck:null,blocked:null,paused:false})}
      const confirming=action==='atualizar'&&g?.status==='concluida'&&Array.isArray(input.atualizacoes)&&input.atualizacoes.length>0&&input.atualizacoes.every(c=>g.tasks.find(t=>t.id===c?.id)?.status==='conferir')
      if(!g||(terminal(g)&&!confirming)||g.status==='planejando')throw Error('Não existe plano em andamento. Use planejar quando houver uma nova meta.')
      if(action==='adicionar') {
        const title=clean(input.titulo,160),criteria=Array.isArray(input.criterios)?input.criterios.map(x=>clean(x,300)).filter(Boolean).slice(0,20):[]
        // Meta fixa (/goal): objetivo e critérios não mudam por aqui; só entram tarefas.
        const fixed=g.source==='native'
        if(fixed&&!input.tarefas?.length)throw Error('A meta é fixa: o texto não muda por aqui. Para trocar, só se o usuário pedir, ligando a meta nova.')
        if(input.tarefas?.length||(!title&&!criteria.length))append(g,input.tarefas)
        if(!fixed){if(title)g.title=title;if(criteria.length)g.criteria=criteria}
        g.validation=null;g.status='ativa'
      }
      else if(action==='atualizar') {
        const changes=input.atualizacoes;
        if(!Array.isArray(changes)||!changes.length||changes.length>100)throw Error('Informe as atualizações das tarefas.')
        const ids=new Set(),direct=[]
        for(const c of changes) {
          if(ids.has(c.id))throw Error('ID repetido na mesma atualização.');ids.add(c.id)
          const t=g.tasks.find(t=>t.id===c.id),status=c.estado,note=clean(c.evidencia,400)
          if(!t||!STATES.includes(status))throw Error('ID ou estado inválido.')
          if(['concluida','dispensada','bloqueada','conferir'].includes(status)&&!note)throw Error('Conclusão, dispensa ou bloqueio exige evidência/justificativa.')
          if(t.status==='concluida'&&status==='dispensada')throw Error('Não dispense uma tarefa concluída; reabra primeiro se necessário.')
          if(['concluida','conferir'].includes(status)&&['pendente','bloqueada'].includes(t.status)&&!t.tokens)direct.push(t)
          if(!DONE.has(status))delete t.at;else if(t.status!==status)t.at=now
          t.status=status;t.note=note
        }
        // Terminada sem passar por "executando": fica com o gasto que ainda não tinha dono.
        if(direct.length&&g.loose)share(direct,g.loose)
        g.loose=0
        // Meta concluída continua concluída se o item foi aceito; se voltou a ficar aberto, ela reabre.
        if(!confirming){g.validation=null;g.status='ativa'}
        else if(changes.some(c=>!DONE.has(c.estado))){g.startedAt+=Math.max(0,now-(g.endedAt??now));Object.assign(g,{endedAt:null,source:'auto',status:'ativa',working,validation:null,nativeCheck:null,blocked:null,paused:false})}
      } else if(action==='validar') {
        const p=progress(g),proof=clean(input.evidencia,1000)
        if(!proof||!p.total||p.done!==p.total||g.tasks.some(t=>!DONE.has(t.status)))throw Error('Validação exige todas as tarefas necessárias concluídas e evidência final.')
        const given=Array.isArray(input.provas)?input.provas.map(x=>clean(x,400)):[]
        const proofs=given.some(Boolean)?given:g.criteria.length===1?[proof]:[]
        if(g.criteria.some((_,i)=>!proofs[i]))throw Error('Falta a prova de cada critério. Envie provas na mesma ordem: '+g.criteria.map((c,i)=>`${i+1}) ${c}`).join('; '))
        g.validation={at:now,proof,proofs:proofs.slice(0,g.criteria.length),by:'claude'};g.blocked=null
        if(g.source==='native') {g.status='revisao'}
        else {g.status='concluida';g.endedAt=now;g.working=false}
      } else throw Error('Ação desconhecida.')
    }
    const p=progress(s.goal)
    const ids=(action==='planejar'||action==='adicionar')&&input.tarefas?.length?` | IDs novos: ${s.goal.tasks.slice(-input.tarefas.length).map(t=>`#${t.id} ${t.title}`).join('; ')}`:''
    return {ok:true,state:s,message:`${s.goal.title} | ${statusLabel(s.goal)} | ${p.done}/${p.total} tarefas${ids}`}
  } catch(e) {return fail(e.message)}
}
// Native goal check is only accepted from structured engine attachment, never model prose.
// Unknown, empty, sentinel or stale records must NOT confirm completion.
export function nativeVerdict(s,attachment,now) {
  const g=s.goal;
  if(!g||g.source!=='native'||terminal(g)||!attachment||attachment.type!=='goal_status'||attachment.sentinel||typeof attachment.met!=='boolean')return s
  if (Number.isFinite(attachment.timestamp) && attachment.timestamp<g.startedAt) return s
  const n=copy(s),ng=n.goal;
  ng.nativeCheck={met:attachment.met,reason:clean(attachment.reason,400),at:now}
  if(attachment.met) {if(ng.title==='Definindo a meta…'&&attachment.condition)ng.title=clean(attachment.condition,160);ng.status='concluida';ng.endedAt=now;ng.working=false;ng.blocked=null}
  else if(!attachment.met&&ng.validation){ng.validation=null;ng.status='ativa'}
  return n
}
