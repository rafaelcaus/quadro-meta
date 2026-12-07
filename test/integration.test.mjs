import {test} from 'node:test'
import assert from 'node:assert/strict'
import {register} from '../hooks/register.mjs'
// Mock of the documented host methods; NOT a real Claude Desktop runtime.
const handlers=[];register((name,filter,fn)=>handlers.push({name,filter:fn?filter:null,fn:fn||filter}));
let clock=1000, opened=[], storage=new Map(), ticks=[], registered=[];
const el={Box:p=>({type:'Box',...p}),Text:p=>({type:'Text',...p}),Button:p=>({type:'Button',...p})}
let shared=null;const $={state:{set:async(ref,v)=>{assert.deepEqual(ref,{plugin:'quadro-meta',key:'snapshot'});shared=v}},clock:{now:async()=>clock,every:(n,f)=>ticks.push(f),after:()=>{}},session:{id:async()=>'fake-conversation'},store:{get:async k=>storage.get(k),set:async(k,v)=>storage.set(k,v)},tool:{register:async x=>{registered.push(x.name);return {tool:'mcp__quadro-meta__'+x.name}}},command:{register:async x=>registered.push(x.name)},ui:{invalidate:()=>{},log:()=>{},toast:()=>{},resolve:()=>el,open:async x=>opened.push(x)}}
const handler=(name,filter)=>handlers.find(x=>x.name===name&&(filter||name!=='command.run'||x.filter)&&(!filter||Object.entries(filter).every(([k,v])=>x.filter?.[k]===v)))?.fn;
const run=(name,e={},filter,next=async x=>x)=>handler(name,filter)($,e,next)
const find=(tree,p)=>{if(!tree||typeof tree!=='object')return null;if(p(tree))return tree;for(const n of tree.children||[]){const r=find(n,p);if(r)return r}return null}
test('hooks: plano, botão, painel, relógio, persistência e passthrough',async()=>{
 await run('session.start');assert.deepEqual(registered,['goal','plano','meta']);
 const r=await run('prompt.submit',{text:'faça tudo q falta',context:['anterior']});assert.equal(r.text,'faça tudo q falta');assert.equal(r.context[0],'anterior');assert.match(r.context[1],/Reformule o objetivo/);
 await run('turn.start');
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Concluir revisão',criterios:['Tudo testado'],tarefas:[{titulo:'Testar',aceite:'Teste passa'}]});
 let band=await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);assert.ok(find(band,x=>x.type==='Text'&&x.children.some(z=>String(z).includes('TRABALHANDO'))));assert.ok(find(band,x=>x.type==='Text'&&x.children.includes('Concluir revisão')));
 await find(band,x=>x.key==='meta-ver').onPress();assert.equal(opened[0].id,'meta-plano');
 clock=62000;await ticks[0]();band=await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);assert.ok(find(band,x=>x.type==='Text'&&x.children.includes('00:01:01')));
 const detail=await run('ui.render',{requestId:'meta-plano'},{component:'Pane'});assert.ok(find(detail,x=>x.type==='Text'&&x.children.some(z=>String(z).includes('Teste passa'))));
 assert.ok(storage.get('session:fake-conversation').goal);assert.equal(shared.title,'Concluir revisão');assert.equal(shared.tasks[0].criterion,'Teste passa');assert.deepEqual(await run('tool.call',{tool:'Bash',command:'ignored'}),{tool:'Bash',command:'ignored'});
 const denied=await run('tool.call',{tool:'mcp__quadro-meta__plano',agentId:'fake',acao:'validar'});assert.match(denied.result,/principal/);
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'teste sintético'}]});
 assert.equal(storage.get('session:fake-conversation').goal.status,'ativa');
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'validar',evidencia:'teste sintético'});assert.equal(storage.get('session:fake-conversation').goal.status,'concluida');
 const native=await run('command.run',{command:'goal',args:'fazer tudo'},{command:'goal'},async()=>({context:['original']}));assert.equal(native.context[0],'original');assert.match(native.context[1],/Este \/goal/);assert.equal(storage.get('session:fake-conversation').goal.source,'native');
 await run('command.run',{command:'goal',args:'clear'},{command:'goal'},async()=>({}));assert.equal(storage.get('session:fake-conversation').goal.status,'cancelada');
});

test('avisos automáticos não recebem orientação',async()=>{
 for(const e of [{text:'x',origin:{kind:'task-notification'}},{text:'x',origin:{kind:'peer'}},{text:'x',isMeta:true}]) assert.equal((await run('prompt.submit',e)).context,undefined);
 for(const kind of ['composer','bridge','sdk']) assert.match((await run('prompt.submit',{text:'faça',origin:{kind}})).context[0],/META/);
});
test('quadro: tarefas, skills, agentes e consumo abrem e fecham sem alterar resultados',async()=>{
 $.session.usage=async()=>({context:{percent:34.4},rateLimits:[{kind:'five_hour',percentUsed:12}]});
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Meta extras',criterios:['ok'],tarefas:[{titulo:'Primeira',aceite:'a'}]});
 const out={result:'ok'};assert.equal(await run('tool.call',{tool:'Skill',skill:'diagnose'},null,async()=>out),out);
 await run('tool.call',{tool:'Skill',skill:'negada'},null,async()=>({deny:'não'}));
 await run('agent.spawn',{subagentType:'Explore'},null,async()=>({agentId:'ag1'}));await run('turn.complete',{agentId:'ag1'});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const press=async k=>find(await draw(),x=>x.key==='meta-'+k).onPress();
 const has=async rx=>!!find(await draw(),x=>x.type==='Text'&&x.children.some(z=>rx.test(String(z))));
 assert.equal(await has(/Primeira/),false);
 const only={skills:[/diagnose/],agentes:[/Explore — encerrado/],consumo:[/34%/,/5h: 12%/]};
 await press('tarefas');assert.ok(await has(/Primeira/));assert.equal(await has(/diagnose/),false);
 await press('tarefas');assert.equal(await has(/Primeira/),false);
 for(const k of ['skills','agentes','consumo']){
  await press(k);for(const [name,list] of Object.entries(only))for(const rx of list)assert.equal(await has(rx),name===k,k+' '+rx);assert.equal(await has(/Primeira/),false);assert.equal(await has(/negada/),false);
  await press(k);assert.equal(await has(/diagnose/),false);
 }
 assert.equal(storage.get('activity:session:fake-conversation').skills[0].name,'diagnose');
});
test('pedido de meta: a ferramenta liga o /goal depois do turno, sem bloquear a mensagem',async()=>{
 const ran=[],filled=[],timers=[];$.clock.after=(ms,fn)=>timers.push(fn);$.command.run=async x=>{ran.push(x);return {}};$.prompt={fill:async x=>filled.push(x)};
 const m=await run('prompt.submit',{text:'meta: terminar a tela',origin:{kind:'sdk'}});assert.equal(m.drop,undefined);assert.match(m.context[0],/mcp__quadro-meta__goal/);
 const r=await run('tool.call',{tool:'mcp__quadro-meta__goal',objetivo:'terminar a tela e testar'});assert.match(r.result,/será ligado/);assert.equal(ran.length,0);
 await timers.shift()();assert.deepEqual(ran,[{command:'goal',args:'terminar a tela e testar'}]);assert.equal(storage.get('session:fake-conversation').goal.source,'native');
 await run('tool.call',{tool:'mcp__quadro-meta__goal',objetivo:'cancelar'});await timers.shift()();assert.equal(ran[1].args,'clear');assert.equal(storage.get('session:fake-conversation').goal.status,'cancelada');
 assert.match((await run('tool.call',{tool:'mcp__quadro-meta__goal',agentId:'a',objetivo:'x'})).result,/principal/);assert.equal(timers.length,0);
 $.command.run=async()=>{throw Error('não')};await run('tool.call',{tool:'mcp__quadro-meta__goal',objetivo:'outra coisa'});await timers.shift()();assert.deepEqual(filled,[{text:'/goal outra coisa'}]);
});

test('/goal cumprido no registro do app encerra a meta; sem veredito válido, não encerra',async()=>{
 const timers=[];$.clock.after=(ms,fn)=>timers.push(fn);$.command.run=async()=>({});let rows=[];
 $.session.info=async()=>({transcriptPath:'t'});$.fs={stat:async()=>({size:10}),read:async()=>rows.map(r=>JSON.stringify(r)).join('\n')};
 clock=500000;await run('tool.call',{tool:'mcp__quadro-meta__goal',objetivo:'somar dois e dois'});await timers.shift()();
 const goal=()=>storage.get('session:fake-conversation').goal;assert.equal(goal().status,'planejando');
 const composed=await run('prompt.compose',{},null,async()=>({sections:[]}));assert.match(composed.sections[0].text,/painel meta/);
 const row=(extra,ts=600000)=>({type:'attachment',timestamp:new Date(ts).toISOString(),attachment:{type:'goal_status',condition:'somar dois e dois',...extra}});
 rows=[row({met:false,sentinel:true}),row({met:true},1000),{type:'user',message:'"goal_status" met true'},{...row({met:true}),isSidechain:true}];
 await run('turn.complete',{});assert.equal(goal().status,'planejando');
 rows.push(row({met:true,reason:'respondido'}));await run('turn.complete',{});assert.equal(goal().status,'concluida');
 const done=await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);assert.ok(find(done,x=>x.type==='Text'&&x.children.includes('100% · objetivo cumprido')));assert.equal(find(done,x=>x.type==='Text'&&x.children.includes('Definindo etapas…')),null);
 assert.equal((await run('prompt.compose',{},null,async()=>({sections:[]}))).sections.length,0);
});

test('topo: pausar, continuar, editar e excluir com confirmação',async()=>{
 const ran=[],timers=[];$.clock.after=(ms,fn)=>timers.push(fn);$.command.run=async x=>{ran.push(x.args);return {}};el.Input=p=>({type:'Input',...p});
 const goal=()=>storage.get('session:fake-conversation').goal;
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const press=async k=>{await find(await draw(),x=>x.key===k).onPress()};const flush=async()=>{while(timers.length)await timers.shift()()};
 clock=900000;await run('tool.call',{tool:'mcp__quadro-meta__goal',objetivo:'revisar o cadastro'});await flush();ran.length=0;
 await run('turn.start');await press('meta-pause');await flush();assert.equal(goal().paused,true);assert.deepEqual(ran,['clear']);assert.ok(find(await draw(),x=>x.type==='Text'&&x.children.includes('⏸ PAUSADA')));
 clock+=60000;await press('meta-play');await flush();assert.equal(goal().paused,false);assert.equal(ran[1],'revisar o cadastro');assert.equal(goal().startedAt,960000);
 await press('meta-edit');await find(await draw(),x=>x.key==='meta-input').onSubmit('revisar o cadastro e testar');await flush();assert.equal(goal().title,'revisar o cadastro e testar');assert.equal(ran[2],'revisar o cadastro e testar');
 await press('meta-delete');assert.ok(goal());await press('meta-delete-no');assert.ok(goal());
 await press('meta-delete');await press('meta-delete-yes');await flush();assert.equal(goal(),null);assert.equal(ran[3],'clear');assert.equal(await draw(),null);
 $.command.run=async()=>{throw Error('não')};await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Auto',criterios:['ok'],tarefas:[{titulo:'t',aceite:'a'}]});
 await run('turn.start');await press('meta-pause');assert.equal(goal().paused,true);assert.equal(timers.length,0);
});

test('bloqueio: mostra o que falta, orienta o próximo pedido e desbloqueia',async()=>{
 const goal=()=>storage.get('session:fake-conversation').goal;
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const has=async v=>!!find(await draw(),x=>x.type==='Text'&&x.children.includes(v));
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 $.prompt={submit:async()=>({})};$.clock.after=()=>{};await find(await draw(),x=>x.key==='meta-play').onPress();assert.equal(goal().paused,false);
 assert.match((await call({acao:'bloquear'})).result,/o que falta/);
 await call({acao:'bloquear',evidencia:'autorizar a publicação'});assert.ok(await has('! BLOQUEADA'));assert.ok(await has('autorizar a publicação'));
 const r=await run('prompt.submit',{text:'pode publicar',origin:{kind:'sdk'}});assert.match(r.context[0],/META BLOQUEADA aguardando: autorizar a publicação/);assert.match(r.context[1],/acao=bloquear/);
 await call({acao:'desbloquear'});assert.equal(goal().blocked,null);assert.equal(await has('! BLOQUEADA'),false);
});

test('skill digitada com / é contada; comando do app e de mod não',async()=>{
 const h=handlers.find(x=>x.name==='command.run'&&!x.filter).fn;
 $.command.list=async()=>[{name:'diagnose',source:'user'},{name:'goal',source:'builtin'},{name:'central',source:'plugin'}];
 const out={text:'ok'};for(const command of ['diagnose','goal','central'])assert.equal(await h($,{command},async()=>out),out);
 const names=storage.get('activity:session:fake-conversation').skills.map(x=>x.name);assert.ok(names.includes('diagnose'));assert.equal(names.includes('goal'),false);assert.equal(names.includes('central'),false);
});

test('bloqueada: tempo parado, botão Retomar pede para continuar sem virar autorização',async()=>{
 const sent=[],timers=[];$.clock.after=(ms,fn)=>timers.push(fn);$.prompt={submit:async x=>{sent.push(x.text);return {}}};
 const goal=()=>storage.get('session:fake-conversation').goal;
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 clock=2000000;await call({acao:'desbloquear'});await find(await draw(),x=>x.key==='meta-play')?.onPress();while(timers.length)await timers.shift()();sent.length=0;await run('turn.start');const t0=goal().startedAt;
 await call({acao:'bloquear',evidencia:'autorizar a publicação'});
 clock+=90000;await ticks[0]();let d=await draw();assert.equal(find(d,x=>x.key==='meta-pause'),null);assert.equal(find(d,x=>x.key==='meta-play').label,'▶ Retomar');
 const frozen=find(d,x=>x.type==='Text'&&/^\d\d:\d\d:\d\d$/.test(String(x.children[0]))).children[0];
 clock+=90000;await ticks[0]();assert.ok(find(await draw(),x=>x.type==='Text'&&x.children[0]===frozen));
 await find(await draw(),x=>x.key==='meta-play').onPress();while(timers.length)await timers.shift()();
 assert.equal(goal().blocked,null);assert.equal(goal().startedAt,t0+180000);assert.match(sent[0],/NÃO é autorização/);assert.match(sent[0],/autorizar a publicação/);
});

test('layout: meta na linha do selo, contadores, sim visível e campo de várias linhas',async()=>{
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 let d=await draw();const head=d.children[0];assert.ok(find(head,x=>x.type==='Text'&&/^(Meta|Plano): $/.test(String(x.children[0]))));
 for(const [k,rx] of [['meta-tarefas',/Tarefas \d+\/\d+/],['meta-skills',/Skills \d+/],['meta-agentes',/Agentes \d+/],['meta-consumo',/^(5h|Semana|Memória): \d+% usad[oa]$|^Consumo –$/]])assert.match(find(d,x=>x.key===k).label,rx);
 assert.equal(find(head,x=>x.type==='Button'),null);
 await find(d,x=>x.key==='meta-delete').onPress();d=await draw();assert.equal(find(d,x=>x.key==='meta-delete-yes').label,'✔ Sim');await find(d,x=>x.key==='meta-delete-no').onPress();
 await find(await draw(),x=>x.key==='meta-edit').onPress();d=await draw();assert.equal(find(d,x=>x.key==='meta-input').rows,4);await find(d,x=>x.key==='meta-edit').onPress();
});

test('tarefas ocupam a largura toda e aparecem completas',async()=>{
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 await find(await draw(),x=>x.key==='meta-tarefas').onPress();const d=await draw();
 const box=find(d,x=>x.type==='Box'&&x.width==='100%'&&x.children?.[0]?.children?.[0]==='Tarefas');assert.ok(box);
 assert.ok(box.children.slice(1).every(x=>x.wrap==='wrap'));
 const col=(v,n)=>find(v,x=>x.type==='Box'&&x.width===n[1]&&x.children?.[0]?.children?.[0]===n[0]);
 const all=[['Skills','100%'],['Agentes','100%'],['Limites (usado)','50%'],['Tokens novos','50%']];
 for(const n of all)assert.ok(!col(d,n),'tarefas não abre '+n[0]);
 for(const [key,mine] of [['meta-skills',['Skills']],['meta-agentes',['Agentes']],['meta-consumo',['Limites (usado)','Tokens novos']]]){
  await find(await draw(),x=>x.key===key).onPress();const v=await draw();
  for(const n of all)assert.equal(!!col(v,n),mine.includes(n[0]),key+' '+n[0]);
  assert.ok(!col(v,['Tarefas','100%']),key+' não mostra tarefas');
  await find(v,x=>x.key===key).onPress();for(const n of all)assert.ok(!col(await draw(),n));
 }
});

test('muitas tarefas: todas aparecem, inclusive concluídas, antes das três colunas',async()=>{
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 const draw=()=>run('ui.render',{props:{maxRows:17}},{component:'AbovePrompt'},async()=>null);
 await call({acao:'adicionar',tarefas:Array.from({length:9},(_,i)=>({titulo:'Item longo '+(i+1),aceite:'a'}))});
 const first=await draw();await find(first,x=>x.key==='meta-tarefas').onPress();
 const d=await draw();
 assert.ok(!find(d,x=>x.key==='meta-down'));
 for(let i=1;i<=9;i++)assert.ok(find(d,x=>x.type==='Text'&&String(x.children[0]).includes('Item longo '+i)),'faltou '+i);
 await find(d,x=>x.key==='meta-tarefas').onPress();
});

test('pergunta aberta na tela: quadro BLOQUEADA até responder, mesmo se pular',async()=>{
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Meta pergunta',criterios:['ok'],tarefas:[{titulo:'Perguntar',aceite:'a'}]});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const goal=()=>storage.get('session:fake-conversation').goal;
 const has=async v=>!!find(await draw(),x=>x.type==='Text'&&x.children.some(z=>String(z).includes(v)));
 const out={result:'azul'};let during;
 assert.equal(await run('tool.call',{tool:'AskUserQuestion'},null,async()=>{during={blocked:!!goal().blocked,badge:await has('BLOQUEADA'),play:!!find(await draw(),x=>x.key==='meta-play')};return out}),out);
 assert.deepEqual(during,{blocked:true,badge:true,play:false});
 assert.equal(goal().blocked,null);assert.equal(await has('BLOQUEADA'),false);
 await assert.rejects(()=>run('tool.call',{tool:'AskUserQuestion'},null,async()=>{throw Error('parou')}),/parou/);
 assert.ok(goal().blocked,'pergunta interrompida mantém o bloqueio');
 await run('tool.call',{tool:'AskUserQuestion'},null,async()=>out);assert.equal(goal().blocked,null);
 const head=(await draw()).children[0];assert.ok(find(head,x=>x.type==='Box'&&x.minWidth===0&&x.overflow==='hidden'));
});

test('roda verde gira em andamento e some quando depende do usuário',async()=>{
 el.Svg=p=>({type:'Svg',...p});
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const spin=async()=>find((await draw()).children[0],x=>x.type==='Svg'&&x.source.includes('animateTransform'));
 await call({acao:'planejar',titulo:'Meta giro',criterios:['ok'],tarefas:[{titulo:'Um',aceite:'a'},{titulo:'Dois',aceite:'a'}]});
 const on=await spin();assert.ok(on,'em andamento');assert.match(on.source,/from="0 6 6" to="360 6 6"/);assert.match(on.source,/#5fd0a3/);
 await call({acao:'bloquear',evidencia:'sua resposta'});assert.ok(!await spin(),'bloqueada');
 await call({acao:'desbloquear'});assert.ok(await spin());
 await find(await draw(),x=>x.key==='meta-delete').onPress();await find(await draw(),x=>x.key==='meta-delete-yes').onPress();
 delete el.Svg;
});

test('meta bloqueada: /goal não re-chama; pergunta respondida libera o bloqueio',async()=>{
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 const goal=()=>storage.get('session:fake-conversation').goal;
 const stop=()=>run('classic.Stop',{},null,async()=>({block:'continue a meta',systemMessage:'x'}));
 await call({acao:'planejar',titulo:'Meta parada',criterios:['ok'],tarefas:[{titulo:'Um',aceite:'a'}]});
 assert.equal((await stop()).block,'continue a meta','sem bloqueio o /goal segue normal');
 const b=await call({acao:'bloquear',evidencia:'sua cor favorita'});assert.match(b.result,/AskUserQuestion/);
 const held=await stop();assert.equal(held.block,undefined);assert.equal(held.systemMessage,'x');
 const skip={result:{questions:[],answers:{'Qual cor?':'[No preference]'}}};
 assert.equal(await run('tool.call',{tool:'AskUserQuestion'},null,async()=>skip),skip);assert.ok(goal().blocked,'Pular mantém o bloqueio');
 assert.equal((await stop()).block,undefined,'depois de Pular o /goal não re-chama');
 await run('tool.call',{tool:'AskUserQuestion'},null,async()=>({result:{questions:[],answers:{'Qual cor?':'Azul'}}}));assert.equal(goal().blocked,null);
 assert.equal((await stop()).block,'continue a meta');
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 await find(await draw(),x=>x.key==='meta-delete').onPress();await find(await draw(),x=>x.key==='meta-delete-yes').onPress();
});

test('botões de ação interrompem de verdade a resposta em andamento',async()=>{
 const order=[],timers=[];
 $.turn={abort:async x=>order.push('abort '+x.turnId)};$.clock.after=(ms,fn)=>timers.push(fn);
 $.command.run=async x=>{order.push(x.command+' '+x.args);return {}};$.prompt={fill:async()=>{},submit:async x=>{order.push('submit');return {}}};
 const flush=async()=>{while(timers.length)await timers.shift()()};
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const press=async k=>find(await draw(),x=>x.key==='meta-'+k).onPress();
 const goal=()=>storage.get('session:fake-conversation').goal;
 const turn=id=>run('turn.start',{turnId:id});
 const start=async()=>{await run('tool.call',{tool:'mcp__quadro-meta__goal',objetivo:'escrever ideias'});await flush();order.length=0};

 await start();await turn('t1');await press('pause');await flush();
 assert.deepEqual(order,['abort t1','goal clear']);assert.equal(goal().paused,true);
 const m=await run('prompt.submit',{text:'outra coisa',origin:{kind:'composer'}});assert.match(m.context.join(' '),/META PAUSADA/);
 order.length=0;await press('play');await flush();assert.deepEqual(order,['goal escrever ideias']);

 order.length=0;await turn('t2');await press('edit');await find(await draw(),x=>x.key==='meta-input').onSubmit('novo objetivo');await flush();
 assert.deepEqual(order,['abort t2','goal novo objetivo']);

 order.length=0;await turn('t3');await press('delete');await press('delete-yes');await flush();
 assert.deepEqual(order,['abort t3','goal clear']);assert.equal(goal(),null);

 await start();await turn('t4');await run('turn.complete',{turnId:'t4'});order.length=0;
 await press('delete');await press('delete-yes');await flush();assert.deepEqual(order,['goal clear'],'parado: nada a interromper');
});

test('cada botão de ação tem sua cor; editar tem Salvar verde e Cancelar vermelho',async()=>{
 el.Input=p=>({type:'Input',...p});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const color=async k=>find(await draw(),x=>x.type==='Box'&&x.children?.[0]?.key==='meta-'+k)?.backgroundColor;
 const press=async k=>find(await draw(),x=>x.key==='meta-'+k).onPress();
 const goal=()=>storage.get('session:fake-conversation').goal;
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Meta cores',criterios:['ok'],tarefas:[{titulo:'Um',aceite:'a'}]});
 const GREEN='#1f7a4d',RED='#a23530';
 const used=[await color('play')||await color('pause'),await color('ver'),await color('edit'),await color('delete')];
 assert.equal(new Set(used).size,4,'cores: '+used);
 await press('delete');assert.equal(await color('delete-yes'),GREEN);assert.equal(await color('delete-no'),RED);await press('delete-no');
 await press('edit');assert.equal(await color('save'),GREEN);assert.equal(await color('cancel'),RED);
 await press('cancel');assert.ok(!find(await draw(),x=>x.key==='meta-input'));assert.equal(goal().title,'Meta cores');
 await press('edit');find(await draw(),x=>x.key==='meta-input').onInput('Meta cores nova');await press('save');
 assert.equal(goal().title,'Meta cores nova');assert.ok(!find(await draw(),x=>x.key==='meta-input'));
 await press('delete');await press('delete-yes');delete el.Input;
});

test('quadro parado: lembra de marcar quando o trabalho anda e a tarefa não muda',async()=>{
 $.session.id=async()=>'conversa-lembrete';
 const call=x=>run('tool.call',x,null,async()=>({result:'ok'}));
 const plan=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 await plan({acao:'planejar',titulo:'Lembrete',criterios:['ok'],tarefas:[{titulo:'Primeira',aceite:'a'},{titulo:'Segunda',aceite:'b'}]});
 for(let i=0;i<5;i++)assert.equal((await call({tool:'Bash'})).context,undefined);
 assert.match((await call({tool:'Bash'})).context[0],/QUADRO.*#1 Primeira.*#2 Segunda/);
 assert.equal((await call({tool:'Bash'})).context,undefined);
 assert.match((await call({tool:'mcp__ccd_turn__update_plan',advance:true})).context[0],/QUADRO/);
 assert.match((await call({tool:'TaskUpdate',status:'completed'})).context[0],/QUADRO/);
 assert.equal((await call({tool:'mcp__ccd_turn__update_plan',items:[{content:'x',status:'in_progress'}]})).context,undefined);
 assert.equal((await call({tool:'TaskUpdate',status:'completed',agentId:'sub'})).context,undefined);
 await plan({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'e'},{id:2,estado:'concluida',evidencia:'e'}]});
 assert.equal((await call({tool:'TaskUpdate',status:'completed'})).context,undefined);
});

test('todo pedido ganha meta: sem meta, a primeira ação do pedido cobra o plano uma vez',async()=>{
 $.session.id=async()=>'conversa-sem-meta';
 const call=x=>run('tool.call',x,null,async()=>({result:'ok'}));
 const asked=await run('prompt.submit',{text:'resolva isso no meu codex',origin:{kind:'sdk'}});
 assert.match(asked.context.at(-1),/3 PASSOS OU MAIS/);assert.ok(asked.context.at(-1).length<1200,'texto curto: '+asked.context.at(-1).length);
 await run('turn.start');
 assert.equal((await call({tool:'ToolSearch'})).context,undefined);
 assert.equal((await call({tool:'Bash',agentId:'sub'})).context,undefined);
 assert.equal((await call({tool:'Bash'})).context,undefined);assert.equal((await call({tool:'Read'})).context,undefined);
 assert.match((await call({tool:'Bash'})).context[0],/SEM META.*acao=planejar/);
 assert.equal((await call({tool:'Bash'})).context,undefined);
 await run('turn.start');await call({tool:'Read'});await call({tool:'Read'});assert.match((await call({tool:'Read'})).context[0],/SEM META/);
 await run('turn.start');
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Codex',criterios:['abre'],tarefas:[{titulo:'Corrigir',aceite:'abre'}]});
 assert.equal((await call({tool:'Bash'})).context,undefined);
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'e'}]});
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'validar',evidencia:'e'});
 assert.equal((await call({tool:'Bash'})).context,undefined);
 await run('turn.start');await call({tool:'Bash'});await call({tool:'Bash'});assert.match((await call({tool:'Bash'})).context[0],/SEM META/);
});

test('retomada: resposta do usuário libera na hora; sem confirmação o bloqueio volta',async()=>{
 $.session.id=async()=>'conversa-retomada';const goal=()=>storage.get('session:conversa-retomada').goal;
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 const say=(text,extra={})=>run('prompt.submit',{text,origin:{kind:'composer'},...extra});
 await run('command.run',{command:'goal',args:'clear'},{command:'goal'},async()=>({}));
 clock=500000;await run('turn.start',{turnId:'r1'});
 await call({acao:'planejar',titulo:'Retomada',criterios:['ok'],tarefas:[{titulo:'Um',aceite:'a'}]});
 await call({acao:'bloquear',evidencia:'escolher a cor'});await run('turn.complete',{turnId:'r1'});
 const startedAt=goal().startedAt;
 // outro assunto: libera enquanto atende, volta igual no fim
 clock=600000;const other=await say('que horas são?');assert.equal(goal().blocked,null);assert.match(other.context[0],/escolher a cor/);
 await run('turn.start',{turnId:'r2'});await run('turn.complete',{turnId:'r2'});
 assert.equal(goal().blocked.reason,'escolher a cor');assert.equal(goal().startedAt,startedAt);
 // o Parar do app nativo também enxerga o bloqueio de volta
 await say('e o dólar?');await run('classic.Stop',{});assert.equal(goal().blocked.reason,'escolher a cor');
 // resposta confirmada pelo Claude: continua liberada
 clock=700000;await say('azul');await run('turn.start',{turnId:'r3'});await call({acao:'desbloquear'});await run('turn.complete',{turnId:'r3'});
 assert.equal(goal().blocked,null);assert.equal(goal().held,undefined);
 // aviso automático, subagente e comando não liberam
 await call({acao:'bloquear',evidencia:'sua assinatura'});
 for(const e of [{origin:{kind:'task-notification'}},{origin:{kind:'plugin'}},{isMeta:true},{agentId:'x'}]){await say('x',e);assert.ok(goal().blocked)}
 await say('/clear');assert.ok(goal().blocked);
 await call({acao:'desbloquear'});
});

test('pausa manual: mensagem não retoma, sem orientação de meta e o plano não muda',async()=>{
 $.session.id=async()=>'conversa-retomada';const goal=()=>storage.get('session:conversa-retomada').goal;
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 $.turn={abort:async()=>{}};
 await call({acao:'bloquear',evidencia:'x'});await call({acao:'desbloquear'});
 await find(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null),x=>x.key==='meta-play'||x.key==='meta-pause').onPress();
 if(!goal().paused){await find(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null),x=>x.key==='meta-pause').onPress()}
 assert.equal(goal().paused,true);
 const before=JSON.stringify(goal().tasks);
 const m=await run('prompt.submit',{text:'faça outra coisa',origin:{kind:'composer'}});
 assert.equal(m.context.length,1);assert.match(m.context[0],/META PAUSADA/);assert.equal(goal().paused,true);
 for(const acao of ['adicionar','atualizar','planejar','desbloquear','bloquear','validar'])assert.match((await call({acao,evidencia:'x',titulo:'y',criterios:['z'],tarefas:[{titulo:'n',aceite:'a'}],atualizacoes:[{id:1,estado:'executando'}]})).result,/pausada/i,acao);
 assert.equal(JSON.stringify(goal().tasks),before);assert.equal(goal().paused,true);
 assert.match((await call({acao:'ver'})).result,/Retomada/);
});

test('skills: separa as deste pedido das usadas antes',async()=>{
 $.session.id=async()=>'conversa-skills';
 const use=skill=>run('tool.call',{tool:'Skill',skill},null,async()=>({result:'ok'}));
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const lines=async()=>{const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&n.children.join('')!=='✅')out.push(n.children.join(''));(n.children||[]).forEach(walk)};walk(await draw());return out.filter(x=>/Neste pedido|Antes|✦|Nenhuma skill/.test(x))};
 await run('session.start');
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Skills',criterios:['ok'],tarefas:[{titulo:'t',aceite:'a'}]});
 await find(await draw(),x=>x.key==='meta-skills').onPress();
 await run('turn.start');await use('antiga');await use('repetida');await run('turn.complete',{});
 assert.deepEqual(await lines(),['Neste pedido','✦ antiga','✦ repetida']);
 await run('turn.start');
 assert.deepEqual(await lines(),['Neste pedido','Nenhuma skill ainda.','Antes','✦ antiga','✦ repetida']);
 await use('repetida');await use('nova');
 assert.deepEqual(await lines(),['Neste pedido','✦ repetida (2x)','✦ nova','Antes','✦ antiga']);
 // skill de subagente ou turno de subagente não abre pedido novo
 await run('turn.start',{agentId:'a'});await run('turn.complete',{agentId:'a'});
 assert.equal((await lines())[1],'✦ repetida (2x)');
});

test('consumo: diz que é usado, mostra o limite mais perto do fim e atualiza durante o trabalho',async()=>{
 $.session.id=async()=>'conversa-consumo';
 let five=68, week=9;const t0=5000000;
 $.session.usage=async()=>({context:{percent:20},rateLimits:[{kind:'five_hour',percentUsed:five,resetsAt:new Date(t0+72*60000).toISOString()},{kind:'seven_day',percentUsed:week,resetsAt:new Date(t0+(2*24+5)*3600000).toISOString()}]});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const chip=async()=>find(await draw(),x=>x.key==='meta-consumo').label;
 const has=async v=>!!find(await draw(),x=>x.type==='Text'&&x.children.includes(v));
 clock=t0;await run('session.start');
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Consumo',criterios:['ok'],tarefas:[{titulo:'t',aceite:'a'}]});
 assert.equal(await chip(),'5h: 68% usado');
 await find(await draw(),x=>x.key==='meta-consumo').onPress();
 assert.ok(await has('Memória: 20%'));assert.ok(await has('5h: 68% · volta em 1h12'));assert.ok(await has('Semana: 9% · volta em 2d 5h'));assert.ok(await has('Limites (usado)'));assert.ok(await has('Tokens novos'));
 // cada linha do consumo fica em uma linha só, com letra menor
 const rows=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&/^(Memória|5h|Semana): \d+%( ·|$)/.test(String(n.children[0])))rows.push(n);(n.children||[]).forEach(walk)};walk(await draw());assert.equal(rows.length,3);for(const n of rows){assert.equal(n.wrap,'truncate-end');assert.equal(n.size,'footnote');assert.ok(n.children[0].length<=30,n.children[0])}
 // durante o trabalho, sem fim de resposta, o relógio relê o consumo
 five=69.4;clock=t0+15000;await ticks.at(-1)();assert.equal(await chip(),'5h: 69% usado');
 week=90;clock=t0+30000;await ticks.at(-1)();assert.equal(await chip(),'Semana: 90% usado');
 $.session.usage=async()=>({context:{percent:20},rateLimits:[]});storage.delete('limits');clock=t0+45000;await ticks.at(-1)();assert.equal(await chip(),'Memória: 20% usada');
});

test('lista de tarefas: em aberto em cima, concluídas embaixo',async()=>{
 $.session.id=async()=>'conversa-ordem';
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 const lines=async()=>{const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&n.children.join('')!=='✅')out.push(n.children.join(''));(n.children||[]).forEach(walk)};walk(await draw());return out.filter(x=>/^(Em aberto|Concluídas|[✓▶!○–] )/.test(x)&&!x.startsWith('! BLOQUEADA'))};
 await run('session.start');
 await call({acao:'planejar',titulo:'Ordem',criterios:['ok'],tarefas:['um','dois','tres','quatro','cinco'].map(titulo=>({titulo,aceite:'a'}))});
 await call({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'e'},{id:3,estado:'dispensada',evidencia:'e'},{id:4,estado:'executando'}]});
 await find(await draw(),x=>x.key==='meta-tarefas').onPress();
 assert.deepEqual((await lines()).map(v=>v.split(' · ')[0]),['Em aberto','▶  quatro','○  dois','○  cinco','Concluídas','✓  um','–  tres']);
});

test('consumo ao abrir o app: mostra a última leitura marcada como aproximada, até a nova chegar',async()=>{
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const chip=async()=>find(await draw(),x=>x.key==='meta-consumo').label;
 const texts=async()=>{const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&n.children.join('')!=='✅')out.push(n.children.join(''));(n.children||[]).forEach(walk)};walk(await draw());return out};
 const t0=9000000,iso=min=>new Date(t0+min*60000).toISOString();
 const plan=()=>run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Cache',criterios:['ok'],tarefas:[{titulo:'t',aceite:'a'}]});
 $.session.id=async()=>'conversa-cache-1';
 $.session.usage=async()=>({context:{percent:24},rateLimits:[{kind:'five_hour',percentUsed:71,resetsAt:iso(60)},{kind:'seven_day',percentUsed:10,resetsAt:iso(3000)}]});
 clock=t0;await run('session.start');await plan();assert.equal(await chip(),'5h: 71% usado');
 // outra conversa, app recém-aberto: o Claude ainda não informou os limites
 $.session.id=async()=>'conversa-cache-2';$.session.usage=async()=>({context:{percent:5},rateLimits:[]});
 clock=t0+20*60000;await run('session.start');await plan();
 assert.equal(await chip(),'5h: ~71% usado');
 await find(await draw(),x=>x.key==='meta-consumo').onPress();
 let t=await texts();assert.ok(t.includes('5h: 71% · volta em 40min'),t.join('|'));assert.ok(t.includes('Lido há 20min · aguardando'));
 // limite que já voltou não é mostrado
 clock=t0+90*60000;await ticks.at(-1)();assert.equal(await chip(),'Semana: ~10% usado');
 // chegou a leitura nova
 $.session.usage=async()=>({context:{percent:6},rateLimits:[{kind:'five_hour',percentUsed:3,resetsAt:iso(400)}]});
 clock=t0+91*60000;await ticks.at(-1)();assert.equal(await chip(),'5h: 3% usado');assert.equal((await texts()).some(x=>x.startsWith('Lido há')),false);
});

test('concluídas em grupos fechados, com data e hora, o último concluído em cima',async()=>{
 $.session.id=async()=>'conversa-grupos';
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const call=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});
 const all=async()=>{const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&n.children.join('')!=='✅')out.push(n.children.join(''));if(n.type==='Button'&&/^meta-grupo-/.test(n.key))out.push(n.label);(n.children||[]).forEach(walk)};walk(await draw());return out.slice(out.indexOf('Concluídas'))};
 const before=clock;const at=(h,m)=>{clock=new Date(2026,11,7,h,m).getTime()};
 await run('session.start');
 const t=(titulo,etapa)=>({titulo,aceite:'a',...(etapa?{etapa}:{})});
 await call({acao:'planejar',titulo:'Grupos',criterios:['ok'],tarefas:[t('um','Publicar'),t('dois','Publicar'),t('solta'),t('tres','Consumo')]});
 const done=id=>call({acao:'atualizar',atualizacoes:[{id,estado:'concluida',evidencia:'e'}]});
 at(9,5);await done(4);at(10,0);await done(2);at(11,30);await done(3);at(14,45);await done(1);
 // repetir a marcação não muda a hora; reabrir apaga
 at(15,0);await done(4);
 await find(await draw(),x=>x.key==='meta-tarefas').onPress();
 assert.deepEqual(await all(),['Concluídas','▸ Publicar (2) · 07/12 14:45','▸ Consumo (1) · 07/12 09:05','▸ Outras (1) · 07/12 11:30']);
 await find(await draw(),x=>x.type==='Button'&&x.label.startsWith('▸ Publicar')).onPress();
 assert.deepEqual((await all()).slice(1,4),['▾ Publicar (2) · 07/12 14:45','✓  dois · 07/12 10:00','✓  um · 07/12 14:45']);
 await call({acao:'atualizar',atualizacoes:[{id:4,estado:'pendente'}]});
 assert.equal((await all()).some(x=>x.includes('Consumo (')),false);
 clock=before;
});

const planOne=titulo=>run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo,criterios:['ok'],tarefas:[{titulo:'t',aceite:'a'}]});
const goalOf=k=>storage.get('session:'+k).goal;
const talk=text=>run('prompt.submit',{text,origin:{kind:'composer'}});
const plano=x=>run('tool.call',{tool:'mcp__quadro-meta__plano',...x});

test('revisão: trabalho de outro assunto não apaga a pendência',async()=>{
 $.session.id=async()=>'rev-1';await run('session.start');await planOne('A');await plano({acao:'bloquear',evidencia:'assinatura'});
 await talk('arrume outra coisa');await run('turn.start',{turnId:'x'});
 await plano({acao:'adicionar',tarefas:[{titulo:'outra',aceite:'a'}]});await plano({acao:'atualizar',atualizacoes:[{id:2,estado:'executando'}]});
 await run('turn.complete',{turnId:'x'});assert.equal(goalOf('rev-1').blocked?.reason,'assinatura');
});

test('revisão: pausar durante a conferência guarda a pendência',async()=>{
 $.session.id=async()=>'rev-2';$.turn={abort:async()=>{}};await run('session.start');await planOne('B');await plano({acao:'bloquear',evidencia:'assinatura'});
 await talk('hum');await run('turn.start',{turnId:'x'});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 await find(await draw(),x=>x.key==='meta-pause').onPress();await run('turn.complete',{turnId:'x'});
 const g=goalOf('rev-2');assert.equal(g.paused,true);assert.equal(g.blocked?.reason,'assinatura');
 assert.ok(find(await draw(),x=>x.type==='Text'&&x.children.includes('⏸ PAUSADA')));
});

test('revisão: pergunta pulada não troca o motivo do bloqueio',async()=>{
 $.session.id=async()=>'rev-3';await run('session.start');await planOne('C');await plano({acao:'bloquear',evidencia:'assinatura'});
 await talk('outra coisa');await run('turn.start',{turnId:'x'});
 await run('tool.call',{tool:'AskUserQuestion'},null,async()=>({result:{answers:{q:'[No preference]'}}}));
 await run('turn.complete',{turnId:'x'});assert.equal(goalOf('rev-3').blocked.reason,'assinatura');
});

test('revisão: conversa parada não sobrescreve consumo maior da mesma janela',async()=>{
 const t0=20000000,iso=new Date(t0+3600000).toISOString();const use=p=>async()=>({context:{percent:1},rateLimits:[{kind:'five_hour',percentUsed:p,resetsAt:iso}]});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);const chip=async()=>find(await draw(),x=>x.key==='meta-consumo').label;
 storage.delete('limits');clock=t0;
 $.session.id=async()=>'rev-nova';$.session.usage=use(90);await run('session.start');
 $.session.id=async()=>'rev-parada';$.session.usage=use(20);await run('session.start');await planOne('D');
 assert.equal(storage.get('limits').rateLimits[0].percentUsed,90);assert.equal(await chip(),'5h: 90% usado');
 // janela já reiniciada: o número antigo não aparece
 clock=t0+7200000;await ticks.at(-1)();assert.equal(await chip(),'Memória: 1% usada');
});

test('revisão: app fechado no meio da resposta não mistura skills',async()=>{
 $.session.id=async()=>'rev-5';await run('session.start');await run('turn.start',{turnId:'x'});
 await run('tool.call',{tool:'Skill',skill:'antiga'},null,async()=>({result:'ok'}));
 await run('session.start');await run('turn.start',{turnId:'y'});
 const a=storage.get('activity:session:rev-5');assert.notEqual(a.skills[0].r,a.req);
});

test('para você conferir: amarelo, não trava, e some quando conferido',async()=>{
 $.session.id=async()=>'conf-1';await run('session.start');await run('turn.start',{turnId:'c'});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const has=async rx=>!!find(await draw(),x=>x.type==='Text'&&x.children.some(z=>rx.test(String(z))));
 await plano({acao:'planejar',titulo:'C',criterios:['ok'],tarefas:[{titulo:'Ver cores',aceite:'a',etapa:'Cores'}]});
 assert.match((await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'conferir'}]})).result,/evid/i);
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'conferir',evidencia:'olhar na tela'}]});await run('turn.complete',{turnId:'c'});
 assert.ok(await has(/PARA CONFERIR/));assert.ok(await has(/Para você conferir \(1\): Ver cores/));assert.equal(await has(/Precisa de você/),false);
 assert.equal(goalOf('conf-1').blocked??null,null);
 assert.match((await plano({acao:'validar',evidencia:'x'})).result,/concluídas/);
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'usuário viu'}]});assert.equal(await has(/Para você conferir/),false);
});

test('barra e porcentagem são do pedido atual; o total fica no botão Tarefas',async()=>{
 $.session.id=async()=>'pedido-1';await run('session.start');
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const has=async rx=>!!find(await draw(),x=>x.type==='Text'&&x.children.some(z=>rx.test(String(z))));
 const t=(titulo,etapa)=>({titulo,aceite:'a',etapa});
 await plano({acao:'planejar',titulo:'P',criterios:['ok'],tarefas:[t('a','Antigo'),t('b','Antigo'),t('c','Antigo')]});
 await plano({acao:'atualizar',atualizacoes:[1,2,3].map(id=>({id,estado:'concluida',evidencia:'e'}))});
 await plano({acao:'adicionar',tarefas:[t('d','Novo'),t('e','Novo')]});
 await plano({acao:'atualizar',atualizacoes:[{id:4,estado:'concluida',evidencia:'e'}]});
 assert.ok(await has(/^50% · 1\/2 neste pedido$/));assert.equal(find(await draw(),x=>x.key==='meta-tarefas').label,'Tarefas 4/5');
});

test('revisão 2: instrução mantém as regras, e pergunta não é empurrada para meta',async()=>{
 $.session.id=async()=>'rev2-a';await run('session.start');
 const g=(await talk('faça algo')).context.at(-1);
 for(const rx of [/criterios/,/acao=validar/,/não execute/,/Não ignore permissões/,/nem repita/,/quando ele confirmar/])assert.match(g,rx);
 await run('turn.start');const call=()=>run('tool.call',{tool:'Read'},null,async()=>({result:'ok'}));
 await call();await call();assert.match((await call()).context[0],/só uma pergunta/);
});

test('revisão 2: o que o usuário abriu ou fechou continua assim quando chega grupo novo',async()=>{
 $.session.id=async()=>'rev2-b';await run('session.start');
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const heads=async()=>{const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Button'&&/^meta-grupo-/.test(n.key))out.push(n.label);(n.children||[]).forEach(walk)};walk(await draw());return out};
 const done=id=>plano({acao:'atualizar',atualizacoes:[{id,estado:'concluida',evidencia:'e'}]});
 await plano({acao:'planejar',titulo:'G',criterios:['ok'],tarefas:[{titulo:'a',aceite:'a',etapa:'A'}]});await done(1);
 await find(await draw(),x=>x.key==='meta-tarefas').onPress();
 await find(await draw(),x=>x.type==='Button'&&x.label.startsWith('▸ A (1)')).onPress();
 await plano({acao:'adicionar',tarefas:[{titulo:'b',aceite:'a',etapa:'B'}]});await done(2);
 assert.deepEqual((await heads()).map(v=>v.split(' · ')[0]),['▸ B (1)','▾ A (1)']);
});

test('revisão 2: mensagem com itens para conferir leva os números; meta concluída ainda avisa',async()=>{
 $.session.id=async()=>'rev2-c';await run('session.start');await planOne('H');
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'conferir',evidencia:'ver'}]});
 assert.match((await talk('vi, está certo')).context.join(' '),/PARA CONFERIR: #1 t\./);
 const saved=storage.get('session:rev2-c');saved.goal.status='concluida';saved.goal.endedAt=clock;
 $.session.id=async()=>'rev2-d';storage.set('session:rev2-d',saved);await run('session.start');
 assert.ok(find(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null),x=>x.type==='Text'&&x.children.some(z=>String(z).startsWith('Para você conferir (1)'))));
});

test('meta fixa: texto não muda, pedido paralelo recebe orientação própria e a concluída não reabre',async()=>{
 $.session.id=async()=>'fixa';await run('session.start');
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 const head=async()=>{let v=null;const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&/^(Meta|Plano): $/.test(String(n.children[0])))v=n.children.join('');(n.children||[]).forEach(walk)};walk(await draw());return v};
 await run('command.run',{command:'goal',args:'entregar o relatório'},{command:'goal'},async()=>({}));
 await plano({acao:'planejar',titulo:'Relatório',criterios:['pronto'],tarefas:[{titulo:'escrever',aceite:'a'}]});
 assert.equal(await head(),'Meta: Relatório');
 await plano({acao:'adicionar',titulo:'Outra coisa',criterios:['novo'],tarefas:[{titulo:'revisar',aceite:'a'}]});
 let g=goalOf('fixa');assert.equal(g.title,'Relatório');assert.deepEqual(g.criteria,['pronto']);assert.equal(g.tasks.length,2);
 assert.match((await plano({acao:'adicionar',titulo:'Trocar'})).result,/meta é fixa/);
 const ctx=(await talk('quanto é 7 x 8?')).context.at(-1);assert.match(ctx,/^META FIXA em andamento: "Relatório"/);assert.match(ctx,/sem registrar no quadro/);
 await plano({acao:'atualizar',atualizacoes:[1,2].map(id=>({id,estado:'concluida',evidencia:'e'}))});
 await plano({acao:'validar',evidencia:'provado'});
 assert.equal(goalOf('fixa').status,'revisao');
 assert.equal(goalOf('fixa').title,'Relatório');
});

test('meta fixa: concluída não é reaberta por tarefa nova; plano comum aparece como Plano',async()=>{
 $.session.id=async()=>'fixa-2';await run('session.start');
 const {apply,newNative,initial}=await import('../hooks/core.mjs');
 let s=newNative(initial(),1);s=apply(s,{acao:'planejar',titulo:'X',criterios:['ok'],tarefas:[{titulo:'a',aceite:'a'}]},2).state;s.goal.status='concluida';s.goal.endedAt=3;
 assert.equal(apply(s,{acao:'adicionar',tarefas:[{titulo:'b',aceite:'a'}]},4).ok,false);
 const next=apply(s,{acao:'planejar',titulo:'Y',criterios:['ok'],tarefas:[{titulo:'b',aceite:'a'}]},4);assert.equal(next.state.goal.source,'auto');assert.equal(next.state.history.at(-1).title,'X');
 await planOne('Comum');
 const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&n.children.join('')!=='✅')out.push(n.children.join(''));(n.children||[]).forEach(walk)};walk(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null));
 assert.ok(out.includes('Plano: Comum'),out.join('|'));
});

const lines=async()=>{const out=[];const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Text'&&n.children.join('')!=='✅')out.push(n.children.join(''));(n.children||[]).forEach(walk)};walk(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null));return out};
// uma resposta do modelo: pedaços e resultado passam pelo gancho
const step=async(usage,e={},chunks=[])=>{const result={turnId:'t',index:0,answer:'ok',usage};const got=[];const it=handler('turn.step')($,{turnId:'t',index:0,...e},async function*(){for(const c of chunks)yield c;return result});for(;;){const r=await it.next();if(r.done){assert.equal(r.value,result);await new Promise(r=>setImmediate(r));return got}got.push(r.value)}};
const end=(extra={})=>run('turn.complete',{turnId:'t',reason:'answer',isAborted:false,...extra},null,async()=>({text:''}));

test('tempo conta só enquanto há resposta; rodadas e tokens somam',async()=>{
 $.session.id=async()=>'tempo';clock=10000;await run('session.start');
 await run('turn.start',{turnId:'t'});await planOne('Tempo');
 await step({input_tokens:1000,output_tokens:500,cache_creation_input_tokens:500,cache_read_input_tokens:9000});clock=40000;await end();
 clock=999000;assert.ok((await lines()).includes('00:00:30 · 2 mil tokens'),(await lines()).join('|'));
 await run('turn.start',{turnId:'t'});await step({input_tokens:100,output_tokens:100});clock=1009000;await end();
 const g=goalOf('tempo');assert.equal(g.turns,2);assert.equal(g.tokens,2200);assert.equal(g.workedMs,40000);
 await find(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null),x=>x.key==='meta-consumo').onPress();
 assert.ok((await lines()).includes('Plano inteiro: 2 mil tokens · 2 rodadas'),(await lines()).join('|'));
});

test('parar pela mão pausa a meta do /goal, não o plano comum; erro aparece no quadro',async()=>{
 $.session.id=async()=>'parar';await run('session.start');
 await run('turn.start',{turnId:'t'});await planOne('Comum');await end({reason:'aborted',isAborted:true});
 assert.equal(!!goalOf('parar').paused,false);
 await run('turn.start',{turnId:'t'});await end({reason:'error'});
 assert.ok((await lines()).includes('Parou por um erro na última resposta.'));
 await run('turn.start',{turnId:'t'});assert.equal(goalOf('parar').stopNote,undefined);
 $.session.id=async()=>'parar-2';await run('session.start');
 await run('command.run',{command:'goal',args:'meta fixa'},{command:'goal'},async()=>({}));
 await run('turn.start',{turnId:'t'});await plano({acao:'planejar',titulo:'Fixa',criterios:['ok'],tarefas:[{titulo:'a',aceite:'a'}]});
 await end({reason:'aborted',isAborted:true});
 assert.equal(goalOf('parar-2').paused,true);
});

test('concluir exige prova de cada critério',async()=>{
 $.session.id=async()=>'provas';await run('session.start');
 await plano({acao:'planejar',titulo:'P',criterios:['abre','salva'],tarefas:[{titulo:'a',aceite:'a'}]});
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'e'}]});
 assert.match((await plano({acao:'validar',evidencia:'tudo certo'})).result,/1\) abre; 2\) salva/);
 assert.match((await plano({acao:'validar',evidencia:'x',provas:['abriu']})).result,/Falta a prova/);
 await plano({acao:'validar',evidencia:'tudo certo',provas:['abriu na tela','arquivo salvo']});
 assert.deepEqual(goalOf('provas').validation.proofs,['abriu na tela','arquivo salvo']);assert.equal(goalOf('provas').status,'concluida');
});

test('agente em segundo plano aparece no selo em vez de AGUARDANDO',async()=>{
 $.session.id=async()=>'agente';await run('session.start');await planOne('Com agente');
 await run('agent.spawn',{subagentType:'general-purpose',description:'rev'},null,async()=>({agentId:'ag-1'}));
 assert.ok((await lines()).some(x=>x.endsWith('AGENTE TRABALHANDO')),(await lines()).join('|'));
 await run('turn.complete',{agentId:'ag-1',isAborted:false,reason:'answer'},null,async()=>({text:''}));
 assert.ok((await lines()).some(x=>x.endsWith('AGUARDANDO')),(await lines()).join('|'));
});

test('revisão 4: editar o objetivo do /goal refaz critérios e plano',async()=>{
 $.session.id=async()=>'editar';await run('session.start');el.Input=p=>({type:'Input',...p});$.clock.after=()=>{};
 await run('command.run',{command:'goal',args:'fazer A'},{command:'goal'},async()=>({}));
 await plano({acao:'planejar',titulo:'A',criterios:['A pronto'],tarefas:[{titulo:'a',aceite:'a'}]});
 const draw=()=>run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 await find(await draw(),x=>x.key==='meta-edit').onPress();const form=await draw();await find(form,x=>x.key==='meta-input').onSubmit('fazer B');
 let g=goalOf('editar');assert.equal(g.status,'planejando');assert.deepEqual(g.criteria,[]);assert.equal(g.tasks[0].status,'dispensada');
 await plano({acao:'planejar',titulo:'B',criterios:['B pronto'],tarefas:[{titulo:'b',aceite:'a'}]});
 g=goalOf('editar');assert.equal(g.source,'native');assert.deepEqual(g.criteria,['B pronto']);
});

test('revisão 4: meta aberta da versão anterior mantém o tempo; bloqueada não conta durante outro assunto',async()=>{
 const {account,elapsed}=await import('../hooks/core.mjs');
 const old={status:'ativa',startedAt:1000,endedAt:null,working:false};account(old,61000);assert.equal(elapsed(old,999999),'00:01:00');
 const held={status:'ativa',startedAt:0,endedAt:null,working:true,workedMs:5000,runningSince:null,held:{}};account(held,100000);assert.equal(held.runningSince,null);
});

test('tokens: resposta passa intacta; conta na meta (com agentes), na tarefa em execução e no dia',async()=>{
 const mem=storage;$.store.keys=async()=>[...mem.keys()];$.store.delete=async k=>{mem.delete(k)};
 for(const k of [...mem.keys()])if(k.startsWith('tokens:'))mem.delete(k);
 const {dayId}=await import('../hooks/core.mjs');
 const today=new Date(2026,11,7,15,0).getTime();
 mem.set(`tokens:${dayId(today,1)}:outra`,800000);mem.set(`tokens:${dayId(today,9)}:velha`,5);mem.set(`tokens:${dayId(today)}:outra`,1000);
 $.session.id=async()=>'gasto';clock=today;await run('session.start');
 await run('turn.start',{turnId:'t'});await plano({acao:'planejar',titulo:'G',criterios:['ok'],tarefas:[{titulo:'um',aceite:'a'},{titulo:'dois',aceite:'a'}]});
 await step({input_tokens:10,output_tokens:10});
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'executando'}]});
 const chunks=[{kind:'text',index:0,text:'a'},{kind:'text',index:0,text:'b'}];
 const got=await step({input_tokens:1000,output_tokens:2000,cache_creation_input_tokens:3000,cache_read_input_tokens:99999},{},chunks);
 assert.equal(got.length,2);assert.equal(got[0],chunks[0]);assert.equal(got[1],chunks[1]);
 await Promise.all([step({output_tokens:500},{agentId:'ag1'}),step({output_tokens:500},{agentId:'ag2'})]);
 await step(null);
 let g=goalOf('gasto');assert.equal(g.tokens,7020);assert.equal(g.tasks[0].tokens,7000);assert.equal(g.tasks[1].tokens,undefined);
 assert.equal(mem.get(`tokens:${dayId(today)}:gasto`),7020);
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'visto'},{id:2,estado:'executando'}]});
 await step({output_tokens:100});
 g=goalOf('gasto');assert.equal(g.tasks[0].tokens,7000);assert.equal(g.tasks[1].tokens,100);
 const press=async key=>find(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null),x=>x.key===key).onPress();
 await press('meta-consumo');const out=(await lines()).join('|');
 assert.ok(out.includes('Hoje nesta conversa: 7 mil tokens'),out);assert.ok(out.includes('Hoje neste PC: 8 mil tokens'),out);assert.ok(out.includes('06/12: 800 mil'),out);assert.ok(out.includes('7 dias: 808 mil tokens'),out);
 assert.equal(mem.has(`tokens:${dayId(today,9)}:velha`),false);
 await press('meta-tarefas');await press('meta-grupo-0').catch(()=>{});
 const list=(await lines()).join('|')+JSON.stringify(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null));
 assert.ok(/um · [0-9]{2}.[0-9]{2} [0-9]{2}:[0-9]{2} · cerca de 7 mil/.test(list),list.slice(0,600));
});

test('tokens: meta pausada não soma, e falha na conta não quebra a resposta',async()=>{
 $.session.id=async()=>'gasto-2';await run('session.start');
 await run('turn.start',{turnId:'t'});await planOne('Pausa');
 goalOf('gasto-2');
 await find(await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null),x=>x.key==='meta-pause').onPress();
 await step({output_tokens:100});assert.equal(goalOf('gasto-2').tokens,undefined);
 const set=$.store.set;$.store.set=async()=>{throw Error('disco cheio')};
 try{await step({output_tokens:100},{},[{kind:'text',index:0,text:'x'}])}finally{$.store.set=set}
 // gravação travada não segura a resposta
 let free;$.store.set=()=>new Promise(r=>{free=r});
 try{await step({output_tokens:100});await step({output_tokens:100})}finally{$.store.set=set;free?.()}
 // erro do próprio pedido segue para cima, sem contagem
 await assert.rejects(handler('turn.step')($,{turnId:'t',index:0},async function*(){throw Error('api')}).next(),/api/);
});

test('tokens: tarefa terminada direto fica com o gasto sem dono; total no topo do card',async()=>{
 $.session.id=async()=>'direto';await run('session.start');
 await run('turn.start',{turnId:'t'});await plano({acao:'planejar',titulo:'D',criterios:['ok'],tarefas:[{titulo:'um',aceite:'a'},{titulo:'dois',aceite:'a'}]});
 await step({output_tokens:5000});
 await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'e'}]});
 let g=goalOf('direto');assert.equal(g.tasks[0].tokens,5000);assert.equal(g.loose,0);
 await step({output_tokens:900});
 // começar outra tarefa descarta o gasto sem dono (era conversa, não trabalho dela)
 await plano({acao:'atualizar',atualizacoes:[{id:2,estado:'executando'}]});
 g=goalOf('direto');assert.equal(g.tasks[1].tokens,undefined);assert.equal(g.tokens,5900);
 assert.ok((await lines()).some(v=>v.endsWith(' · 6 mil tokens')),(await lines()).join('|'));
});

test('projeção: custo de 1% medido, guardado de uma janela para a outra',async()=>{
 const {updateBases,projectionRows,usageItems,freshest,usageCards,windowSpent}=await import('../hooks/activity.mjs');
 const {dayId}=await import('../hooks/core.mjs');
 const now=new Date(2026,11,7,15,0).getTime(),reset=new Date(now+4*3600000).toISOString(),day=dayId(now);
 const limit=p=>({kind:'five_hour',percentUsed:p,resetsAt:reset});
 const bases=updateBases(null,[limit(40)],{[day]:100000},now);
 assert.deepEqual(bases.five_hour,{resetsAt:reset,pct:40,at:now,day,already:100000});
 assert.deepEqual(projectionRows(limit(41),bases.five_hour),['Projeção: medindo…']);
 // 10% custaram 500 mil: 50 mil por ponto
 const measured=updateBases(bases,[limit(50)],{[day]:600000},now+3600000);
 assert.equal(measured.five_hour.rate,50000);
 assert.deepEqual(projectionRows(limit(50),measured.five_hour),['Sobram ~2,5 mi tokens']);
 assert.deepEqual(projectionRows(limit(100),measured.five_hour),['Limite esgotado']);
 assert.equal(updateBases(measured,[{...limit(2),resetsAt:new Date(now+9*3600000).toISOString()}],{},now).five_hour.rate,50000);
 assert.equal(updateBases(bases,[],{},now).five_hour.pct,40);
 const items=usageItems({rateLimits:[limit(50)]},now,{five_hour:['Sobram ~1 mil tokens']});
 assert.deepEqual(items.slice(-2).map(x=>x.label),['Sobram ~1 mil tokens','Estimativa: só conta este app']);
 // leitura mais nova vence mesmo com número menor; parada não derruba
 const saved=[{...limit(13),seenAt:100}];
 assert.equal(freshest(limit(8),saved,200).percentUsed,8);assert.equal(freshest(limit(8),saved,0).percentUsed,13);
 assert.equal(freshest(limit(8),[limit(13)],200).percentUsed,8);assert.equal(freshest(limit(100),[{...limit(98),seenAt:300}],0).percentUsed,100);
 // pouco contado aqui não derruba a medida guardada
 assert.equal(usageCards({rateLimits:[limit(60)]},now,{five_hour:{rate:50000}},{hours:{[Math.floor((Date.parse(reset)-5*3600000)/3600000)]:30000},since:1})[0].left,'≈ 2,0 mi');
 // cartão: com a janela inteira contada, o usado é o número medido
 const from=Date.parse(reset)-5*3600000,hours={[Math.floor(from/3600000)]:300000,[Math.floor(from/3600000)+1]:300000,[Math.floor(from/3600000)-1]:999};
 assert.equal(windowSpent(hours,from+1,from),null);assert.equal(windowSpent(hours,from-1,from),600000);
 const [five,week]=usageCards({rateLimits:[limit(60)]},now,null,{hours,since:from-1});
 assert.deepEqual([five.used,five.left,five.pace,five.paceLabel],['600 mil','≈ 400 mil','≈ 100 mil','Pode gastar por hora']);
 assert.deepEqual([week.pct,week.used],[null,'–']);
 // sem medida nenhuma, tudo em percentual
 const [plain]=usageCards({rateLimits:[limit(60)]},now,null,{});assert.deepEqual([plain.used,plain.left,plain.pace],['60%','40%','10%']);
});

test('consumo em cartões: no app vira um desenho baixo; sem leitura não quebra',async()=>{
 const {consumptionPanel}=await import('../hooks/painel.mjs');const {usageCards}=await import('../hooks/activity.mjs');
 const now=1000000,iso=min=>new Date(now+min*60000).toISOString();
 const limit=(percentUsed,kind='five_hour')=>({kind,percentUsed,resetsAt:iso(120)});
 const by=usageCards({rateLimits:[limit(9,'seven_day_opus'),limit(70,'seven_day')]},now,null,{});
 assert.deepEqual(by.map(c=>[c.title,c.pct,c.tone]),[['Limite de 5 horas',null,'off'],['Limite da semana',70,'warn']]);
 assert.equal(usageCards({readAt:1,rateLimits:[limit(100)]},now,null,{})[0].tone,'bad');
 const panel=move=>consumptionPanel({move,cards:usageCards({rateLimits:[limit(50)]},now,null,{}),footer:'<x> & "y"'});
 assert.ok(panel(true).source.includes('<animate'));assert.ok(!panel(false).source.includes('<animate'));
 const empty=consumptionPanel({cards:usageCards(null,now,null,{}),footer:'<x> & "y"'});
 assert.ok(empty.source.startsWith('<svg '));assert.ok(empty.source.includes('&lt;x&gt; &amp; &quot;y&quot;'));assert.ok(!empty.source.includes('NaN'));
 assert.ok(Number(empty.source.match(/height="([0-9]+)" viewBox/)[1])<=150);
 el.Svg=p=>({type:'Svg',...p});
 try{
  $.session.id=async()=>'cartoes';$.session.usage=async()=>({context:{percent:20},rateLimits:[]});await run('session.start');await planOne('Cartões');
  const draw=(surface='desktop')=>run('ui.render',{props:{},surface},{component:'AbovePrompt'},async()=>null);
  await find(await draw(),x=>x.key==='meta-consumo').onPress();
  assert.ok(!find(await draw('terminal'),x=>x.type==='Svg'&&/Hoje neste PC/.test(x.alt)));
  const svg=find(await draw(),x=>x.type==='Svg'&&/Hoje neste PC/.test(x.alt));assert.ok(svg);assert.ok(svg.source.includes('Limite de 5 horas'));assert.ok(!svg.source.includes('NaN'));assert.ok(!svg.source.includes('Memória'));
 }finally{delete el.Svg}
});

test('cabeçalho no app: anel, faixa por tarefa e aviso; no terminal segue o formato simples',async()=>{
 el.Svg=p=>({type:'Svg',...p});
 try{
  $.session.id=async()=>'cabecalho';await run('session.start');await run('turn.start',{turnId:'t'});
  await plano({acao:'planejar',titulo:'Cabeça',criterios:['ok'],tarefas:['a','b','c'].map(titulo=>({titulo,aceite:'a'}))});
  await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'concluida',evidencia:'e'},{id:2,estado:'executando'}]});
  await plano({acao:'atualizar',atualizacoes:[{id:3,estado:'conferir',evidencia:'e'}]});
  const draw=surface=>run('ui.render',{props:{},surface},{component:'AbovePrompt'},async()=>null);
  const app=await draw('desktop');const ring=find(app,x=>x.type==='Svg'&&/^Progresso: 33%/.test(x.alt));assert.ok(ring);assert.ok(ring.source.includes('>33%<'));
  const bar=find(app,x=>x.type==='Svg'&&x.alt==='Situação de cada tarefa');for(const c of ['#5fd0a3','#6ab0ff','#e5b567'])assert.ok(bar.source.includes(c),c);
  assert.ok(find(app,x=>x.type==='Box'&&x.backgroundColor==='#3a2e17'));
  const plain=await draw('terminal');assert.ok(!find(plain,x=>x.type==='Svg'&&x.alt==='Situação de cada tarefa'));
  await find(app,x=>x.key==='meta-tarefas').onPress();assert.ok(!find(await draw('desktop'),x=>x.type==='Box'&&x.backgroundColor==='#3a2e17'));
 }finally{delete el.Svg}
});

test('detalhamento fecha sozinho em 15s; abrir outro reinicia a contagem',async()=>{
 const timers=[],old=$.clock.after;$.clock.after=(ms,fn)=>timers.push({ms,fn});el.Svg=p=>({type:'Svg',...p});
 try{
  $.session.id=async()=>'fecha';await run('session.start');await planOne('Fechar');
  const draw=()=>run('ui.render',{props:{},surface:'desktop'},{component:'AbovePrompt'},async()=>null);
  const opened=async()=>!!find(await draw(),x=>x.type==='Text'&&x.children?.[0]==='Skills');
  const press=async key=>find(await draw(),x=>x.key===key).onPress();
  await press('meta-tarefas');await press('meta-skills');assert.deepEqual(timers.map(x=>x.ms),[15000,15000]);
  timers[0].fn();assert.ok(await opened(),'o tempo antigo não pode fechar o painel novo');
  timers[1].fn();assert.ok(!await opened(),'deveria ter fechado');
  const chip=find(await draw(),x=>x.type==='Box'&&x.children?.[0]?.key==='meta-tarefas');assert.equal(chip.backgroundColor,undefined);assert.equal(chip.children[0].plain,undefined);assert.equal(chip.children[0].children[0].size,'caption');
 }finally{$.clock.after=old;delete el.Svg}
});

test('concluídas minimizadas em faixa verde com ✅; barra preenche em ordem',async()=>{
 $.session.id=async()=>'verde-1';await run('session.start');
 const t=titulo=>({titulo,aceite:'a',etapa:'Verde'});
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'planejar',titulo:'Cores',criterios:['ok'],tarefas:[t('um'),t('dois'),t('tres')]});
 await run('tool.call',{tool:'mcp__quadro-meta__plano',acao:'atualizar',atualizacoes:[{id:3,estado:'concluida',evidencia:'e'}]});
 const {headSegments}=await import('../hooks/painel.mjs');
 const fills=[...headSegments(['pendente','concluida','pendente','conferir','executando','concluida']).matchAll(/fill="(#[0-9a-f]{6})"/g)].map(m=>m[1]);
 assert.deepEqual(fills,['#5fd0a3','#5fd0a3','#e5b567','#6ab0ff','#4a4a4a','#4a4a4a']);
 const draw=async()=>await run('ui.render',{props:{}},{component:'AbovePrompt'},async()=>null);
 let band=await draw();
 const isRow=x=>x.type==='Box'&&(x.children||[]).some(c=>c&&c.type==='Button'&&/^meta-grupo-/.test(c.key));
 if(!find(band,isRow)){await find(band,x=>x.key==='meta-tarefas').onPress();band=await draw()}
 const row=find(band,isRow);
 assert.equal(row.backgroundColor,'#1f4d36');
 assert.deepEqual(row.children[0].children,['✅']);
});

test('conferir: mouse só destaca, clique mostra tudo; topo soma o uso desta conversa',async()=>{
 el.Svg=p=>({type:'Svg',...p});const oldKeys=$.store.keys,old=$.clock.after;$.clock.after=()=>{};$.store.keys=async()=>[...storage.keys()];
 try{
  storage.set('tokens:2026-12-06:soma',4000);storage.set('tokens:2026-12-07:soma',1000);storage.set('tokens:2026-12-07:outra',900000);
  $.session.id=async()=>'soma';await run('session.start');await run('turn.start',{turnId:'t'});
  await plano({acao:'planejar',titulo:'Aviso',criterios:['ok'],tarefas:['Primeiro item bem comprido','Segundo item'].map(titulo=>({titulo,aceite:'a'}))});
  await plano({acao:'atualizar',atualizacoes:[{id:1,estado:'conferir',evidencia:'e'},{id:2,estado:'conferir',evidencia:'e'}]});
  const draw=()=>run('ui.render',{props:{},surface:'desktop'},{component:'AbovePrompt'},async()=>null);
  let ui=await draw();assert.ok(find(ui,x=>x.type==='Text'&&/^Uso nesta conversa: 5 mil tokens · desde [0-9]{2}.[0-9]{2} [0-9]{2}:[0-9]{2}$/.test(x.children?.[0]||'')));assert.ok(storage.get('conv-from:soma'));assert.equal(storage.get('conv-from:soma'),new Date('2026-12-06T00:00:00').getTime());
  assert.ok(!find(ui,x=>x.type==='Text'&&x.children?.[0]==='• Segundo item'),'o mouse não pode abrir a lista');assert.equal(find(ui,x=>x.key==='meta-conferir-aviso').hover.backgroundColor,'#59451c');
  assert.deepEqual(find(ui,x=>x.key==='meta-conferir').children.map(x=>x.children[0]),['Para você conferir (2) ▾ ver tudo','  ·  Primeiro item bem comprido; Segundo item']);
  await find(ui,x=>x.key==='meta-conferir').onPress();ui=await draw();
  assert.equal(find(ui,x=>x.key==='meta-conferir').children[0].children[0],'Para você conferir (2) ▴ fechar');assert.ok(find(ui,x=>x.type==='Text'&&x.children?.[0]==='• Segundo item'&&x.wrap==='wrap'));
 }finally{$.store.keys=oldKeys;$.clock.after=old;delete el.Svg}
});

test('consumo avisa desde quando conta só quando o dia está incompleto',async()=>{
 el.Svg=p=>({type:'Svg',...p});const oldKeys=$.store.keys,old=$.clock.after,was=storage.get('hours-since');$.clock.after=()=>{};$.store.keys=async()=>[...storage.keys()];
 try{
  $.session.id=async()=>'parcial';await run('session.start');await planOne('Parcial');
  const draw=()=>run('ui.render',{props:{},surface:'desktop'},{component:'AbovePrompt'},async()=>null);
  const alt=async()=>find(await draw(),x=>x.type==='Svg'&&/Hoje neste PC/.test(x.alt)).alt;
  const midnight=new Date(await $.clock.now()).setHours(0,0,0,0);
  storage.delete('day-whole');storage.set('hours-since',midnight+60000);await find(await draw(),x=>x.key==='meta-consumo').onPress();assert.match(await alt(),/Tokens novos desde 00:01/);
  const {dayId}=await import('../hooks/core.mjs');storage.set('day-whole',dayId(await $.clock.now()));for(let i=0;i<2;i++)await find(await draw(),x=>x.key==='meta-consumo').onPress();assert.match(await alt(),/Tokens novos  ·/);storage.delete('day-whole');
  storage.set('hours-since',midnight-1000);await find(await draw(),x=>x.key==='meta-consumo').onPress();await find(await draw(),x=>x.key==='meta-consumo').onPress();assert.match(await alt(),/Tokens novos  ·/);
 }finally{storage.set('hours-since',was);$.store.keys=oldKeys;$.clock.after=old;delete el.Svg}
});
