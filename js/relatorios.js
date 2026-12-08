'use strict';
// Relatórios: Clientes · Agendamento e sessões · Presença pendente ·
// Pagamento de sessões · Financeiro por paciente · Recibo anual (IRPF) ·
// Anotações de sessões.

const ABAS_REL = [['clientes', 'Clientes'], ['sessoes', 'Agendamento e sessões'], ['presenca', 'Presença pendente'], ['pagamentos', 'Pagamento de sessões'], ['inadimplencia', 'Financeiro por paciente'], ['irpf', 'Recibo anual (IRPF)'], ['anotacoes', 'Anotações de sessões']];

VIEWS.relatorios = p => {
  const aba = p.aba || 'clientes';
  return pageHead('Relatórios') + subnav(ABAS_REL, aba, 'abaRel') + { clientes: relClientes, sessoes: relSessoes, presenca: relPresenca, pagamentos: relPagamentos, inadimplencia: relInadimplencia, irpf: relIRPF, anotacoes: relAnotacoes }[aba](p);
};
ACT.abaRel = el => go('relatorios', { aba: el.dataset.k });
const navMes = (p, mk) => `<div class="datenav"><button class="round" ${rotaAttr('relatorios', { ...p, mes: addMesKey(mk, -1) })}>‹</button><span class="lbl">${esc(nomeMes(mk))}</span><button class="round" ${rotaAttr('relatorios', { ...p, mes: addMesKey(mk, 1) })}>›</button></div>`;
const barrasSimples = pares => { const max = Math.max(1, ...pares.map(x => x[1])); return pares.map(([l, v]) => `<div class="row"><span style="width:140px" class="small">${esc(l)}</span><div style="flex:1;background:var(--bg-tint);border-radius:99px;height:10px"><div style="width:${v / max * 100}%;background:var(--accent);height:100%;border-radius:99px"></div></div><b style="min-width:30px;text-align:right">${v}</b></div>`).join(''); };

function relClientes() {
  const cont = k => D.clientes.filter(c => c.status === k).length;
  const origem = {}; D.clientes.forEach(c => { const o = c.adicionais.origem || 'Não informado'; origem[o] = (origem[o] || 0) + 1; });
  const planos = { sessao: 0, mensal: 0, isento: 0 }; D.clientes.filter(c => c.status === 'ativo').forEach(c => planos[c.plano.tipo]++);
  const ativosSemFuturo = D.clientes.filter(c => c.status === 'ativo' && !D.sessoes.some(s => s.clienteId === c.id && s.data >= hoje() && aguardando(s)));
  const ano = hoje().slice(0, 4);
  const novos = Array.from({ length: 12 }, (_, i) => [MESES_C[i], D.clientes.filter(c => (c.inicio || c.criadoEm.slice(0, 10)).startsWith(`${ano}-${pad(i + 1)}`)).length]);
  return `<div class="stats">${Object.entries(STATUS_CLIENTE).map(([k, l]) => `<div class="stat${k === 'ativo' ? ' ok' : ''}"><div class="k">${l}</div><div class="v">${cont(k)}</div></div>`).join('')}</div>
  <div class="grid c2">
    <div class="card"><div class="card-h"><h2>Ativos sem horário futuro</h2>${badge(String(ativosSemFuturo.length), ativosSemFuturo.length ? 'warn' : 'ok')}</div>${ativosSemFuturo.length ? ativosSemFuturo.map(c => `<div class="row"><span>${avatar(c)}</span><div class="main" ${rotaAttr('cliente', { id: c.id, aba: 'sessoes' })}><div class="t sens">${esc(nomeV(c))}</div><div class="s">Sem sessão agendada</div></div><button class="btn btn-sm" data-act="agendar" data-c="${c.id}">Agendar</button></div>`).join('') : vazio('Todos os ativos têm horário.')}</div>
    <div class="card"><div class="card-h"><h2>Onde nos conheceu?</h2></div>${barrasSimples(Object.entries(origem).sort((a, b) => b[1] - a[1]))}</div>
    <div class="card"><div class="card-h"><h2>Tipo de plano (ativos)</h2></div>${barrasSimples([['Por sessão', planos.sessao], ['Pacote mensal', planos.mensal], ['Isento', planos.isento]])}</div>
    <div class="card"><div class="card-h"><h2>Novos clientes em ${ano}</h2></div>${barrasSimples(novos.filter(x => x[1]))}${novos.some(x => x[1]) ? '' : vazio('Nenhum início registrado neste ano.')}</div>
  </div>`;
}

function relSessoes(p) {
  const mk = p.mes || mesDe(hoje());
  const ss = D.sessoes.filter(s => mesDe(s.data) === mk);
  const n = f => ss.filter(f).length;
  const online = n(s => s.modalidade === 'online' && !cancelada(s)), total = n(s => !cancelada(s));
  const pagas = ss.filter(s => s.pagamentoId).length;
  return `<div class="toolbar">${navMes({ aba: 'sessoes' }, mk)}<span class="grow"></span><button class="btn" data-act="exportarRelSessoes" data-mes="${mk}">⬇ Excel (CSV)</button></div>
  <div class="stats">
    <div class="stat"><div class="k">Sessões agendadas</div><div class="v">${ss.length}</div></div>
    <div class="stat ok"><div class="k">Presentes</div><div class="v">${n(realizada)}</div></div>
    <div class="stat warn"><div class="k">Ausentes</div><div class="v">${n(s => s.situacao === 'ausente')}</div></div>
    <div class="stat"><div class="k">Cliente cancelou</div><div class="v">${n(s => s.situacao === 'cancelou_cliente')}</div></div>
    <div class="stat"><div class="k">Profissional cancelou</div><div class="v">${n(s => s.situacao === 'cancelou_prof')}</div></div>
    <div class="stat"><div class="k">Confirmadas</div><div class="v">${n(s => s.situacao === 'confirmado')}</div></div>
    <div class="stat bad"><div class="k">Presença não marcada</div><div class="v">${n(semPontuacao)}</div></div>
  </div>
  <div class="grid c2">
    <div class="card"><div class="card-h"><h2>Modalidade</h2></div>${barrasSimples([['Presencial', total - online], ['Online', online]])}</div>
    <div class="card"><div class="card-h"><h2>Pagamento</h2></div>${barrasSimples([['Pagas', pagas], ['Não pagas (cobráveis)', ss.filter(s => cobravel(s) && !s.pagamentoId).length]])}</div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-h"><h2>Sessões do mês</h2></div>${ss.length ? ss.sort(ordSessao).map(s => linhaSessao(s, { mostrarData: true })).join('') : vazio('Nenhuma sessão neste mês.')}</div>`;
}
ACT.exportarRelSessoes = el => {
  const linhas = [['Data', 'Início', 'Fim', 'Cliente', 'Situação', 'Modalidade', 'Serviço', 'Valor', 'Pago', 'Motivo']];
  D.sessoes.filter(s => mesDe(s.data) === el.dataset.mes).sort(ordSessao).forEach(s => linhas.push([dataBR(s.data), s.inicio, s.fim, nomeCliente(cliente(s.clienteId)), SIT[s.situacao].l, s.modalidade, servico(s.servicoId)?.nome, cobravel(s) ? String(s.valor).replace('.', ',') : '0', s.pagamentoId ? 'sim' : 'não', s.motivo]));
  baixarArquivo(`sessoes-${el.dataset.mes}.csv`, csv(linhas), 'text/csv');
};

function relPresenca() {
  const ss = D.sessoes.filter(semPontuacao).sort(ordSessao).reverse();
  return `<div class="hint-box">Sessões que já passaram e continuam como "agendado". Marque a situação de cada uma para o financeiro e o prontuário ficarem certos.</div>
  <div class="card">${ss.length ? ss.map(s => linhaSessao(s, { mostrarData: true })).join('') : vazio('Tudo certo!', 'Nenhuma sessão passada sem presença marcada.')}</div>`;
}

function relPagamentos(p) {
  const mk = p.mes || mesDe(hoje());
  const ss = D.sessoes.filter(s => mesDe(s.data) === mk && cobravel(s)).sort(ordSessao);
  const pg = ss.filter(s => s.pagamentoId), np = ss.filter(s => !s.pagamentoId);
  return `<div class="toolbar">${navMes({ aba: 'pagamentos' }, mk)}</div>
  <div class="stats"><div class="stat ok"><div class="k">Total pago</div><div class="v">${moeda(somar(pg, s => s.valor))}</div></div><div class="stat warn"><div class="k">Total não pago</div><div class="v">${moeda(somar(np, s => s.valor))}</div></div><div class="stat"><div class="k">Total geral</div><div class="v">${moeda(somar(ss, s => s.valor))}</div></div></div>
  <div class="hint-box">Por data da sessão. Pode diferir das telas do Financeiro, que filtram por vencimento e pagamento.</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Situação</th><th>Sessão</th><th>Cliente</th><th class="num">Valor</th><th>Pago em</th></tr></thead><tbody>
  ${ss.length ? ss.map(s => `<tr class="click" data-act="abrirSessao" data-id="${s.id}"><td>${s.pagamentoId ? badge('Pago', 'ok') : emAtraso(s) ? badge('Atrasado', 'bad') : badge('Não pago', 'warn')}</td><td>${dataBR(s.data)} ${esc(s.inicio)} ${s.situacao !== 'presente' ? badge(sitCurta(s)) : ''}</td><td class="sens">${esc(nomeV(cliente(s.clienteId)))}</td><td class="num">${moeda(s.valor)}</td><td>${s.pagamentoId ? dataBR(pagamento(s.pagamentoId)?.data) : '—'}</td></tr>`).join('') : `<tr><td colspan="5">${vazio('Nenhuma sessão cobrável neste mês.')}</td></tr>`}
  </tbody></table></div></div>`;
}

function relInadimplencia() {
  const por = {};
  itensReceita().filter(it => !it.pagoEm && it.venc < hoje() && it.clienteId).forEach(it => { const x = (por[it.clienteId] ||= { n: 0, v: 0, desde: it.venc }); x.n++; x.v += it.valor; if (it.venc < x.desde) x.desde = it.venc; });
  const lista = Object.entries(por).sort((a, b) => b[1].v - a[1].v);
  return `<div class="hint-box">Clientes com sessões ou mensalidades vencidas e não pagas (passou do vencimento definido no plano financeiro).</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Cliente</th><th class="num">Itens em atraso</th><th>Desde</th><th class="num">Valor em atraso</th><th></th></tr></thead><tbody>
  ${lista.length ? lista.map(([cid, x]) => `<tr><td class="sens">${esc(nomeV(cliente(cid)))}</td><td class="num">${x.n}</td><td>${dataBR(x.desde)}</td><td class="num" style="color:var(--danger)"><b>${moeda(x.v)}</b></td><td><button class="btn btn-sm btn-primary" data-act="pagar" data-c="${cid}">Pagar</button></td></tr>`).join('') : `<tr><td colspan="5">${vazio('Tudo certo!', 'Nenhum cliente em atraso.')}</td></tr>`}
  </tbody>${lista.length ? `<tfoot><tr><td>Total</td><td class="num">${somar(lista, x => x[1].n)}</td><td></td><td class="num">${moeda(somar(lista, x => x[1].v))}</td><td></td></tr></tfoot>` : ''}</table></div></div>`;
}

function relIRPF(p) {
  const ano = p.ano || String(+hoje().slice(0, 4) - 1);
  const lista = totaisIRPF(ano);
  const emitidos = new Set(D.documentos.filter(d => d.tipo === 'irpf' && d.titulo.endsWith(ano)).map(d => d.clienteId));
  return `<div class="toolbar"><div class="datenav"><button class="round" ${rotaAttr('relatorios', { aba: 'irpf', ano: String(+ano - 1) })}>‹</button><span class="lbl">Ano-base ${ano}</span><button class="round" ${rotaAttr('relatorios', { aba: 'irpf', ano: String(+ano + 1) })}>›</button></div><span class="grow"></span>
    ${lista.length ? `<button class="btn btn-primary" data-act="irpfTodos" data-ano="${ano}">Emitir para todos sem recibo</button>` : ''}</div>
  <div class="hint-box">Clientes que pagaram ao menos uma sessão no ano-base. O recibo anual soma os pagamentos registrados e fica salvo nos documentos de cada cliente.</div>
  <div class="card"><div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Pagador</th><th class="num">Sessões</th><th class="num">Total pago</th><th>Recibo</th><th></th></tr></thead><tbody>
  ${lista.length ? lista.map(x => { const c = cliente(x.clienteId); const pag = pagadorDe(c); return `<tr><td class="sens">${esc(nomeV(c))}</td><td class="sens">${esc(pag.nome)}${pag.cpf ? '' : ' <span class="badge warn">sem CPF</span>'}</td><td class="num">${x.sessoes}</td><td class="num">${moeda(x.total)}</td><td>${emitidos.has(c.id) ? badge('Emitido', 'ok') : badge('Não emitido', 'warn')}</td><td><button class="btn btn-sm" data-act="irpfUm" data-c="${c.id}" data-ano="${ano}">${emitidos.has(c.id) ? 'Emitir de novo' : 'Emitir recibo'}</button></td></tr>`; }).join('') : `<tr><td colspan="6">${vazio('Nenhum pagamento registrado neste ano.')}</td></tr>`}
  </tbody></table></div></div>`;
}
ACT.irpfUm = el => { const conteudo = gerarReciboAnual(el.dataset.c, el.dataset.ano); salvar(`Recibo anual ${el.dataset.ano} emitido`, el.dataset.c); abrirDoc(conteudo); };
ACT.irpfTodos = el => {
  const ano = el.dataset.ano;
  const ja = new Set(D.documentos.filter(d => d.tipo === 'irpf' && d.titulo.endsWith(ano)).map(d => d.clienteId));
  const alvo = totaisIRPF(ano).filter(x => !ja.has(x.clienteId));
  if (!alvo.length) { toast('Todos já têm recibo deste ano.'); return; }
  alvo.forEach(x => gerarReciboAnual(x.clienteId, ano));
  salvar(`${alvo.length} recibos anuais ${ano} emitidos`); toast(`${alvo.length} recibos gerados nos documentos de cada cliente.`);
};

function relAnotacoes(p) {
  const tipo = p.tipo || 'sem';
  const ss = D.sessoes.filter(s => realizada(s) && (tipo === 'todas' || !(s.campos.evolucao || '').trim())).sort(ordSessao).reverse();
  const porCliente = {}; ss.forEach(s => (porCliente[s.clienteId] ||= []).push(s));
  return `<div class="toolbar"><div class="seg">${[['sem', 'Presentes sem ficha de evolução'], ['todas', 'Todas as realizadas']].map(([k, l]) => `<button class="${tipo === k ? 'on' : ''}" ${rotaAttr('relatorios', { aba: 'anotacoes', tipo: k })}>${l}</button>`).join('')}</div></div>
  <div class="hint-box">A ficha de evolução é o registro que o CFP exige para cada atendimento. Toque numa sessão para escrever.</div>
  ${Object.keys(porCliente).length ? Object.entries(porCliente).map(([cid, arr]) => `<div class="card" style="margin-bottom:12px"><div class="card-h">${avatar(cliente(cid))}<h2 class="sens">${esc(nomeV(cliente(cid)))}</h2>${badge(`${arr.length}`, tipo === 'sem' ? 'warn' : 'acc')}</div>
    ${arr.map(s => `<div class="row"><span class="hora">${dataCurta(s.data)}</span><div class="main" ${rotaAttr('sessao', { id: s.id })}><div class="t">${s.inicio ? `${esc(s.inicio)} · ` : ''}${esc(servico(s.servicoId)?.nome || 'Sessão')}</div><div class="s">${(s.campos.evolucao || '').trim() ? sens(s.campos.evolucao.slice(0, 90)) : badge('Sem ficha de evolução', 'warn')}</div></div><button class="btn btn-sm" ${rotaAttr('sessao', { id: s.id })}>✎</button></div>`).join('')}</div>`).join('') : `<div class="card">${vazio('Tudo certo!', tipo === 'sem' ? 'Todas as sessões realizadas têm ficha de evolução.' : 'Nenhuma sessão realizada ainda.')}</div>`}`;
}
