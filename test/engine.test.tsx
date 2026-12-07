import { expect, test } from 'claude-code/testing'
const BAND = { plugin: 'quadro-meta', component: 'AbovePrompt', props: { hasSurvey: false, bodyColumns: 90 } } as const
const PANE = { plugin: 'quadro-meta', component: 'Pane', requestId: 'meta-plano', props: { title: 'x', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as const
test('desenho real em todas as superficies', async ($, on) => {
  const store = new Map()
  on('clock.now', () => ({ value: 1000 }))
  on('clock.every', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('state.set', () => ({ value: { isWritten: true, version: 1 } }))
  on('session.id', () => ({ value: 'sintetica' }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => { store.set(e.key, e.value); return { value: undefined } })
  on('tool.register', (_, e) => ({ value: { tool: 'mcp__quadro-meta__' + (e as { name: string }).name } }) as never)
  on('command.register', () => ({ value: { command: 'meta' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const t = ['A', 'B', 'C', 'D', 'E'].map((x) => ({ titulo: 'Tarefa ' + x, aceite: 'Prova ' + x }))
  await $.tool.call({ tool: 'mcp__quadro-meta__plano', acao: 'planejar', titulo: 'Meta sintetica', criterios: ['ok'], tarefas: t })
  await $.tool.call({ tool: 'mcp__quadro-meta__plano', acao: 'atualizar', atualizacoes: [
    { id: 1, estado: 'concluida', evidencia: 'e' }, { id: 2, estado: 'executando' }, { id: 3, estado: 'bloqueada', evidencia: 'e' }, { id: 5, estado: 'dispensada', evidencia: 'e' }] })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const band = await $.ui.mount({ ...BAND, surface })
    expect(await band.find({ type: 'Text', text: /Meta sintetica/ })).toBeDefined()
    expect(await band.find({ type: 'Text', text: /25% · 1\/4/ })).toBeDefined()
    expect(await band.find({ type: 'Button' })).toBeDefined()
    for (const [k, rx] of [['tarefas', /Tarefa B/], ['skills', /Nenhuma skill|✦/], ['agentes', /Nenhum agente|◉/], ['consumo', /Memória/]] as const) {
      await band.press({ key: 'meta-' + k })
      await band.redraw({ ...BAND, surface })
      const cartoes = k === 'consumo' && JSON.stringify(await band.findAll({ type: 'Svg' })).includes('Limite de 5 horas')
      if (!cartoes && !(await band.find({ type: 'Text', text: rx }))) throw new Error('falhou ' + surface + ' ' + k + ' | ' + JSON.stringify(await band.findAll({ type: 'Text' })).slice(0, 900))
      await band.press({ key: 'meta-' + k })
    }
    for (const k of ['meta-play', 'meta-delete', 'meta-edit']) if (!(await band.find({ key: k }))) throw new Error('sem botao ' + k + ' ' + surface)
    await band.press({ key: 'meta-edit' })
    await band.redraw({ ...BAND, surface })
    if (surface === 'desktop' && !(await band.find({ type: 'Input' }))) throw new Error('sem campo de edicao no desktop')
    if (!(await band.find({ key: 'meta-edit' }))) throw new Error('quadro sumiu ao editar ' + surface)
    await band.press({ key: 'meta-edit' })
    await band.redraw({ ...BAND, surface })
    await band.unmount()
    const pane = await $.ui.mount({ ...PANE, surface })
    for (const rx of [/CONCLUÍDAS/, /EM EXECUÇÃO/, /BLOQUEADAS/, /PENDENTES/, /DISPENSADAS/]) expect(await pane.find({ type: 'Text', text: rx })).toBeDefined()
    await pane.unmount()
  }
})
