// ─── ESTADO DA APP ──────────────────────────
const state = {
  cursos: [],
  coordenadores: [],
  alunos: []
};

// ─── ELEMENTOS ──────────────────────────────
const ls  = document.getElementById('ls');
const als = document.getElementById('als');
const ps  = document.getElementById('ps');
const aps = document.getElementById('aps');
const fab = document.getElementById('fab');

// ─── NAVEGAÇÃO DE TELAS ─────────────────────
function showScreen(id) {
  [ls, als, ps, aps].forEach(s => s.classList.remove('on'));
  document.getElementById(id).classList.add('on');
}

// ─── HELPER: requisição autenticada ─────────
async function apiRequest(endpoint, method = 'GET', body = null) {
  const token = localStorage.getItem('token');
  const config = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
  if (body) config.body = JSON.stringify(body);
  const response = await fetch(endpoint, config);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.erro || `Erro ${response.status}`);
  }
  return data;
}

function persistTokenPayload(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.curso_id != null) {
      localStorage.setItem('curso_id', String(payload.curso_id));
    }
    if (payload.nome) localStorage.setItem('nome', payload.nome);
    if (payload.nome_curso) localStorage.setItem('nome_curso', payload.nome_curso);
  } catch (_) {
    /* ignore */
  }
}

function limparSessaoCoord() {
  ['token', 'perfil', 'curso_id', 'nome', 'nome_curso'].forEach(k =>
    localStorage.removeItem(k)
  );
}

function formatarData(iso) {
  if (!iso) return '–';
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function badgeSubmissao(status) {
  const map = { PENDENTE: 'tp', APROVADO: 'ta', REJEITADO: 'tr2' };
  const label = {
    PENDENTE: 'Pendente',
    APROVADO: 'Aprovado',
    REJEITADO: 'Reprovado',
  };
  return `<span class="tag ${map[status] || ''}">${label[status] || status}</span>`;
}

// ─── LOGIN COORDENADOR ──────────────────────
document.getElementById('lf').addEventListener('submit', async e => {
  e.preventDefault();
  const email = document.getElementById('coord-email').value.trim();
  const pass  = document.getElementById('coord-pass').value;
  const err   = document.getElementById('login-err');

  if (!email || !pass) {
    err.style.display = 'flex';
    return;
  }

  try {
    const resposta = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha: pass })
    });

    const dados = await resposta.json();

    if (resposta.ok && dados.perfil === 'COORDENADOR') {
      err.style.display = 'none';

      localStorage.setItem('token', dados.token);
      localStorage.setItem('perfil', dados.perfil);
      persistTokenPayload(dados.token);

      const payload = JSON.parse(atob(dados.token.split('.')[1]));
      const nome =
        payload.nome || email.split('@')[0];
      const iniciais = nome
        .split(' ')
        .slice(0, 2)
        .map(n => n[0])
        .join('')
        .toUpperCase();

      document.getElementById('coord-name-display').textContent = nome;
      document.getElementById('coord-av').textContent = iniciais || email[0].toUpperCase();
      document.getElementById('wc-coord-name').textContent = 'Olá, ' + nome + '!';
      document.getElementById('wc-coord-av').textContent = iniciais || email[0].toUpperCase();

      showScreen('ps');
      fab.style.display = 'flex';
      setV('dv');

      await carregarCursoDoCoordenador();
      await carregarAlunosCoordenador();
      await carregarDashboardCoordenador();

    } else {
      err.style.display = 'flex';
    }
  } catch (error) {
    err.style.display = 'flex';
  }
});

async function carregarAlunosCoordenador() {
  try {
    const cursoId = localStorage.getItem('curso_id');
    if (!cursoId) return;

    const alunos = await apiRequest(`/coordenador/alunos/${cursoId}`);
    const nomeCurso =
      localStorage.getItem('nome_curso') ||
      state.cursos.find(c => String(c.id) === String(cursoId))?.nome ||
      'Seu curso';

    state.alunos = alunos.map(a => ({
      id: a.id,
      nome: a.nome,
      email: a.email,
      ra: a.matricula || '—',
      curso: nomeCurso,
      sem: '—',
    }));
    renderAlunos();

    const kpi = document.getElementById('kpi-alunos');
    const wc = document.getElementById('wc-total-alunos');
    if (kpi) kpi.textContent = alunos.length;
    if (wc) wc.textContent = alunos.length;
  } catch (e) {
    console.error('Erro ao carregar alunos do coordenador:', e);
  }
}

/** Monta o curso do coordenador a partir do token (sem chamar /admin). */
async function carregarCursoDoCoordenador() {
  const cursoId = localStorage.getItem('curso_id');
  if (!cursoId) return;

  const nome =
    localStorage.getItem('nome_curso') || 'Meu curso';
  state.cursos = [{ id: cursoId, nome, cod: '—', desc: '', carga: '—', dur: '—' }];
  populateCursoSelect();
}

async function carregarSubmissoesCoordenador() {
  const cursoId = localStorage.getItem('curso_id');
  if (!cursoId) return [];
  return apiRequest(`/coordenador/submissoes/${cursoId}`);
}

async function carregarDashboardCoordenador() {
  try {
    const submissoes = await carregarSubmissoesCoordenador();
    window._submissoesCache = submissoes;
    const pendentes = submissoes.filter(s => s.status === 'PENDENTE').length;
    const aprovadosHoje = submissoes.filter(s => {
      if (s.status !== 'APROVADO') return false;
      const ref = s.updated_at || s.created_at;
      if (!ref) return false;
      const d = new Date(ref);
      const h = new Date();
      return d.toDateString() === h.toDateString();
    }).length;

    const kvPend = document.querySelectorAll('#dv .kv.r');
    if (kvPend[0]) kvPend[0].textContent = pendentes;

    const wcStats = document.querySelectorAll('#ps .welcome-card .wc-stat strong');
    if (wcStats[1]) wcStats[1].textContent = pendentes;
    if (wcStats[2]) wcStats[2].textContent = aprovadosHoje;

    const feedEl = document.querySelector('#dv .feed');
    if (feedEl && submissoes.length) {
      const recentes = submissoes.slice(0, 3);
      feedEl.innerHTML = recentes
        .map(
          s => `
        <li class="fi">
          <div class="fii fd">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="2" y="1" width="12" height="14" rx="1"/>
              <path d="M5 5h6M5 8h6M5 11h3"/>
            </svg>
          </div>
          <div class="fb">
            <strong>${s.nome_aluno || 'Aluno'}</strong> enviou certificado
            <small>Status: ${s.status} · ${s.horas_solicitadas ?? '–'}h solicitadas</small>
            <div class="fac">
              <button type="button" class="fbt fv" onclick="abrirValidacao(${s.id})">Validar</button>
              <button type="button" class="fbt fdt" onclick="setV('pv')">Detalhes</button>
            </div>
          </div>
          <span class="fm">${formatarData(s.created_at)}</span>
        </li>`
        )
        .join('');
    }
  } catch (e) {
    console.warn('Dashboard:', e.message);
  }
}

async function carregarProtocolos() {
  const tbody = document.querySelector('#pv .ptab tbody');
  if (!tbody) return;

  tbody.innerHTML =
    '<tr><td colspan="8" style="text-align:center;padding:24px;color:#627490">Carregando...</td></tr>';

  try {
    const data = await carregarSubmissoesCoordenador();
    window._submissoesCache = data;

    if (!data.length) {
      tbody.innerHTML =
        '<tr><td colspan="8" style="text-align:center;padding:24px;color:#627490">Nenhum protocolo encontrado.</td></tr>';
      const pk = document.querySelectorAll('#pv .prkpis .pk strong');
      if (pk[0]) pk[0].textContent = '0';
      if (pk[1]) pk[1].textContent = '0';
      return;
    }

    tbody.innerHTML = data
      .map(s => {
        const tipo = s.tipo_atividade || s.categoria || '–';
        const cursoLbl = s.nome_curso || s.curso_sigla || '–';
        const horas = s.horas_solicitadas ?? '–';
        return `
      <tr>
        <td><strong style="font-family:'Sora',sans-serif;font-size:12px">#PRT-${String(s.id).padStart(4, '0')}</strong></td>
        <td>
          <div class="sc">
            <div class="av ab">${initials(s.nome_aluno || '?')}</div>
            ${s.nome_aluno || '–'}
          </div>
        </td>
        <td>${cursoLbl}</td>
        <td>${tipo}</td>
        <td><strong>${horas}h</strong></td>
        <td>${badgeSubmissao(s.status)}</td>
        <td class="dt">${formatarData(s.created_at)}</td>
        <td>
          <button type="button" class="vb" onclick="abrirValidacao(${s.id})">
            Ver Detalhes
          </button>
        </td>
      </tr>`;
      })
      .join('');

    const pk = document.querySelectorAll('#pv .prkpis .pk strong');
    if (pk[0]) pk[0].textContent = data.filter(s => s.status === 'PENDENTE').length;
    if (pk[1]) pk[1].textContent = data.filter(s => s.status !== 'PENDENTE').length;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:24px;color:#c94058">${err.message}</td></tr>`;
  }
}

async function carregarRegrasCoordenador() {
  const section = document.getElementById('rv');
  if (!section) return;

  const cursoId = localStorage.getItem('curso_id');
  if (!cursoId) return;

  section.innerHTML = `
    <h1 class="ptitle" style="margin-bottom:20px">Regulamento</h1>
    <div class="card" id="regras-container" style="color:var(--muted);line-height:1.8">
      Carregando regras...
    </div>
  `;

  try {
    const data = await apiRequest(`/coordenador/regras/${cursoId}`);
    const container = document.getElementById('regras-container');

    if (!data.length) {
      container.innerHTML =
        '<p>Nenhuma regra cadastrada para este curso.</p>';
      return;
    }

    container.innerHTML = `
      <table class="ptab">
        <thead>
          <tr>
            <th>Categoria</th>
            <th>Limite de Horas</th>
          </tr>
        </thead>
        <tbody>
          ${data
            .map(
              r => `
            <tr>
              <td>${r.nome_categoria}</td>
              <td><strong>${r.limite_horas}h</strong></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    const container = document.getElementById('regras-container');
    if (container) container.innerHTML = `<p style="color:#c94058">${err.message}</p>`;
  }
}

function abrirValidacao(submissaoId) {
  document.getElementById('modal-validacao')?.remove();

  const cache = window._submissoesCache || [];
  const s = cache.find(x => String(x.id) === String(submissaoId));
  const nomeAluno = s?.nome_aluno || '';
  const horas = Number(s?.horas_solicitadas) || 0;

  const modal = document.createElement('div');
  modal.id = 'modal-validacao';
  modal.style.cssText = `
    position:fixed;inset:0;z-index:9000;
    background:rgba(7,27,62,.55);backdrop-filter:blur(4px);
    display:flex;align-items:center;justify-content:center;
  `;
  modal.innerHTML = `
    <div style="background:#fff;border-radius:16px;padding:32px;width:440px;max-width:95vw;box-shadow:0 8px 40px rgba(0,0,0,.2)">
      <h3 style="font-family:'Sora',sans-serif;font-size:18px;font-weight:800;color:#0f2240;margin-bottom:6px">
        Validar Protocolo #${String(submissaoId).padStart(4, '0')}
      </h3>
      <p id="modal-validacao-sub" style="font-size:13px;color:#627490;margin-bottom:20px"></p>
      <label style="display:block;font-size:10px;font-weight:700;letter-spacing:.12em;color:#627490;text-transform:uppercase;margin-bottom:8px">
        Observações (opcional)
      </label>
      <textarea id="obs-validacao" style="width:100%;border:1.5px solid #dfe7f5;border-radius:8px;padding:10px 12px;font-size:13px;resize:vertical;min-height:90px;font-family:inherit;color:#0f2240" placeholder="Justifique o parecer..."></textarea>
      <div style="display:flex;gap:10px;margin-top:20px">
        <button type="button" id="btn-reprovar" style="flex:1;padding:11px;border-radius:8px;border:none;background:#fdeaed;color:#c94058;font-weight:700;font-size:13px;cursor:pointer">✕ REPROVAR</button>
        <button type="button" id="btn-aprovar" style="flex:1;padding:11px;border-radius:8px;border:none;background:#1059a8;color:#fff;font-weight:700;font-size:13px;cursor:pointer">✓ APROVAR</button>
      </div>
      <button type="button" onclick="document.getElementById('modal-validacao').remove()" style="width:100%;margin-top:10px;padding:9px;border-radius:8px;border:1.5px solid #dfe7f5;background:transparent;color:#627490;cursor:pointer;font-size:13px">Cancelar</button>
    </div>
  `;

  document.body.appendChild(modal);

  const subEl = modal.querySelector('#modal-validacao-sub');
  if (subEl) {
    subEl.textContent = nomeAluno
      ? `Aluno: ${nomeAluno} · ${horas}h solicitadas`
      : `${horas}h solicitadas`;
  }

  modal.querySelector('#btn-aprovar').onclick = () => validarSubmissao(submissaoId, 'APROVADO');
  modal.querySelector('#btn-reprovar').onclick = () => validarSubmissao(submissaoId, 'REJEITADO');
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.remove();
  });
}

async function validarSubmissao(id, status_final) {
  try {
    await apiRequest(`/coordenador/validar/${id}`, 'PATCH', { status_final });
    document.getElementById('modal-validacao')?.remove();
    showToast(
      `Protocolo ${status_final === 'APROVADO' ? 'aprovado' : 'reprovado'} com sucesso!`
    );
    await carregarProtocolos();
    await carregarDashboardCoordenador();
  } catch (err) {
    showToast(err.message || 'Erro ao validar.');
  }
}

window.abrirValidacao = abrirValidacao;

// ─── LOGIN SUPER ADMIN ──────────────────────
document.getElementById('alf').addEventListener('submit', async e => {
  e.preventDefault();
  const email = document.getElementById('admin-email').value.trim();
  const pass  = document.getElementById('admin-pass').value;
  const err   = document.getElementById('admin-err');

  if (!email || !pass) {
    err.style.display = 'flex';
    return;
  }

  try {
    const resposta = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha: pass })
    });

    const dados = await resposta.json();

    if (resposta.ok && dados.perfil === 'SUPER_ADMIN') {
      err.style.display = 'none';
      localStorage.setItem('token', dados.token);
      localStorage.setItem('perfil', dados.perfil);
      showScreen('aps');
      fab.style.display = 'flex';
      setAV('adv');
      carregarCursos();
    } else {
      err.style.display = 'flex';
    }
  } catch (error) {
    err.style.display = 'flex';
  }
});

// ─── LINKS TROCA DE LOGIN ────────────────────
document.getElementById('go-admin-link').addEventListener('click', e => {
  e.preventDefault();
  showScreen('als');
});
document.getElementById('back-coord-link').addEventListener('click', e => {
  e.preventDefault();
  showScreen('ls');
});

// ─── LOGOUT ─────────────────────────────────
document.getElementById('lb').addEventListener('click', () => {
  limparSessaoCoord();
  fab.style.display = 'none';
  showScreen('ls');
});
document.getElementById('alb').addEventListener('click', () => {
  limparSessaoCoord();
  fab.style.display = 'none';
  showScreen('als');
});

// ─── NAVEGAÇÃO COORDENADOR ──────────────────
const views  = [...document.querySelectorAll('#ps .view')];
const sbBtns = [...document.querySelectorAll('#ps .sb-btn')];
const tabs   = [...document.querySelectorAll('#ps .tt')];

function setV(id) {
  views.forEach(v => v.classList.toggle('on', v.id === id));
  sbBtns.forEach(b => b.classList.toggle('on', b.dataset.v === id));
  tabs.forEach(t => t.classList.toggle('on', t.dataset.v === id));
  if (id === 'dv') carregarDashboardCoordenador();
  if (id === 'pv') carregarProtocolos();
  if (id === 'rv') carregarRegrasCoordenador();
}

sbBtns.forEach(b => b.addEventListener('click', () => setV(b.dataset.v)));
tabs.forEach(t => t.addEventListener('click', () => setV(t.dataset.v)));
document.getElementById('bnp').addEventListener('click', () => setV('pv'));

// ─── NAVEGAÇÃO SUPER ADMIN ──────────────────
const aviews = [...document.querySelectorAll('#aps .aview')];
const asBtns = [...document.querySelectorAll('#aps .a-btn')];
const atabs  = [...document.querySelectorAll('#aps .a-tab')];

function setAV(id) {
  aviews.forEach(v => v.classList.toggle('on', v.id === id));
  asBtns.forEach(b => b.classList.toggle('on', b.dataset.av === id));
  atabs.forEach(t => t.classList.toggle('on', t.dataset.av === id));
  if (id === 'coordv') renderCoordChecks();
}

asBtns.forEach(b => b.addEventListener('click', () => setAV(b.dataset.av)));
atabs.forEach(t => t.addEventListener('click', () => setAV(t.dataset.av)));

// ─── CHART TOGGLES ──────────────────────────
document.querySelectorAll('.tg').forEach(b => {
  b.addEventListener('click', function () {
    this.closest('.tgg').querySelectorAll('.tg').forEach(x => x.classList.remove('on'));
    this.classList.add('on');
  });
});

// ─── CARREGAR CURSOS DO BANCO ────────────────
async function carregarCursos() {
  try {
    const dados = await apiRequest('/admin/cursos');
    state.cursos = dados.map(c => ({
      id: c.id,
      nome: c.nome_curso,
      cod: c.sigla || '—',
      desc: '',
      carga: c.carga_horaria || '—',
      dur: c.duracao || '—'
    }));
    renderCursos();
    populateCursoSelect();
    updateAdminKpis();
  } catch (e) {
    console.error('Erro ao carregar cursos:', e);
  }

  try {
    const coords = await apiRequest('/admin/coordenadores');
    state.coordenadores = coords.map(c => ({
      id: c.id,
      nome: c.nome,
      email: c.email,
      cursos: [c.curso_id]
    }));
    renderCoords();
    updateAdminKpis();
  } catch (e) {
    console.error('Erro ao carregar coordenadores:', e);
  }
}

// ─── CRUD CURSOS ────────────────────────────
document.getElementById('btn-salvar-curso').addEventListener('click', async () => {
  const nome  = document.getElementById('cs-nome').value.trim();
  const cod   = document.getElementById('cs-cod').value.trim();
  const carga = document.getElementById('cs-carga').value.trim();
  const dur   = document.getElementById('cs-dur').value.trim();
  const err   = document.getElementById('cs-err');

  if (!nome) { err.style.display = 'block'; return; }
  err.style.display = 'none';

  try {
    const dados = await apiRequest('/admin/curso', 'POST', { nome_curso: nome, sigla: cod });
    state.cursos.push({
      id: dados.curso.id,
      nome,
      cod: cod || '—',
      desc: '',
      carga: carga || '—',
      dur: dur || '—'
    });
    renderCursos();
    updateAdminKpis();
    populateCursoSelect();
    ['cs-nome','cs-cod','cs-desc','cs-carga','cs-dur'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    showToast('Curso cadastrado com sucesso!');
  } catch (e) {
    showToast('Erro ao cadastrar curso.');
  }
});

function renderCursos() {
  const tbody = document.getElementById('tbody-cursos');
  document.getElementById('count-cursos').textContent = state.cursos.length;
  if (!state.cursos.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="a-empty-row">Nenhum curso cadastrado ainda.</td></tr>';
    return;
  }
  tbody.innerHTML = state.cursos.map(c => `
    <tr>
      <td><span class="a-tag" style="background:rgba(192,132,252,.15);color:#c084fc;border:1px solid rgba(192,132,252,.25)">${c.cod}</span></td>
      <td><strong style="color:#e6edf3">${c.nome}</strong></td>
      <td style="color:rgba(255,255,255,.5)">${c.carga}h</td>
      <td style="color:rgba(255,255,255,.5)">${c.dur} sem.</td>
      <td><button class="del-btn" onclick="deleteCurso('${c.id}')">Remover</button></td>
    </tr>`).join('');
}

function deleteCurso(id) {
  if (!confirm('Remover este curso?')) return;
  state.cursos = state.cursos.filter(c => c.id !== id);
  renderCursos();
  updateAdminKpis();
  populateCursoSelect();
}

// ─── CRUD COORDENADORES ─────────────────────
function renderCoordChecks() {
  const wrap = document.getElementById('co-cursos-checks');
  if (!state.cursos.length) {
    wrap.innerHTML = '<p style="font-size:12px;color:rgba(255,255,255,.3);padding:8px 0">Cadastre cursos primeiro.</p>';
    return;
  }
  wrap.innerHTML = state.cursos.map(c => `
    <label class="chk-item" style="color:rgba(255,255,255,.65)">
      <input type="checkbox" value="${c.id}" name="co-curso">
      ${c.nome}
    </label>`).join('');
}

document.getElementById('btn-salvar-coord').addEventListener('click', async () => {
  const nome   = document.getElementById('co-nome').value.trim();
  const email  = document.getElementById('co-email').value.trim();
  const pass   = document.getElementById('co-pass').value;
  const pass2  = document.getElementById('co-pass2').value;
  const checks = [...document.querySelectorAll('input[name="co-curso"]:checked')];
  const err    = document.getElementById('co-err');

  if (!nome || !email || !pass || !checks.length) {
    err.textContent = 'Preencha todos os campos e vincule ao menos um curso.';
    err.style.display = 'block'; return;
  }
  if (pass !== pass2) {
    err.textContent = 'As senhas não coincidem.';
    err.style.display = 'block'; return;
  }
  err.style.display = 'none';

  try {
    const curso_id = checks[0].value;
    await apiRequest('/admin/coordenador', 'POST', {
      nome, email, senha: pass, curso_id
    });
    const cursosVinc = checks.map(c => state.cursos.find(cs => cs.id == c.value)?.nome || '').filter(Boolean);
    state.coordenadores.push({ id: uid(), nome, email, cursos: cursosVinc });
    renderCoords();
    updateAdminKpis();
    ['co-nome','co-email','co-pass','co-pass2'].forEach(id => document.getElementById(id).value = '');
    document.querySelectorAll('input[name="co-curso"]').forEach(c => c.checked = false);
    showToast('Coordenador cadastrado com sucesso!');
  } catch (e) {
    showToast('Erro ao cadastrar coordenador.');
  }
});

function renderCoords() {
  const tbody = document.getElementById('tbody-coords');
  document.getElementById('count-coords').textContent = state.coordenadores.length;
  if (!state.coordenadores.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="a-empty-row">Nenhum coordenador cadastrado ainda.</td></tr>';
    return;
  }
  tbody.innerHTML = state.coordenadores.map(c => `
    <tr>
      <td><div class="a-uc"><div class="a-uav">${initials(c.nome)}</div><strong style="color:#e6edf3">${c.nome}</strong></div></td>
      <td style="color:rgba(255,255,255,.4);font-size:12px">${c.email}</td>
      <td>${c.cursos.map(curso => `<span class="a-tag" style="margin-right:3px">${curso}</span>`).join('')}</td>
      <td><button class="del-btn" onclick="deleteCoord('${c.id}')">Remover</button></td>
    </tr>`).join('');
}

function deleteCoord(id) {
  if (!confirm('Remover este coordenador?')) return;
  state.coordenadores = state.coordenadores.filter(c => c.id !== id);
  renderCoords();
  updateAdminKpis();
}

// ─── CRUD ALUNOS ────────────────────────────
function populateCursoSelect() {
  const sel = document.getElementById('al-curso');
  if (!sel) return;
  sel.innerHTML = '<option value="">Selecione o curso</option>' +
    state.cursos.map(c => `<option value="${c.id}">${c.nome}</option>`).join('');
}

document.getElementById('btn-salvar-aluno').addEventListener('click', async () => {
  const nome     = document.getElementById('al-nome').value.trim();
  const email    = document.getElementById('al-email').value.trim();
  const ra       = document.getElementById('al-ra').value.trim();
  const curso_id = document.getElementById('al-curso').value;
  const sem      = document.getElementById('al-sem').value;
  const err      = document.getElementById('al-err');

  if (!nome || !email || !curso_id) { err.style.display = 'block'; return; }
  err.style.display = 'none';

  try {
    await apiRequest('/coordenador/aluno', 'POST', {
      nome, email, senha: '123456', matricula: ra, curso_id
    });
    await carregarAlunosCoordenador();
    updateAdminKpis();
    ['al-nome','al-email','al-ra'].forEach(id => document.getElementById(id).value = '');
    showToast('Aluno cadastrado com sucesso!');
  } catch (e) {
    showToast('Erro ao cadastrar aluno.');
  }
});

function renderAlunos(filter = '') {
  const tbody = document.getElementById('tbody-alunos');
  document.getElementById('count-alunos').textContent = state.alunos.length;
  const list = filter
    ? state.alunos.filter(a => a.nome.toLowerCase().includes(filter.toLowerCase()))
    : state.alunos;
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-row">${filter ? 'Nenhum resultado.' : 'Nenhum aluno cadastrado ainda.'}</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(a => `
    <tr>
      <td><div class="sc"><div class="av ab" style="width:28px;height:28px;font-size:9px">${initials(a.nome)}</div><div><strong>${a.nome}</strong>${a.ra !== '—' ? `<br><small style="color:#aab8cc">RA: ${a.ra}</small>` : ''}</div></div></td>
      <td style="font-size:12px;color:#aab8cc">${a.email}</td>
      <td><span class="tag tp">${a.curso}</span></td>
      <td>${a.sem}</td>
      <td><button class="del-btn" onclick="deleteAluno('${a.id}')">Remover</button></td>
    </tr>`).join('');
}

function deleteAluno(id) {
  if (!confirm('Remover este aluno?')) return;
  state.alunos = state.alunos.filter(a => a.id !== id);
  renderAlunos();
  document.getElementById('kpi-alunos').textContent = state.alunos.length;
  updateAdminKpis();
}

document.getElementById('search-aluno').addEventListener('input', function () {
  renderAlunos(this.value);
});

// ─── KPIs ADMIN ─────────────────────────────
function updateAdminKpis() {
  const nc  = state.cursos.length;
  const nco = state.coordenadores.length;
  const na  = state.alunos.length;
  ['kpi-cursos','kpi-cursos-2'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = nc; });
  ['kpi-coords','kpi-coords-2'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = nco; });
  ['kpi-total-alunos','kpi-alunos-2'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = na; });
  const cb  = document.getElementById('kbar-cursos');
  const cob = document.getElementById('kbar-coords');
  if (cb)  cb.style.width  = Math.min(nc * 14, 100) + '%';
  if (cob) cob.style.width = Math.min(nco * 14, 100) + '%';
}

// ─── HELPERS ────────────────────────────────
function uid() { return Math.random().toString(36).slice(2, 9); }

function initials(name) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.style.cssText = `
      position:fixed;bottom:80px;left:50%;transform:translateX(-50%);
      background:#0d2d5e;color:#fff;padding:12px 22px;border-radius:10px;
      font-size:13px;font-weight:600;z-index:9999;
      box-shadow:0 4px 20px rgba(10,30,70,.3);
      opacity:0;transition:opacity .3s;pointer-events:none;
      display:flex;align-items:center;gap:8px;white-space:nowrap;
    `;
    document.body.appendChild(t);
  }
  t.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="#5bc88a" stroke-width="2" width="14" height="14"><circle cx="8" cy="8" r="6"/><path d="m5 8 2 2 4-4"/></svg>${msg}`;
  t.style.opacity = '1';
  clearTimeout(t._to);
  t._to = setTimeout(() => { t.style.opacity = '0'; }, 2800);
}

// ─── Restaurar sessão (F5 / reabrir aba) ───
(function restaurarSessaoSeExistir() {
  const token = localStorage.getItem('token');
  const perfil = localStorage.getItem('perfil');
  if (!token || !perfil) return;

  if (perfil === 'COORDENADOR') {
    persistTokenPayload(token);
    let display = localStorage.getItem('nome') || '';
    try {
      const p = JSON.parse(atob(token.split('.')[1]));
      display = display || p.nome || (p.email ? p.email.split('@')[0] : '') || 'Coordenador';
    } catch (_) {
      if (!display) display = 'Coordenador';
    }
    const iniciais = display
      .split(' ')
      .slice(0, 2)
      .map(n => n[0])
      .join('')
      .toUpperCase();

    const nd = document.getElementById('coord-name-display');
    const av = document.getElementById('coord-av');
    const wn = document.getElementById('wc-coord-name');
    const wa = document.getElementById('wc-coord-av');
    if (nd) nd.textContent = display;
    if (av) av.textContent = iniciais || '?';
    if (wn) wn.textContent = 'Olá, ' + display + '!';
    if (wa) wa.textContent = iniciais || '?';

    showScreen('ps');
    fab.style.display = 'flex';
    views.forEach(v => v.classList.toggle('on', v.id === 'dv'));
    sbBtns.forEach(b => b.classList.toggle('on', b.dataset.v === 'dv'));
    tabs.forEach(t => t.classList.toggle('on', t.dataset.v === 'dv'));
    carregarCursoDoCoordenador();
    carregarAlunosCoordenador();
    carregarDashboardCoordenador();
    return;
  }

  if (perfil === 'SUPER_ADMIN') {
    showScreen('aps');
    fab.style.display = 'flex';
    setAV('adv');
    carregarCursos();
  }
})();