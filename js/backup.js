'use strict';
// Backup de um toque. O arquivo sai sempre criptografado. Onde ele é gravado
// depende de como o app foi aberto:
// - pelo atalho do Mac: o servidor local grava em "App psicoterapia › Backups";
// - pelo link, no Chrome/Edge do computador: numa pasta escolhida uma vez;
// - nos outros (Safari, celular): baixa ou compartilha o arquivo.
const COM_SERVIDOR = ['localhost', '127.0.0.1'].includes(location.hostname);
const podeEscolherPasta = () => !COM_SERVIDOR && 'showDirectoryPicker' in window;
const textoBackup = () => (COM_SERVIDOR ? 'Um toque salva na pasta <b>App psicoterapia › Backups</b>, na Mesa.'
  : podeEscolherPasta() ? 'Na primeira vez você escolhe uma pasta; depois, um toque salva direto nela.'
    : 'Um toque gera o arquivo. Guarde num lugar seguro, como o iCloud Drive ou o Google Drive.');

// Criptografa o que está aberto agora (não depende do que já foi gravado no navegador)
async function montarBackup() {
  concluirAutosave();
  const { iv, ciphertext } = await encryptJSON(KEY, D);
  return JSON.stringify({ app: 'consultorio', v: 1, salt: readVaultRecord().salt, iv, ciphertext });
}
// Só redesenha onde a data do último backup aparece: nas outras telas pode
// haver formulário preenchido e ainda não salvo
function backupFeito(acao) {
  D.ultimoBackup = hoje(); registrar(acao); persistir();
  if (ROTA.r === 'painel' || (ROTA.r === 'clinica' && ROTA.p.aba === 'registros')) render();
}
const nomeBackup = () => { const t = new Date(); return `consultorio-${hoje()}_${pad(t.getHours())}h${pad(t.getMinutes())}m${pad(t.getSeconds())}.json`; };

// O navegador guarda a pasta escolhida no IndexedDB (não cabe em localStorage)
function bancoPasta(modo, fn) {
  return new Promise((ok, erro) => {
    const ab = indexedDB.open('consultorio-pasta', 1);
    ab.onupgradeneeded = () => ab.result.createObjectStore('p');
    ab.onerror = () => erro(ab.error);
    ab.onsuccess = () => { const tx = ab.result.transaction('p', modo), rq = fn(tx.objectStore('p')); tx.oncomplete = () => { ab.result.close(); ok(rq.result); }; tx.onerror = () => erro(tx.error); };
  });
}
async function pastaBackup(trocar) {
  let dir = trocar ? null : await bancoPasta('readonly', s => s.get('dir')).catch(() => null);
  if (dir && await dir.queryPermission({ mode: 'readwrite' }) !== 'granted' && await dir.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('o navegador não teve permissão para gravar na pasta');
  if (!dir) { dir = await window.showDirectoryPicker({ id: 'consultorio-backups', mode: 'readwrite', startIn: 'documents' }); await bancoPasta('readwrite', s => s.put(dir, 'dir')).catch(() => {}); }
  return dir;
}

async function gravarNoServidor(corpo) {
  const r = await fetch('api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo });
  const resp = await r.json().catch(() => ({}));
  if (!r.ok || resp.bytes !== new Blob([corpo]).size) throw new Error(resp.erro || 'o servidor do app não respondeu');
  return 'App psicoterapia › Backups';
}
async function gravarNaPasta(dir, corpo) {
  const nome = nomeBackup(), fh = await dir.getFileHandle(nome, { create: true }), w = await fh.createWritable();
  await w.write(corpo); await w.close();
  if ((await fh.getFile()).size !== new Blob([corpo]).size) throw new Error('o arquivo ficou incompleto');
  return dir.name;
}

ACT.fazerBackup = async el => {
  if (!COM_SERVIDOR && !podeEscolherPasta()) { ACT.exportarBackup(); return; }
  el.disabled = true;
  try {
    // A pasta vem antes: o navegador só deixa pedir permissão logo após o toque
    const dir = COM_SERVIDOR ? null : await pastaBackup(el.dataset.act === 'trocarPastaBackup');
    const corpo = await montarBackup();
    const onde = dir ? await gravarNaPasta(dir, corpo) : await gravarNoServidor(corpo);
    backupFeito('Backup salvo na pasta');
    toast(`Backup salvo em ${onde}.`);
  } catch (e) {
    if (e.name === 'AbortError') return; // fechou a janela de escolher pasta
    const motivo = e.name === 'TypeError' && COM_SERVIDOR ? 'o servidor do app não está aberto' : e.name === 'NotFoundError' ? 'a pasta escolhida não existe mais' : e.message;
    abrirFolha(() => ({
      title: 'O backup não foi salvo na pasta',
      body: `<p>Motivo: ${esc(motivo)}.</p><p class="small">${COM_SERVIDOR ? 'Feche a janela do Terminal, abra de novo por "Abrir Consultório" e tente outra vez.' : 'Escolha outra pasta em Minha clínica › Exportar e importar.'} Para não ficar sem cópia agora, baixe o arquivo.</p>`,
      foot: '<button class="btn" data-act="fecharFolha">Fechar</button><button class="btn btn-primary" data-act="exportarBackup">⬇ Baixar agora</button>',
    }));
  } finally { el.disabled = false; }
};
ACT.trocarPastaBackup = el => ACT.fazerBackup(el);

ACT.exportarBackup = async () => {
  const corpo = await montarBackup(), nome = nomeBackup();
  if (PILHA.length) fecharTodas();
  const arq = new File([corpo], nome, { type: 'application/json' });
  // No celular, a folha de compartilhar deixa escolher onde guardar
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq] }); backupFeito('Backup compartilhado'); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  baixarArquivo(nome, corpo);
  backupFeito('Backup baixado');
};
