import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,restore,newNative,cancelNative,apply,progress,elapsed,statusLabel,nativeVerdict,clean} from '../hooks/core.mjs'
const plan={acao:'planejar',titulo:'Corrigir atendimento e comprovar resultados',criterios:['Testes passam'],tarefas:[{titulo:'Investigar',aceite:'Causa comprovada'},{titulo:'Corrigir',etapa:'Implementação',aceite:'Teste passa'},{titulo:'Validar',aceite:'Relatório'}]}
const start=(s=initial())=>apply(s,plan,1000).state
const update=(s,id,estado,evidencia='teste simulado')=>apply(s,{acao:'atualizar',atualizacoes:[{id,estado,evidencia}]},2000)
const all=s=>apply(s,{acao:'atualizar',atualizacoes:[1,2,3].map(id=>({id,estado:'concluida',evidencia:'Teste sintético OK'}))},2000).state
const validate=s=>apply(s,{acao:'validar',evidencia:'Relatório sintético'},3000)
test('título reformulado, critérios, etapa e IDs',()=>{const s=start();assert.equal(s.goal.title,plan.titulo);assert.equal(s.goal.tasks[1].group,'Implementação');assert.deepEqual(progress(s.goal),{done:0,total:3,pct:0})})
test('rejeita plano vazio ou sem critérios',()=>{assert.equal(apply(initial(),{...plan,tarefas:[]},1000).ok,false);assert.equal(apply(initial(),{...plan,criterios:[]},1000).ok,false)})
test('bloqueia substituição de uma meta ativa',()=>assert.equal(apply(start(),plan,2000).ok,false))
test('progresso apenas por tarefas registradas',()=>{const s=update(start(),1,'concluida').state;assert.equal(progress(s.goal).pct,33);assert.equal(update(s,2,'concluida','').ok,false)})
test('alteração em lote é atômica',()=>{const s=start();const r=apply(s,{acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'ok'},{id:99,estado:'pendente'}]},2000);assert.equal(r.ok,false);assert.equal(progress(s.goal).done,0)})
test('bloqueio exige evidência e fica explícito',()=>{assert.equal(update(start(),1,'bloqueada','').ok,false);assert.equal(statusLabel(update(start(),1,'bloqueada').state.goal),'COM BLOQUEIO')})
test('nova tarefa recalcula progresso',()=>{const s=update(start(),1,'concluida').state;const n=apply(s,{acao:'adicionar',tarefas:[{titulo:'Regressão',aceite:'Teste'}]},2500).state;assert.equal(progress(n.goal).pct,25)})
test('dispensa registrada é excluída do denominador',()=>{const s=update(start(),1,'dispensada').state;assert.deepEqual(progress(s.goal),{done:0,total:2,pct:0});assert.equal(s.goal.tasks[0].status,'dispensada')})
test('não valida tarefas incompletas ou sem prova',()=>{assert.equal(validate(start()).ok,false);assert.equal(apply(all(start()),{acao:'validar'},3000).ok,false)})
test('100% de tarefas não é conclusão da meta',()=>{const s=all(start());assert.equal(s.goal.status,'ativa');assert.equal(statusLabel(s.goal),'EM VALIDAÇÃO')})
test('validação explícita fecha meta automática e congela tempo',()=>{const s=validate(all(start())).state;assert.equal(s.goal.status,'concluida');assert.equal(elapsed(s.goal,99999),'00:00:02')})
test('nova meta após conclusão preserva histórico',()=>{const s=validate(all(start())).state;const n=apply(s,plan,5000).state;assert.equal(n.history.length,1);assert.equal(n.history[0].status,'concluida')})
test('reabertura reduz progresso e exige nova evidência',()=>{const s=all(start());const n=update(s,2,'pendente').state;assert.equal(progress(n.goal).pct,66);assert.equal(validate(n).ok,false)})
test('persistência não retoma execução fantasma',()=>{const s=start();const r=restore(JSON.parse(JSON.stringify(s)));assert.equal(r.goal.working,false);assert.equal(r.goal.tasks.length,3);assert.equal(restore({version:99}).goal,null)})
test('native mantém condição original fora do armazenamento e aguarda plano reescrito',()=>{const s=newNative(initial(),100);assert.equal(s.goal.title,'Definindo a meta…');assert.equal(start(s).goal.source,'native')})
test('native não confirma sem evidência e veredito estrutural',()=>{const s=validate(all(start(newNative(initial(),100)))).state;assert.equal(s.goal.status,'revisao');assert.equal(nativeVerdict(s,{type:'goal_status',met:'true'},4000),s);assert.equal(nativeVerdict(s,{type:'goal_status',sentinel:true,met:true},4000),s);assert.equal(nativeVerdict(s,{type:'goal_status',met:true,timestamp:10},4000),s);assert.equal(nativeVerdict(s,{type:'goal_status',met:true},4000).goal.status,'concluida')})
test('veredito negativo reabre validação nativa',()=>{const s=validate(all(start(newNative(initial(),100)))).state;const n=nativeVerdict(s,{type:'goal_status',met:false,reason:'Faltou prova'},4000);assert.equal(n.goal.status,'ativa');assert.equal(n.goal.validation,null)})
test('cancelamento nativo não cancela plano automático',()=>{assert.equal(cancelNative(start(newNative(initial(),100)),2000).goal.status,'cancelada');assert.equal(cancelNative(start(),2000).goal.status,'ativa')})
test('sanitização básica não persiste padrões comuns de segredo',()=>{assert.equal(clean('abc sk-1234567890123456'),'abc [ocultado]');assert.equal(clean('\x1b[31mfoo\nbar'),'foo bar')})
test('cancelamento local não encerra mecanismo nativo',async()=>{const {cancelAutomatic}=await import('../hooks/core.mjs');assert.equal(cancelAutomatic(start(),2000).goal.status,'cancelada');assert.equal(cancelAutomatic(start(newNative(initial(),100)),2000).goal.status,'ativa')})
test('estado corrompido não gera painel inválido',()=>{const s=start();s.goal.tasks[0]=null;assert.equal(restore(s).goal,null)})
test('modo lateral permanece recolhido ao registrar nova meta',()=>{const state=initial();state.hidden=true;assert.equal(start(state).hidden,true)})

test('/goal preso em validação não impede plano novo',()=>{const s=validate(all(start(newNative(initial(),100)))).state;assert.equal(s.goal.status,'revisao');const r=apply(s,plan,5000);assert.equal(r.ok,true);assert.equal(r.state.goal.source,'auto');assert.equal(r.state.history.at(-1).status,'revisao')})
