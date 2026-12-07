// Trava de publicação: chaves, dados pessoais e acessos novos. Sai com erro se achar algo.
// Uso: node scripts/verificar.mjs [arquivo-com-termos-proibidos]   (um termo por linha; fica fora do repositório)
import {readFileSync,readdirSync} from 'node:fs'
import {join,relative,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const raiz=join(dirname(fileURLToPath(import.meta.url)),'..')
const todos=d=>readdirSync(d,{withFileTypes:true}).flatMap(x=>['.git','node_modules','types.local'].includes(x.name)||join(d,x.name)===join(raiz,'.claude-plugin','types')?[]:x.isDirectory()?todos(join(d,x.name)):[join(d,x.name)])
const CHAVES=[/sk-[A-Za-z0-9_-]{20,}/,/gh[pousr]_[A-Za-z0-9]{20,}/,/github_pat_[A-Za-z0-9_]{20,}/,/AKIA[A-Z0-9]{16}/,/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,/-----BEGIN [A-Z ]*PRIVATE KEY-----/]
const PESSOAIS=[/[A-Za-z]:\\+Users\\/i,/\/(Users|home)\/[a-z0-9._-]+\//i,/[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com)[A-Za-z0-9-]+\.[A-Za-z]{2,}/]
const termos=process.argv[2]?readFileSync(process.argv[2],'utf8').split(/\r?\n/).map(x=>x.trim().toLowerCase()).filter(Boolean):[]
const falsos=['sk-1234567890123456'] // chave inventada, usada no teste do filtro de segredos
const problemas=[],usadas=new Set()
const permitidas=new Set(JSON.parse(readFileSync(join(raiz,'scripts/capacidades.json'),'utf8')))
for(const f of todos(raiz)){
  const nome=relative(raiz,f).replace(/\\/g,'/')
  let t=readFileSync(f,'utf8');for(const x of falsos)t=t.split(x).join('')
  for(const r of CHAVES)if(r.test(t))problemas.push(`${nome}: parece ter uma chave`)
  if(nome!=='LICENSE')for(const r of PESSOAIS)if(r.test(t))problemas.push(`${nome}: dado pessoal (e-mail ou caminho do computador)`)
  const baixo=(nome+'\n'+t).toLowerCase()
  for(const termo of termos)if(baixo.includes(termo))problemas.push(`${nome}: contém um termo proibido`)
  if(nome.startsWith('hooks/')&&nome.endsWith('.mjs')){
    for(const m of t.matchAll(/\$\.([A-Za-z]+)\.([A-Za-z]+)/g))usadas.add(m[1]+'.'+m[2])
    if(/\$\[|\bimport\s*\(|\beval\s*\(|new Function/.test(t))problemas.push(`${nome}: forma de código que esconde acessos`)
    for(const m of t.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g))if(!m[1].startsWith('./'))problemas.push(`${nome}: importa algo de fora (${m[1]})`)
  }
}
for(const c of usadas)if(!permitidas.has(c))problemas.push(`acesso novo: $.${c} (precisa de aprovação antes de publicar)`)
if(problemas.length){console.error('REPROVADO\n- '+[...new Set(problemas)].join('\n- '));process.exit(1)}
console.log(`APROVADO: ${usadas.size} acessos conhecidos, nenhuma chave ou dado pessoal${termos.length?`, ${termos.length} termos privados conferidos`:''}.`)
