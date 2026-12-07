// Desenho do painel de consumo: um cartão por limite (barra, usado, resta, ritmo) e uma linha de totais.
// Baixo de propósito: o quadro do app não rola. Só monta o SVG a partir de números prontos.
const W=760,CARD=(W-10)/2
const FONT="Segoe UI, system-ui, -apple-system, Helvetica, Arial, sans-serif"
const TONE={ok:'#5fd0a3',warn:'#e5b567',bad:'#ff8f86',off:'#9a9a9a'}
const esc=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const text=(x,y,v,{size=12,color='#ececec',weight=400,anchor='start'}={})=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(v)}</text>`
const rect=(x,y,w,h,fill,r,inner='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}">${inner}</rect>`
function card(x,c,move){
  const color=TONE[c.tone]||TONE.off,inside=CARD-24,fill=c.pct===null?0:Math.round(inside*c.pct/100)
  let out=rect(x,0,CARD,118,'#303030',10)
  out+=text(x+12,20,c.title,{size:13,weight:700})+text(x+CARD-12,20,c.reset,{size:11,color:'#9a9a9a',anchor:'end'})
  out+=text(x+12,46,c.pct===null?'–':Math.floor(c.pct)+'% usado',{size:19,weight:700,color})
  out+=rect(x+120,35,inside-108,10,'#3a3a3a',5)
  if(fill)out+=rect(x+120,35,Math.max(6,Math.round((inside-108)*c.pct/100)),10,color,5,move?`<animate attributeName="width" from="0" to="${Math.max(6,Math.round((inside-108)*c.pct/100))}" dur="0.8s"/>`:'')
  ;[['Já usou',c.used],['Ainda pode',c.left],[c.paceLabel,c.pace]].forEach(([label,value],i)=>{
    const sx=x+12+i*(inside/3)
    out+=text(sx,66,label,{size:11,color:'#9a9a9a'})+text(sx,87,value,{size:17,weight:700})
  })
  out+=text(x+12,108,c.note,{size:10,color:'#8d8d8d'})
  return out
}
// data: { move, cards:[{title,pct,reset,used,left,pace,paceLabel,note,tone}], footer }
// move: anima a barra; só logo após abrir, para não repetir a cada número novo.
export function consumptionPanel(data){
  const out=data.cards.slice(0,2).map((c,i)=>card(i*(CARD+10),c,data.move)).join('')+text(2,137,data.footer,{size:12,color:'#c9c9c9'})
  const height=144
  const alt=[...data.cards.map(c=>`${c.title}: ${c.pct===null?'sem leitura':Math.floor(c.pct)+'% usado'}, já usou ${c.used}, ainda pode ${c.left}. ${c.reset}`),data.footer].join(' | ')
  return {source:`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" font-family="${FONT}">${out}</svg>`,alt}
}
// Cabeçalho do quadro: anel com o percentual e uma faixa com um trecho por tarefa. Nada aqui muda a cada segundo
// (o tempo fica em texto, fora do desenho), para não piscar.
export function headRing(pct,color,label='…'){
  const r=22,c=2*Math.PI*r,p=pct===null?0:Math.max(0,Math.min(100,pct))
  const arc=p?`<circle cx="28" cy="28" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c*(1-p/100)).toFixed(1)}" transform="rotate(-90 28 28)"/>`:''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56" font-family="${FONT}"><circle cx="28" cy="28" r="27" fill="#262626"/><circle cx="28" cy="28" r="${r}" fill="none" stroke="#3a3a3a" stroke-width="6"/>${arc}${text(28,33,pct===null?label:Math.round(p)+'%',{size:13,weight:700,anchor:'middle'})}</svg>`
}
const SEGMENT={concluida:'#5fd0a3',executando:'#6ab0ff',conferir:'#e5b567',bloqueada:'#ff8f86',pendente:'#4a4a4a'}
const ORDER=['concluida','conferir','executando','bloqueada','pendente']
export function headSegments(states,pulse=true){
  const rank=s=>{const i=ORDER.indexOf(s);return i<0?ORDER.length:i}
  const list=states.length?[...states].sort((a,b)=>rank(a)-rank(b)):['pendente'],step=1000/list.length,gap=list.length>60?1:4
  const parts=list.map((s,i)=>`<rect x="${(i*step).toFixed(1)}" width="${Math.max(1,step-gap).toFixed(1)}" height="8" fill="${SEGMENT[s]||SEGMENT.pendente}">${pulse&&s==='executando'?'<animate attributeName="opacity" values="1;0.35;1" dur="1.4s" repeatCount="indefinite"/>':''}</rect>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="8" viewBox="0 0 1000 8" preserveAspectRatio="none">${parts}</svg>`
}
