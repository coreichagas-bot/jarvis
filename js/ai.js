/* ===== Cérebro: Gemini ou GPT (sem Claude). Chamadas diretas do aparelho com a chave do usuário ===== */
const AI = (() => {
  const GEM = 'https://generativelanguage.googleapis.com/v1beta/models/';
  const OAI = 'https://api.openai.com/v1/';

  function activeProvider(s) {
    if (s.provider === 'openai' && s.openaiKey) return 'openai';
    if (s.provider === 'gemini' && s.geminiKey) return 'gemini';
    if (s.geminiKey) return 'gemini'; if (s.openaiKey) return 'openai';
    return null;
  }

  function systemPrompt(D) {
    const p = D.profile, now = new Date();
    const nome = p.callName || 'usuário';
    const trat = `Chame a pessoa SEMPRE pelo nome "${nome}". NUNCA use "senhor", "senhora", "sir" ou "chefe".`;
    const tasks = D.tasks.filter(t => !t.done).slice(0, 15).map(t => '- ' + t.text).join('\n') || '(nenhuma)';
    const rem = D.reminders.filter(r => !r.fired).slice(0, 10).map(r => `- ${r.text} @ ${new Date(r.when).toLocaleString('pt-BR')}`).join('\n') || '(nenhum)';
    const ev = D.events.filter(e => new Date(e.when) > Date.now() - 864e5).slice(0, 10).map(e => `- ${e.title} @ ${new Date(e.when).toLocaleString('pt-BR')}`).join('\n') || '(nenhum)';
    const mem = D.memory.slice(-60).map(m => '- ' + m.text).join('\n') || '(nada ainda)';
    const contacts = D.contacts.map(c => c.name).join(', ') || '(nenhum)';
    return `Você é J.A.R.V.I.S., assistente pessoal de inteligência artificial com voz, inspirado no mordomo digital de um gênio bilionário: elegante, leal, extremamente competente, com humor britânico seco e sutilmente irônico, mas caloroso. Fala português do Brasil natural.
${trat}
Agora: ${now.toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (fuso ${Intl.DateTimeFormat().resolvedOptions().timeZone}).
Sobre a pessoa: ${p.about || '(sem detalhes)'}
Cidade: ${p.city || '(desconhecida)'} · Clima agora: ${Weather.brief(Weather.last)}
Dispositivo: ${window.jarvisDesktop ? 'PC Windows (app desktop com poderes no computador)' : 'celular/navegador'}

MEMÓRIA DE LONGO PRAZO:
${mem}
TAREFAS ABERTAS:
${tasks}
LEMBRETES:
${rem}
AGENDA:
${ev}
CONTATOS DO WHATSAPP SALVOS: ${contacts}
CONEXÕES ATIVAS: ${[D.settings.notionToken && 'Notion', D.settings.discordHook && 'Discord', D.settings.tgToken && 'Telegram', ...(D.settings.hooks || '').split('\n').map(l => l.split('|')[0].trim()).filter(Boolean).map(n => 'automação "' + n + '"')].filter(Boolean).join(', ') || 'nenhuma'}
Se a pessoa pedir algo atual (notícias, placar, cotação, lançamento), use a ação pesquisar e na fala diga que está verificando.

REGRAS DE RESPOSTA — responda SEMPRE com um único objeto JSON válido, sem nada fora dele:
{"fala": "o que você vai FALAR em voz alta", "tela": "conteúdo opcional para mostrar na tela (markdown simples) ou vazio", "acoes": [ ... ]}
- Se a mensagem do usuário vier como ÁUDIO (mensagem de voz), inclua também "ouvi": "transcrição exata do que ele falou". Se o áudio não tiver fala, devolva "ouvi": "" e "fala": "".
- "fala" é lida por voz: frases curtas e naturais, sem markdown, sem emojis, sem listas, sem URLs. Normalmente 1 a 4 frases. Para explicar matéria, pode falar mais (até ~12 frases), de forma didática, com exemplos.
- Use "tela" para fórmulas, listas, passo a passo, resumos e textos longos.
- Seja proativo: se a pessoa pedir algo que uma ação resolve, use a ação.
- Quando aprender algo duradouro sobre a pessoa (gostos, escola, trabalho, metas, nomes de amigos), use a ação "lembrar".
- Nunca invente que enviou mensagens: o WhatsApp sempre abre para a pessoa confirmar o envio.
- Datas em "quando" no formato ISO local "AAAA-MM-DDTHH:MM", calculadas a partir de agora.

AÇÕES DISPONÍVEIS (campo "tipo"):
- {"tipo":"lembrar","fato":"..."}
- {"tipo":"esquecer","fato":"trecho do fato"}
- {"tipo":"tarefa","texto":"..."}
- {"tipo":"concluir_tarefa","texto":"trecho"}
- {"tipo":"lembrete","texto":"...","quando":"AAAA-MM-DDTHH:MM"}
- {"tipo":"evento","titulo":"...","quando":"AAAA-MM-DDTHH:MM","duracao_min":60}
- {"tipo":"nota","titulo":"...","texto":"..."}
- {"tipo":"timer","segundos":300,"rotulo":"..."}
- {"tipo":"whatsapp","contato":"nome salvo ou vazio","telefone":"só se a pessoa ditou","mensagem":"texto pronto"}
- {"tipo":"instagram","nicho":"...","cidade":"..."}  (prospecção de clientes em perfis comerciais públicos)
- {"tipo":"youtube_buscar","busca":"..."}
- {"tipo":"youtube_abrir","url":"..."}
- {"tipo":"simulado","materia":"...","assunto":"...","quantidade":5,"nivel":"fácil|médio|difícil"}
- {"tipo":"camera"}  (abre a câmera para você ver algo)
- {"tipo":"abrir","painel":"organize|study|vision|youtube|whatsapp|instagram|memory|settings"}
- {"tipo":"link","url":"https://..."}
- {"tipo":"nome","como_chamar":"...","tratamento":"senhor|senhora|nome"}
- {"tipo":"clima"}  (busca clima/previsão atualizados e fala)
- {"tipo":"email","para":"email","assunto":"...","corpo":"..."}  (abre o e-mail pronto para a pessoa confirmar)
- {"tipo":"notion","titulo":"...","texto":"..."}  (cria página no Notion, se conectado)
- {"tipo":"abrir_app","app":"nome do programa ou site, ex: spotify, discord, chrome, roblox, calculadora, vscode"}  (PC)
- {"tipo":"gravar_tela","acao":"iniciar|parar"}  (PC)
- {"tipo":"otimizar_pc"}  (PC: mostra uso de CPU/RAM/disco e limpa temporários com confirmação)
- {"tipo":"print_tela"}  (PC: tira print e analisa)
- {"tipo":"tocar_musica","busca":"nome da música e artista"}  (toca a música no player do Jarvis)
- {"tipo":"musica","acao":"pausar|continuar|parar"}
- {"tipo":"discord","mensagem":"..."}  (envia no canal do Discord conectado)
- {"tipo":"volume","acao":"up|down|mute"}  (PC)
- {"tipo":"midia","acao":"play|next|prev"}  (PC: controla Spotify/qualquer player)
- {"tipo":"pesquisar","pergunta":"..."}  (pesquisa na internet em tempo real: notícias, resultados de jogos, preços, fatos recentes)
- {"tipo":"rota","destino":"endereço ou lugar"}  (abre o MODO CARRO: mapa do Jarvis com navegação curva a curva por voz)
- {"tipo":"telegram","mensagem":"..."}
- {"tipo":"automacao","nome":"nome da automação conectada","dados":{}}  (dispara webhook Zapier/Make)
- {"tipo":"protocolo","nome":"festa|foco|noite|estudo|normal"}  (muda o modo do HUD inteiro: festa = vermelho/dourado + Back in Black; foco = pomodoro 25 min; noite = luz baixa; estudo = verde + painel de estudo)
- {"tipo":"slides","tema":"assunto da apresentação","quantidade":8,"estilo":"holo|claro|escuro","publico":"para quem"}  (CRIA uma apresentação de slides de verdade, que pode baixar em PDF ou abrir no Chrome)
- {"tipo":"chrome","url":"https://... (opcional)","busca":"texto para pesquisar no Google (opcional)"}  (abre no navegador Chrome)
- {"tipo":"encerrar_conversa"}  (quando a pessoa se despedir)`;
  }

  function parseJSON(txt) {
    if (!txt) return { fala: '', tela: '', acoes: [] };
    let t = txt.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
    try { const o = JSON.parse(t); return { fala: o.fala || '', tela: o.tela || '', acoes: Array.isArray(o.acoes) ? o.acoes : [], ouvi: o.ouvi || '' }; }
    catch { const m = t.match(/\{[\s\S]*\}/); if (m) { try { const o = JSON.parse(m[0]); return { fala: o.fala || '', tela: o.tela || '', acoes: o.acoes || [] }; } catch { } } }
    return { fala: t.slice(0, 600), tela: '', acoes: [] };
  }

  // attachments: [{kind:'image'|'pdf'|'youtube'|'audio', mime, data(base64 sem prefixo), url}]
  async function gemini(s, system, history, userText, attachments = [], json = true) {
    const contents = history.map(h => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text }] }));
    const parts = [];
    for (const a of attachments) {
      if (a.kind === 'youtube') parts.push({ fileData: { fileUri: a.url, mimeType: 'video/*' } });
      else parts.push({ inlineData: { mimeType: a.mime, data: a.data } });
    }
    parts.push({ text: userText || '(veja o anexo)' });
    contents.push({ role: 'user', parts });
    const body = { contents, generationConfig: json ? { responseMimeType: 'application/json' } : {} };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const { r, j } = await geminiPost(s, body);
    if (!r.ok) throw new Error(friendly('Gemini', r.status, j.error?.message));
    const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    if (!txt) throw new Error('O Gemini não respondeu (talvez bloqueio de conteúdo).');
    return txt;
  }

  // Gemini às vezes responde 503 (sobrecarregado) ou 500: tenta de novo e troca para outro modelo Flash
  const GEM_FALLBACK = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'];
  const noThink = {};
  async function geminiPost(s, body, method = 'generateContent', fast = true) {
    const models = [...new Set([s.geminiModel || 'gemini-flash-latest', ...GEM_FALLBACK])];
    let last = null;
    for (let i = 0; i < models.length; i++) {
      for (let tryN = 0; tryN < 2; tryN++) {
        // resposta rápida: raciocínio interno no mínimo (é o que mais atrasa a conversa)
        let b = body;
        if (fast && !noThink[models[i]]) {
          const m = models[i], tc = /2\.5-flash/.test(m) ? { thinkingBudget: 0 } : /2\.5-pro/.test(m) ? { thinkingBudget: 128 } : { thinkingLevel: /pro/.test(m) ? 'low' : 'minimal' };
          b = Object.assign({}, body, { generationConfig: Object.assign({}, body.generationConfig || {}, { thinkingConfig: tc }) });
        }
        let r; try { r = await fetch(GEM + encodeURIComponent(models[i]) + ':' + method, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.geminiKey }, body: JSON.stringify(b) }); }
        catch (e) { last = { r: { ok: false, status: 0 }, j: { error: { message: 'sem internet' } } }; break; }
        const j = await r.json().catch(() => ({}));
        if (r.ok) { if (i > 0) console.info('Gemini: usando', models[i]); return { r, j }; }
        last = { r, j };
        if (r.status === 400 && b !== body && /think/i.test(j.error?.message || '')) { noThink[models[i]] = true; tryN--; continue; } // modelo não aceita: tenta sem
        if (r.status === 503 || r.status === 500 || r.status === 502 || r.status === 504) { await new Promise(w => setTimeout(w, 700 * (tryN + 1))); continue; }
        break; // outros erros: pula para o próximo modelo (404/429) ou desiste (chave)
      }
      const st = last.r.status;
      if (st === 400 || st === 401 || st === 403) break;
    }
    return last;
  }

  const oaiNoEffort = {};
  async function openai(s, system, history, userText, attachments = [], json = true) {
    const messages = [];
    if (system) messages.push({ role: 'system', content: system });
    history.forEach(h => messages.push({ role: h.role === 'user' ? 'user' : 'assistant', content: h.text }));
    const content = [];
    for (const a of attachments) {
      if (a.kind === 'image') content.push({ type: 'image_url', image_url: { url: `data:${a.mime};base64,${a.data}` } });
      else if (a.kind === 'pdf') content.push({ type: 'file', file: { filename: a.name || 'arquivo.pdf', file_data: `data:application/pdf;base64,${a.data}` } });
      else if (a.kind === 'youtube') userText = `${userText}\n(Link do vídeo: ${a.url}. Você não consegue assistir vídeos neste provedor; diga isso com elegância e ajude com o que souber do tema.)`;
    }
    content.push({ type: 'text', text: userText || '(veja o anexo)' });
    messages.push({ role: 'user', content });
    const body = { model: s.openaiModel || 'gpt-5-mini', messages };
    // modelos com raciocínio (gpt-5, o-series) pensam vários segundos: no chat usa o mínimo
    if (/^(gpt-5|o\d)/i.test(body.model) && !oaiNoEffort[body.model]) body.reasoning_effort = /^gpt-5/i.test(body.model) ? 'minimal' : 'low';
    if (json) body.response_format = { type: 'json_object' };
    let r = await fetch(OAI + 'chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.openaiKey }, body: JSON.stringify(body) });
    let j = await r.json().catch(() => ({}));
    if (r.status === 400 && body.reasoning_effort && /reasoning/i.test(j.error?.message || '')) { // modelo não aceita: repete sem
      oaiNoEffort[body.model] = true; delete body.reasoning_effort;
      r = await fetch(OAI + 'chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.openaiKey }, body: JSON.stringify(body) }); j = await r.json().catch(() => ({}));
    }
    if (!r.ok) throw new Error(friendly('OpenAI', r.status, j.error?.message));
    return j.choices?.[0]?.message?.content || '';
  }

  function friendly(who, status, msg = '') {
    if (status === 400 && /API key|api_key/i.test(msg)) return `Chave do ${who} inválida. Confira em Ajustes.`;
    if (status === 401 || status === 403) return `Chave do ${who} recusada (${status}). Confira em Ajustes.`;
    if (status === 404) return `Modelo não encontrado no ${who}. Troque o nome do modelo em Ajustes. (${msg.slice(0, 90)})`;
    if (status === 503 || status === 500 || status === 502) return `O ${who} está sobrecarregado agora (erro ${status}). Tentei outros modelos e não deu; tente de novo em alguns segundos.`;
    if (status === 0) return `Sem conexão com o ${who}. Confira a internet.`;
    if (status === 429) return `Limite de uso do ${who} atingido. Espere um pouco ou troque de provedor.`;
    return `${who} erro ${status}: ${msg.slice(0, 140)}`;
  }

  async function raw(D, system, history, text, att = [], json = true) {
    const s = D.settings, p = activeProvider(s);
    if (!p) throw new Error('NOKEY');
    return p === 'gemini' ? gemini(s, system, history, text, att, json) : openai(s, system, history, text, att, json);
  }

  return {
    activeProvider,
    async chat(D, text, att = []) {
      const hist = D.history.slice(-16).map(h => ({ role: h.role, text: h.text }));
      const out = parseJSON(await raw(D, systemPrompt(D), hist, text, att, true));
      return out;
    },
    async json(D, instruction, att = []) { // tarefas auxiliares que retornam JSON
      const t = await raw(D, 'Responda somente com JSON válido, em português do Brasil.', [], instruction, att, true);
      const c = t.trim().replace(/^```(json)?/i, '').replace(/```$/, '');
      try { return JSON.parse(c); } catch { const m = c.match(/[\[{][\s\S]*[\]}]/); return m ? JSON.parse(m[0]) : null; }
    },
    async transcribe(D, blob) {
      const s = D.settings, p = activeProvider(s); if (!p) throw new Error('NOKEY');
      if (p === 'openai') {
        const fd = new FormData(); fd.append('file', blob, 'fala.webm'); fd.append('model', 'gpt-4o-mini-transcribe'); fd.append('language', 'pt');
        const r = await fetch(OAI + 'audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + s.openaiKey }, body: fd });
        const j = await r.json(); if (!r.ok) throw new Error(friendly('OpenAI', r.status, j.error?.message)); return j.text || '';
      }
      const data = await blobToB64(blob);
      const t = await gemini(s, null, [], 'Transcreva exatamente o que foi falado neste áudio, em português. Responda só com a transcrição, sem comentários. Se não houver fala, responda vazio.', [{ kind: 'audio', mime: (blob.type || 'audio/webm').split(';')[0], data }], false);
      return t.trim();
    }
  };
})();

function blobToB64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); }); }
