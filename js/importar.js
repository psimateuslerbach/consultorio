'use strict';
// Importação dos apps antigos (arquivos exportados por eles):
// - documentos-app: "Baixar cofre" (.json criptografado; pede a senha dele)
//   → clientes, Relato de sessão (vira Ficha de evolução), Considerações
//   clínicas pessoais (viram anotação privada) e documentos já gerados.
// - financas-app: "Exportar" (.json) → plano/valor, histórico mensal de
//   sessões pagas/não pagas, receitas avulsas, gastos fixos e aleatórios.
// Antes de gravar, mostra os pares "nome antigo → cliente" para conferir.

function escolherArquivo(accept) {
  return new Promise(res => {
    const inp = $('#file-in');
    inp.accept = accept; inp.value = '';
    inp.onchange = () => res(inp.files[0] || null);
    inp.click();
  });
}

// Sugere o cliente equivalente: nome igual; ou, se o nome antigo é só o
// primeiro nome (como no Finanças), o único cliente com esse primeiro nome.
function sugerirPar(nome, origem) {
  const ja = D.clientes.find(c => (c.origens || []).includes(origem));
  if (ja) return ja.id;
  const n = normTxt(nome);
  const exato = D.clientes.find(c => normTxt(c.nome) === n || normTxt(c.nomeSocial) === n);
  if (exato) return exato.id;
  if (!n.includes(' ')) {
    const mesmos = D.clientes.filter(c => normTxt(primeiroNome(c.nome)) === n || normTxt(primeiroNome(c.nomeSocial)) === n);
    if (mesmos.length === 1) return mesmos[0].id;
  }
  return '';
}
const vincular = (c, origem) => { c.origens = [...new Set([...(c.origens || []), origem])]; };
function tabelaPares(itens) {
  const lista = [...D.clientes].sort((a, b) => nomeCliente(a).localeCompare(nomeCliente(b), 'pt-BR'));
  return `<div class="table-wrap"><table><thead><tr><th>No app antigo</th><th>No Consultório</th>${itens.some(i => i.col) ? '<th>Plano no Consultório</th>' : ''}</tr></thead><tbody>
    ${itens.map(it => { const sug = sugerirPar(it.nome, it.origem); return `<tr><td class="wrap"><b class="sens">${esc(it.nome)}</b>${it.extra ? `<br><span class="tiny">${esc(it.extra)}</span>` : ''}</td>
      <td><select name="par_${esc(it.id)}" style="min-width:190px">${opt('', '+ Criar cliente novo', sug)}${lista.map(c => opt(c.id, nomeCliente(c), sug)).join('')}</select></td>${it.col ? `<td>${it.col(sug)}</td>` : ''}</tr>`; }).join('')}
  </tbody></table></div>`;
}
const paresDoForm = (d, itens) => Object.fromEntries(itens.map(it => [it.id, d[`par_${it.id}`] || '']));

// Sessão histórica: data conhecida, horário não. Fica como "dia todo" na
// agenda e não gera cobrança (o dinheiro vem do histórico do Finanças).
function sessaoHistorica(cid, data) {
  let s = D.sessoes.find(x => x.clienteId === cid && x.data === data && !cancelada(x));
  if (!s) {
    s = novaSessao({ clienteId: cid, data, inicio: '', fim: '', semHorario: true, situacao: 'presente', valor: 0, importado: 'documentos', modalidade: cliente(cid)?.modalidade || 'presencial' });
    D.sessoes.push(s);
  }
  return s;
}
function porTexto(s, campoId, r) {
  s.campos[campoId] = juntarTexto(s.campos[campoId], r.texto);
  (s.origens ||= []).push(r.id);
  if (s.importado !== 'documentos') (s.acrescimos ||= []).push({ campo: campoId, texto: r.texto.trim(), id: r.id });
}
const jaImportado = id => D.sessoes.some(s => (s.origens || []).includes(id));
const juntarTexto = (a, b) => [a, b].map(x => (x || '').trim()).filter(Boolean).join('\n\n');

function viewImportar() {
  const imp = D.importacoes || {};
  return `<div class="card"><div class="card-h"><h2>Importar dos apps antigos</h2></div>
    <p class="small muted" style="margin-top:0">Traga pacientes e histórico do <b>Documentos</b> e do <b>Finanças</b>. Faça nesta ordem: Documentos primeiro (tem nomes completos e CPF), depois Finanças (que usa só o primeiro nome).</p>
    <div class="row"><div class="main"><div class="t">1. Documentos</div><div class="s">No app Documentos, toque em "Baixar cofre". Aqui, escolha o arquivo e digite a senha do Documentos.${imp.documentos ? ` ${badge('importado em ' + dataBR(imp.documentos.slice(0, 10)), 'ok')}` : ''}</div></div>
      <div class="acts">${imp.documentos ? `<button class="btn btn-sm btn-danger" data-act="desfazerImport" data-k="documentos">Desfazer</button>` : ''}<button class="btn btn-sm btn-primary" data-act="importarDocumentos">Escolher arquivo</button></div></div>
    <div class="row"><div class="main"><div class="t">2. Finanças</div><div class="s">No Finanças, toque em ⇄ (no alto) e em "Baixar dados". Aqui, escolha o arquivo.${imp.financas ? ` ${badge('importado em ' + dataBR(imp.financas.slice(0, 10)), 'ok')}` : ''}</div></div>
      <div class="acts">${imp.financas ? `<button class="btn btn-sm btn-danger" data-act="desfazerImport" data-k="financas">Desfazer</button>` : ''}<button class="btn btn-sm btn-primary" data-act="importarFinancas">Escolher arquivo</button></div></div>
    <p class="tiny">Os dados ficam em cada aparelho. Exporte de onde você usa cada app (no iPhone, mande o arquivo para o Mac por AirDrop). Os apps antigos não são alterados.</p></div>`;
}

// ------------------------------------------------------------
// Documentos
// ------------------------------------------------------------
let IMPORT_TMP = null;
ACT.importarDocumentos = async () => {
  const f = await escolherArquivo('.json,application/json'); if (!f) return;
  let rec;
  try { rec = JSON.parse(await f.text()); if (!rec.salt || !rec.iv || !rec.ciphertext) throw 0; }
  catch { toast('Esse não parece um arquivo do "Baixar cofre" do Documentos.'); return; }
  IMPORT_TMP = { rec };
  abrirFolha(() => ({
    title: 'Abrir cofre do Documentos',
    body: `<form data-submit="abrirCofreDocumentos" id="f-impd"><p class="small">Digite a senha que você usa no <b>Documentos</b>. Ela só é usada agora, para ler o arquivo, e não fica guardada.</p>
      ${campo('Senha do Documentos', '<input type="password" name="senha" required autocomplete="off" autofocus>')}<p class="lock-err" data-erro></p></form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-impd">Abrir</button>`,
  }));
};
SUBMIT.abrirCofreDocumentos = async (f, d) => {
  const { rec } = IMPORT_TMP;
  try {
    const key = await deriveKey(d.senha, base64ToBuf(rec.salt));
    IMPORT_TMP.dados = await decryptJSON(key, rec.iv, rec.ciphertext);
  } catch { f.querySelector('[data-erro]').textContent = 'Senha incorreta para este arquivo.'; return; }
  const dd = IMPORT_TMP.dados;
  const pacs = (dd.pacientes || []).filter(p => (p.nome || '').trim());
  fecharFolha();
  abrirFolha(() => ({
    title: 'Conferir importação do Documentos', wide: true,
    body: `<form data-submit="aplicarDocumentos" id="f-impd2">
      <div class="stats"><div class="stat"><div class="k">Pacientes</div><div class="v">${pacs.length}</div></div><div class="stat"><div class="k">Relatos de sessão</div><div class="v">${(dd.prontuario || []).length}</div><div class="x">viram Ficha de evolução</div></div><div class="stat"><div class="k">Considerações pessoais</div><div class="v">${(dd.relatos || []).length}</div><div class="x">viram anotação privada</div></div><div class="stat"><div class="k">Documentos</div><div class="v">${(dd.documentos || []).length}</div></div></div>
      <p class="small">Confira a quem cada paciente corresponde. Quem não tiver par vira um cliente novo.</p>
      ${tabelaPares(pacs.map(p => ({ id: p.id, nome: p.nome, origem: 'doc:' + p.id, extra: [p.isMenor ? 'menor' : '', p.cpf ? 'com CPF' : ''].filter(Boolean).join(' · ') })))}
      ${dd.perfil?.nome && !D.perfil.nome ? chk('perfil', true, 'Usar também meus dados profissionais (nome, CPF, CRP) do Documentos') : ''}
    </form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-impd2">Importar</button>`,
  }));
};
SUBMIT.aplicarDocumentos = (f, d) => {
  const dd = IMPORT_TMP.dados;
  const pacs = (dd.pacientes || []).filter(p => (p.nome || '').trim());
  const pares = paresDoForm(d, pacs.map(p => ({ id: p.id })));
  if (d.perfil && dd.perfil) Object.assign(D.perfil, { nome: dd.perfil.nome || '', cpf: dd.perfil.cpf || '', crp: dd.perfil.crp || '' });
  const mapa = {}; let novos = 0;
  for (const p of pacs) {
    let c = pares[p.id] ? cliente(pares[p.id]) : null;
    if (!c) { c = clienteNovo({ nome: p.nome.trim(), importado: 'documentos', status: 'ativo' }); D.clientes.push(c); novos++; }
    if (!c.cpf && p.cpf) c.cpf = p.cpf;
    if (!c.nascimento && p.dataNascimento) c.nascimento = p.dataNascimento;
    if (!c.inicio && p.dataInicio) c.inicio = p.dataInicio;
    if (p.modalidade === 'online') c.modalidade = 'online';
    if (c.plano.tipo === 'sessao' && !(c.plano.valor > 0) && num(p.valorSessao) > 0) c.plano.valor = num(p.valorSessao);
    if (p.frequencia && c.importado === 'documentos' && !c.obs) c.obs = `Frequência (Documentos): ${p.frequencia}`;
    if (p.cidade && !c.endereco.cidade) c.endereco.cidade = p.cidade;
    if (p.isMenor) {
      const id = idade(p.dataNascimento);
      c.grupo = id != null && id < 12 ? 'crianca' : 'adolescente';
      const r = (p.responsaveis || []).find(x => (x.nome || '').trim());
      if (r && !c.responsavel.ativo) c.responsavel = { ativo: true, nome: r.nome.trim(), cpf: r.cpf || '', parentesco: r.parentesco || '', celular: '', email: '', cobranca: true, lembretes: true };
      const outros = (p.responsaveis || []).filter(x => (x.nome || '').trim() && x !== r);
      if (outros.length && !c.responsavel.outro?.nome) { const o = outros.shift(); c.responsavel.outro = { nome: o.nome.trim(), cpf: o.cpf || '', parentesco: o.parentesco || '' }; }
      if (outros.length) c.obs = juntarTexto(c.obs, 'Outros responsáveis: ' + outros.map(x => `${x.nome}${x.parentesco ? ` (${x.parentesco})` : ''}${x.cpf ? `, CPF ${x.cpf}` : ''}`).join('; '));
    }
    vincular(c, 'doc:' + p.id);
    mapa[p.id] = c.id;
  }
  let evol = 0, priv = 0, docs = 0;
  for (const r of dd.prontuario || []) { if (!mapa[r.pacienteId] || !r.data || !(r.texto || '').trim() || jaImportado(r.id)) continue; porTexto(sessaoHistorica(mapa[r.pacienteId], r.data), 'evolucao', r); evol++; }
  for (const r of dd.relatos || []) { if (!mapa[r.pacienteId] || !r.data || !(r.texto || '').trim() || jaImportado(r.id)) continue; porTexto(sessaoHistorica(mapa[r.pacienteId], r.data), 'anotacoes', r); priv++; }
  const TIPO = { recibo: 'recibo', declaracao: 'declaracao', comprovante: 'declaracao', termo: 'termo', contrato: 'contrato' };
  const NOME = { recibo: 'Recibo', declaracao: 'Declaração de comparecimento', comprovante: 'Comprovante de atendimento', termo: 'Termo de consentimento', contrato: 'Contrato' };
  for (const x of dd.documentos || []) {
    if (!mapa[x.pacienteId] || !x.conteudo || D.documentos.some(y => y.origem === x.id)) continue;
    D.documentos.push({ id: uid(), origem: x.id, clienteId: mapa[x.pacienteId], tipo: TIPO[x.tipo] || 'outros', titulo: `${NOME[x.tipo] || 'Documento'} ${dataBR((x.criadoEm || hoje()).slice(0, 10))}`, conteudo: { ...x.conteudo, shell: x.tipo === 'recibo' ? 'teal' : 'letterhead', cor: x.cor || 'petroleo' }, criadoEm: x.criadoEm || new Date().toISOString(), importado: 'documentos' });
    docs++;
  }
  (D.importacoes ||= {}).documentos = new Date().toISOString();
  IMPORT_TMP = null;
  fecharTodas();
  salvar(`Importação do Documentos: ${pacs.length} pacientes (${novos} novos), ${evol} evoluções, ${priv} anotações privadas, ${docs} documentos`);
  toast(`Documentos importado: ${pacs.length} pacientes, ${evol} evoluções, ${docs} documentos.`);
};

// ------------------------------------------------------------
// Finanças
// ------------------------------------------------------------
// O "valor da sessão" do Finanças pode ser o preço de uma sessão ou o total
// do mês lançado como 1 sessão. Só sugere usar quando há mês com 2+ sessões.
function colunaPlano(a, sug) {
  const v = num(a.valorSessao), atual = sug ? cliente(sug) : null;
  const temVarias = Object.values(a.meses || {}).some(m => +m.numSessoes > 1);
  const padrao = D.importacoes?.financas || atual?.plano.valor > 0 || !temVarias ? 'manter' : 'sessao';
  return `<select name="plano_${esc(a.id)}" style="min-width:190px">${opts([['manter', atual?.plano.valor > 0 ? `Não mudar (${moedaBR(atual.plano.valor)})` : 'Definir depois'], ['sessao', `${moedaBR(v)} por sessão`], ['mensal', `${moedaBR(v)} por mês`]], padrao)}</select>`;
}
ACT.importarFinancas = async () => {
  const f = await escolherArquivo('.json,application/json'); if (!f) return;
  let obj;
  try { obj = JSON.parse(await f.text()); if (!Array.isArray(obj.atendimentos)) throw 0; }
  catch { toast('Esse não parece um arquivo do "Baixar dados" do Finanças.'); return; }
  IMPORT_TMP = { obj };
  const ats = obj.atendimentos.filter(a => (a.nome || '').trim()).map(a => ({ ...a, id: a.id || normTxt(a.nome) }));
  IMPORT_TMP.ats = ats;
  const meses = ats.reduce((t, a) => t + Object.values(a.meses || {}).filter(m => m.numSessoes).length, 0);
  abrirFolha(() => ({
    title: 'Conferir importação do Finanças', wide: true,
    body: `<form data-submit="aplicarFinancas" id="f-impf">
      <div class="stats"><div class="stat"><div class="k">Pacientes</div><div class="v">${ats.length}</div></div><div class="stat"><div class="k">Meses com sessões</div><div class="v">${meses}</div><div class="x">viram receitas do histórico</div></div><div class="stat"><div class="k">Gastos</div><div class="v">${(obj.gastosFixos || []).length + (obj.gastosAleatorios || []).length}</div><div class="x">${(obj.gastosFixos || []).length} fixos · ${(obj.gastosAleatorios || []).length} avulsos</div></div><div class="stat"><div class="k">Receitas avulsas</div><div class="v">${(obj.receitasAvulsas || []).length}</div></div></div>
      <p class="small">O Finanças guarda só o primeiro nome. Confira o par de cada um; quem não tiver par vira cliente novo.</p>
      ${tabelaPares(ats.map(a => ({ id: a.id, nome: a.nome, origem: 'fin:' + a.id, col: sug => colunaPlano(a, sug), extra: `${moedaBR(num(a.valorSessao))} no Finanças${a.inactiveFrom ? ` · encerrado em ${nomeMes(a.inactiveFrom)}` : ''}` })))}
      ${chk('mesAtual', true, `Trazer também ${nomeMes(mesDe(hoje()))} (desmarque se for cobrar as sessões deste mês pela agenda do Consultório)`)}
      <p class="tiny">Escolha se o valor do Finanças era <b>por sessão</b> ou o <b>total do mês</b>; isso define a cobrança das próximas sessões, não muda o histórico. O Finanças não guarda o dia do pagamento, então uso o último dia de cada mês.</p>
      <p class="tiny">Meses marcados como pagos viram pagamentos registrados (entram no recibo anual do IRPF). Gastos fixos viram despesas mensais: as passadas como pagas, e as dos próximos 12 meses a pagar.</p>
    </form>`,
    foot: `<button class="btn" data-act="fecharFolha">Cancelar</button><button class="btn btn-primary" form="f-impf">Importar</button>`,
  }));
};
SUBMIT.aplicarFinancas = (f, d) => {
  const { obj, ats } = IMPORT_TMP;
  if (D.importacoes?.financas) removerImportacao('financas');
  const pares = paresDoForm(d, ats);
  const mkAtual = mesDe(hoje());
  const todosMeses = ats.flatMap(a => Object.keys(a.meses || {})).concat((obj.gastosAleatorios || []).map(g => (g.data || '').slice(0, 7))).filter(Boolean).sort();
  const primeiroMes = todosMeses[0] || mkAtual;
  let novos = 0, receitas = 0, pagos = 0;
  for (const a of ats) {
    let c = pares[a.id] ? cliente(pares[a.id]) : null;
    if (!c) { c = clienteNovo({ nome: a.nome.trim(), importado: 'financas' }); D.clientes.push(c); novos++; }
    vincular(c, 'fin:' + a.id);
    const pl = d[`plano_${a.id}`];
    if (pl === 'sessao' || pl === 'mensal') Object.assign(c.plano, { tipo: pl, valor: num(a.valorSessao), desde: mkAtual });
    const meses = Object.keys(a.meses || {}).sort();
    if (!c.inicio && meses[0]) c.inicio = meses[0] + '-01';
    if (a.inactiveFrom && a.inactiveFrom <= mkAtual && !D.sessoes.some(s => s.clienteId === c.id && s.data >= hoje() && aguardando(s))) c.status = 'desativado';
    for (const mk of meses) {
      const m = a.meses[mk], n = +m.numSessoes || 0;
      const v = num(m.valorSessao ?? a.valorSessao) * n;
      const chave = `fin:${a.id}:${mk}`;
      if (!n || !(v > 0) || (mk === mkAtual && !d.mesAtual) || D.lancamentos.some(x => x.chave === chave)) continue;
      const l = { id: uid(), chave, tipo: 'receita', prop: 'clinica', categoriaId: 'c-sessoes', descricao: `${n} ${n === 1 ? 'sessão' : 'sessões'} em ${nomeMes(mk)}`, valor: v, venc: ultimoDia(mk), pagoEm: null, clienteId: c.id, importado: 'financas', qtdSessoes: n };
      D.lancamentos.push(l); receitas++;
      if (m.pago) {
        const data = ultimoDia(mk) < hoje() ? ultimoDia(mk) : hoje();
        const pg = registrarPagamento({ clienteId: c.id, lancIds: [l.id], data, formaId: '', recibo: 'nenhum' });
        pg.qtdSessoes = n; pg.importado = 'financas'; pagos++;
      }
    }
  }
  for (const x of obj.receitasAvulsas || []) {
    if (!(num(x.valor) > 0) || !x.data) continue;
    D.lancamentos.push({ id: uid(), tipo: 'receita', prop: 'clinica', categoriaId: 'c-outras-rec', descricao: x.nome || 'Receita avulsa', valor: num(x.valor), venc: x.data, pagoEm: x.recebido ? (x.data < hoje() ? x.data : hoje()) : null, clienteId: null, importado: 'financas' });
  }
  for (const x of obj.gastosAleatorios || []) {
    if (!(num(x.valor) > 0) || !x.data) continue;
    D.lancamentos.push({ id: uid(), tipo: 'despesa', prop: 'clinica', categoriaId: 'c-outras-desp', descricao: x.nome || 'Despesa', valor: num(x.valor), venc: x.data, pagoEm: x.data <= hoje() ? x.data : null, importado: 'financas' });
  }
  for (const x of obj.gastosFixos || []) {
    if (!(num(x.valor) > 0)) continue;
    const ini = x.activeFrom || primeiroMes;
    const fim = x.inactiveFrom ? addMesKey(x.inactiveFrom, -1) : addMesKey(mkAtual, 11);
    const serieId = uid();
    for (let mk = ini, i = 0; mk <= fim && i < 72; mk = addMesKey(mk, 1), i++) {
      const venc = `${mk}-10`;
      D.lancamentos.push({ id: uid(), tipo: 'despesa', prop: 'clinica', categoriaId: 'c-outras-desp', descricao: x.nome || 'Gasto fixo', valor: num(x.valor), venc, pagoEm: mk < mkAtual ? venc : null, serieId, importado: 'financas' });
    }
  }
  (D.importacoes ||= {}).financas = new Date().toISOString();
  IMPORT_TMP = null;
  fecharTodas();
  salvar(`Importação do Finanças: ${ats.length} pacientes (${novos} novos), ${receitas} meses de histórico, ${pagos} pagos`);
  toast(`Finanças importado: ${ats.length} pacientes, ${receitas} meses de histórico.`);
};

// ------------------------------------------------------------
// Desfazer
// ------------------------------------------------------------
function removerImportacao(k) {
  const pgs = new Set(D.pagamentos.filter(p => p.importado === k).map(p => p.id));
  D.pagamentos = D.pagamentos.filter(p => !pgs.has(p.id));
  // Lançamento que você já quitou por aqui fica: o pagamento é seu
  D.lancamentos = D.lancamentos.filter(l => l.importado !== k || (l.pagamentoId && !pgs.has(l.pagamentoId)));
  D.documentos = D.documentos.filter(x => x.importado !== k);
  if (k === 'documentos') {
    D.sessoes = D.sessoes.filter(s => s.importado !== 'documentos' || s.pagamentoId);
    D.sessoes.forEach(s => (s.acrescimos || []).forEach(a => { s.campos[a.campo] = (s.campos[a.campo] || '').replace(a.texto, '').trim(); s.origens = (s.origens || []).filter(id => id !== a.id); }));
    D.sessoes.forEach(s => { delete s.acrescimos; });
  }
}
// Clientes criados pela importação, nunca editados e sem nada ligado a eles
function removerClientesSobrando(k) {
  const usados = new Set([...D.sessoes, ...D.series, ...D.pagamentos, ...D.lancamentos.filter(l => !l.auto), ...D.documentos, ...D.anamneses].map(x => x.clienteId));
  const sai = new Set(D.clientes.filter(c => c.importado === k && !usados.has(c.id)).map(c => c.id));
  D.clientes = D.clientes.filter(c => !sai.has(c.id));
  D.lancamentos = D.lancamentos.filter(l => !sai.has(l.clienteId));
}
ACT.desfazerImport = el => {
  const k = el.dataset.k;
  if (!confirma(`Desfazer a importação do ${k === 'documentos' ? 'Documentos' : 'Finanças'}? Saem os lançamentos, pagamentos, documentos${k === 'documentos' ? ' e sessões históricas' : ''} que vieram dele, e os clientes criados por ela que você não editou. O que você alterou à mão continua, assim como os campos preenchidos em clientes que já existiam.`)) return;
  removerImportacao(k); removerClientesSobrando(k); delete D.importacoes[k];
  salvar(`Importação do ${k} desfeita`); toast('Importação desfeita.');
};
