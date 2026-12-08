'use strict';
// Agenda: Agenda geral (mês/semana/dia em grade de slots) e Sessões por dia;
// cadastro de evento (sessão individual com recorrência ou evento geral)
// e bloqueio de horários.

const FILTROS_SIT = [['todos', 'Situação: todas'], ['aguardando', 'Agendadas'], ['presente', 'Presentes'], ['ausente', 'Ausentes'], ['cancelada', 'Canceladas']];
const passaFiltro = (s, f) => !f || f === 'todos' || (f === 'aguardando' ? aguardando(s) : f === 'cancelada' ? cancelada(s) : s.situacao === f);

VIEWS.agenda = p => {
  const aba = p.aba || 'geral';
  const nav = subnav([['geral', 'Agenda geral'], ['dia', 'Sessões por dia']], aba, 'abaAgenda');
  return pageHead('Agenda', '', `<button class="btn" data-act="menuAgenda">⚙</button><button class="btn btn-primary" data-act="agendar" data-d="${esc(p.data || hoje())}">+ Agendar sessão</button>`) + nav + (aba === 'dia' ? agendaPorDia(p) : agendaGeral(p));
};
ACT.abaAgenda = el => go('agenda', { aba: el.dataset.k });

function agendaGeral(p) {
  const visao = p.visao || 'semana';
  const data = p.data || hoje();
  const filtro = p.filtro || 'todos';
  let label, ant, prox, corpo;
  if (visao === 'mes') {
    const mk = mesDe(data);
    label = nomeMes(mk); ant = addMesKey(mk, -1) + '-01'; prox = addMesKey(mk, 1) + '-01';
    corpo = gradeMes(mk, filtro);
  } else {
    let dias;
    if (visao === 'dia') { dias = [data]; label = `${DIAS_C[diaSemana(data)]} ${dataCurta(data)}`; ant = addDias(data, -1); prox = addDias(data, 1); }
    else {
      const ini = inicioSemana(data);
      dias = Array.from({ length: 7 }, (_, i) => addDias(ini, i));
      if (D.config.agenda.ocultarFds) dias = dias.filter(d => { const w = diaSemana(d); return (w !== 0 && w !== 6) || sessoesNoDia(d).length || eventosNoDia(d).length; });
      label = `${dataCurta(ini)} – ${dataCurta(addDias(ini, 6))}`; ant = addDias(ini, -7); prox = addDias(ini, 7);
    }
    corpo = gradeSemana(dias, filtro);
  }
  const P = x => rotaAttr('agenda', { ...p, ...x });
  return `<div class="toolbar">
    <div class="datenav"><button class="round" ${P({ data: ant })}>‹</button><span class="lbl">${esc(label)}</span><button class="round" ${P({ data: prox })}>›</button></div>
    <button class="btn btn-sm" ${P({ data: hoje() })}>Hoje</button><span class="grow"></span>
    <div class="seg">${[['mes', 'Mês'], ['semana', 'Semana'], ['dia', 'Dia']].map(([k, l]) => `<button class="${visao === k ? 'on' : ''}" ${P({ visao: k })}>${l}</button>`).join('')}</div>
    <select class="pill-select" data-change="filtroSit">${opts(FILTROS_SIT, filtro)}</select>
  </div>${corpo}`;
}
CHANGE.filtroSit = el => go('agenda', { ...ROTA.p, filtro: el.value });

function gradeSemana(dias, filtro) {
  const cfg = D.config.agenda;
  const intervalo = Math.max(10, +cfg.intervalo || 50);
  // Os horários partem do início do expediente; se houver sessão antes ou
  // depois, a grade estende em passos do mesmo tamanho.
  const base = hmMin(cfg.inicio);
  let ini = base, fim = hmMin(cfg.fim);
  const itens = dias.flatMap(d => sessoesNoDia(d).filter(s => passaFiltro(s, filtro) && !s.semHorario));
  const evs = dias.flatMap(d => eventosNoDia(d));
  [...itens, ...evs.filter(e => !e.diaTodo)].forEach(x => { ini = Math.min(ini, hmMin(x.inicio)); fim = Math.max(fim, hmMin(x.fim)); });
  if (ini < base) ini = Math.max(0, base - Math.ceil((base - ini) / intervalo) * intervalo); else ini = base;
  const linhas = Math.ceil((fim - ini) / intervalo);
  const SLOT = 46, px = m => ((m - ini) / intervalo) * SLOT;
  const times = Array.from({ length: linhas }, (_, i) => `<div class="wk-time">${minHm(ini + i * intervalo)}</div>`).join('');
  const head = dias.map(d => `<div class="wk-h${d === hoje() ? ' today' : ''}" ${rotaAttr('agenda', { visao: 'dia', data: d })}><div class="dw">${DIAS_C[diaSemana(d)]}</div><div class="dn">${parseISO(d).getDate()}</div></div>`).join('');
  const allday = dias.map(d => `<div class="wk-allday">${eventosNoDia(d).filter(e => e.diaTodo).map(e => `<div class="ev-chip blk" data-act="editarEvento" data-id="${e.id}">${esc(e.titulo || 'Bloqueado')}</div>`).join('')}${sessoesNoDia(d).filter(s => s.semHorario && passaFiltro(s, filtro)).map(s => `<div class="ev-chip" style="--c:${esc(cliente(s.clienteId)?.adicionais.cor || '#0E4C63')}" data-act="abrirSessao" data-id="${s.id}"><span class="sens">${esc(primeiroNome(nomeV(cliente(s.clienteId))))}</span></div>`).join('')}</div>`).join('');
  const cols = dias.map(d => {
    const slots = Array.from({ length: linhas }, (_, i) => `<div class="wk-slot" data-act="novoSlot" data-d="${d}" data-h="${minHm(ini + i * intervalo)}"></div>`).join('');
    const ss = sessoesNoDia(d).filter(s => passaFiltro(s, filtro) && !s.semHorario).map(s => {
      const c = cliente(s.clienteId);
      const top = px(hmMin(s.inicio)), h = Math.max(22, px(hmMin(s.fim)) - top - 2);
      return `<div class="wk-ev${cancelada(s) ? ' dim' : ''}" style="top:${top}px;height:${h}px;--c:${esc(c?.adicionais.cor || '#0E4C63')}" data-act="abrirSessao" data-id="${s.id}" title="${esc(SIT[s.situacao].l)}">
        <b class="sens">${s.situacao === 'presente' ? '✓ ' : s.situacao === 'ausente' ? '✗ ' : ''}${esc(nomeV(c))}</b><span class="hh">${esc(s.inicio)}–${esc(s.fim)}${s.modalidade === 'online' ? ' · online' : ''}${s.pagamentoId ? ' · pago' : ''}</span></div>`;
    }).join('');
    const bl = eventosNoDia(d).filter(e => !e.diaTodo).map(e => { const top = px(hmMin(e.inicio)), h = Math.max(20, px(hmMin(e.fim)) - top - 2); return `<div class="wk-ev blk" style="top:${top}px;height:${h}px" data-act="editarEvento" data-id="${e.id}"><b>${esc(e.titulo || 'Bloqueado')}</b><span class="hh">${esc(e.inicio)}–${esc(e.fim)}</span></div>`; }).join('');
    return `<div class="wk-col${d === hoje() ? ' today' : ''}">${slots}${bl}${ss}</div>`;
  }).join('');
  return `<div class="wk-scroll"><div class="wk" style="--cols:${dias.length};--slot:${SLOT}px">
    <div class="wk-corner"></div>${head}<div class="wk-corner">dia todo</div>${allday}<div class="wk-times">${times}</div>${cols}</div></div>
    <p class="tiny" style="margin-top:8px">Clique num horário vazio para agendar. Clique numa sessão para marcar presença, pagar ou anotar.</p>`;
}

function gradeMes(mk, filtro) {
  const primeiro = mk + '-01';
  const ini = inicioSemana(primeiro);
  const cells = Array.from({ length: 42 }, (_, i) => addDias(ini, i));
  const ultimaSemana = cells.findIndex((d, i) => i % 7 === 0 && mesDe(d) > mk);
  const visiveis = ultimaSemana > 0 ? cells.slice(0, ultimaSemana) : cells;
  return `<div class="mgrid">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(d => `<div class="mhead">${d}</div>`).join('')}
    ${visiveis.map(d => {
      const ss = sessoesNoDia(d).filter(s => passaFiltro(s, filtro));
      const ev = eventosNoDia(d);
      const chips = [...ev.map(e => `<div class="ev-chip blk">${esc(e.titulo || 'Bloqueado')}</div>`), ...ss.map(s => { const c = cliente(s.clienteId); return `<div class="ev-chip" style="--c:${esc(c?.adicionais.cor || '#0E4C63')}${cancelada(s) ? ';opacity:.5;text-decoration:line-through' : ''}"><span class="sens">${esc(s.inicio)} ${esc(primeiroNome(nomeV(c)))}</span></div>`; })];
      return `<div class="mcell${mesDe(d) !== mk ? ' off' : ''}${d === hoje() ? ' today' : ''}" ${rotaAttr('agenda', { visao: 'dia', data: d })}><span class="n">${parseISO(d).getDate()}</span>${chips.slice(0, 3).join('')}${chips.length > 3 ? `<span class="more">+${chips.length - 3}</span>` : ''}</div>`;
    }).join('')}</div>`;
}

function miniCalendario(sel, rota) {
  const mk = mesDe(sel);
  const ini = inicioSemana(mk + '-01');
  const cells = Array.from({ length: 42 }, (_, i) => addDias(ini, i));
  const comSessao = new Set(D.sessoes.filter(s => mesDe(s.data) === mk && !cancelada(s)).map(s => s.data));
  return `<div class="card"><div class="card-h"><button class="round" ${rotaAttr(rota.r, { ...rota.p, data: addMesKey(mk, -1) + '-01' })}>‹</button><h2 style="text-align:center;text-transform:capitalize">${esc(nomeMes(mk))}</h2><button class="round" ${rotaAttr(rota.r, { ...rota.p, data: addMesKey(mk, 1) + '-01' })}>›</button></div>
    <div class="mini">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(d => `<div class="h">${d}</div>`).join('')}
    ${cells.map(d => `<button class="${mesDe(d) !== mk ? 'off ' : ''}${comSessao.has(d) ? 'has ' : ''}${d === sel ? 'sel ' : ''}${d === hoje() ? 'today' : ''}" ${rotaAttr(rota.r, { ...rota.p, data: d })}>${parseISO(d).getDate()}</button>`).join('')}</div>
    <div class="legend"><span><i style="background:var(--accent);border-radius:50%"></i>sessões agendadas</span></div></div>`;
}

function agendaPorDia(p) {
  const data = p.data || hoje();
  const ss = sessoesNoDia(data), ev = eventosNoDia(data);
  return `<div class="split">${miniCalendario(data, { r: 'agenda', p: { aba: 'dia' } })}
    <div class="card"><div class="card-h"><h2 style="text-transform:capitalize">${dataBR(data)} · ${DIAS[diaSemana(data)]}</h2>
      <button class="btn btn-sm" data-act="bloquear" data-d="${data}">Bloquear</button><button class="btn btn-sm btn-primary" data-act="agendar" data-d="${data}">+ Agendar</button></div>
      ${ev.map(e => `<div class="row"><span class="hora">${e.diaTodo ? 'dia' : esc(e.inicio)}</span><div class="main" data-act="editarEvento" data-id="${e.id}"><div class="t">${esc(e.titulo || 'Bloqueado')}</div><div class="s">${badge('Bloqueado')}</div></div></div>`).join('')}
      ${ss.length ? ss.map(s => linhaSessao(s)).join('') : (ev.length ? '' : vazio('Nenhuma sessão neste dia.'))}
    </div></div>`;
}

ACT.menuAgenda = () => abrirFolha(() => ({
  title: 'Agenda',
  body: `<div class="radio-list">
    <label data-act="bloquear" data-d="${hoje()}"><span>⛔</span><span>Bloquear horários<small>Feriado, férias, compromisso. Por data, período ou dia da semana.</small></span></label>
    <label data-act="privado"><span>◐</span><span>${D.config.privado ? 'Mostrar' : 'Ocultar'} dados sensíveis</span></label>
    <label ${rotaAttr('config', { aba: 'agenda' })}><span>⚙</span><span>Configurações da agenda<small>Expediente, tamanho do horário, fins de semana.</small></span></label>
  </div>`,
}));

// ------------------------------------------------------------
// Cadastrar evento: sessão individual (com recorrência) ou evento geral
// ------------------------------------------------------------
ACT.novoSlot = el => abrirAgendar({ data: el.dataset.d, inicio: el.dataset.h });
ACT.agendar = el => { if (PILHA.length) fecharTodas(); abrirAgendar({ data: el.dataset.d || hoje(), clienteId: el.dataset.c || '' }); };

function abrirAgendar({ data, inicio, clienteId = '' }) {
  const dur = servicoPadrao()?.duracao || D.config.agenda.duracao || 50;
  const ini = inicio || D.config.agenda.inicio;
  abrirFolha(() => ({
    title: 'Cadastrar evento',
    body: `<form data-submit="salvarAgendamento" id="f-ag">
      <div class="seg" style="margin-bottom:4px"><label style="display:contents"><input type="radio" name="tipo" value="individual" checked hidden><button type="button" class="on" data-tipo="individual">Individual</button></label><label style="display:contents"><input type="radio" name="tipo" value="geral" hidden><button type="button" data-tipo="geral">Evento geral</button></label></div>
      <div data-bloco="individual">
        ${campo('Cliente', `<div style="display:flex;gap:6px"><select name="clienteId" required>${opt('', '— Selecione —', clienteId)}${optsClientes(clienteId)}</select><button type="button" class="round" ${rotaAttr('cliente', { id: 'novo' })} title="Cadastrar cliente">+</button></div>`, true)}
      </div>
      <div data-bloco="geral" hidden>${campo('Título / motivo', inp('titulo', '', 'type="text" placeholder="Ex.: supervisão, consulta médica"'))}</div>
      <div class="cols">${campo('Data do evento', inp('data', data, 'type="date" required'), true)}${campo('Início', inp('inicio', ini, 'type="time" required'))}${campo('Fim', inp('fim', somaMin(ini, dur), 'type="time" required'))}</div>
      <div data-bloco="individual">
        ${campo('Esse evento é recorrente?', `<select name="freq">${opts([['nao', 'Não'], ['semanal', 'Sim, semanalmente'], ['quinzenal', 'Sim, quinzenalmente'], ['mensal', 'Sim, mensalmente']], 'nao')}</select>`)}
        <div data-rec hidden>
          <div class="radio-list" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
            <label><input type="radio" name="termino" value="nunca" checked><span>Nunca termina</span></label>
            <label><input type="radio" name="termino" value="apos"><span>Após <input type="number" name="n" value="10" min="1" max="200" style="width:64px;display:inline-block;padding:4px 6px"> sessões</span></label>
            <label><input type="radio" name="termino" value="data"><span>Em <input type="date" name="ate" style="display:inline-block;padding:4px 6px;width:auto"></span></label>
          </div>
          <div data-dias><p class="tiny" style="margin:10px 0 2px">Mais dias na semana (mesmo horário):</p><div class="chips">${[1, 2, 3, 4, 5, 6].map(w => `<label class="chip"><input type="checkbox" name="dias[]" value="${w}" style="display:none">${DIAS_C[w]}</label>`).join('')}</div></div>
        </div>
        <div class="hint-box" data-resumo style="margin-top:10px" hidden></div>
        <div class="cols">${campo('Como os eventos acontecerão?', `<select name="modalidade">${opts([['presencial', 'Presencial'], ['online', 'Online']], cliente(clienteId)?.modalidade || 'presencial')}</select>`)}${campoServico('Serviço oferecido', cliente(clienteId)?.servicoId, true)}</div>
        <p class="tiny" data-cobranca></p>
      </div>
    </form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-ag">Salvar</button>`,
    mount: sh => montarAgendar(sh),
  }));
}

function montarAgendar(sh) {
  const f = sh.querySelector('#f-ag');
  const ajustarFim = () => { const sv = servico(f.elements.servicoId.value); if (sv && f.elements.inicio.value && f.elements.tipo.value === 'individual') f.elements.fim.value = somaMin(f.elements.inicio.value, sv.duracao || D.config.agenda.duracao); };
  const atualizar = () => {
    const tipo = f.elements.tipo.value;
    sh.querySelectorAll('[data-tipo]').forEach(b => b.classList.toggle('on', b.dataset.tipo === tipo));
    sh.querySelectorAll('[data-bloco]').forEach(b => { b.hidden = b.dataset.bloco !== tipo; });
    f.elements.clienteId.required = tipo === 'individual';
    const freq = f.elements.freq.value;
    sh.querySelector('[data-rec]').hidden = freq === 'nao';
    sh.querySelector('[data-dias]').hidden = freq === 'mensal';
    sh.querySelectorAll('.chips .chip').forEach(ch => ch.classList.toggle('on', ch.querySelector('input').checked));
    const res = sh.querySelector('[data-resumo]');
    const d = f.elements.data.value, ini = f.elements.inicio.value;
    if (freq !== 'nao' && d) {
      const extras = [...f.querySelectorAll('input[name="dias[]"]:checked')].map(i => +i.value).filter(w => w !== diaSemana(d));
      const diasTxt = [diaSemana(d), ...extras].map(w => DIAS[w]).join(', ');
      const term = f.elements.termino.value;
      res.hidden = false;
      res.innerHTML = `As sessões acontecerão <b>${freq === 'mensal' ? `todo dia ${parseISO(d).getDate()}` : `toda ${diasTxt}${freq === 'quinzenal' ? ' (a cada 15 dias)' : ''}`}</b> às <b>${esc(ini)}</b>${term === 'apos' ? ` e terminarão após <b>${esc(f.elements.n.value)} sessões</b>` : term === 'data' && f.elements.ate.value ? ` até <b>${dataBR(f.elements.ate.value)}</b>` : ''}. As próximas 12 semanas ficam na agenda; o resto aparece aos poucos.`;
    } else res.hidden = true;
    const c = cliente(f.elements.clienteId.value);
    sh.querySelector('[data-cobranca]').textContent = c ? `Cobrança: ${c.plano.tipo === 'sessao' ? `${moedaBR(c.plano.valor)} por sessão (plano do cliente)` : c.plano.tipo === 'mensal' ? 'mensalista, sem cobrança por sessão' : 'isento'}.` : '';
  };
  sh.querySelectorAll('[data-tipo]').forEach(b => b.addEventListener('click', () => { f.elements.tipo.value = b.dataset.tipo; [...f.elements.tipo].forEach(r => { r.checked = r.value === b.dataset.tipo; }); atualizar(); }));
  f.elements.clienteId.addEventListener('change', () => {
    const c = cliente(f.elements.clienteId.value);
    if (c) { f.elements.modalidade.value = c.modalidade; if (c.servicoId && servico(c.servicoId)) { const sl = f.elements.servicoId; if (![...sl.options].some(o => o.value === c.servicoId)) sl.insertBefore(new Option(servico(c.servicoId).nome, c.servicoId), sl.lastElementChild); sl.value = sl.dataset.antes = c.servicoId; ajustarFim(); } }
    atualizar();
  });
  f.elements.inicio.addEventListener('change', () => { ajustarFim(); atualizar(); });
  f.elements.servicoId.addEventListener('change', ajustarFim);
  f.addEventListener('change', atualizar);
  f.addEventListener('input', atualizar);
  atualizar();
}

SUBMIT.salvarAgendamento = (f, d) => {
  if (!d.data || !d.inicio || !d.fim || d.fim <= d.inicio) { toast('Confira data e horários.'); return; }
  if (d.tipo === 'geral') {
    D.eventos.push({ id: uid(), data: d.data, inicio: d.inicio, fim: d.fim, diaTodo: false, titulo: d.titulo.trim() || 'Evento' });
    fecharFolha(); salvar('Evento geral criado'); toast('Evento criado.'); return;
  }
  const c = cliente(d.clienteId);
  if (!c) { toast('Escolha o cliente.'); return; }
  const conflito = D.sessoes.find(s => s.data === d.data && !cancelada(s) && hmMin(s.inicio) < hmMin(d.fim) && hmMin(d.inicio) < hmMin(s.fim));
  if (conflito && !confirma(`Já existe sessão de ${nomeCliente(cliente(conflito.clienteId))} nesse horário (${conflito.inicio}). Agendar mesmo assim?`)) return;
  if (c.status !== 'ativo') { c.status = 'ativo'; toast(`${primeiroNome(c.nome)} passou para Ativo.`); }
  if (!c.inicio) c.inicio = d.data;
  const valor = c.plano.tipo === 'sessao' ? c.plano.valor : 0;
  const base = { clienteId: c.id, inicio: d.inicio, fim: d.fim, modalidade: d.modalidade, servicoId: d.servicoId, valor };
  if (d.freq === 'nao') {
    D.sessoes.push(novaSessao({ ...base, data: d.data }));
    fecharFolha(); salvar(`Sessão agendada para ${dataBR(d.data)}`, c.id); toast('Agendamento cadastrado.');
    return;
  }
  const termino = d.termino === 'apos' ? { tipo: 'apos', n: Math.max(1, parseInt(d.n, 10) || 1) } : d.termino === 'data' && d.ate ? { tipo: 'data', data: d.ate } : { tipo: 'nunca' };
  const wBase = diaSemana(d.data);
  const dias = d.freq === 'mensal' ? [wBase] : [wBase, ...(d.dias || []).map(Number).filter(w => w !== wBase)];
  for (const w of dias) {
    const primeira = addDias(d.data, (w - wBase + 7) % 7);
    D.series.push({ id: uid(), ...base, freq: d.freq, termino, proxima: primeira, geradas: 0, encerrada: false, criadaEm: new Date().toISOString() });
  }
  fecharFolha();
  salvar(`Horário fixo criado (${d.freq})`, c.id);
  toast('Agendamento cadastrado com recorrência.');
};

// ------------------------------------------------------------
// Bloqueio de horários / eventos gerais
// ------------------------------------------------------------
ACT.bloquear = el => {
  if (PILHA.length) fecharTodas();
  const data = el.dataset.d || hoje();
  abrirFolha(() => ({
    title: 'Bloquear horários',
    body: `<form data-submit="salvarBloqueio" id="f-bl">
      ${campo('Motivo do bloqueio', inp('titulo', '', 'type="text" placeholder="Férias, feriado, congresso…"'))}
      ${campo('Quando acontece o bloqueio?', `<select name="quando">${opts([['data', 'Escolher data'], ['periodo', 'Escolher período'], ['semana', 'Dia da semana fixo']], 'data')}</select>`, true)}
      <div class="cols">${campo('De', inp('de', data, 'type="date" required'))}<label class="f" data-ate hidden><span>Até</span>${inp('ate', addDias(data, 6), 'type="date"')}</label><label class="f" data-sem hidden><span>Por quantas semanas</span>${inp('semanas', 12, 'type="number" min="1" max="52"')}</label></div>
      ${chk('diaTodo', true, 'O dia todo')}
      <div class="cols" data-horas hidden>${campo('Início', inp('inicio', '12:00', 'type="time"'))}${campo('Fim', inp('fim', '13:00', 'type="time"'))}</div>
    </form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-bl">Salvar</button>`,
    mount: sh => {
      const f = sh.querySelector('#f-bl');
      const up = () => { const q = f.elements.quando.value; sh.querySelector('[data-ate]').hidden = q !== 'periodo'; sh.querySelector('[data-sem]').hidden = q !== 'semana'; sh.querySelector('[data-horas]').hidden = f.elements.diaTodo.checked; };
      f.addEventListener('change', up); up();
    },
  }));
};
SUBMIT.salvarBloqueio = (f, d) => {
  const datas = [];
  if (d.quando === 'periodo') { for (let x = d.de; x <= (d.ate || d.de) && datas.length < 370; x = addDias(x, 1)) datas.push(x); }
  else if (d.quando === 'semana') { const n = Math.min(52, Math.max(1, +d.semanas || 1)); for (let i = 0; i < n; i++) datas.push(addDias(d.de, i * 7)); }
  else datas.push(d.de);
  const grupo = uid();
  datas.forEach(x => D.eventos.push({ id: uid(), grupo, data: x, diaTodo: !!d.diaTodo, inicio: d.diaTodo ? '00:00' : d.inicio, fim: d.diaTodo ? '23:59' : d.fim, titulo: d.titulo.trim() || 'Bloqueado' }));
  fecharFolha(); salvar(`Horário bloqueado (${datas.length} dia(s))`); toast('Bloqueio salvo.');
};
ACT.editarEvento = el => {
  const e = D.eventos.find(x => x.id === el.dataset.id); if (!e) return;
  const irmaos = e.grupo ? D.eventos.filter(x => x.grupo === e.grupo).length : 1;
  abrirFolha(() => ({
    title: esc(e.titulo || 'Evento'),
    body: `<p>${dataBR(e.data)} · ${e.diaTodo ? 'dia todo' : `${esc(e.inicio)} às ${esc(e.fim)}`}</p>${irmaos > 1 ? `<p class="tiny">Faz parte de um bloqueio com ${irmaos} dias.</p>` : ''}`,
    foot: `${irmaos > 1 ? `<button class="btn btn-danger" data-act="apagarEvento" data-id="${e.id}" data-todos="1">Excluir todos (${irmaos})</button>` : ''}<button class="btn btn-danger" data-act="apagarEvento" data-id="${e.id}">Excluir este</button><button class="btn" data-act="fecharFolha">Fechar</button>`,
  }));
};
ACT.apagarEvento = el => {
  const e = D.eventos.find(x => x.id === el.dataset.id);
  D.eventos = D.eventos.filter(x => el.dataset.todos ? x.grupo !== e.grupo : x.id !== e.id);
  fecharFolha(); salvar('Evento removido');
};
