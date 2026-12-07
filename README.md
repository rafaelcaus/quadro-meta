# quadro-meta

**Veja o que o Claude está fazendo, sem sair da conversa.** Um quadro em português, logo acima da caixa de mensagem do Claude Code, com a meta, o plano, o progresso, o tempo e o que falta de você.

![Quadro com a meta em andamento](docs/quadro-trabalhando.svg)

> As imagens desta página são ilustrações com dados de exemplo. A aparência real segue o app.

## O que ele faz

| Recurso | Para que serve |
|---|---|
| Meta e plano | O Claude escreve o objetivo, os critérios de aceite e as tarefas |
| Meta (fixa) | A do `/goal`: o app continua sozinho até cumprir. O texto não muda sozinho e pedido paralelo não entra nela |
| Plano | Sem meta, o quadro anota o trabalho e os próximos passos entram no mesmo plano. Não continua sozinho |
| Barra de progresso | O andamento do pedido atual; o botão **Tarefas** mostra o total da meta |
| Cronômetro | Conta só o tempo em que há resposta em andamento |
| Rodadas e tokens | O total da meta no topo do quadro, com os agentes e os pedidos paralelos desse período |
| Tokens por tarefa e por dia | Gasto aproximado de cada tarefa; hoje, os dias anteriores e a soma de 7 dias |
| Projeção de limite | Estimativa de quanto sobra em 5h e na semana e se, no ritmo atual, acaba antes de voltar |
| Prova para concluir | Cada critério de aceite precisa da sua prova |
| Roda girando | Mostra que a meta está em andamento |
| "Precisa de você" | Quando o Claude depende de uma resposta, o quadro avisa o que falta |
| Botões | Pausar, retomar, ver o plano, editar e excluir |
| Tarefas | Lista completa; as concluídas em grupos fechados, com data e hora |
| "Para você conferir" | O que está pronto e só falta você olhar, sem travar o resto |
| Estilo de resposta (opcional) | Avisos de skill e agente e fecho com Resultado e Pendências. Vem desligado |
| Skills, agentes e consumo | O que foi usado nesta conversa e quanto da memória e do limite já foi |
| Ligação com o `/goal` | Peça "crie uma meta: …" e o `/goal` do app é ligado |

### Lista de tarefas
![Lista de tarefas aberta](docs/quadro-tarefas.svg)

### Skills, agentes e consumo
![Três colunas: skills, agentes e consumo](docs/quadro-paineis.svg)

### Quando falta algo de você
![Meta bloqueada esperando o usuário](docs/quadro-precisa-de-voce.svg)

## Status

| Status | Cor | Quer dizer |
|---|---|---|
| PLANEJANDO | azul | o Claude está montando o plano |
| TRABALHANDO | verde | executando |
| AGENTE TRABALHANDO | azul | um agente em segundo plano ainda não terminou |
| AGUARDANDO | cinza | esperando a próxima mensagem |
| PARA CONFERIR | amarelo | há algo pronto esperando você olhar |
| EM VALIDAÇÃO | roxo | tarefas feitas, conferindo as provas |
| CONCLUÍDA | verde | objetivo cumprido |
| PAUSADA | amarelo | você pausou |
| COM BLOQUEIO | amarelo | alguma tarefa travou |
| BLOQUEADA | vermelho | precisa de você |
| CANCELADA | cinza | meta cancelada |

**Lista de skills:** o quadro separa as usadas **neste pedido** das usadas **antes** na mesma conversa.

**Lista de tarefas:** primeiro o que falta você conferir, depois as em aberto e por fim as concluídas. As concluídas ficam em grupos por pedido, todos fechados (toque no nome para abrir), com data e hora; o grupo concluído por último vem em cima. Tarefas concluídas antes da versão 1.0.12 ficam sem data.

**Consumo:** mostra quanto já foi **usado**. O botão traz o limite mais perto do fim; o painel mostra todos e em quanto tempo voltam. Logo ao abrir o app aparece a última leitura, marcada com `~`, até o Claude responder.

**Tokens:** são só os tokens **novos** (a releitura da conversa não entra), contados a partir da versão 1.0.14 e apenas nas conversas com o mod. Resposta interrompida ou com erro e tarefas internas do app podem ficar de fora, então o número fica um pouco abaixo do real. O valor de cada tarefa é aproximado.

**Projeção:** é uma estimativa grosseira, não um dado oficial. Aparece depois que o limite sobe 3 pontos desde o começo da medição; o aviso de ritmo, depois de 10 minutos (5h) ou 3 horas (semana). Uso no celular, no site ou em outro computador faz a sobra parecer menor; várias conversas ao mesmo tempo podem fazê-la parecer maior.

## Botões

| Botão | O que faz |
|---|---|
| ⏸ Pausar | Interrompe a resposta em andamento e desliga o `/goal`. Nada é apagado |
| ▶ Retomar | Pede ao Claude que continue. Não vale como autorização para ações que a pedem |
| ☰ Ver | Abre o plano completo, com critérios e registros |
| ✎ Editar | Muda o objetivo (Salvar ou Cancelar) |
| ✕ Excluir | Pede confirmação antes de tirar a meta |

**Meta bloqueada:** quando você responde, o quadro libera na hora. Se a mensagem for de outro assunto, o bloqueio volta ao fim da resposta.

**Meta pausada por você:** só o botão Retomar religa. Enquanto isso o Claude atende seus pedidos normalmente, sem mexer na meta.

**Parar a resposta** de uma meta do `/goal` também a pausa. **Erro ou limite de uso** aparecem escritos no quadro.

**Pedido no meio da meta:** o Claude atende e o app volta para a meta. Para incluir algo nela, diga "inclui na meta" ou use Editar (editar o texto refaz os critérios e o plano).

## Instalar

Precisa do Claude Code **2.1.335 ou mais novo**, com suporte a mods.

No terminal do Claude Code:

```
/plugin install quadro-meta --marketplace rafaelcaus/quadro-meta
```

No app do computador: **+** ao lado da caixa de mensagem → **Plugins** → **Add marketplace** → `rafaelcaus/quadro-meta` → **Add plugin**.

Abra uma conversa nova depois de instalar.

### Receber as atualizações

Para repositórios de terceiros, a atualização automática vem **desligada**. Para ligar: no terminal, `/plugin` → **Marketplaces** → `quadro-meta` → ativar a atualização automática. Ela não é imediata. Para atualizar na hora:

```
claude plugin marketplace update quadro-meta
claude plugin update quadro-meta@quadro-meta
```

Depois reabra o app.

## Como usar

- **Meta que o Claude persegue até cumprir:** escreva `crie uma meta: arrumar a página de contato e testar` (ou use `/goal`).
- **Pedido de trabalho com 3 passos ou mais:** peça normalmente. Se não houver uma meta em andamento, o Claude cria uma. Perguntas, conversa e coisas pequenas ficam sem meta nova.
- `/meta` abre o plano. `/meta ocultar` e `/meta exibir` escondem e mostram o quadro. `/meta auto-off` desliga as instruções automáticas só nesta conversa.

### Estilo de resposta (opcional)

Ligue a opção **Estilo de resposta** do plugin (na instalação, ou depois em `/config` no terminal) para o Claude avisar quando usa uma skill ou um agente e fechar o trabalho com **✅ Resultado** e **⚠️ Pendências**. Vem desligada. É uma orientação ao modelo, então ele pode falhar de vez em quando, e usa um pouco mais do seu limite. O mod não instala skills.

### Desligar as instruções automáticas

O mod acrescenta um texto curto de orientação às suas mensagens e, quando o trabalho anda sem o quadro mudar, um lembrete para o Claude marcar as tarefas. Isso gasta um pouco do seu limite. Para parar com isso, desligue a opção **Instruções automáticas** do plugin (na instalação, ou depois em `/config` no terminal). O `/goal` e os avisos de meta pausada ou bloqueada continuam.

## Segurança e privacidade

- **Não usa a internet**: o código não faz nenhuma chamada de rede.
- **Não executa programas** e não escreve nos arquivos do seu projeto.
- **Lê o final do registro da própria conversa**, só para saber se o `/goal` foi cumprido.
- **Acompanha cada resposta do modelo só para ler o gasto de tokens**: o texto passa sem alteração.
- **Guarda no seu computador** a meta, o plano, o histórico das últimas metas, os nomes das skills e agentes usados e a contagem de tokens por dia (apagada depois de 8 dias). Há um filtro básico que oculta formatos comuns de chave; mesmo assim, não escreva segredos em metas.
- **Pode agir na conversa**: ao clicar nos botões, envia uma mensagem em seu nome, liga ou desliga o `/goal` e interrompe a resposta em andamento.
- Mods rodam dentro do seu Claude Code. Antes de instalar qualquer um (este também), vale ler o código: está em [`hooks/`](hooks/).

## Limitações

- Visto funcionando na tela apenas no **app do Windows**. Mac, terminal, VS Code e celular não foram conferidos na tela.
- Depende de formatos internos do app que não são documentados: uma atualização do Claude Code pode quebrar parte do quadro.
- A porcentagem conta tarefas concluídas, não o esforço.
- O app não permite rolagem dentro do quadro.
- Não altera a barra lateral do app.

## Desinstalar

```
claude plugin uninstall quadro-meta@quadro-meta
```

## Problemas e sugestões

Abra uma [issue](https://github.com/rafaelcaus/quadro-meta/issues) dizendo o que aconteceu e a versão do app. Não cole chaves nem dados pessoais.

## Novidades

- **1.0.14** — Tokens por tarefa, por meta (com agentes) e por dia, total no topo do quadro e projeção aproximada dos limites de 5h e semana. Novo acesso só para ler o gasto de cada resposta.
- **1.0.13** — Meta fixa que não mistura pedidos paralelos, cronômetro só do tempo de trabalho, rodadas e tokens, parar pausa a meta, erro e limite no quadro, prova por critério e selo de agente trabalhando.
- **1.0.12** — Itens prontos para você conferir, concluídas em grupos fechados com data e hora, barra do pedido atual, meta só para trabalho com 3 passos ou mais, instrução mais curta e opção Estilo de resposta (desligada).
- **1.0.11** — Correções de uma revisão: a pendência não se perde, consumo antigo não passa por atual e skills não se misturam depois de fechar o app.
- **1.0.10** — As tarefas concluídas aparecem agrupadas por pedido, o mais recente em cima.
- **1.0.9** — Consumo em uma linha só, com letra menor e coluna mais larga.
- **1.0.8** — Ao abrir o app, os limites já aparecem pela última leitura, marcada com ~, até a primeira resposta.
- **1.0.7** — Imagens da página atualizadas com a lista de tarefas, as skills e o consumo novos.
- **1.0.6** — Consumo mostra quanto já foi usado, o limite mais perto do fim e o tempo para voltar, atualizando durante o trabalho; tarefas em aberto ficam em cima.
- **1.0.5** — A lista de skills separa as usadas neste pedido das usadas antes.
- **1.0.4** — Responder a uma meta bloqueada libera o quadro na hora; com a meta pausada, o Claude atende o pedido sem retomar nem alterar a meta.
- **1.0.3** — Todo pedido de trabalho ganha uma meta no quadro quando não há outra em andamento, mesmo sem você pedir.
- **1.0.2** — As tarefas passam a ser marcadas no quadro durante o trabalho: o mod lembra o Claude quando algo anda e o quadro não muda.
- **1.0.1** — Uma meta por projeto: a mesma meta cresce e muda com o plano, em vez de começar outra a cada aprovação.
- **1.0.0** — primeira versão pública.

## Autoria e licença

Desenvolvido por [**rafaelcaus**](https://github.com/rafaelcaus). Licença [Apache 2.0](LICENSE): pode usar, copiar e modificar, mantendo o aviso de autoria ([NOTICE](NOTICE)) e indicando o que mudou.

Projeto independente, sem vínculo com a Anthropic.
