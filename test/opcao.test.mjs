import {test} from 'node:test'
import assert from 'node:assert/strict'
import {register} from '../hooks/register.mjs'
const hooks=[];register((name,filter,fn)=>hooks.push({name,filter:fn?filter:null,fn:fn||filter}),{instrucoes_automaticas:false})
const store=new Map()
const $={clock:{now:async()=>1000,every:()=>{}},session:{id:async()=>'s'},store:{get:async k=>store.get(k),set:async(k,v)=>store.set(k,v)},state:{set:async()=>{}},tool:{register:async x=>({tool:'mcp__quadro-meta__'+x.name})},command:{register:async()=>{}},ui:{invalidate:()=>{},log:()=>{},toast:()=>{}}}
const run=(name,e,command,next=async x=>x)=>hooks.find(h=>h.name===name&&(command?h.filter?.command===command:true)).fn($,e,next)
test('instruções automáticas desligadas: mensagem comum passa sem texto extra; /goal ainda orienta',async()=>{
 await run('session.start',{})
 assert.equal((await run('prompt.submit',{text:'faça tudo'})).context,undefined)
 const r=await run('command.run',{command:'goal',args:'fazer x'},'goal',async()=>({}))
 assert.match(r.context[0],/Este \/goal/)
})
