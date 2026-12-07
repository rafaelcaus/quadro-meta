import {test} from 'node:test'
import assert from 'node:assert/strict'
const store=new Map()
const $={clock:{now:async()=>1000,every:()=>{}},session:{id:async()=>'e'},store:{get:async k=>store.get(k),set:async(k,v)=>store.set(k,v)},state:{set:async()=>{}},tool:{register:async x=>({tool:'mcp__quadro-meta__'+x.name})},command:{register:async()=>{}},ui:{invalidate:()=>{},log:()=>{},toast:()=>{}}}
async function context(options,e){const hooks=[];const {register}=await import('../hooks/register.mjs');register((name,filter,fn)=>hooks.push({name,fn:fn||filter}),options)
 const run=(name,x)=>hooks.find(h=>h.name===name).fn($,x,async y=>y)
 await run('session.start',{});return (await run('prompt.submit',e)).context||[]}
const has=list=>list.some(t=>t.startsWith('ESTILO DE RESPOSTA'))
test('estilo de resposta: desligado de início; ligado entra na mensagem do usuário e não em comando',async()=>{
 assert.equal(has(await context({},{text:'faça x'})),false)
 assert.equal(has(await context({estilo_de_resposta:true},{text:'faça x'})),true)
 assert.equal(has(await context({estilo_de_resposta:true},{text:'/ajuda'})),false)
 const only=await context({estilo_de_resposta:true,instrucoes_automaticas:false},{text:'faça x'})
 assert.equal(only.length,1);assert.equal(has(only),true)
})

import {initial,apply,currentRequest,cancelNative} from '../hooks/core.mjs'
const task=(titulo,etapa)=>({titulo,aceite:'a',etapa})
const mark=(s,id,estado,now=2)=>apply(s,{acao:'atualizar',atualizacoes:[{id,estado,evidencia:'e'}]},now)
test('revisão 3: dá para confirmar um item "conferir" depois da meta concluída',()=>{
 let s=apply(initial(),{acao:'planejar',titulo:'x',criterios:['ok'],tarefas:[task('um','A')]},1).state
 s=mark(s,1,'conferir').state;s.goal.status='concluida';s.goal.endedAt=3
 const ok=mark(s,1,'concluida',5);assert.equal(ok.ok,true);assert.equal(ok.state.goal.status,'concluida');assert.equal(ok.state.goal.endedAt,3);assert.equal(ok.state.goal.tasks[0].at,5)
 const back=mark(s,1,'pendente',5);assert.equal(back.state.goal.status,'ativa');assert.equal(back.state.goal.endedAt,null)
 assert.equal(mark(ok.state,1,'pendente',6).ok,false)
})
test('revisão 3: meta salva pela versão anterior mostra o primeiro pedido aberto',()=>{
 let s=apply(initial(),{acao:'planejar',titulo:'x',criterios:['ok'],tarefas:[task('a','Analisar'),task('b','Corrigir'),task('c','Publicar')]},1).state
 s=mark(mark(s,1,'concluida').state,3,'concluida').state;delete s.goal.lastIds
 assert.equal(currentRequest(s.goal).name,'Corrigir')
})
test('revisão 3: sem instruções automáticas, o aviso de conferir não entra na mensagem',async()=>{
 const hooks=[];const {register}=await import('../hooks/register.mjs');register((name,filter,fn)=>hooks.push({name,fn:fn||filter}),{instrucoes_automaticas:false})
 const run=(name,x)=>hooks.find(h=>h.name===name).fn($,x,async y=>y)
 let s=apply(initial(),{acao:'planejar',titulo:'x',criterios:['ok'],tarefas:[task('um','A')]},1).state
 store.set('session:e',mark(s,1,'conferir').state)
 await run('session.start',{});assert.equal((await run('prompt.submit',{text:'oi'})).context,undefined)
})
