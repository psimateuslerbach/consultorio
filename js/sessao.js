'use strict';
// Sessão: situação (com a pergunta de cobrança na falta), resumo rápido,
// edição/remarcação, exclusão e a tela de anotação da sessão.

// ------------------------------------------------------------
// Situação
// ------------------------------------------------------------
CHANGE.sit = el => mudarSituacao(el.dataset.id, el.value, () => { if (PILHA.length) desenharFolha(); });

function mudarSituacao(id, nova, depois) {
  const s = sessao(id); if (!s) return;
  if ((nova === 'ausente' || nova === 'cancelou_cliente') && !s.pagamentoId && s.valor > 0) {
    abrirFolha(() => ({
      title: `${nova === 'ausente' ? 'Confirmar ausência' : 'Cancelamento do paciente'} · ${dataBR(s.data)}`,
      body: `<p class="small">Esta sessão ainda <b>não foi paga</b>. O que você deseja fazer?</p>
      <form data-submit="confirmarFalta" data-id="${s.id}" data-sit="${nova}" id="f-falta">
        <div class="radio-list">
          <label><input type="radio" name="acao" value="naoCobrar" checked><span>Não cobrar pela sessão<small>Fica registrada, sem valor a receber.</small></span></label>
          <label><input type="radio" name="acao" value="cobrar"><span>Cobrar pela sessão<small>Fica como "não paga" até o pagamento.</small></span></label>
          <label><input type="radio" name="acao" value="reagendar"><span>Reagendar sessão<small>Move para outra data e volta a "Agendado".</small></span></label>
        </div>
        <div class="cols" data-reag hidden>${campo('Nova data', inp('data', addDias(s.data, 7), 'type="date"'))}${campo('Início', inp('inicio', s.inicio, 'type="time"'))}</div>
        ${campo('Motivo', `<textarea name="motivo" maxlength="140" rows="2" style="min-height:60px" placeholder="Opcional">${esc(s.motivo)}</textarea>`)}
      </form>`,
      foot: `<button class="btn" data-act="cancelarFalta">Cancelar</button><button class="btn btn-primary" form="f-falta">Confirmar</button>`,
      mount: sh => sh.querySelectorAll('input[name="acao"]').forEach(r => r.addEventListener('change', () => { sh.querySelector('[data-reag]').hidden = r.value !== 'reagendar' || !r.checked; })),
    }));
    return;
  }
  s.situacao = nova;
  s.cobrar = nova === 'cancelou_prof' ? false : null;
  salvar(`Situação: ${SIT[nova].l}`, s.clienteId);
  depois?.();
}
ACT.cancelarFalta = () => { fecharFolha(); render(); };
SUBMIT.confirmarFalta = (f, d) => {
  const s = sessao(f.dataset.id);
  s.motivo = (d.motivo || '').trim();
  if (d.acao === 'reagendar') {
    const dur = (hmMin(s.fim) - hmMin(s.inicio)) || D.config.agenda.duracao;
    s.data = d.data; s.inicio = d.inicio; s.fim = somaMin(d.inicio, dur); s.situacao = 'agendado'; s.cobrar = null;
    salvar(`Sessão reagendada para ${dataBR(d.data)}`, s.clienteId); toast('Sessão reagendada.');
  } else {
    s.situacao = f.dataset.sit; s.cobrar = d.acao === 'cobrar';
    salvar(`${SIT[s.situacao].l}${s.cobrar ? ' (cobrada)' : ' (sem cobrança)'}`, s.clienteId);
  }
  fecharFolha();
  if (PILHA.length) desenharFolha();
};

// ------------------------------------------------------------
// Resumo rápido (balão da agenda)
// ------------------------------------------------------------
ACT.abrirSessao = el => abrirFolha(() => folhaSessao(el.dataset.id));
function folhaSessao(id) {
  const s = sessao(id);
  if (!s) return { title: 'Sessão', body: vazio('Sessão removida.') };
  const c = cliente(s.clienteId);
  const pg = s.pagamentoId ? pagamento(s.pagamentoId) : null;
  return {
    title: `<span class="sens">${esc(nomeV(c))}</span>`,
    body: `<div class="small muted" style="margin-top:-6px">${esc(servico(s.servicoId)?.nome || 'Sessão')} · ${s.modalidade === 'online' ? 'Online' : 'Presencial'}${s.serieId ? ' · horário fixo' : ''}</div>
      <p style="font-weight:650;margin:12px 0 4px;text-transform:capitalize">${DIAS[diaSemana(s.data)]}, ${dataBR(s.data)} · ${esc(horarioTxt(s))}</p>
      <div class="toolbar" style="margin:10px 0">${selectSituacao(s)} ${botaoWhats(s, 'Lembrete')}</div>
      ${s.motivo ? `<p class="small muted">Motivo: ${esc(s.motivo)}</p>` : ''}
      <dl class="kv" style="margin-top:8px">
        <dt>Valor</dt><dd>${cobravel(s) ? moeda(s.valor) : pacoteDaSessao(s) || c?.plano.tipo === 'mensal' ? 'Incluída no pacote mensal' : c?.plano.tipo === 'isento' ? 'Isento' : 'Sem cobrança'}</dd>
        <dt>Pagamento</dt><dd>${pg ? `Pago em ${dataBR(pg.data)} (${esc(forma(pg.formaId)?.nome || '')}) <button class="btn btn-sm" data-act="verPagamento" data-id="${pg.id}">Ver</button>` : cobravel(s) ? `${emAtraso(s) ? badge('Em atraso', 'bad') : badge('Não pago', 'warn')} vence ${dataBR(vencimento(s))}` : (l => (l ? `${badgePacote(s)} ${l.pagoEm ? `em ${dataBR(l.pagoEm)}` : `${moeda(l.valor)}, vence ${dataBR(l.venc)}`}` : '—'))(cancelada(s) ? null : pacoteDaSessao(s))}</dd>
        <dt>Anotação</dt><dd>${temAnotacao(s) ? '✎ registrada' : 'nenhuma'}</dd>
      </dl>`,
    foot: `<button class="btn btn-danger" data-act="excluirSessao" data-id="${s.id}">Excluir</button><span class="grow"></span>
      <button class="btn" data-act="editarSessao" data-id="${s.id}">Editar</button>
      ${!pg && cobravel(s) ? `<button class="btn" data-act="pagar" data-c="${s.clienteId}" data-s="${s.id}">Pagar</button>` : ''}
      <button class="btn btn-primary" ${rotaAttr('sessao', { id: s.id })}>Anotação</button>`,
  };
}
// Navegar para a anotação a partir de uma folha fecha as folhas
const _goOriginal = ACT.go;
ACT.go = (el, ev) => { if (PILHA.length) fecharTodas(); _goOriginal(el, ev); };

ACT.excluirSessao = el => {
  const s = sessao(el.dataset.id); if (!s) return;
  const pg = s.pagamentoId ? pagamento(s.pagamentoId) : null;
  const avisos = [];
  if ((s.campos.evolucao || '').trim()) avisos.push('Ela tem ficha de evolução, que faz parte do prontuário. O CFP pede que o prontuário seja guardado por no mínimo 5 anos.');
  else if (temAnotacao(s)) avisos.push('As anotações dela também serão apagadas.');
  if (pg && s.valor > 0) avisos.push(`Ela está paga: ${moedaBR(s.valor)} sai do que você registrou como recebido em ${dataBR(pg.data)}. O recibo já gerado continua em Documentos.`);
  if (!confirma(`Excluir a sessão de ${dataBR(s.data)} (${horarioTxt(s)})?${avisos.map(a => `\n\n${a}`).join('')}`)) return;
  const pgAntes = pg && { ...pg, sessaoIds: [...pg.sessaoIds] };
  if (pg) {
    pg.sessaoIds = pg.sessaoIds.filter(x => x !== s.id); pg.valor -= s.valor;
    if (!pg.sessaoIds.length && !pg.lancIds.length) D.pagamentos = D.pagamentos.filter(p => p !== pg);
  }
  D.sessoes = D.sessoes.filter(x => x !== s);
  fecharTodas(); salvar(`Sessão de ${dataBR(s.data)} excluída`, s.clienteId);
  const dados = D; // se o app for bloqueado nesse meio-tempo, não desfaz em outros dados
  toastAcao('Sessão excluída.', 'Desfazer', () => {
    if (D !== dados || sessao(s.id) || !cliente(s.clienteId)) return;
    D.sessoes.push(s);
    if (pgAntes) {
      const atual = pagamento(pgAntes.id);
      if (atual) { atual.sessaoIds.push(s.id); atual.valor += s.valor; } else D.pagamentos.push(pgAntes);
    }
    salvar(`Exclusão desfeita: sessão de ${dataBR(s.data)}`, s.clienteId); toast('Sessão recuperada.');
  });
};

// ------------------------------------------------------------
// Editar / remarcar
// ------------------------------------------------------------
ACT.editarSessao = el => {
  const s = sessao(el.dataset.id);
  abrirFolha(() => ({
    title: 'Editar sessão',
    body: `<form data-submit="salvarSessao" data-id="${s.id}" id="f-sess">
      <div class="cols">${campo('Data', inp('data', s.data, 'type="date" required'), true)}${campo('Início', inp('inicio', s.inicio, 'type="time" required'))}${campo('Fim', inp('fim', s.fim, 'type="time" required'))}</div>
      <div class="cols">${campo('Modalidade', `<select name="modalidade">${opts([['presencial', 'Presencial'], ['online', 'Online']], s.modalidade)}</select>`)}${campoServico('Serviço', s.servicoId)}
      ${s.pagamentoId ? '' : campo('Valor (R$)', inp('valor', valorCampo(s.valor) || '0', 'type="text" inputmode="decimal"'))}${campoLista('tipo', 'prop', 'Tipo de receita', tipoSessao(s))}</div>
      ${s.pagamentoId ? `<p class="tiny">Esta sessão está paga (${moedaBR(s.valor)}). Para mudar o valor ou a data do pagamento, <button type="button" class="link-btn" data-act="editarPagamento" data-id="${s.pagamentoId}">edite o pagamento</button>.</p>` : ''}
      ${s.serieId ? '<p class="tiny">Alterar aqui muda só esta sessão. Para mudar o horário fixo, use "Editar horários e recorrência" na ficha.</p>' : ''}
    </form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-sess">Salvar</button>`,
  }));
};
SUBMIT.salvarSessao = (f, d) => {
  const s = sessao(f.dataset.id);
  if (d.fim <= d.inicio) { toast('O fim precisa ser depois do início.'); return; }
  const mudouData = s.data !== d.data || s.inicio !== d.inicio;
  Object.assign(s, { data: d.data, inicio: d.inicio, fim: d.fim, modalidade: d.modalidade, servicoId: d.servicoId });
  if ('valor' in d && !s.pagamentoId) s.valor = num(d.valor);
  if (d.prop !== tipoSessao(s)) s.prop = d.prop;
  s.semHorario = false; delete s.importado;
  fecharFolha();
  salvar(mudouData ? `Sessão remarcada para ${dataBR(d.data)} ${d.inicio}` : 'Sessão editada', s.clienteId);
  if (PILHA.length) desenharFolha();
};

// ------------------------------------------------------------
// Tela de anotação da sessão
// ------------------------------------------------------------
VIEWS.sessao = p => {
  const s = sessao(p.id);
  if (!s) return vazio('Sessão não encontrada.');
  const c = cliente(s.clienteId);
  const aba = p.aba || 'anotacoes';
  const lista = sessoesDo(s.clienteId);
  const i = lista.findIndex(x => x.id === s.id);
  const ant = lista[i - 1], prox = lista[i + 1];
  const serv = servico(s.servicoId) || servicoPadrao();
  const ids = serv?.campos?.length ? serv.campos : CAMPOS_SESSAO.map(x => x.id);
  const campos = CAMPOS_SESSAO.filter(x => ids.includes(x.id) || (s.campos[x.id] || '').trim());
  return `<div class="toolbar" style="margin-top:8px"><button class="btn" ${rotaAttr('cliente', { id: c.id, aba: 'sessoes' })}>← Voltar</button></div>
  <div class="sess-head">${avatar(c)}<div class="grow"><a href="#" ${rotaAttr('cliente', { id: c.id })} class="sens" style="font-weight:650">${esc(nomeV(c))}</a>
    <div class="when"><button class="round" ${ant ? rotaAttr('sessao', { id: ant.id, aba }) : 'disabled style="opacity:.3"'} title="Sessão anterior">‹</button>
    <span style="text-transform:capitalize">Sessão ${dataBR(s.data)} (${DIAS[diaSemana(s.data)]})${s.inicio ? ` · ${esc(s.inicio)}` : ''}</span>
    <button class="round" ${prox ? rotaAttr('sessao', { id: prox.id, aba }) : 'disabled style="opacity:.3"'} title="Próxima sessão">›</button></div></div>
    ${selectSituacao(s)}</div>
  ${subnav([['anotacoes', 'Anotações da sessão'], ['fixo', 'Campo fixo']], aba, 'abaSessao', `data-id="${s.id}"`)}
  ${aba === 'fixo' ? `<div class="hint-box">Anotação permanente deste cliente, independente da sessão. Pode entrar no prontuário se você marcar a opção ao gerar.</div>
    <div class="card">${`<textarea class="tall" data-change="autosaveFixo" data-live data-id="${c.id}" style="min-height:260px">${esc(c.campoFixo)}</textarea>`}<div class="save-ind" id="ind-salvo"></div></div>`
  : `<p class="tiny" style="margin:-4px 0 10px">Os campos marcados <span class="tag-priv" style="font-size:10px;font-weight:700;background:var(--bg-tint);padding:1px 6px;border-radius:99px">privado</span> ficam só para você. A <b>Ficha de evolução</b> é o registro oficial que vai para o prontuário. Os campos salvam sozinhos.</p>
    ${campos.map((cp, idx) => `<details class="sec"${cp.oficial || idx === 0 || (s.campos[cp.id] || '').trim() ? ' open' : ''}><summary>${esc(cp.label)} ${cp.oficial ? '<span class="tag-oficial">vai para o prontuário</span>' : '<span class="tag-priv">privado</span>'}</summary>
      <div class="in"><textarea class="tall" data-change="autosaveCampo" data-live data-id="${s.id}" data-campo="${cp.id}">${esc(s.campos[cp.id] || '')}</textarea></div></details>`).join('')}
    <div class="save-ind" id="ind-salvo"></div>`}
  `;
};
ACT.abaSessao = el => go('sessao', { id: el.dataset.id, aba: el.dataset.k });

let autosaveTimer, autosavePendente = null;
function autosave(fn, acao, clienteId, chave) {
  if (autosavePendente && autosavePendente.chave !== chave) concluirAutosave();
  const ind = $('#ind-salvo'); if (ind) ind.textContent = 'Salvando…';
  clearTimeout(autosaveTimer);
  autosavePendente = { chave, gravar: () => { fn(); registrar(acao, clienteId); persistir(); } };
  autosaveTimer = setTimeout(concluirAutosave, 700);
}
// Grava já o que ainda estava na espera (trocar de campo, backup, bloqueio)
function concluirAutosave() {
  clearTimeout(autosaveTimer);
  if (!autosavePendente || !D) return;
  const p = autosavePendente; autosavePendente = null; p.gravar();
  const i = $('#ind-salvo'); if (i) i.textContent = `Salvo às ${new Date().toTimeString().slice(0, 5)}`;
}
CHANGE.autosaveCampo = el => { const s = sessao(el.dataset.id); const v = el.value; autosave(() => { s.campos[el.dataset.campo] = v; delete s.importado; }, 'Anotação da sessão editada', s.clienteId, s.id + el.dataset.campo); };
CHANGE.autosaveFixo = el => { const c = cliente(el.dataset.id); const v = el.value; autosave(() => { c.campoFixo = v; delete c.importado; }, 'Campo fixo editado', c.id, 'fixo' + c.id); };
