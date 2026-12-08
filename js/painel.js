'use strict';
// Painel (tela inicial): próximas sessões do dia, pendências, contadores,
// tarefas e movimentações do mês.

const selectSituacao = s => `<select class="pill-select" data-change="sit" data-id="${s.id}" aria-label="Situação">${Object.entries(SIT).map(([k, v]) => opt(k, v.l, s.situacao)).join('')}</select>`;

// Sessão de quem paga por mês: mostra se o pacote daquele mês já foi pago
function badgePacote(s) {
  const l = cancelada(s) || s.valor > 0 ? null : pacoteDaSessao(s);
  return !l ? '' : l.pagoEm ? badge('Pacote pago', 'ok') : badge('No pacote', 'acc');
}

// Linha de sessão usada no painel, na agenda (lista do dia) e na ficha
function linhaSessao(s, { mostrarData = false, mostrarNome = true, excluir = false } = {}) {
  const c = cliente(s.clienteId);
  const pg = s.pagamentoId;
  const valor = cobravel(s) ? `<span class="val">${moeda(s.valor)}</span>` : '';
  return `<div class="row${cancelada(s) ? ' dim' : ''}">
    <span class="hora">${mostrarData ? `<span class="tiny" style="display:block">${dataCurta(s.data)}</span>` : ''}${esc(s.inicio || '—')}</span>
    ${mostrarNome ? avatar(c) : ''}
    <div class="main" data-act="abrirSessao" data-id="${s.id}">
      <div class="t">${mostrarNome ? sens(nomeV(c)) : esc(servico(s.servicoId)?.nome || 'Sessão')}</div>
      <div class="s">${badgeSit(s)} ${s.modalidade === 'online' ? badge('Online', 'acc') : ''} ${pg ? badge('Pago', 'ok') : cobravel(s) ? (emAtraso(s) ? badge('Em atraso', 'bad') : badge('Não pago', 'warn')) : badgePacote(s)} ${temAnotacao(s) ? '<span class="tiny">✎ anotado</span>' : ''}</div>
    </div>
    ${valor}
    <div class="acts">
      ${!pg && cobravel(s) ? `<button class="btn btn-sm" data-act="pagar" data-c="${s.clienteId}" data-s="${s.id}">Pagar</button>` : ''}
      ${selectSituacao(s)}
      <button class="btn btn-sm" ${rotaAttr('sessao', { id: s.id })} title="Anotação da sessão">✎</button>
      ${aguardando(s) && s.data >= hoje() ? botaoWhats(s) : ''}
      ${excluir ? `<button class="btn btn-sm btn-danger" data-act="excluirSessao" data-id="${s.id}" aria-label="Excluir a sessão de ${dataBR(s.data)}">Excluir</button>` : ''}
    </div>
  </div>`;
}

VIEWS.painel = p => {
  const dia = p.dia || hoje();
  const mk = mesDe(hoje());
  const doDia = sessoesNoDia(dia);
  const evDia = eventosNoDia(dia);
  const semPont = D.sessoes.filter(semPontuacao).sort(ordSessao);
  const semFicha = D.sessoes.filter(s => realizada(s) && !(s.campos.evolucao || '').trim());
  const atrasadas = itensReceita().filter(it => !it.pagoEm && it.venc < hoje());
  const despVencidas = despesas().filter(l => !l.pagoEm && l.venc < hoje());
  const aniversariantes = D.clientes.filter(c => c.status === 'ativo' && c.nascimento && c.nascimento.slice(5, 7) === mk.slice(5, 7)).sort((a, b) => a.nascimento.slice(8).localeCompare(b.nascimento.slice(8)));
  const agendadasMes = D.sessoes.filter(s => mesDe(s.data) === mk && !cancelada(s)).length;
  const recMes = itensReceita().filter(it => it.pagoEm && mesDe(it.pagoEm) === mk);
  const despMes = despesas().filter(l => l.pagoEm && mesDe(l.pagoEm) === mk);
  const recPagas = somar(recMes, x => x.valor), despPagas = somar(despMes, x => x.valor);
  const backupVelho = D.clientes.some(c => !c.demo) && (!D.ultimoBackup || D.ultimoBackup < addDias(hoje(), -7));
  const semValor = D.clientes.filter(c => c.status === 'ativo' && c.plano.tipo !== 'isento' && !(c.plano.valor > 0));
  const saud = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';

  const primeiros = !D.perfil.nome || !D.clientes.length ? `
    <div class="card" style="margin-bottom:14px">
      <div class="card-h"><h2>Primeiros passos</h2></div>
      <div class="row"><div class="main" ${rotaAttr('clinica', { aba: 'dados' })}><div class="t">${D.perfil.nome ? '✓ ' : ''}Preencher meus dados profissionais</div><div class="s">Nome, CPF e CRP saem nos recibos e documentos.</div></div></div>
      <div class="row"><div class="main" ${rotaAttr('cliente', { id: 'novo' })}><div class="t">${D.clientes.length ? '✓ ' : ''}Cadastrar o primeiro cliente</div><div class="s">Com plano financeiro e horário fixo.</div></div></div>
      <div class="row"><div class="main" ${rotaAttr('config', { aba: 'lembrete' })}><div class="t">Revisar a mensagem de lembrete</div><div class="s">Usada no botão 💬 do WhatsApp.</div></div></div>
      ${!D.clientes.length ? `<div class="row"><div class="main" data-act="carregarExemplo"><div class="t">Carregar dados fictícios para testar</div><div class="s">Clientes, sessões e pagamentos inventados. Dá para apagar depois em Minha clínica.</div></div></div>` : ''}
    </div>` : '';

  return `${pageHead(`${saud}${D.perfil.nome ? ', ' + esc(primeiroNome(D.perfil.nome)) : ''}`, `${dataExtenso(hoje())} · ${DIAS[diaSemana(hoje())]}`)}
  ${primeiros}
  <div class="grid c2">
    <div class="card">
      <div class="card-h"><h2>Próximas sessões</h2>
        <div class="datenav">
          <button class="round" ${rotaAttr('painel', { dia: addDias(dia, -1) })}>‹</button>
          <button class="btn btn-sm" ${rotaAttr('painel', {})}>Hoje</button>
          <button class="round" ${rotaAttr('painel', { dia: addDias(dia, 1) })}>›</button>
        </div>
      </div>
      <div class="tiny" style="margin:-4px 0 6px;text-transform:capitalize">${esc(dataBR(dia))} (${DIAS[diaSemana(dia)]})</div>
      ${evDia.map(e => `<div class="row"><span class="hora">${esc(e.diaTodo ? 'dia' : e.inicio)}</span><div class="main" data-act="editarEvento" data-id="${e.id}"><div class="t">${esc(e.titulo || 'Bloqueio')}</div><div class="s">${badge('Evento geral')}</div></div></div>`).join('')}
      ${doDia.length ? doDia.map(s => linhaSessao(s)).join('') : vazio('Nenhuma sessão neste dia.')}
    </div>
    <div class="card">
      <div class="card-h"><h2>Pendências</h2></div>
      ${backupVelho ? `<div class="row"><div class="main" ${rotaAttr('clinica', { aba: 'registros' })}><div class="t">${D.ultimoBackup ? `Último backup em ${dataBR(D.ultimoBackup)}` : 'Nenhum backup ainda'}</div><div class="s">Os dados só existem neste navegador até você salvar uma cópia.</div></div><button class="btn btn-sm btn-primary" data-act="fazerBackup">💾 Fazer backup</button></div>` : ''}
      ${semValor.length ? `<div class="row"><div class="main" ${rotaAttr('cliente', { id: semValor[0].id, aba: 'cadastro' })}><div class="t">${semValor.length} ${semValor.length === 1 ? 'cliente ativo sem valor no plano' : 'clientes ativos sem valor no plano'}</div><div class="s">As sessões não geram cobrança: <span class="sens">${semValor.slice(0, 4).map(c => esc(primeiroNome(nomeV(c)))).join(', ')}${semValor.length > 4 ? '…' : ''}</span></div></div>${badge(String(semValor.length), 'warn')}</div>` : ''}
      ${!backupVelho && !semValor.length && !semPont.length && !semFicha.length && !atrasadas.length && !despVencidas.length ? vazio('Tudo certo!', 'Nenhuma pendência no momento.') : ''}
      ${semPont.length ? `<div class="row"><div class="main" ${rotaAttr('relatorios', { aba: 'presenca' })}><div class="t">${semPont.length} ${semPont.length === 1 ? 'sessão sem presença marcada' : 'sessões sem presença marcada'}</div><div class="s">Marque presente, ausente ou cancelada.</div></div>${badge(String(semPont.length), 'warn')}</div>` : ''}
      ${semFicha.length ? `<div class="row"><div class="main" ${rotaAttr('relatorios', { aba: 'anotacoes' })}><div class="t">${semFicha.length} ${semFicha.length === 1 ? 'sessão realizada sem ficha de evolução' : 'sessões realizadas sem ficha de evolução'}</div><div class="s">Registro exigido no prontuário.</div></div>${badge(String(semFicha.length), 'warn')}</div>` : ''}
      ${atrasadas.length ? `<div class="row"><div class="main" ${rotaAttr('relatorios', { aba: 'inadimplencia' })}><div class="t">Receitas em atraso</div><div class="s">${atrasadas.length} ${atrasadas.length === 1 ? 'item vencido' : 'itens vencidos'}</div></div><span class="val">${moeda(somar(atrasadas, x => x.valor))}</span></div>` : ''}
      ${despVencidas.length ? `<div class="row"><div class="main" ${rotaAttr('financeiro', { aba: 'despesas' })}><div class="t">Despesas vencidas</div><div class="s">${despVencidas.length} sem baixa</div></div><span class="val">${moeda(somar(despVencidas, x => x.valor))}</span></div>` : ''}
      ${semPont.slice(0, 5).map(s => linhaSessao(s, { mostrarData: true })).join('')}
    </div>
  </div>
  <div class="stats" style="margin-top:14px">
    <div class="stat"><div class="k">Aniversariantes do mês</div><div class="v">${aniversariantes.length}</div><div class="x">${aniversariantes.slice(0, 3).map(c => `${esc(primeiroNome(nomeV(c)))} (${c.nascimento.slice(8)})`).join(', ') || '—'}</div></div>
    <div class="stat"><div class="k">Sessões no mês</div><div class="v">${agendadasMes}</div><div class="x">${esc(nomeMes(mk))}</div></div>
    <div class="stat ok"><div class="k">Receitas pagas no mês</div><div class="v">${moeda(recPagas)}</div></div>
    <div class="stat bad"><div class="k">Despesas pagas no mês</div><div class="v">${moeda(despPagas)}</div></div>
    <div class="stat acc"><div class="k">Saldo do mês</div><div class="v">${moeda(recPagas - despPagas)}</div></div>
  </div>
  <div class="card">
    <div class="card-h"><h2>Tarefas</h2></div>
    <form data-submit="tarefa" class="toolbar" style="margin:0 0 6px"><input name="texto" placeholder="Adicionar uma tarefa" style="flex:1"><button class="btn btn-primary">Adicionar</button></form>
    ${D.tarefas.length ? D.tarefas.map(t => `<div class="row${t.feito ? ' dim' : ''}"><label class="cb" style="margin:0;flex:1"><input type="checkbox" data-change="tarefaFeita" data-id="${t.id}"${t.feito ? ' checked' : ''}><span${t.feito ? ' style="text-decoration:line-through"' : ''}>${esc(t.texto)}</span></label><button class="btn btn-sm btn-ghost" data-act="tarefaApagar" data-id="${t.id}">✕</button></div>`).join('') : vazio('Nenhuma tarefa cadastrada.')}
  </div>`;
};

SUBMIT.tarefa = (f, d) => { if (!d.texto.trim()) return; D.tarefas.unshift({ id: uid(), texto: d.texto.trim(), feito: false }); salvar(); };
CHANGE.tarefaFeita = el => { const t = D.tarefas.find(x => x.id === el.dataset.id); if (t) { t.feito = el.checked; salvar(); } };
ACT.tarefaApagar = el => { D.tarefas = D.tarefas.filter(x => x.id !== el.dataset.id); salvar(); };
