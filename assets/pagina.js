const SEMANA = '(?:segunda|ter[çc]a|quarta|quinta|sexta)(?:[- ]feira)?|s[áa]bado|domingo';
const DIA = '(?:depois de amanh[ãa]|amanh[ãa]|hoje|(?:dia )?[0-9]{1,2}/[0-9]{1,2}(?:/[0-9]{4})?|dia [0-9]{1,2}(?! de \\p{L})|' + SEMANA + ')';
const regra = (corpo) => new RegExp('(?<![\\p{L}\\p{N}_#/:])(?:' + corpo + ')(?![\\p{L}\\p{N}_/:])', 'giu');
const DATAS = regra('(?:(at[ée]|prazo(?: at[ée])?) |(?:para |pra |na |no )?(?:pr[óo]xim[ao] )?)(' + DIA + ')(?! (?:via|chamada|op[çc][ãa]o|edi[çc][ãa]o|s[ée]rie|parcela|vez|fase|etapa|aula|parte|prova|tentativa|dose)(?![\\p{L}\\p{N}_]))');
const REPETE = regra('de segunda a sexta(?:-feira)?|(?:todos os |nos )?dias [úu]teis|diariamente|semanalmente|mensalmente|anualmente|todo dia|todos os dias|toda semana|todas as semanas|todo m[êe]s|todos os meses|todo ano|todos os anos|tod[ao] (' + SEMANA + ')');
const NOITE = regra('(?:esta|[àa]|de) noite(?! d[aeo]s?(?![\\p{L}\\p{N}_]))');
const HORAS = regra('(?:(às?|as|pelas) )?([0-9]{1,2})(?:h(?:rs?|s)?([0-9]{2})?|:([0-9]{2})| horas?)?(?: da (manh[ãa]|tarde|noite))?');
const ETIQUETA = /(?<![\p{L}\p{N}_])#(?=[\p{L}\p{N}_])/gu;
const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const REPETICAO = { nunca: 'Não repetir', dia: 'Todos os dias', uteis: 'De segunda a sexta', semana: 'Toda semana', mes: 'Todo mês', ano: 'Todo ano' };
const dobrar = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const inicioDoDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const somarDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mesmoDia = (a, b) => !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
function data(pedaco, hoje) {
    if (pedaco === 'hoje')
        return hoje;
    if (pedaco === 'amanha')
        return somarDias(hoje, 1);
    if (pedaco === 'depois de amanha')
        return somarDias(hoje, 2);
    const i = DIAS.findIndex((d) => pedaco.startsWith(d));
    if (i >= 0) {
        const falta = (i - hoje.getDay() + 7) % 7;
        return somarDias(hoje, falta || 7);
    }
    const partes = pedaco.replace('dia ', '').split('/').filter((x) => /^\d+$/.test(x)).map(Number), dia = partes[0];
    if (!(dia >= 1 && dia <= 31))
        return null;
    const valida = (ano, mes) => { const r = new Date(ano, mes, dia); return r.getFullYear() === ano && r.getMonth() === mes && r.getDate() === dia ? r : null; };
    if (partes.length === 1) {
        for (let n = 0; n <= 2; n++) {
            const m = new Date(hoje.getFullYear(), hoje.getMonth() + n, 1), c = valida(m.getFullYear(), m.getMonth());
            if (c && c >= hoje)
                return c;
        }
    }
    else if (partes[1] >= 1 && partes[1] <= 12) {
        if (partes.length === 3)
            return valida(partes[2], partes[1] - 1);
        for (let n = 0; n <= 4; n++) {
            const c = valida(hoje.getFullYear() + n, partes[1] - 1);
            if (c && c >= hoje)
                return c;
        }
    }
    return null;
}
function etiqueta(em, texto, projetos) {
    const resto = texto.slice(em + 1);
    for (const p of [...projetos].sort((a, b) => b.nome.length - a.nome.length)) {
        for (let n = p.nome.length; n <= Math.min(resto.length, p.nome.length * 2); n++) {
            if (dobrar(resto.slice(0, n)) !== dobrar(p.nome))
                continue;
            const seguinte = resto.slice(n)[0];
            if (seguinte && /[\p{L}\p{N}_-]/u.test(seguinte))
                break;
            return [p.id, em, em + 1 + n];
        }
    }
    return null;
}
function ler(texto, { projetos = [], agora = new Date(), diaEscolhido = null } = {}) {
    const t = { titulo: '', dia: null, hora: null, noite: false, prazo: null, projeto: null, repete: 'nunca', fonte: '', trechos: [] };
    const fonte = texto.normalize('NFC').split(/\s+/u).filter(Boolean).join(' ');
    if (!fonte)
        return t;
    t.fonte = fonte;
    const hoje = inicioDoDia(agora), contexto = diaEscolhido ? inicioDoDia(diaEscolhido) : hoje, usados = [];
    const usar = (de, ate, tipo) => usados.push({ de, ate, tipo });
    const achar = (r) => [...fonte.matchAll(r)].map((m) => ({ m, de: m.index, ate: m.index + m[0].length })).filter((a) => !usados.some((u) => u.de < a.ate && a.de < u.ate));
    const valor = (a, g = 0) => dobrar(a.m[g] ?? '');
    if (projetos.length) {
        const marcas = achar(ETIQUETA).map((a) => etiqueta(a.de, fonte, projetos)).filter(Boolean);
        if (marcas.length === 1) {
            t.projeto = marcas[0][0];
            usar(marcas[0][1], marcas[0][2], 'projeto');
        }
    }
    const repetidos = achar(REPETE);
    if (repetidos.length === 1) {
        const [a] = repetidos, frase = valor(a);
        if (frase.includes('uteis') || frase.startsWith('de segunda'))
            t.repete = 'uteis';
        else if (frase.includes('dia'))
            t.repete = 'dia';
        else if (frase.includes('mes') || frase.startsWith('mensal'))
            t.repete = 'mes';
        else if (frase.includes('ano') || frase.startsWith('anual'))
            t.repete = 'ano';
        else {
            t.repete = 'semana';
            t.dia = data(valor(a, 1), hoje);
        }
        usar(a.de, a.ate, 'repete');
    }
    const datas = achar(DATAS);
    for (const limite of [true, false]) {
        const um = datas.filter((a) => (valor(a, 1) !== '') === limite);
        if (um.length !== 1)
            continue;
        const quando = data(valor(um[0], 2), hoje);
        if (!quando)
            continue;
        if (limite)
            t.prazo = quando;
        else if (!t.dia)
            t.dia = quando;
        else
            continue;
        usar(um[0].de, um[0].ate, limite ? 'prazo' : 'dia');
    }
    if (t.repete !== 'nunca' && !t.dia)
        t.dia = contexto;
    if (t.repete === 'uteis')
        t.dia = somarDias(t.dia, { 6: 2, 0: 1 }[t.dia.getDay()] ?? 0);
    const [noite] = achar(NOITE);
    if (noite) {
        t.noite = true;
        t.dia ??= valor(noite).startsWith('esta') ? hoje : contexto;
        usar(noite.de, noite.ate, 'noite');
    }
    const horas = achar(HORAS).filter((a) => {
        const frase = valor(a);
        if (!valor(a, 1) && !frase.includes('h') && !frase.includes(':') && !valor(a, 5))
            return false;
        const antes = fonte.slice(0, a.de).slice(-20).toLowerCase();
        if (['por ', 'durante ', 'em ', 'daqui a ', 'até ', 'ate '].some((x) => antes.endsWith(x)))
            return false;
        return !frase.includes(' hora') || !!valor(a, 1) || !!valor(a, 5);
    });
    if (horas.length === 1) {
        const [a] = horas, periodo = valor(a, 5), minuto = Number(valor(a, 3) + valor(a, 4)) || 0;
        let hora = Number(valor(a, 2));
        if (hora < 24) {
            if (periodo && hora >= 1 && hora <= 12)
                hora = (hora % 12) + (periodo === 'manha' ? 0 : 12);
            const base = t.dia ?? diaEscolhido ?? t.prazo ?? hoje;
            if (minuto < 60) {
                t.dia = inicioDoDia(base);
                t.hora = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hora, minuto);
                t.noite ||= hora >= 19 || periodo === 'noite';
                usar(a.de, a.ate, 'hora');
            }
        }
    }
    let titulo = fonte;
    for (const u of [...usados].sort((a, b) => b.de - a.de))
        titulo = titulo.slice(0, u.de) + ' ' + titulo.slice(u.ate);
    titulo = titulo.split(/\s+/u).filter(Boolean).join(' ');
    if (usados.length)
        titulo = titulo.replace(/^[ ,;.\-–—]+|[ ,;.\-–—]+$/gu, '');
    const [primeira = ''] = titulo;
    t.titulo = primeira.toLocaleUpperCase('pt-BR') + titulo.slice(primeira.length);
    t.trechos = usados.sort((a, b) => a.de - b.de);
    return t;
}
const formato = (o) => new Intl.DateTimeFormat('pt-BR', o), curto = formato({ day: 'numeric', month: 'short' }), longo = formato({ weekday: 'long' }), cheio = formato({ day: '2-digit', month: '2-digit', year: 'numeric' }), porMes = formato({ day: 'numeric', month: 'long' });
const frase = (s) => s.slice(0, 1).toLocaleUpperCase('pt-BR') + s.slice(1);
const relogio = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
function amigavel(d, agora = new Date()) {
    const hoje = inicioDoDia(agora);
    if (mesmoDia(d, hoje))
        return 'Hoje';
    if (mesmoDia(d, somarDias(hoje, 1)))
        return 'Amanhã';
    if (mesmoDia(d, somarDias(hoje, -1)))
        return 'Ontem';
    return d.getFullYear() === hoje.getFullYear() ? curto.format(d) : cheio.format(d);
}
const diaCurto = (d) => frase(longo.format(d).replace('-feira', '')) + ', ' + curto.format(d);
const diaLongo = (d) => frase(longo.format(d)) + ', ' + porMes.format(d);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PROJETOS = [['trabalho', 'Trabalho'], ['casa', 'Casa'], ['pessoal', 'Pessoal'], ['estudos', 'Estudos']].map(([id, nome]) => ({ id, nome }));
const SVG = 'http://www.w3.org/2000/svg';
const icone = (n) => { const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + n); s.append(u); return s; };
const no = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe)
    e.className = classe; e.append(...filhos); return e; };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const aoVer = (alvo, faz, parte = 0.5) => { if (!alvo)
    return; const o = new IntersectionObserver((v) => { if (v.some((x) => x.isIntersecting)) {
    o.disconnect();
    faz();
} }, { threshold: parte }); o.observe(alvo); };
const entender = (texto) => ler(texto, { projetos: PROJETOS });
const nomeDoDia = (d) => { const a = amigavel(d); return a === 'Hoje' || a === 'Amanhã' ? a : diaCurto(d); };
function etiquetas(t) {
    const v = [];
    if (t.dia)
        v.push(['agenda', nomeDoDia(t.dia), 'dia']);
    if (t.hora)
        v.push(['relogio', relogio(t.hora), 'hora']);
    if (t.noite)
        v.push(['lua', 'À noite', 'noite']);
    if (t.projeto)
        v.push(['pasta', PROJETOS.find((p) => p.id === t.projeto).nome, 'projeto']);
    if (t.repete !== 'nunca')
        v.push(['repete', REPETICAO[t.repete], 'repete']);
    if (t.prazo)
        v.push(['prazo', 'Prazo ' + amigavel(t.prazo).toLowerCase(), 'prazo']);
    return v;
}
const pastilha = ([i, texto, tipo]) => { const e = no('span', 'etiqueta', icone(i), no('span', '', texto)); e.dataset.t = tipo; return e; };
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const HORA_ESCRITA = { uma: 1, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const NOMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'], qual = (s) => NOMES.findIndex((n) => dobrar(n).slice(0, 3) === dobrar(s).slice(0, 3));
const todo = (s) => { const n = NOMES[qual(s)]; return (n.endsWith('o') ? 'todo ' : 'toda ') + n; };
const NUMERADAS = '(?! (?:via|chamada|op[çc]|edi[çc]|s[ée]rie|parcela|vez|fase|etapa|aula|parte|prova|tentativa|dose))';
const mesQueVem = (_, d) => { const h = new Date(); return `dia ${d}/${new Date(h.getFullYear(), h.getMonth() + 1, 1).getMonth() + 1}`; };
const semanaQueVem = (_, s) => { const h = new Date(), d = somarDias(h, 7 - ((h.getDay() + 6) % 7) + ((qual(s) + 6) % 7)); return `dia ${d.getDate()}/${d.getMonth() + 1}`; };
const TROCAS = [
    [/(?<![\p{L}\p{N}/])(?<!\d (?:a|ao|e|at[ée]) )(\d{1,2}|primeiro)[ºo°]? de (janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))?(?!\p{L})/giu, (_, d, m, a) => `${Number(d) || 1}/${MESES.indexOf(dobrar(m)) + 1}${a ? '/' + a : ''}`],
    [/(?<!\p{L})(dia) (?:primeiro|1[ºo°])(?![\p{L}\p{N}])/giu, (_, dia) => dia + ' 1'],
    [/(?<![\p{N}/])(\d{1,2}\/\d{1,2})\/(\d{2})(?![\p{N}/])/gu, (_, d, a) => d + '/20' + a],
    [/(?<!\p{L})dia (\d{1,2}) (?:do |no )?(?:m[êe]s que vem|pr[óo]ximo m[êe]s)(?!\p{L})/iu, mesQueVem],
    [/(?<!\p{L})(?:no )?(?:m[êe]s que vem|pr[óo]ximo m[êe]s),? (?:no )?dia (\d{1,2})(?![\p{L}\p{N}/])/iu, mesQueVem],
    [/(?<!\p{L})(t)od(?:o dia|os os dias) ([12]?\d|3[01])(?: d[eo] (?:cada )?m[êe]s)?(?=$|[,.;]| (?:[àa]s? |ao |pel[ao]s? |para |pra |n[ao] |com |at[ée] |#))/iu, (_, t, d) => `${t}odo mês dia ${d}`],
    [/(?<!\p{L})dia (\d{1,2}) de (?:todo|cada) (?:o )?m[êe]s(?!\p{L})/iu, (_, d) => `todo mês dia ${d}`],
    [/(?<![\p{L}\p{N}])([2-6])[ªaº°]? ?-? ?feira(?!\p{L})/giu, (_, n) => NOMES[n - 1]],
    [/(?<!\p{L})(seg|ter|qua|qui|sex|s[áa]b|dom)(?!\p{L})\.?(?=,? (?:[àa]s )?\d{1,2}(?:h|:\d)|(?:,| e) (?:seg|ter|qua|qui|sex|s[áa]b|dom)(?!\p{L}))/giu, (_, d) => NOMES[qual(d)]],
    [new RegExp('(?<!\\p{L})(?:tod[ao]s [ao]s |às |aos |n[ao]s |as (?=\\p{L}+s(?:[- ]feiras)?(?:$|,| e | [àa]s | \\d)))(segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)s(?:[- ]feiras)?(?!\\p{L})' + NUMERADAS, 'giu'), (_, d) => todo(d)],
    [new RegExp(`(?<!\\p{L})(?:n[ao] )?(${SEMANA}) (?:d|n)a (?:semana que vem|pr[óo]xima semana)(?!\\p{L})`, 'iu'), semanaQueVem],
    [new RegExp(`(?<!\\p{L})(?:na )?(?:semana que vem|pr[óo]xima semana),? (?:n[ao] )?(${SEMANA})(?!\\p{L})`, 'iu'), semanaQueVem],
    [new RegExp(`(?<=(?<!\\p{L})(?:${SEMANA})) que vem(?!\\p{L})`, 'iu'), () => ''],
    [new RegExp(`(?<!\\p{L})(at[ée]) (?:[ao] )?(?:pr[óo]xim[ao] )?(?=(?:dia \\d|\\d{1,2}/\\d|(?:${SEMANA})(?!\\p{L})))`, 'iu'), (_, a) => a + ' '],
    [/(?<!\p{L})(às |as )(uma|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?: horas?)?(?= da (?:manh[ãa]|tarde|noite)(?!\p{L}))/iu, (_, as, n) => as + HORA_ESCRITA[dobrar(n)]],
    [/(?<!\p{L})(às |as (?=\p{L}+(?: horas?| e meia| em ponto|[,.;]|$)))(uma|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?: horas?)?(?!\p{L})/iu, (_, as, n) => as + HORA_ESCRITA[dobrar(n)] + 'h'],
    [/(?<!\p{L})(?:ao |às |as )?meio[- ]dia( e meia)?(?!\p{L})/iu, (_, meia) => (meia ? 'às 12h30' : 'às 12h')],
    [/(\d{1,2})(?:h| horas?)? e meia(?!\p{L})/iu, (_, h) => h + 'h30'],
    [/(\d{1,2}:\d{2}) ?(?:h(?:rs?|s)?|horas)(?!\p{L})/iu, (_, h) => h],
    [/(\d{1,2}h\d{2}) ?min(?:utos)?(?!\p{L})/iu, (_, h) => h],
    [/(?<=(?<!\p{L})[àa]s \d{1,2}) h(?!\p{L})/iu, () => 'h'],
];
const UM_DIA = '(?:(?:segunda|ter[çc]a|quarta|quinta|sexta)s?(?:[- ]feiras?)?|s[áa]bados?|domingos?)', LISTA = new RegExp(`(?<!\\p{L})(?:(?:tod[ao]|n[ao]) )?${UM_DIA}(?:(?:, e|,| e) (?:(?:tod[ao]|n[ao]) )?${UM_DIA}(?!\\p{L}))+${NUMERADAS}`, 'iu');
const retrato = (t) => [t.titulo, t.dia?.getTime(), t.hora?.getTime(), t.noite, t.prazo?.getTime(), t.projeto, t.repete].join('|');
function sugerir(texto) {
    const maiuscula = (s) => (/^\p{Lu}/u.test(texto) ? frase(s) : s), novo = maiuscula(TROCAS.reduce((s, [de, para]) => s.replace(de, para), texto)), lista = novo.match(LISTA);
    if (lista) {
        const sempre = /tod[ao] |[ao]s(?!\p{L})/iu.test(lista[0]), dias = [...new Set(lista[0].match(new RegExp(UM_DIA, 'giu')).map(qual))];
        if (dias.length > 1)
            return dias.map((d) => maiuscula(novo.slice(0, lista.index) + (sempre ? todo(NOMES[d]) : NOMES[d]) + novo.slice(lista.index + lista[0].length)));
    }
    const lida = entender(novo);
    return novo !== texto && (lida.dia || lida.prazo) && retrato(lida) !== retrato(entender(texto)) ? [novo] : null;
}
const bolo = entender('Buscar o bolo sábado às 15h');
{
    const cena = $('.abertura'), cartaz = $('#cartaz-frase'), lido = $('#cartaz-lido');
    $('[data-t=dia] span', lido).textContent = diaCurto(bolo.dia);
    const pronta = () => { cartaz.classList.add('acesa'); cena.classList.add('pronta'); };
    const voar = async () => {
        await Promise.race([document.fonts.ready, espera(1200)]);
        await espera(420);
        const ceu = $('.ceu-manha'), base = ceu.getBoundingClientRect();
        if (base.bottom < 80)
            return pronta();
        cartaz.classList.add('acesa');
        const voos = $$('mark', cartaz).map((m, n) => {
            const de = m.getBoundingClientRect(), alvo = $(`[data-t=${m.dataset.t}] span`, lido).getBoundingClientRect(), tam = parseFloat(getComputedStyle(cartaz).fontSize);
            const c = no('span', 'voa', m.textContent);
            c.setAttribute('aria-hidden', 'true');
            c.style.cssText = `left:${de.left - base.left}px;top:${de.top - base.top}px;font-size:${tam}px`;
            ceu.append(c);
            const fim = `translate(${alvo.left - de.left}px,${alvo.top - de.top - 2}px) scale(${16 / tam})`;
            const a = c.animate([{ transform: 'none', opacity: 1 }, { opacity: 0.9, offset: 0.72 }, { transform: fim, opacity: 0 }], { duration: 820, delay: 130 * n, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' });
            return a.finished.finally(() => c.remove());
        });
        setTimeout(pronta, 760);
        await Promise.allSettled(voos);
    };
    if (calmo)
        pronta();
    else {
        const sol = $('.ceu-manha .o-sol');
        sol.animate([{ transform: 'translateY(42%)' }, { transform: 'none' }], { duration: 1400, easing: 'cubic-bezier(.2,.7,.2,1)' });
        $('.volta', sol).animate([{ strokeDasharray: '0 1' }, { strokeDasharray: '.25 1' }], { duration: 1200, delay: 250, easing: 'ease-out', fill: 'backwards' });
        voar().catch(pronta);
    }
}
const semana = $('#semana');
function mostrarDia(t, minha) {
    const dia = t.dia, seg = somarDias(dia, -((dia.getDay() + 6) % 7)), hoje = inicioDoDia(new Date());
    const mes = frase(new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(dia)) + ' ' + dia.getFullYear();
    semana.replaceChildren(no('p', '', mes), ...['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((l) => no('small', '', l)), ...[0, 1, 2, 3, 4, 5, 6].map((n) => {
        const d = somarDias(seg, n), e = no('span', '', no('i', '', String(d.getDate())));
        e.firstChild.style.fontStyle = 'normal';
        if (mesmoDia(d, hoje))
            e.classList.add('e-hoje');
        if (mesmoDia(d, dia))
            e.classList.add('escolhido');
        if (mesmoDia(d, dia) || n === 1 || n === 3)
            e.classList.add('tem');
        return e;
    }));
    $('[data-v=dia]').textContent = diaLongo(dia);
    $('[data-v=tarefa]').textContent = t.titulo;
    $('[data-v=tarefa-meta]').textContent = etiquetas(t).filter(([, , tipo]) => tipo !== 'dia').map(([, x]) => x).join('\u2002·\u2002') || (minha ? 'Você escreveu esta' : '');
}
mostrarDia(bolo);
{
    const chaves = $$('.chaves button');
    let mexeu = false;
    const ligar = (b, sim) => { b.setAttribute('aria-checked', String(sim)); const e = $(`.evento[data-agenda=${b.dataset.agenda}]`); e.toggleAttribute('data-fora', !sim); e.setAttribute('aria-hidden', String(!sim)); };
    const quadro = $('#agenda'), reservar = () => {
        const todos = $$('.evento', quadro), fora = todos.filter((e) => e.hasAttribute('data-fora'));
        todos.forEach((e) => { e.style.transition = 'none'; });
        quadro.style.minHeight = '';
        fora.forEach((e) => e.removeAttribute('data-fora'));
        const a = quadro.offsetHeight;
        fora.forEach((e) => e.setAttribute('data-fora', ''));
        quadro.style.minHeight = a + 'px';
        void quadro.offsetHeight;
        todos.forEach((e) => { e.style.transition = ''; });
    };
    chaves.forEach((b) => { ligar(b, true); b.addEventListener('click', () => { mexeu = true; ligar(b, b.getAttribute('aria-checked') !== 'true'); }); });
    document.fonts.ready.then(reservar);
    let largura = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== largura) {
        largura = innerWidth;
        reservar();
    } });
    if (!calmo) {
        [1, 2].forEach((n) => ligar(chaves[n], false));
        aoVer(quadro, async () => { for (const n of [1, 2]) {
            await espera(n === 1 ? 800 : 700);
            if (mexeu)
                return;
            ligar(chaves[n], true);
        } }, 0.6);
    }
}
{
    const nova = $('#nova'), campo = $('#campo'), area = $('#nova-leitura'), voz = $('#nova-voz');
    let t = null, inteiro = false, dela = false, escrevendo = 0, avisada = null, bloco = null, calar;
    const crescer = () => { if (CSS.supports('field-sizing', 'content'))
        return; campo.style.height = 'auto'; campo.style.height = campo.scrollHeight + 'px'; };
    const vista = window.visualViewport, noIphone = CSS.supports('-webkit-touch-callout', 'none'), teto = noIphone ? 12 : 62;
    const naPagina = (e) => { let y = 0; for (; e; e = e.offsetParent)
        y += e.offsetTop; return y; }, rolar = (y) => scrollTo({ top: y, behavior: calmo ? 'auto' : 'smooth' });
    const revelar = () => {
        if (!bloco || document.activeElement !== campo)
            return;
        const usar = $('button', bloco), alvo = Math.min(naPagina(usar) + usar.offsetHeight + 14 - (vista?.height ?? innerHeight), naPagina(campo) - teto);
        if (alvo > (innerWidth < 900 ? naPagina(nova) - teto : scrollY))
            rolar(alvo);
    };
    const sugestao = (certas) => {
        const varias = certas.length > 1, usar = no('button', '', varias ? 'Usar a primeira' : 'Usar esta frase');
        usar.type = 'button';
        usar.addEventListener('click', async () => { const x = await escrever((sugerir(entender(campo.value).fonte) ?? certas)[0]); if (x)
            dizer(x); });
        return no('div', 'troca', varias ? 'Cada tarefa tem um dia só. Escreva uma para cada dia:' : 'Nesta versão, o app entende melhor assim:', ...certas.map((c) => no('b', '', '«' + c + '»')), usar);
    };
    const mostrar = (parada = true) => {
        t = entender(campo.value);
        inteiro &&= !!t.fonte;
        const vale = inteiro ? { ...entender(''), titulo: t.fonte, repete: 'nunca' } : t, v = etiquetas(vale);
        const nome = no('p', 'lido-nome', icone('circulo'), no('span', '', vale.titulo || (t.fonte ? 'Falta dizer o quê' : 'Escreva do jeito que você fala')));
        const linha = no('p', 'etiquetas', ...(v.length ? v.map(pastilha) : [Object.assign(pastilha(['caixa', t.fonte ? 'Sem dia. Fica na Entrada' : 'O dia e a hora aparecem aqui', 'sem']), {})]));
        if (!v.length)
            linha.firstChild.classList.add('sem-dia');
        const leu = etiquetas(t).length > 0 && t.titulo, botao = no('button', 'elo', inteiro ? 'Interpretar data e projeto' : 'Manter o texto inteiro');
        botao.type = 'button';
        botao.addEventListener('click', () => { inteiro = !inteiro; mostrar(); $('.elo', area)?.focus({ preventScroll: true }); });
        if (parada || !t.fonte) {
            const certas = inteiro ? null : sugerir(t.fonte);
            bloco = certas && sugestao(certas);
        }
        area.className = 'nova-leitura';
        area.replaceChildren(...(bloco ? [bloco, no('p', 'ele-le', 'Do jeito que está, ele lê:')] : []), nome, linha, ...(leu || bloco || inteiro ? [botao] : []));
        if (parada)
            revelar();
        return vale;
    };
    const dizer = (vale) => { const troca = $('.troca b', area); voz.textContent = vale.titulo ? vale.titulo + '. ' + (etiquetas(vale).map(([, x]) => x).join(', ') || 'Sem dia. Fica na Entrada') + '.' + (troca ? ' O app entende melhor assim: ' + troca.textContent : '') : ''; };
    const escrever = async (texto) => {
        const vez = ++escrevendo;
        inteiro = false;
        bloco = null;
        clearTimeout(calar);
        if (calmo) {
            campo.value = texto;
            crescer();
            return mostrar();
        }
        for (let i = 1; i <= texto.length; i++) {
            if (vez !== escrevendo)
                return null;
            campo.value = texto.slice(0, i);
            crescer();
            mostrar(false);
            await espera(texto[i - 1] === ' ' ? 60 : 30);
        }
        return mostrar();
    };
    campo.addEventListener('focus', () => { escrevendo++; if (!dela) {
        dela = true;
        campo.value = '';
        inteiro = false;
        crescer();
        mostrar();
    } });
    campo.addEventListener('input', () => { dela = true; if (/\n/.test(campo.value))
        campo.value = campo.value.replace(/\s*\n\s*/g, ' '); crescer(); mostrar(false); clearTimeout(calar); calar = setTimeout(() => dizer(mostrar()), 600); });
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        nova.requestSubmit();
    } });
    $$('.exemplos button').forEach((b) => b.addEventListener('click', async () => { dela = true; const vale = await escrever(b.dataset.frase); if (vale)
        dizer(vale); }));
    const desfazer = () => { mostrarDia(bolo); $('[data-v=ultima]').textContent = '«Buscar o bolo»'; $('[data-v=segredo]').textContent = 'Esta página não usa cookie nem medição de visitas.'; };
    nova.addEventListener('submit', (e) => {
        e.preventDefault();
        escrevendo++;
        clearTimeout(calar);
        const vale = mostrar();
        if (!vale.titulo) {
            campo.focus();
            voz.textContent = 'Escreva o que você quer fazer.';
            return;
        }
        if (bloco && avisada !== t.fonte) {
            avisada = t.fonte;
            bloco.classList.add('chamar');
            $('button', bloco).focus({ preventScroll: true });
            voz.textContent = 'O app entende melhor a frase sugerida. Use essa frase, mantenha o texto inteiro ou toque em Adicionar de novo.';
            return;
        }
        const escrita = campo.value, eraInteiro = inteiro;
        dela = true;
        campo.blur();
        campo.value = '';
        inteiro = false;
        bloco = null;
        crescer();
        const quando = [vale.dia && (['Hoje', 'Amanhã'].includes(nomeDoDia(vale.dia)) ? nomeDoDia(vale.dia).toLowerCase() : diaLongo(vale.dia).toLowerCase()), vale.hora && 'às ' + relogio(vale.hora)].filter(Boolean).join(', ');
        const onde = vale.dia ? `«${vale.titulo}» ficou para ${quando}.` : vale.prazo ? `«${vale.titulo}» ficou na Entrada, com prazo: ${amigavel(vale.prazo).toLowerCase()}. No dia do prazo, aparece em Hoje.` : `«${vale.titulo}» ficou na Entrada, até você escolher um dia.`;
        const volta = no('button', 'elo', 'Desfazer');
        volta.type = 'button';
        volta.addEventListener('click', () => { desfazer(); campo.value = escrita; inteiro = eraInteiro; crescer(); mostrar(); campo.focus(); });
        const links = no('div', '', volta);
        if (vale.dia) {
            mostrarDia(vale, true);
            const a = no('a', 'elo', 'Ver no dia, com as agendas');
            a.href = '#dia-de-exemplo';
            links.prepend(a);
        }
        else
            mostrarDia(bolo);
        const aviso = vale.hora ? [no('p', '', 'Quer que o iPhone avise? No app, ligue «Avisar na hora».')] : [];
        area.className = 'nova-leitura guardada';
        area.replaceChildren(no('strong', '', icone('feito'), 'Tarefa adicionada'), no('p', '', onde), ...aviso, links);
        voz.textContent = 'Tarefa adicionada. ' + onde;
        $('[data-v=ultima]').textContent = `«${vale.titulo}»`;
        $('[data-v=segredo]').textContent = 'Esta página não usa cookie nem medição de visitas, e o que você escreveu lá em cima não saiu daqui.';
    });
    mostrar();
    crescer();
    const travar = () => { if (dela)
        return; area.style.minHeight = ''; area.style.minHeight = area.offsetHeight + 'px'; };
    document.fonts.ready.then(travar);
    let larg = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== larg) {
        larg = innerWidth;
        if (dela)
            area.style.minHeight = '';
        else
            travar();
    } });
    aoVer(nova, () => { if (!dela && !calmo)
        escrever('Natação toda terça às 14h'); }, 0.7);
    campo.addEventListener('focus', () => { if (innerWidth < 900)
        setTimeout(() => { if (document.activeElement === campo)
            rolar(naPagina(nova) - teto); }, 320); });
    if (noIphone)
        campo.addEventListener('blur', () => { const y = scrollY; setTimeout(() => { const topo = naPagina(nova); if (innerWidth < 900 && document.activeElement !== campo && Math.abs(scrollY - y) < 3 && y > topo - 62 && y < topo + 130)
            rolar(topo - 62); }, 380); });
}
{
    const telas = $('.telas'), ajustar = () => { if (telas.scrollWidth > telas.clientWidth + 4)
        telas.tabIndex = 0;
    else
        telas.removeAttribute('tabindex'); };
    ajustar();
    addEventListener('resize', ajustar);
}
{
    const linhas = $$('.riscos li');
    aoVer($('.riscos'), async () => { for (const l of linhas) {
        l.classList.add('feito');
        if (!calmo)
            await espera(420);
    } }, 0.45);
}
{
    const cena = $('#tarde'), caixas = $$('.dodia input'), sub = $('[data-v=faltam]'), anel = $('.dodia .anel'), conta = $('[data-v=anel]'), pilula = $('.desfazer'), [antes, depois] = $$('#t-tarde span'), convite = $('#tarde-convite');
    let ultima = null, sumir;
    const fechar = () => { if (pilula.contains(document.activeElement)) {
        sumir = setTimeout(fechar, 2000);
        return;
    } pilula.hidden = true; };
    const pintar = () => {
        const n = caixas.filter((c) => c.checked).length, falta = caixas.length - n, fim = falta === 0;
        cena.dataset.hora = String(n);
        sub.textContent = fim ? 'Tudo em dia' : falta === 1 ? 'Resta uma tarefa' : falta + ' tarefas pendentes';
        $('.volta', anel).style.strokeDasharray = `${3 + n} 6`;
        conta.textContent = `${3 + n}/6`;
        anel.setAttribute('aria-label', `${3 + n} de 6 concluídas`);
        $('[data-v=feitas]').textContent = String(3 + n);
        caixas.forEach((c) => $('use', c.parentElement).setAttribute('href', c.checked ? '#i-feito' : '#i-circulo'));
        antes.toggleAttribute('aria-hidden', fim);
        if (fim)
            antes.setAttribute('aria-hidden', 'true');
        depois.setAttribute('aria-hidden', String(!fim));
        convite.textContent = fim ? 'Dia terminado. Pode descansar.' : n ? (falta === 1 ? 'Falta uma.' : 'Faltam duas.') : 'Marque as três tarefas.';
    };
    const avisar = (c) => { ultima = c; $('span', pilula).textContent = c.checked ? 'Tarefa concluída' : 'Tarefa reaberta'; pilula.hidden = false; clearTimeout(sumir); sumir = setTimeout(fechar, 6000); $('#tarde-voz').textContent = (c.checked ? 'Tarefa concluída. ' : 'Tarefa reaberta. ') + convite.textContent; };
    caixas.forEach((c) => c.addEventListener('change', () => { pintar(); avisar(c); }));
    $('button', pilula).addEventListener('click', () => { if (ultima) {
        ultima.checked = !ultima.checked;
        pintar();
        ultima.focus({ preventScroll: true });
    } pilula.hidden = true; });
    pintar();
    const ceu = $('.ceu-tarde'), cartao = $('.dodia'), pousar = () => { if (innerWidth < 640)
        cena.style.setProperty('--altura', Math.round(ceu.getBoundingClientRect().bottom - cartao.getBoundingClientRect().top - 82) + 'px');
    else
        cena.style.removeProperty('--altura'); };
    pousar();
    new ResizeObserver(pousar).observe(cartao);
}
aoVer($('.conta'), () => $('.preco-grade').classList.add('fechado'), 0.45);
{
    const abrir = (h) => { const r = h.length > 1 && document.getElementById(h.slice(1)), d = r && r.closest('details'); if (d) {
        d.open = true;
        r.scrollIntoView({ block: 'center', behavior: calmo ? 'auto' : 'smooth' });
    } };
    document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a && document.getElementById(a.hash.slice(1))?.closest('details')) {
        e.preventDefault();
        history.replaceState(null, '', a.hash);
        abrir(a.hash);
    } });
    abrir(location.hash);
}
{
    const nascida = new Date();
    let tocou = false;
    $('#campo').addEventListener('focus', () => { tocou = true; });
    const conferir = () => { if (!document.hidden && !tocou && !mesmoDia(new Date(), nascida))
        location.reload(); };
    document.addEventListener('visibilitychange', conferir);
    addEventListener('pageshow', conferir);
}
document.documentElement.dataset.pronta = '1';
