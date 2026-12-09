(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const unique = values => [...new Set(values)];
  const practices = [...(window.practicesA || []), ...(window.practicesB || []), ...(window.practicesExtra || [])];
  const dossier = window.labDossier || {};
  const equipment = window.labEquipment;
  const zones = {overview:'Vista general',bench:'Poiata',storage:'Magatzem',wash:'Neteja',optics:'Òptica',analysis:'Anàlisi',samples:'Mostres'};
  const doors = ['fridge','storage','autoclave','centrifuge','hood','gel'];
  const cold = unique(['Simulant de sang amb EDTA','Simulant d’orina','Gel d’agarosa submergit en TAE','Controls i patrons refrigerats simulats','Mostra sèrum simulada','Mostra plasma simulada',...practices.flatMap(p => p.cold || [])]);
  const stock = unique(practices.flatMap(p => p.materials).filter(x => !cold.includes(x))).sort((a,b) => a.localeCompare(b,'ca'));
  const storageKey = 'laboratori-clinic-3d-v1';
  const empty = () => ({current:1,records:{},notes:{},photos:{},ratings:{},bag:[],freeLog:[],freeNotes:'',freePhotos:[]});
  let state = empty();
  try { const saved = JSON.parse(localStorage.getItem(storageKey)); if (saved) state = {...state,...saved}; } catch {}
  const save = () => {
    try { localStorage.setItem(storageKey,JSON.stringify(state)); }
    catch { toast('S’ha esgotat l’espai del navegador. Pots exportar el quadern.'); }
  };

  let current = practices.find(p => p.id === state.current) || practices[0];
  let tab = 'guide', mode = 'guided', zone = 'overview', selected = '';
  let scene, freeUI, toastTimer, freeNoticeTimer, choice = -1, feedback, handoff = false, transfers = 0;
  const opening = {};
  const device = Object.fromEntries(Object.entries(equipment).map(([id,e]) => [id,Object.fromEntries(Object.entries(e[4]).map(([key,f]) => [key,f.initial]))]));
  const outputs = {};
  const stationTools = new Set(['balance','microscope','ph','spec','gel','autoclave','hood','sink','tray','waste','mannequin']);
  let stationEvidence = {key:null, readings:new Set(), count:0};
  const panel = $('#panel');
  const dialog = $('#modal');
  const records = () => state.records[current.id] || [];
  const step = () => current.steps[records().length];
  const action = (name,label,css = 'secondary') => '<button class="' + css + '" type="button" data-action="' + name + '">' + escape(label) + '</button>';
  const list = values => '<ul>' + values.map(value => '<li>' + escape(value) + '</li>').join('') + '</ul>';
  const renderDyeSwatches = () => '<div class="swatches" aria-label="Bandes de colorants">' + ['#19658d','#9e254d','#c44e88','#25936c','#634195'].map(color => '<span style="background:' + color + '"></span>').join('') + '</div>';

  function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { element.hidden = true; },3800);
  }

  function showModal(title,content) {
    if (document.pointerLockElement === $('#scene')) document.exitPointerLock();
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = content;
    if (!dialog.open) dialog.showModal();
    $('#modal-body').scrollTop = 0;
  }

  function setView(id) {
    const equipmentName = equipment[id]?.[0];
    zone = equipment[id]?.[1] || id;
    $('#view-label').textContent = equipmentName || zones[zone];
    scene?.focus(id);
    renderZones();
  }

  function renderZones() {
    $('#zones').innerHTML = Object.entries(zones).map(([id,title]) => '<button class="zone' + (id === zone ? ' active' : '') + '" data-zone="' + id + '" type="button" aria-pressed="' + (id === zone) + '">' + title + '</button>').join('');
  }

  function markerUpdate() {
    const marker = $('.marker');
    if (marker && scene?.project) {
      const p = scene.project(marker.dataset.tool);
      marker.hidden = !p?.visible || p.y < 58;
      if (p?.visible) {
        marker.style.left = p.x + 'px';
        marker.style.top = p.y + 'px';
      }
    }
    requestAnimationFrame(markerUpdate);
  }

  function setMarker(tool) {
    selected = tool || '';
    scene?.highlight(selected);
    $('#markers').innerHTML = selected && scene?.project && mode === 'guided' ? '<button type="button" class="marker" data-tool="' + selected + '" aria-label="Selecciona ' + escape(equipment[selected][0]) + '">' + escape(equipment[selected][0]) + '</button>' : '';
  }

  function progress() {
    const completed = practices.filter(p => (state.records[p.id]?.length || 0) >= p.steps.length).length;
    $('#total').max = practices.length;
    $('#total').value = completed;
    $('#practice-count').textContent = practices.length;
    $('#total-label').textContent = completed + ' de ' + practices.length + ' pràctiques';
    $('#stock-count').textContent = state.bag.length ? '· ' + state.bag.length : '';
  }

  function renderPractices() {
    const mobile = $('#mobile-practice');
    if (!mobile.options.length) {
      mobile.innerHTML = practices.map(p => '<option value="' + p.id + '">' + p.id + '. ' + escape(p.title) + '</option>').join('');
    }
    mobile.value = current.id;
    const query = norm($('#search').value.trim());
    const available = practices.filter(p => norm(String(p.id).padStart(2,'0') + ' ' + p.title).includes(query));
    $('#practices').innerHTML = available.map((p,index) => {
      const active = p === current;
      const complete = (state.records[p.id] || []).length === p.steps.length;
      const extra = p.id > 17;
      const heading = index === 0 || (extra && available[index-1].id <= 17) ? '<h3 class="practice-group">' + (extra ? 'Reptes d’ampliació' : 'Dossier') + '</h3>' : '';
      return heading + '<button type="button" class="practice' + (active ? ' active' : '') + '" data-practice="' + p.id + '" aria-current="' + active + '"><span class="practice-id">' + String(p.id).padStart(2,'0') + '</span><span>' + escape(p.title) + '</span><span class="tick" aria-label="' + (complete ? 'Completada' : '') + '">' + (complete ? '✓' : '') + '</span></button>';
    }).join('') || '<p class="feedback">Cap pràctica coincideix amb la cerca.</p>';
    progress();
  }

  function renderPanel() {
    $$('[data-tab]').forEach(button => button.setAttribute('aria-current',String(tab === button.dataset.tab)));
    panel.innerHTML = tab === 'guide' ? guideMarkup() : tab === 'equipment' ? equipmentMarkup() : inventoryMarkup();
    const plot = $('#result-plot',panel);
    if (plot) drawPlot(plot,records().at(-1));
    renderImmersiveGuide();
  }

  function switchTab(next) {
    tab = next;
    renderPanel();
    panel.scrollTop = 0;
  }

  function choosePractice(id) {
    current = practices.find(p => p.id === id);
    if (!current) return;
    state.current = id;
    feedback = null; handoff = false; choice = -1; transfers = 0;
    stationEvidence={key:null,readings:new Set(),count:0};
    $('#scope-live').hidden=true;
    setMode(mode === 'guided3d' ? 'guided3d' : 'guided');
    $('#source').textContent = current.id > 17 ? 'Fitxa del repte' : 'Consulta el dossier';
    switchTab('guide');
    renderPractices();
    save();
  }

  function renderMaterials() {
    return '<details class="details"><summary>Material de la pràctica (' + current.materials.length + ')</summary>' + list(current.materials) + '</details>';
  }

  function guideMarkup() {
    const previous = records();
    const length = current.steps.length;
    const s = step();
    const intro = '<div class="eyebrow">' + (current.id > 17 ? 'Ampliació ' : 'Pràctica ') + current.id + '</div><h2>' + escape(current.title) + '</h2><p>' + escape(current.intro) + '</p>';
    const feedbackMarkup = feedback ? '<div class="feedback' + (feedback.bad ? ' bad' : '') + '" role="status">' + escape(feedback.text) + '</div>' : '';
    let control = '';
    if (handoff || (!s && previous.length)) {
      const last = previous[previous.length-1];
      control = '<article class="card"><span class="tag">Fet · Pas ' + previous.length + '</span><h3>' + escape(last.label) + '</h3><div class="feedback">' + escape(last.result) + '</div>' + renderSupplement(last) + '<div class="actions">' +
        (s ? action('next','Pas següent','primary') : action('notebook','Anar al quadern','primary') + (current.id < practices.length ? action('next-practice','Pràctica següent') : '')) +
        (last.effect === 'capture' ? action('photo','Desa una captura') : '') + action('theory','Teoria') + (last.tool === 'microscope' ? action('scope','Mira pel microscopi') : '') + '</div></article>';
    } else if (s) {
      const options = (s.options || []).map((value,index) => '<label class="choice"><input type="radio" name="answer" value="' + index + '"' + (index === choice ? ' checked' : '') + '><span>' + escape(value) + '</span></label>').join('');
      control = '<article class="card"><button type="button" class="text-button" data-equipment="' + s.tool + '">' + escape(equipment[s.tool][0]) + '</button><h3>' + escape(s.verb) + '</h3><p>' + escape(s.hint) + '</p>' +
        (options ? '<div class="choices" role="group" aria-label="Configuració del pas">' + options + '</div>' : '') + feedbackMarkup +
        '<div class="actions">' + action('execute', 'Executa el pas', 'primary') + action('locate','Enfoca l’equip') + action('theory','Teoria') + '</div></article>';
    }
    const segments = current.steps.map((_,i) => '<span class="' + (i < previous.length ? 'past' : i === previous.length ? 'current' : '') + '"></span>').join('');
    return intro + '<div class="step-meta"><span>' + (s ? 'Procediment experimental' : 'Pràctica acabada') + '</span><span>' + previous.length + ' / ' + length + '</span></div><div class="segmented" aria-hidden="true">' + segments + '</div>' + control + renderMaterials() +
      (previous.length ? '<details class="details"><summary>Registre (' + previous.length + ')</summary>' + list(previous.map(r => r.label + ' · ' + r.result)) + '</details>' : '') +
      (current.note ? '<details class="details"><summary>Notes del dossier</summary><p>' + escape(current.note) + '</p></details>' : '');
  }

  function renderSupplement(record) {
    if (record.effect === 'runGel') return renderDyeSwatches() + list(record.data || []);
    if (record.effect === 'spin') return '<div class="fractions" aria-label="Representació dels dos tubs centrifugats"><span class="fraction blood" title="Sang simulada amb EDTA"></span><span class="fraction urine" title="Orina simulada"></span></div>' + list(record.data || []);
    if (record.effect === 'curve') return '<canvas id="result-plot" width="600" height="340" aria-label="Gràfic de les dades simulades"></canvas><details class="details"><summary>Taula de dades</summary>' + list(record.data || []) + '</details>';
    if (record.effect === 'dilute') return '<div class="swatches" aria-label="Intensitat de la dilució">' + [.94,.77,.57,.40,.25,.13,.06,.02].map(alpha => '<span style="background:rgba(31,117,166,' + alpha + ')"></span>').join('') + '</div>';
    if (!record.data?.length) return '';
    return '<details class="details" open><summary>Dades simulades</summary>' + list(record.data) + '</details>';
  }

  function produceData(s) {
    if (current.id === 16 && s.effect === 'spectrum') {
      const wavelength = s.verb.match(/\d{3}/)?.[0] || 660;
      return ['Blau de metilè','Cristall violeta','Fucsina àcida','Verd malaquita'].map(dye => {
        const {absorbance,transmittance} = window.labSpectrum(dye,wavelength,.1);
        return dye + ' · ' + absorbance.toFixed(3) + ' A · ' + transmittance.toFixed(1) + ' %T';
      });
    }
    if (current.id === 16 && s.effect === 'curve') return [1,.8,.6,.4,.2,.1].map(concentration => concentration.toFixed(2) + ' mg/ml · ' + window.labSpectrum('Blau de metilè',660,concentration).absorbance.toFixed(3) + ' A');
    if (current.id === 16 && s.effect === 'read') return ['Mostra problema · 0,506 A · 660 nm','Recta virtual: A = 1,100 × C + 0,000 · R² = 1,000'];
    if (current.id === 15 && s.effect === 'read') return ['Tampó fosfat · pH 7,21','Aigua destil·lada · pH 7,00'];
    if (current.id === 15 && s.effect === 'curve') {
      const direction = s.verb.includes('HCl') ? -1 : 1;
      const curve = (i, factor, sign) => (7.21 + Math.tanh(i * factor) * sign * 3).toFixed(2);
      return Array.from({length:9},(_,i) => i + ' ml · ' + (s.verb.startsWith('Dilueix') ? 'HCl pH ' + curve(i,.28,-1) + ' · NaOH pH ' + curve(i,.28,1) : 'pH ' + curve(i,.13,direction)));
    }
    if (current.id === 28 && s.effect === 'spin') return ['Rotor equilibrat amb dos tubs d’aigua de 14,3 g.'];
    if (s.effect === 'spin') return ['Tub 1 · Sobrenedant clar, estrat cel·lular i sediment vermell.', 'Tub 2 · Sobrenedant groc clar i sediment al fons.'];
    if (current.id === 30 && s.effect === 'runGel') return ['Patró A · 8 mm','Patró B · 16 mm','Problema · 8 mm i 16 mm'];
    if (s.effect === 'runGel') return ['Blau de metilè · 13 mm','Verd malaquita · 18 mm','Safranina · 8 mm','Fucsina · 11 mm','Cristall violeta · 16 mm','Problema · 11 mm i 16 mm'];
    return [];
  }

  function drawPlot(canvas,record) {
    if (!record.data?.length) return;
    const absorbance = current.id === 16;
    const points = record.data.map((line) => {
      const values = [...line.matchAll(/-?\d+(?:\.\d+)?/g)].map(match => Number(match[0]));
      return {x:values[0],ys:values.slice(1)};
    }).sort((a,b) => a.x-b.x);
    const c = canvas.getContext('2d');
    const {width:w,height:h} = canvas;
    const left = 62,right = w-22,top = 23,bottom = h-53;
    const xMax = Math.max(...points.map(p => p.x));
    const low = absorbance ? 0 : 4;
    const high = absorbance ? 1.2 : 11;
    const xAt = x => left + x/xMax*(right-left);
    const yAt = y => bottom - (y-low)/(high-low)*(bottom-top);
    c.fillStyle = '#f9fdfb';
    c.fillRect(0,0,w,h);
    c.font = '23px system-ui';
    c.fillStyle = '#344d49';
    c.textAlign = 'center';
    c.fillText((window.labT||String)(absorbance ? 'Concentració (mg/ml)' : 'Volum afegit (ml)'),(left+right)/2,h-12);
    for (let i=0;i<=4;i++) {
      const value = low + (high-low)*i/4;
      const y = yAt(value);
      c.strokeStyle = '#d4e4df';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(left,y); c.lineTo(right,y); c.stroke();
      c.fillText(Number(value.toFixed(2)).toLocaleString('ca-ES'),left/2,y+7);
    }
    const colors = points[0].ys.length > 1 ? ['#087665','#933e71'] : ['#087665'];
    colors.forEach((color,index) => {
      c.lineWidth = 5;
      c.strokeStyle = color;
      c.fillStyle = color;
      c.beginPath();
      points.forEach((point,i) => {
        if (i) c.lineTo(xAt(point.x),yAt(point.ys[index]));
        else c.moveTo(xAt(point.x),yAt(point.ys[index]));
      });
      c.stroke();
      points.forEach(point => {
        c.beginPath(); c.arc(xAt(point.x),yAt(point.ys[index]),5,0,Math.PI*2); c.fill();
      });
    });
    c.fillStyle = '#344d49';
    c.textAlign = 'left';
    c.fillText(absorbance ? 'A' : 'pH',5,24);
  }

  function executeStep(direct = false, rotorResult, stationResult) {
    const s = step();
    if (!s || handoff || (mode === 'guided3d' && !direct) || (!rotorResult && !checkGuideChoice(s))) return;
    if (['fridge','storage'].includes(s.tool)) toggleDoor(s.tool,true);
    if (['spin','runGel','sterilize','uv'].includes(s.effect)) toggleDoor(s.tool,false);
    if (s.effect === 'flow') toggleDoor('hood',true);
    setMarker(s.tool);
    if (mode !== 'guided3d') setView(s.tool);
    scene?.pulse(s.tool);
    if(!rotorResult&&!stationResult) scene?.act?.(s.tool,s.effect);
    if (!stationResult && s.effect === 'weigh') scene?.updateDisplay?.('balance',s.result.match(/[\d,]+ g/)?.[0] || 'PES');
    if (!stationResult && s.effect === 'spectrum') scene?.updateDisplay?.('spec',(s.verb.match(/\d{3}/)?.[0] || device.spec.wavelength) + ' nm');
    if (s.effect === 'spin' && !rotorResult) scene?.updateDisplay?.('centrifuge','2500 rpm');
    if (s.tool === 'autoclave' && s.effect === 'sterilize') scene?.updateDisplay?.('autoclave','121 °C');
    if (!stationResult && s.tool === 'microscope') {
      const d = device.microscope;
      if (s.verb.includes('lletra') || s.verb.includes('dreta')) d.sample = 'Lletra a';
      if (s.verb.includes('dreta')) d.shift = 28;
      if (s.verb.includes('fils')) {d.sample = 'Fils creuats'; d.shift = 0;}
      if (s.verb.includes('preparació')) {d.sample = 'Cèl·lules simulades';d.power = '4×';}
      if (s.verb.includes('10×')) d.power = '10×';
      if (s.verb.includes('40×')) d.power = '40×';
      if (s.verb.includes('100×')) d.power = '100×';
    }
    const program=rotorResult?.action==='run'?' '+rotorResult.rpm.toLocaleString('ca-ES')+' rpm · '+rotorResult.minutes+' min virtuals.':'';
    state.records[current.id] = [...records(),{label:s.verb,result:stationResult?[stationResult,s.result].filter(Boolean).join(' · '):s.result+program,tool:s.tool,effect:s.effect,data:produceData(s),time:new Date().toISOString()}];
    handoff = true;
    feedback = null;
    choice = -1;
    transfers = 0;
    save();
    renderPanel();
    renderPractices();
  }

  function toggleDoor(id, forced) {
    opening[id] = forced ?? !opening[id];
    scene?.setOpen(id,opening[id]);
  }

  function selectTool(id) {
    if (!equipment[id]) return;
    setMarker(id);
    setView(id);
    if(mode==='free') scene?.free.goTo(id);
    if (doors.includes(id)) toggleDoor(id,true);
    switchTab('equipment');
  }

  function fieldMarkup(id,key,f,d) {
    const value = d[key];
    const input = f.options ? '<select data-field="' + key + '">' + f.options.map(option => '<option' + (option === value ? ' selected' : '') + '>' + escape(option) + '</option>').join('') + '</select>' :
      '<input data-field="' + key + '" value="' + escape(value) + '"' + (f.min !== undefined ? ' type="number" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '"' : ' type="text" maxlength="60"') + '>';
    return '<label class="field">' + escape(f.label) + input + '</label>';
  }

  function inventoryRows(items,origin) {
    if (!items.length) return '<p>No hi ha material en aquesta vista.</p>';
    const inBag = origin === 'bag';
    return '<div class="list">' + items.map(name => '<div class="list-row"><span>' + escape(name) + '</span><button type="button" class="secondary" data-item="' + escape(name) + '" data-origin="' + origin + '">' + (inBag ? 'Torna' : state.bag.includes(name) ? 'Torna' : 'Agafa') + '</button></div>').join('') + '</div>';
  }

  function equipmentMarkup() {
    const id = selected;
    const available = Object.entries(equipment).map(([key,e]) => '<button type="button" class="mini' + (id === key ? ' active' : '') + '" data-equipment="' + key + '">' + escape(e[0]) + '</button>').join('');
    const listTools = '<details class="details"' + (!id ? ' open' : '') + '><summary>Tots els equips</summary><div class="select-tools">' + available + '</div></details>';
    if (!id) return '<div class="eyebrow">' + (mode === 'free' ? 'Exploració lliure' : 'Tauler d’equip') + '</div><h2>Tria un equip</h2><p>Selecciona un objecte de la vista 3D o obre un equip de la llista. ' + (mode === 'free' ? 'Les lectures es registren al quadern d’exploració.' : '') + '</p>' + listTools + (mode === 'free' ? '<div class="actions">' + action('notebook','Quadern d’exploració') + '</div>' : '');
    const [title,section,description,icon,fields,actions] = equipment[id];
    const out = outputs[id];
    const controls = '<article class="card">' +
      (doors.includes(id) ? action('door',opening[id] ? 'Tanca' : 'Obre','primary') : '') +
      (id === 'fridge' ? '<div class="monitor">4,0 °C</div>' + (opening[id] ? inventoryRows(cold,'fridge') : '') : '') +
      (id === 'storage' && opening[id] ? inventoryRows(current.materials.filter(name => !cold.includes(name)),'storage') : '') +
      '<div class="fields">' + Object.entries(fields).map(([key,f]) => fieldMarkup(id,key,f,device[id])).join('') + '</div>' +
      '<div class="actions">' + actions.map(name => '<button type="button" class="secondary" data-device-action="' + escape(name) + '">' + escape(name) + '</button>').join('') + '</div>' +
      (out ? '<div class="' + (out.bad ? 'feedback bad' : 'monitor') + '" role="status">' + escape(out.text) + '</div>' : '') +
      (out?.effect === 'runGel' ? renderDyeSwatches() : '') + '</article>';
    return '<div class="eyebrow">' + escape(zones[section]) + '</div><h2>' + escape(title) + '</h2><p>' + escape(description) + '</p>' + '<div class="actions">' + action('equipment-theory','Teoria') + (mode === 'free' ? action('notebook','Quadern d’exploració') : '') + '</div>' + controls + listTools +
      (mode === 'guided' ? '<div class="actions">' + action('guide','Torna al procediment') + '</div>' : '');
  }

  function inventoryMarkup() {
    const selectedStock = current.materials.filter(x => !cold.includes(x));
    return '<div class="eyebrow">Material disponible</div><h2>Inventari</h2><p>Agafa material de l’armari o de la nevera i torna’l quan acabis.</p>' +
      '<details class="details" open><summary>A la teva safata (' + state.bag.length + ')</summary>' + inventoryRows(state.bag,'bag') + '</details>' +
      '<details class="details"><summary>Nevera · 4 °C (' + cold.length + ')</summary>' + inventoryRows(cold,'fridge') + '</details>' +
      '<details class="details"><summary>Material de la pràctica (' + selectedStock.length + ')</summary>' + inventoryRows(selectedStock,'storage') + '</details>' +
      '<details class="details"><summary>Magatzem general (' + stock.length + ')</summary>' + inventoryRows(stock,'storage') + '</details>';
  }

  function operate(name) {
    if (!selected) return;
    const id = selected;
    const invalid = $$('[data-field]',panel).find(input => !input.checkValidity() || (input.type === 'number' && input.value === ''));
    if (invalid) {
      invalid.reportValidity();
      invalid.focus();
      toast('Introdueix un valor dins de l’interval.');
      return;
    }
    const outcome = window.runLabEquipment(id,name,device[id],opening[id]);
    outputs[id] = outcome;
    if (mode === 'free') {
      recordFree({equipment:equipment[id][0],action:name,result:outcome.text,ok:!outcome.bad});
    }
    if (!outcome.bad) {
      scene?.pulse(id);
      scene?.act?.(id,outcome.effect);
      if (['balance','spec','ph','gel','centrifuge','autoclave'].includes(id)) scene?.updateDisplay?.(id,outcome.text.split(' · ')[0].slice(0,12));
    }
    renderPanel();
    if (outcome.scope) {
      openScope();
      if (outcome.capture) savePhoto($('#scope-canvas').toDataURL('image/png'));
    }
  }

  function runStation(id,name) {
    const outcome=window.runLabEquipment(id,name,device[id],opening[id]);
    outputs[id]=outcome;
    if(outcome.bad) {
      showFreeNotice(outcome.text);
      if(mode==='free') recordFree({equipment:equipment[id][0],action:name,result:outcome.text,ok:false});
      return outcome;
    }
    scene?.act?.(id,outcome.effect);
    if(outcome.scope) {
      $('#scope-live').hidden=false;
      renderLiveScope();
      if(outcome.capture) savePhoto($('#scope-live-canvas').toDataURL('image/png'));
    } else if(!['Iniciar cicle','Fer la cursa'].includes(name)) reportStation(id,name,outcome.text);
    return outcome;
  }

  function reportStation(id,name,text) {
    showFreeNotice(text);
    if(id==='microscope'&&!$('#scope-live').hidden) renderLiveScope();
    if(mode==='free') {
      if(!['focus','shift'].includes(name)) recordFree({equipment:equipment[id][0],action:name,result:text});
      return;
    }
    const task=guidedTask();
    if(task?.type!=='station'||task.tool!==id) return;
    const focusing=id==='microscope'&&name==='focus'&&task.planes&&!$('#scope-live').hidden&&device[id].lightOn&&device[id].power!=='100×';
    if(!task.actions.includes(name)&&!focusing) return;
    const key=current.id+'·'+records().length;
    if(stationEvidence.key!==key) stationEvidence={key,readings:new Set(),count:0};
    const d=device[id];
    if(id==='balance'&&name==='weigh') {
      if(task.empty&& (d.sample||d.vessel!=='Vidre de rellotge')) return showFreeNotice('Posa només el vidre de rellotge buit al plat.');
      if(task.sampleMass&&Math.abs(d.sample-task.sampleMass)>0.0000001) return showFreeNotice('Retira la mostra anterior i col·loca la mostra indicada per a aquesta pesada.');
      if(task.tared&&!d.tare) return showFreeNotice('Tara el recipient buit abans de pesar la mostra.');
    }
    if(id==='microscope') {
      if((task.sampleLabel&&d.sample!==task.sampleLabel)||(task.power&&d.power!==task.power)) return;
      if(name==='light'&&!text.includes('encesa')) return;
      if(task.shift&&d.shift<=0) return showFreeNotice('Desplaça la platina cap a la dreta abans de mirar per l’ocular.');
      if(task.planes) {
        const plane=task.planes.find(value=>Math.abs(value-d.focus)<=3);
        if(plane===undefined) return;
        stationEvidence.readings.add(plane);
        if(stationEvidence.readings.size<task.planes.length) return showFreeNotice('Pla enfocat. Ajusta el micromètric per trobar l’altre pla.');
      }
      if(task.powers) {
        if(!task.powers.includes(d.power)||Math.abs(d.focus-(d.sample==='Fils creuats'?34:52))>4) return;
        stationEvidence.readings.add(d.power);
        if(stationEvidence.readings.size<task.powers.length) return showFreeNotice('Camp observat. Prova l’altre objectiu indicat.');
      }
    }
    if(id==='spec') {
      if(task.wavelength&&Number(d.wavelength)!==task.wavelength) return showFreeNotice('Ajusta la longitud d’ona a '+task.wavelength+' nm.');
      if(task.wavelengths&&name==='Mesurar') {
        stationEvidence.readings.add(Number(d.wavelength));
        if(stationEvidence.readings.size<task.wavelengths) return showFreeNotice(text+' · '+stationEvidence.readings.size+'/'+task.wavelengths+' longituds d’ona.');
      }
    }
    if(id==='ph'&&task.reagent&&d.reagent!==task.reagent) return showFreeNotice('El pas demana '+task.reagent+'.');
    if(id==='sink'&&name==='Aixeta'&&!d.water) return;
    if(id==='autoclave'&&current.id===2&&task.actions.includes('program')&&d.program!=='Amb embolcall') return showFreeNotice('Tria el programa amb embolcall (PACKAGE).');
    if(task.repeat&&++stationEvidence.count<task.repeat) return showFreeNotice(text+' · '+stationEvidence.count+'/'+task.repeat+' lectures.');
    stationEvidence.result=text;
    executeStep(true,null,text);
  }

  function openScope() {
    const d = device.microscope;
    const control = mode==='guided'||!scene ? Object.entries(equipment.microscope[4]).map(([key,field]) => fieldMarkup('microscope',key,field,d)).join('') :
      '<div class="monitor">'+escape(d.sample)+' · Objectiu '+escape(d.power)+' · Micromètric '+escape(d.focus)+'</div><p>Ajusta la platina i l’enfocament al microscopi.</p>';
    showModal('Camp del microscopi','<div class="scope"><canvas id="scope-canvas" width="440" height="440" aria-label="Micrografia simulada"></canvas></div><div class="fields" id="scope-controls">' + control + '</div><div class="actions">' + action('scope-photo','Desa el camp al quadern','primary') + '</div>');
    drawScope();
  }

  function renderLiveScope() {
    const d=device.microscope;
    $('#scope-live-reading').textContent='Objectiu '+d.power+' · F'+d.focus;
    drawScope($('#scope-live-canvas'));
  }

  function drawScope(canvas=$('#scope-canvas')) {
    if (!canvas) return;
    const c = canvas.getContext('2d');
    const d = device.microscope;
    const radius = canvas.width / 2;
    if(canvas.id==='scope-live-canvas'&&(!d.lightOn||!d.slideMounted)) {
      c.fillStyle='#132321';
      c.fillRect(0,0,canvas.width,canvas.height);
      return;
    }
    const power = Number.parseInt(d.power,10);
    const background = c.createRadialGradient(radius,radius,15,radius,radius,radius);
    background.addColorStop(0,'#fff6d5'); background.addColorStop(.85,'#e1d8ac'); background.addColorStop(1,'#615f49');
    c.filter = 'none'; c.fillStyle = background; c.fillRect(0,0,440,440);
    c.save(); c.translate(radius - d.shift * 2,radius);
    const magnification=Math.sqrt(power/4);
    c.scale(magnification,magnification);
    const blur = Math.max(0,Math.abs(d.focus-52) / 5 - .5);
    c.filter = 'blur(' + blur + 'px)';
    if (d.sample === 'Lletra a') {
      c.rotate(Math.PI);
      c.fillStyle = '#282823'; c.font = 'bold 155px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('a',0,0);
    } else if (d.sample === 'Fils creuats') {
      for (let i=0;i<2;i++) {
        c.save(); c.rotate((i ? 1 : -1) * .64);
        c.filter = 'blur(' + Math.abs(d.focus-(i ? 68 : 34))/4 + 'px)';
        c.fillStyle = i ? '#775040' : '#505565';
        for (let k=-6;k<=6;k++) c.fillRect(-270,k*4,540,2.1);
        c.restore();
      }
    } else if (window.labScopeDraw?.(c,d,power)) {
      // Preparacions del mode lliure (free-scope.js).
    } else {
      for (let i=0;i<73;i++) {
        const x = (Math.sin(i*129.1)*227), y = Math.cos(i*44.86)*224;
        const r = 6 + i % 12;
        c.fillStyle = 'rgba(126,51,100,.32)'; c.strokeStyle = '#91607a'; c.lineWidth = .8;
        c.beginPath(); c.ellipse(x,y,r,r*.75,(i % 7)*.4,0,Math.PI*2); c.fill(); c.stroke();
        c.fillStyle = '#754663'; c.beginPath(); c.ellipse(x+2,y,r*.25,r*.29,0,0,Math.PI*2); c.fill();
      }
    }
    c.restore();
    window.labScopePost?.(c,d,canvas);
  }

  function savePhoto(data) {
    if (!data) {toast('La captura requereix una vista disponible.');return;}
    const image = new Image();
    const id = current.id;
    const free = mode === 'free';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1,768/image.width);
      canvas.width = Math.max(1,Math.round(image.width*scale));
      canvas.height = Math.max(1,Math.round(image.height*scale));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const photo = canvas.toDataURL('image/jpeg',.72);
      if (free) state.freePhotos = [...state.freePhotos,photo].slice(-8);
      else state.photos[id] = [...(state.photos[id] || []),photo].slice(-8);
      save();
      toast('Captura desada al quadern.');
    };
    image.src = data;
  }

  function openNotebook() {
    if (mode === 'free') {
      const results = state.freeLog.slice().reverse().map(row => row.equipment + ' · ' + row.action + ' · ' + row.result);
      const photos = renderPhotos(state.freePhotos);
      showModal('Quadern d’exploració lliure','<p>Historial d’ús dels instruments, lectures i observacions.</p><label class="field">Objectiu, procediment i observacions<textarea id="free-notes">' + escape(state.freeNotes) + '</textarea></label>' +
        (results.length ? '<details class="details" open><summary>Registre (' + results.length + ')</summary>' + list(results) + '</details>' : '<p>Fes servir un instrument per començar el registre.</p>') +
        (photos ? '<div class="photos">' + photos + '</div>' : '') + '<div class="actions">' + action('export','Exporta el quadern','primary') + '</div>');
      return;
    }
    const answers = state.notes[current.id] || {};
    const fields = [...current.questions,'Incidències i conclusions','Què vull millorar en la pràctica següent?'].map((question,index) => '<label class="field">' + escape(question) + '<textarea data-note="' + index + '">' + escape(answers[index]) + '</textarea></label>').join('');
    const results = records().length ? '<details class="details"><summary>Resultats de la pràctica</summary>' + list(records().map(r => r.label + ' · ' + r.result + (r.data?.length ? ' ' + r.data.join(' | ') : ''))) + '</details>' : '';
    const photos = renderPhotos(state.photos[current.id] || []);
    showModal('Quadern · Pràctica ' + current.id,'<h3>' + escape(current.title) + '</h3>' + fields + results + (photos ? '<div class="photos">' + photos + '</div>' : '') + '<div class="actions">' + action('export','Exporta el quadern','primary') + '</div>');
  }

  function renderPhotos(photos) {
    return photos.filter(uri => /^data:image\/jpeg;base64,/.test(uri)).map((uri,i) => '<img src="' + uri + '" alt="Captura ' + (i+1) + '">').join('');
  }

  function exportNotes() {
    const title = '# Quadern del laboratori clínic 3D';
    const sections = practices.map(p => {
      const lines = (state.records[p.id] || []).map(r => '- ' + r.label + '. ' + r.result + (r.data?.length ? '\n  ' + r.data.join('\n  ') : ''));
      const questions = [...p.questions,'Incidències i conclusions','Què vull millorar en la pràctica següent?'];
      questions.forEach((question,i) => {
        if (state.notes[p.id]?.[i]) lines.push(question + '\n' + state.notes[p.id][i]);
      });
      (state.photos[p.id] || []).forEach((photo,i) => lines.push('![Captura ' + (i+1) + '](' + photo + ')'));
      return lines.length ? '## ' + p.id + '. ' + p.title + '\n\n' + lines.join('\n\n') : '';
    }).filter(Boolean);
    if (state.freeLog.length || state.freeNotes || state.freePhotos.length) {
      const rows = state.freeLog.map(row => '- ' + row.equipment + ' · ' + row.action + ' · ' + row.result);
      state.freePhotos.forEach((photo,i) => rows.push('![Captura d’exploració ' + (i+1) + '](' + photo + ')'));
      sections.push('## Exploració lliure\n\n' + (state.freeNotes ? state.freeNotes + '\n\n' : '') + rows.join('\n'));
    }
    const ratings = Object.entries(state.ratings).map(([key,value]) => '- ' + key + ' · ' + value);
    if (ratings.length) sections.push('## Autoavaluació\n\n' + ratings.join('\n'));
    const url = URL.createObjectURL(new Blob([(window.labT||String)([title,...sections].join('\n\n'))],{type:'text/markdown;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url; a.download = window.labLang==='ca' ? 'quadern-laboratori.md' : 'cuaderno-laboratorio.md'; a.click();
    setTimeout(() => URL.revokeObjectURL(url),2000);
  }

  function openDossier() {
    const source = dossier.practices?.[current.id];
    if (!source) {
      showModal('Fitxa · ' + current.title,'<p>' + escape(current.intro) + '</p><section><h3>Material</h3>' + list(current.materials) + '</section><section><h3>Procediment</h3>' + list(current.steps.map(s => s.verb + '. ' + s.hint)) + '</section>');
      return;
    }
    const rows = source.paragraphs;
    const links = unique([...(source?.links || []),...(current.form ? [current.form] : [])]).filter(url => /^https:\/\//.test(url));
    const resources = links.length ? '<section><h3>Enllaços del dossier</h3><ul>' + links.map(url => '<li><a target="_blank" rel="noopener noreferrer" href="' + escape(url) + '">' + escape(url) + '</a></li>').join('') + '</ul></section>' : '';
    const sourceText = rows.map(row => {
      const heading = /^(procediment experimental|materials(?: i reactius)?|objectius|fonaments teòrics|full de resultats|formulari|valoració de la pràctica)/i.test(row);
      return heading ? '<h3>' + escape(row) + '</h3>' : '<p>' + escape(row) + '</p>';
    }).join('');
    const publicNote = dossier.public ? '<p class="feedback">Versió pública: només s’inclouen els materials i les preguntes que fa servir la simulació. El text complet del dossier és al document original del centre.</p>' : '';
    showModal('Dossier · Pràctica ' + current.id,publicNote + (dossier.public || window.labLang==='ca' ? '' :'<p class="feedback">Texto original del dosier, en catalán, tal como figura en el documento fuente.</p>') + '<section class="dossier-text" lang="ca" data-no-translate>' + sourceText + '</section>' + resources);
  }

  function openTheory(fromEquipment = false) {
    const last = records().at(-1);
    const s = handoff && !fromEquipment ? current.steps[records().length - 1] : step();
    const id = fromEquipment ? selected : s?.tool || last?.tool || selected;
    const [title,body] = window.labTheory[id] || ['Fonaments del laboratori','Selecciona un equip o una pràctica per veure la teoria associada.'];
    const source = dossier.practices?.[current.id]?.paragraphs || [];
    const start = source.findIndex(row => /^fonaments teòrics/i.test(row));
    const end = source.findIndex(row => /^procediment experimental/i.test(row));
    const exact = start >= 0 && end > start ? '<details class="details"><summary>Fonaments teòrics del dossier</summary>' + (window.labLang==='ca' ? '' : '<p>Texto original del dosier (catalán).</p>') + '<div lang="ca" data-no-translate>' + list(source.slice(start+1,end)) + '</div></details>' : '';
    const context = s && !fromEquipment ? '<section><h3>En aquest pas</h3><p>' + escape(s.verb + '. ' + s.hint) + '</p></section>' : '';
    showModal('Teoria · ' + title,'<section><p>' + escape(body) + '</p></section>' + context + exact);
  }

  function openAssessment() {
    const statements = dossier.competencies || ['Identifico els materials i equips del laboratori.','Aplico els procediments experimentals.','Registro i interpreto els resultats.'];
    const values = ['Molt assolida','Assolida','Poc assolida','No assolida'];
    const fields = statements.map((statement,i) => '<tr><th scope="row">' + escape(statement) + '</th>' + ['Inicial','Final'].map(phase => {
      const key = phase + ' · ' + statement;
      const saved = state.ratings[key];
      return '<td><select aria-label="' + escape(phase + ': ' + statement) + '" data-rating="' + escape(key) + '"><option value="">Tria</option>' +
        values.map(value => '<option' + (saved === value ? ' selected' : '') + '>' + value + '</option>').join('') + '</select></td>';
    }).join('') + '</tr>').join('');
    showModal('Autoavaluació','<p>Registra el teu domini abans i després del recorregut.</p><div class="assessment"><table><thead><tr><th>Subcompetència</th><th>Inicial</th><th>Final</th></tr></thead><tbody>' + fields + '</tbody></table></div>');
  }

  function handleAction(name) {
    if (name === 'execute') executeStep();
    if (name === 'next') {handoff = false; setMarker(step()?.tool);renderPanel();}
    if (name === 'next-practice') choosePractice(current.id + 1);
    if (name === 'locate' && step()) {setMarker(step().tool);setView(step().tool);}
    if (name === 'guided-locate') locateImmersiveGuide();
    if (name === 'door' && selected) {toggleDoor(selected);renderPanel();}
    if (name === 'guide') switchTab('guide');
    if (name === 'theory' || name === 'equipment-theory') openTheory(name === 'equipment-theory');
    if (name === 'notebook') openNotebook();
    if (name === 'scope') openScope();
    if (name === 'scope-photo') savePhoto($('#scope-canvas')?.toDataURL('image/png'));
    if (name === 'photo') savePhoto(scene?.capture());
    if (name === 'export') exportNotes();
    if (name === 'confirm-reset') {
      delete state.records[current.id];
      dialog.close();
      choosePractice(current.id);
      toast('Pràctica reiniciada. El quadern es conserva.');
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const data = button.dataset;
    if (data.practice) choosePractice(Number(data.practice));
    if (data.zone) {setMarker(data.zone === 'overview' ? null : step()?.tool);setView(data.zone);}
    if (data.tab) switchTab(data.tab);
    if (data.tool || data.equipment) selectTool(data.tool || data.equipment);
    if (data.action) handleAction(data.action);
    if (data.deviceAction) operate(data.deviceAction);
    if (data.item) {
      const remove = state.bag.includes(data.item);
      state.bag = remove ? state.bag.filter(item => item !== data.item) : [...state.bag,data.item];
      save();progress();
      if (tab === 'inventory') {
        button.textContent = remove ? 'Agafa' : 'Torna';
        const bag = $('details',panel);
        bag.innerHTML = '<summary>A la teva safata (' + state.bag.length + ')</summary>' + inventoryRows(state.bag,'bag');
        $$('[data-item]',panel).filter(other => other.dataset.item === data.item).forEach(other => {other.textContent = remove ? 'Agafa' : 'Torna';});
      } else renderPanel();
      toast((remove ? 'Material retornat · ' : 'Material a la safata · ') + data.item);
    }
  });

  document.addEventListener('input', event => {
    const input = event.target;
    if (input.name === 'answer') {
      const value=Number(input.value);
      if(choice!==value) transfers=0;
      choice = value;
      feedback = null;
      if (mode === 'guided3d') {
        if(guidedTask()?.type==='station'&&stationEvidence.result&&stationEvidence.key===current.id+'·'+records().length) executeStep(true,null,stationEvidence.result);
        else renderImmersiveGuide();
      }
    }
    if (input.id === 'immersive-practice') choosePractice(Number(input.value));
    if (input.id === 'free-notes') {state.freeNotes = input.value; save();}
    if (input.dataset.note !== undefined) {
      state.notes[current.id] ||= {};
      state.notes[current.id][input.dataset.note] = input.value;
      save();
    }
    if (input.dataset.rating) {
      if (input.value) state.ratings[input.dataset.rating] = input.value;
      else delete state.ratings[input.dataset.rating];
      save();
    }
    if (input.dataset.field) {
      const microscope = input.closest('#scope-controls');
      const model = device[microscope ? 'microscope' : selected];
      if (model) model[input.dataset.field] = input.type === 'number' ? Number(input.value) : input.value;
      if (microscope) drawScope();
    }
  });

  $('#notebook').addEventListener('click',openNotebook);
  $('#assessment').addEventListener('click',openAssessment);
  $('#source').addEventListener('click',openDossier);
  $('#search').addEventListener('input',renderPractices);
  $('#mobile-practice').addEventListener('change',event => choosePractice(Number(event.target.value)));
  $('#photo').addEventListener('click',() => handleAction('photo'));
  $('#modal-close').addEventListener('click',() => dialog.close());
  $('#restart').addEventListener('click',() => showModal('Reinicia la pràctica','<p>Es reiniciarà el recorregut de la pràctica activa. Les anotacions i les captures es conservaran.</p><div class="actions">' + action('confirm-reset','Reinicia','primary') + '</div>'));
  $('#help').addEventListener('click',() => showModal('Com fer servir el laboratori','<section><h3>Recorre el laboratori</h3><p>Arrossega sobre l’escena per girar-la. Apropa’t amb la roda del ratolí o amb dos dits. Selecciona els objectes a l’escena o amb la llista Equip, que també admet teclat.</p></section><section><h3>Explora en primera persona</h3><p>Mou-te amb WASD o les fletxes. Arrossega amb el botó dret per mirar. A l’exploració lliure, les fletxes giren la vista. Clica per agafar, arrossega per canviar de lloc i clica un espai lliure de la poiata per deixar-hi objectes. Clica la caixa de puntes amb la pipeta a la mà i després un vas per aspirar o dispensar. Agafa la vareta per mesclar, o prem R amb el vas a la mà.</p></section><section><h3>Fes una pràctica</h3><p>Tria una pràctica, segueix la Guia i configura cada pas. La pestanya Equip obre els comandaments i l’Inventari permet agafar i tornar materials. Els cicles llargs i les mostres clíniques són simulats.</p></section><section><h3>Desa el treball</h3><p>Les captures, respostes i dades de simulació es desen en aquest navegador. El Quadern permet exportar-les en un sol document Markdown.</p></section>'));
  function recordFree(row) {
    if(mode!=='free') return;
    state.freeLog = [...state.freeLog,{ok:true,...row,time:new Date().toISOString()}].slice(-250);
    save();
  }

  function showFreeNotice(message) {
    if(mode==='free'&&freeUI) {freeUI.notice(message);return;}
    const notice = $('#free-notice');
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(freeNoticeTimer);
    freeNoticeTimer = setTimeout(()=>{notice.hidden=true;},3100);
  }

  function updateFreeHUD({item,action,hand,pipette,mix,plus}) {
    if(mode==='free'&&freeUI) freeUI.hud({item,action,hand,pipette,mix,plus});
    $('#free-target').textContent = item;
    $('#free-action').textContent = action;
    $('#free-hand').textContent = hand;
    $('#free-hand-tools').hidden = !hand;
    $('#free-minus').hidden = !pipette;
    $('#free-plus').hidden = !pipette;
    $('#free-eject').hidden = !pipette;
    $('#free-mix').hidden = !mix;
  }

  function checkGuideChoice(s) {
    if (!s.options || choice === s.correct) return true;
    feedback = {bad:true,text:choice < 0 ? 'Selecciona una opció per continuar.' : 'Aquest ajust no correspon al pas. Revisa la indicació i torna-ho a provar.'};
    renderPanel();
    return false;
  }

  function stationGuide(s) {
    const verb=norm(s.verb), practice=current.id;
    const action=(expected,instruction,settings={})=>({type:'station',verb:s.verb,practice,actions:[expected,...(settings.also||[])],instruction,...settings});
    if(s.tool==='balance') {
      if(/anivella|comprovar el zero/.test(verb)) return action('zero','Amb el plat buit, comprova el nivell i prem ZERO.');
      if(/neteja/.test(verb)) return action('clear','Retira la mostra i el recipient del plat i prem NETEJA.');
      if(/^tara/.test(verb)) return action('tare','Col·loca el recipient buit al centre del plat i prem TARA.');
      const empty=/recipient buit|pesar el vidre buit/.test(verb);
      const mass=s.result.match(/(?:Mitjana: )?([\d.,]+)\s*(mg|g)\b/i);
      const sampleMass=empty?undefined:mass?(Number(mass[1].includes(',')?mass[1].replace(/\./g,'').replace(',','.'):mass[1])/(mass[2]==='mg'?1000:1)):undefined;
      const tared=(practice===3&&/^pesa \d/.test(verb))||practice===8||practice===18&&verb.includes('neta')||practice===19&&/^pesar/.test(verb);
      return action('weigh',empty?'Porta el vidre de rellotge al plat i prem PESA.':(tared?'Tara el recipient buit, si encara no ho has fet. ':'')+'Posa la mostra indicada al plat i prem PESA.',{empty,sampleMass,sampleLabel:/sal|nacl/.test(verb)?'Sal virtual':'Mostra de pesada',tared,repeat:verb.includes('dues vegades')?2:0});
    }
    if(s.tool==='microscope') {
      const instruction='Col·loca el portaobjectes a la platina, encén la llum i ajusta el micromètric. Mira per l’ocular per comprovar el camp.';
      const threads='Fils creuats', cells='Cèl·lules simulades', letters='Lletra a';
      if(/encen/.test(verb)) return action('light','Prem LLUM i comprova que la platina quedi il·luminada.');
      if(/recull/.test(verb)) return action('clean','Retira el portaobjectes i prem NETEJA.');
      if(/captura|documentar/.test(verb)) return action('capture','Prem CAPTURA al microscopi per desar el camp al quadern.');
      if(/dreta/.test(verb)) return action('observe','Desplaça la platina cap a la dreta i mira per l’ocular.',{sampleLabel:letters,shift:true});
      if(/localitzar/.test(verb)) return action('observe',instruction,{power:'4×',sampleLabel:threads});
      if(/fils|fil de sota/.test(verb)) return action('observe',instruction+' Observa per l’ocular en cadascun dels dos plans enfocats.',{sampleLabel:threads,planes:[34,68]});
      if(/comparar/.test(verb)) return action('observe',instruction+' Observa primer a 4× i després a 40×.',{sampleLabel:threads,powers:['4×','40×']});
      if(/100×/.test(verb)) return action('observe','Gira el revòlver a 100×, prem OLI, enfoca i mira per l’ocular.',{power:'100×',sampleLabel:cells,planes:[52]});
      if(/40×/.test(verb)) return action('observe',instruction,{power:'40×',sampleLabel:cells,planes:[52]});
      if(/10×/.test(verb)) return action('observe',instruction+' Observa la preparació a 4× i a 10×.',{sampleLabel:cells,powers:['4×','10×']});
      return action('observe',instruction,{power:'4×',sampleLabel:letters,planes:[52]});
    }
    if(s.tool==='ph') {
      if(/calibra/.test(verb)) return action('Calibrar dos punts','Col·loca cada patró al suport, baixa la SONDA i prem CAL. Repeteix amb l’altre patró.');
      if(/valora|addicio|dilueix/.test(verb)) return action('Afegir titulant','Amb la mostra sota l’elèctrode, prem HCl o NaOH.',{reagent:verb.includes('hcl')?'HCl':verb.includes('naoh')?'NaOH':null});
      return action('Mesurar','Col·loca el vas de mostra sota l’elèctrode. Baixa la SONDA i prem pH.',{repeat:practice===25&&verb.includes('repetir')?2:0});
    }
    if(s.tool==='spec') {
      if(/^encen/.test(verb)) return action('Engegar','Prem POWER al frontal.');
      if(/^preparar el blanc/.test(verb)) return action('Fer el blanc','Col·loca la cubeta de blanc, tanca la tapa i prem BLANC.');
      const wavelength=Number(verb.match(/(\d{3}) nm/)?.[1])||null;
      if(/^canviar/.test(verb)) return action('Seleccionar longitud d’ona','Ajusta els nanòmetres amb els botons del frontal.',{wavelength});
      return action('Mesurar','Engega l’equip, selecciona λ, registra el BLANC i llegeix la cubeta de mostra amb MESURA.'+(wavelength?' Fixa λ a '+wavelength+' nm.':''),{wavelength,wavelengths:verb.includes('quatre longituds')?4:0});
    }
    if(s.tool==='gel') {
      if(/motlle/.test(verb)) return action('Preparar motlle','Obre la cubeta, encaixa el motlle i prem MOTLLE.');
      if(/aboca/.test(verb)) return action('Abocar gel','Amb el motlle instal·lat i la tapa oberta, prem GEL.');
      if(/submergeix/.test(verb)) return action('Col·locar gel','Agafa el gel virtual i encaixa’l dins la cubeta oberta.');
      if(/assignar/.test(verb)) return action('Carregar pou','Encaixa el gel. Selecciona un colorant i clica els pous de la cubeta oberta.');
      if(s.effect==='runGel') return action('Fer la cursa','Carrega un pou, ajusta el programa amb V, mA i MIN, tanca la tapa i prem START.');
      return action('Observar bandes','Quan acabi la migració, prem BANDES per inspeccionar el gel.');
    }
    if(s.tool==='autoclave') {
      if(/diposit/.test(verb)) return action('Comprovar aigua','Prem AIGUA al frontal de l’autoclau per comprovar el dipòsit.');
      if(/carrega i/.test(verb)) return action('program','Agafa el paquet, col·loca’l a la cambra, programa 121 °C amb embolcall i tanca la porta.',{also:['close']});
      if(/inicia/.test(verb)) return action('Iniciar cicle','Amb l’aigua verificada i la càrrega dins, tanca la porta i prem START.');
      return action('unload','Quan el cicle acabi, obre la porta i retira la safata.');
    }
    if(s.tool==='hood') {
      if(/filtre/.test(verb)) return action('inspect','Clica el filtre de la cabina per inspeccionar-lo.');
      if(s.effect==='uv') return action('Cicle UV','Tanca el vidre, apaga el flux i la llum de treball i prem UV.');
      if(s.effect==='flow') return action('hood-ready','Activa FLUX i LLUM al frontal de la cabina.');
      if(/superficie/.test(verb)) return action('hood-prep','Neteja l’interior i col·loca la gradeta a la superfície de treball.');
      return action('hood-clear','Retira la gradeta, prem NETEJA i atura el flux.');
    }
    if(s.tool==='sink') {
      if(/esband/.test(verb)) return action('Esbandida amb aigua destil·lada','Obre l’aixeta, prem SABÓ i després ESBANDIR per simular la neteja.');
      if(/neteja/.test(verb)) return action('Assecar','Porta el vas a la pica. Obre l’aixeta, prem SABÓ, ESBANDIR i ASSECAR.');
      return action('Aixeta','Obre l’aixeta a la pica per iniciar la preparació.');
    }
    if(s.tool==='waste') {
      if(verb.includes('retirar les puntes')) return action('eject-tip','Agafa la P1000, munta-hi una punta i expulsa-la al contenidor de la poiata.',{also:['Descartar']});
      if(verb.includes('canvia una punta')) return action('change-tip','Agafa la P1000 amb una punta, expulsa-la al contenidor i munta’n una de nova de la caixa.',{also:['Descartar']});
      return action('Descartar','Agafa un residu virtual i diposita’l al contenidor que li correspongui.');
    }
    if(s.tool==='mannequin') {
      const setting=verb.includes('nasal')||verb.includes('hisop')?'Nasal':verb.includes('faring')?'Faringi':verb.includes('cabell')?'Cabell':verb.includes('ungue')?'Ungles':verb.includes('pell')||verb.includes('escames')?'Pell':verb.includes('obert')?'Sistema obert':verb.includes('tancat')?'Sistema tancat':verb.includes('arter')?'Artèries':verb.includes('venes')?'Venes':verb.includes('miccio')?'Micció aïllada':null;
      if(/recull|simula la presa/.test(verb)) return action('Simular recollida','Selecciona el cas adequat, identifica el punt amb PUNT i prem SIMULA.',{setting});
      if(/distingeix|canvia|retira/.test(verb)) return action('case','Prem CAS per canviar el cas virtual.',{setting});
      if(/prepara/.test(verb)) return action('prepare','Prem PREPARA per configurar el maniquí del cas.',{setting});
      return action('Identificar punt','Selecciona el cas i clica el punt del model o prem PUNT.',{setting});
    }
    if(/retol|etiquet|segella|registra|anota/.test(verb)) return action('Retolar','Col·loca el recipient a la safata i prem RETOLA.');
    if(/afor/.test(verb)) return action('Aforar','Ajusta el volum amb els botons mL i prem AFORA.');
    if(/dissol|mescla|afegeix|dilueix/.test(verb)) return action('Mesclar','Col·loca el recipient a la safata i prem MESCLA.');
    if(/filtr/.test(verb)) return action('Filtrar','Col·loca el recipient a la safata i prem FILTRA.');
    if(/observ|llegeix|asseca|cristal/.test(verb)) return action('observe','Col·loca el material a la safata i prem OBSERVA per documentar-lo.');
    if(/revis|calcul|identifi|inspecc|mesurar/.test(verb)) return action('inspect','Col·loca el recipient a la safata i prem REVISA per comprovar-lo.');
    return action('prepare','Prem PREPARA al frontal de la safata de treball.');
  }

  function guidedTask() {
    const s=step();
    if(mode!=='guided3d'||!s||handoff) return null;
    const protocolKey=current.id+'·'+records().length;
    const task={tool:s.tool,key:protocolKey+'·'+choice,protocolKey,type:'tool'};
    if(s.tool==='centrifuge' && [9,28].includes(current.id)) {
      if(s.effect==='spin') return {...task,type:'rotor-run',practice:current.id,requiredRPM:current.id===9?2500:null,requiredMinutes:15};
      return {...task,type:'rotor-load',practice:current.id};
    }
    if(stationTools.has(s.tool)) return {...task,...stationGuide(s)};
    if(s.tool==='fridge') return {...task,type:current.id===14?'store':'collect'};
    if(s.tool!=='pipette') return task;
    if(/instal·la una punta/i.test(s.verb)) return {...task,type:'tip'};
    if(!['pipette','pour','dilute'].includes(s.effect)) return {...task,type:'pipette-tool'};
    const answer=s.options?.[s.correct]||'';
    const dose=[answer,s.result,s.verb,s.hint].map(text=>text?.match(/([\d.,]+)\s*(µL|μL|ml)\b/i)).find(Boolean);
    const parsed=dose?Number(dose[1].replace(/\./g,'').replace(',','.'))*(dose[2].toLowerCase()==='ml'?1000:1):0;
    const halfway=current.id===5&&s.verb.includes('dos passos');
    const twoSamples=current.id===9&&s.verb.startsWith('Transvasa');
    const volume=halfway?750:current.id===28?2200:Number.isFinite(parsed)&&parsed>=.5&&parsed<=12000 ? parsed : 500;
    const explicitModel=(s.verb+' '+answer).match(/\bP(?:5000|1000|200|100|20|10)\b/i)?.[0].toUpperCase();
    const compatible=Object.entries(window.labPipetteModels).filter(([,model])=>volume>=model.min&&volume<=model.max).map(([name])=>name);
    const instrumentModels=current.id===14?['P100','P200']:explicitModel&&compatible.includes(explicitModel)?[explicitModel]:compatible;
    const instrument=instrumentModels[0]||'P1000';
    const dilution=current.id===22?(s.verb.includes('D2')?{diluent:900,sourceParts:{water:9600,blue:2400},label:'Dissolució D1'}:{diluent:800,label:'Dissolució mare'}):null;
    return {...task,type:'transfer',volume,instrument,instrumentModels,twoSamples,repetitions:halfway||twoSamples?2:1,liquid:current.id===9?'red':[6,28].includes(current.id)?'water':'blue',
      dilution,sourceName:dilution?.label||(current.id===9?'Alíquota de mostra simulada':current.id===6?'Aigua estèril virtual':'Dissolució virtual de partida'),
      targetName:twoSamples?'Tub receptor de sang simulada':current.id===6?'Microtub receptor':'Recipient receptor'};
  }

  function immersiveHint(task) {
    if(task.type==='station') return task.instruction;
    if(task.type==='rotor-load') return 'Obre la tapa, agafa els tubs A i B i col·loca’ls en dos allotjaments diametralment oposats.';
    if(task.type==='rotor-run') return (task.requiredRPM?'Ajusta 2.500 rpm i 15 min amb els botons del frontal. ':'Ajusta les rpm i els minuts amb els botons del frontal. ')+'Tanca la tapa i prem START amb els dos tubs equilibrats.';
    if(task.type==='collect') return 'Obre la nevera, agafa el tub amb EDTA i deixa’l a la poiata central.';
    if(task.type==='store') return 'Agafa la safata de gel a la poiata i desa-la al prestatge de la nevera oberta.';
    if(task.type==='tip') return 'Agafa una micropipeta i clica la caixa de puntes. Si ja en porta una, expulsa-la al contenidor.';
    if(task.type==='transfer') {
      const count=task.repetitions>1?' Transferència '+(transfers+1)+' de '+task.repetitions+'.':'';
      const aim=task.twoSamples&&transfers===1?'Canvia la punta abans d’aspirar l’orina i dispensa a DESTÍ 2.':'Munta una punta i transfereix d’ORIGEN a DESTÍ.';
      const prefilled=task.dilution?' El vas DESTÍ ja conté '+task.dilution.diluent+' µL de diluent.':'';
      return (task.instrumentModels.length===1?'Agafa '+(task.instrument==='Graduada'?'la pipeta graduada':'la '+task.instrument)+'. ':'')+'Ajusta '+task.volume.toLocaleString('ca-ES')+' µL al visor amb la roda del ratolí o amb − / +. '+aim+prefilled+count;
    }
    if(task.type==='pipette-tool') return 'Agafa la micropipeta de la poiata per fer aquest pas.';
    return 'Acosta’t a '+equipment[task.tool][0].toLowerCase()+' i clica l’equip per fer el pas.';
  }

  function renderImmersiveGuide() {
    const card=$('#guide-3d');
    const active=mode==='guided3d';
    card.hidden=!active;
    const task=guidedTask();
    if(!active || !handoff) scene?.free.setGuide(task);
    if(!active) return;
    const done=records().length;
    const s=step();
    const available=practices.map(p=>'<option value="'+p.id+'"'+(p.id===current.id?' selected':'')+'>'+p.id+'. '+escape(p.title)+'</option>').join('');
    const lead='<div class="guide-3d-head"><label class="sr-only" for="immersive-practice">Pràctica</label><select id="immersive-practice">'+available+'</select><span>'+done+' / '+current.steps.length+'</span></div>';
    const theory=action('theory','Teoria (T)');
    if(handoff||!s) {
      const row=records().at(-1);
      card.innerHTML=lead+'<h3>'+escape(row?.label||'Pràctica acabada')+'</h3><p class="guide-result">'+escape(row?.result)+'</p><div class="actions">'+
        (s?action('next','Següent pas (N)','primary'):action('notebook','Quadern','primary'))+theory+
        (row?.tool==='microscope'?action('scope','Mira pel microscopi'):'')+
        (row?.effect==='capture'?action('photo','Desa una captura'):'')+
        '</div>';
      return;
    }
    const choices=(task.type.startsWith('rotor-')?[]:s.options||[]).map((value,index)=>'<label class="choice"><input type="radio" name="answer" value="'+index+'"'+(choice===index?' checked':'')+'><span>'+escape(value)+'</span></label>').join('');
    const hadFocus=card.contains(document.activeElement)&&document.activeElement.name==='answer';
    card.innerHTML=lead+'<h3>'+escape(s.verb)+'</h3><p>'+escape(s.hint)+'</p>'+
      (choices?'<div class="choices" role="group" aria-label="Configuració del pas">'+choices+'</div>':'')+
      '<p class="guide-target">'+escape(immersiveHint(task))+'</p>'+
      (feedback?'<div class="feedback bad" role="status">'+escape(feedback.text)+'</div>':'')+
      '<div class="actions">'+action('guided-locate','Apropa’m a l’equip')+theory+'</div>';
    if(hadFocus) $('input:checked',card)?.focus({preventScroll:true});
  }

  function locateImmersiveGuide() {
    const task=guidedTask();
    if(!task) return;
    const held=scene?.free.heldId();
    if(task.type==='collect'&&held==='edta') {scene?.free.home();return;}
    let target=task.tool;
    if(task.type==='store'&&held!=='gel-sample') target='gel-sample';
    if(task.actions?.includes('eject-tip')||task.actions?.includes('change-tip')) {
      // Cal una micropipeta amb punta: primer la micropipeta, després la caixa de puntes i al final el contenidor.
      const info=scene?.free.heldInfo?.();
      const pipetteHeld=Boolean(window.labPipetteModels[held?.toUpperCase()]||held==='graduada');
      target=!pipetteHeld?'p1000':!info?.tip&&stationEvidence.tipChange!==task.protocolKey?'tips':'tip-waste';
      if(pipetteHeld&&!info?.tip&&stationEvidence.tipChange===task.protocolKey) target='tips';
    }
    // Pasos que piden llevar un objeto al equipo: primero acerca al objeto; con él en la mano, al equipo.
    const loadFor={'hood-prep':'hood-sterile-tray','Preparar motlle':'gel-training','Col·locar gel':'gel-sample',program:task.tool==='autoclave'?'sterilization-package':null}[task.actions?.[0]];
    if(task.type==='station'&&loadFor&&held!==loadFor&&!scene?.free.installed?.(loadFor)) target=loadFor;
    // Cargar pocillos, correr o leer el gel exige tenerlo en la cubeta: si no está, primero el gel.
    if(task.type==='station'&&task.tool==='gel'&&['Carregar pou','Fer la cursa','Observar bandes'].includes(task.actions?.[0])&&held!=='gel-sample'&&!scene?.free.installed?.('gel-sample')) target='gel-sample';
    if(task.tool==='pipette') {
      const pipetteHeld=Boolean(window.labPipetteModels[held?.toUpperCase()]||held==='graduada');
      // Montar punta: con la micropipeta en la mano, a la caja de puntas (o al contenedor si ya lleva una).
      if(task.type==='tip') target=!pipetteHeld?'p1000':scene?.free.heldInfo?.()?.tip?'tip-waste':'tips';
      else target=task.type!=='transfer'?'p1000':pipetteHeld?(task.twoSamples&&transfers?'transfer-2':'transfer'):task.instrument.toLowerCase();
    }
    scene?.free.goTo(target);
    $('#scene').focus({preventScroll:true});
  }

  function onGuidedTool(id) {
    const task=guidedTask();
    if(task?.tool===id && task.type==='tool') {executeStep(true);return;}
    if(doors.includes(id)) {
      toggleDoor(id);
      if(id===task?.tool) showFreeNotice(immersiveHint(task));
      return;
    }
    if(task) showFreeNotice(immersiveHint(task));
  }

  function onGuidedBenchCheck(event) {
    if(mode==='guided3d' && handoff) {showFreeNotice('Pas completat. Prem SEGÜENT PAS (N) per continuar.');return false;}
    const task=guidedTask();
    if(task?.type==='tip') return event.action==='tip'&&checkGuideChoice(step());
    if(task?.type!=='transfer') return true;
    if(!checkGuideChoice(step())) return false;
    if(event.action==='tip') return true;
    if(task.instrumentModels.length&&!task.instrumentModels.includes(event.model)) {
      showFreeNotice('Fes servir '+(task.instrument==='Graduada'?'la pipeta graduada':task.instrumentModels.join(' o '))+' per a aquest pas.');
      return false;
    }
    if(Math.abs(event.volume-task.volume)>.00001) {
      showFreeNotice('El protocol demana '+task.volume.toLocaleString('ca-ES')+' µL. Ajusta el volum abans d’aspirar o expulsa la punta si ja està carregada.');
      return false;
    }
    const suffix=task.twoSamples&&transfers?'-2':'';
    const expected=(event.action==='aspirate'?'guided-source':'guided-target')+suffix;
    if(event.id===expected) return true;
    showFreeNotice(event.action==='aspirate'?'Aspira del vas d’origen d’aquest pas.':'Dispensa al recipient receptor d’aquest pas.');
    return false;
  }

  function onGuidedManipulation(event) {
    const task=guidedTask();
    const s=step();
    if(!task) return;
    if(task.tool==='waste'&&task.actions?.includes('eject-tip')&&event.action==='eject-tip') {
      reportStation('waste','eject-tip','Punta usada descartada al contenidor.');
      return;
    }
    if(task.tool==='waste'&&task.actions?.includes('change-tip')) {
      if(event.action==='eject-tip') stationEvidence.tipChange=task.protocolKey;
      if(event.action==='tip'&&stationEvidence.tipChange===task.protocolKey) reportStation('waste','change-tip','Punta usada retirada i punta nova instal·lada.');
    }
    if(task.type==='collect'&&event.id==='edta'&&event.action==='pick') {
      showFreeNotice('Tub d’EDTA a la mà. Porta’l a la poiata central.');
    }
    if(task.type==='transfer'&&event.action==='dispense'&&event.id.startsWith('guided-target')) {
      transfers++;
      if(transfers===task.repetitions) executeStep(true,null,event.model+' · '+event.volume.toLocaleString('ca-ES')+' µL per transferència · '+transfers+' '+(transfers===1?'transferència':'transferències')+'.');
      else renderImmersiveGuide();
      return;
    }
    if((task.type==='collect'&&event.id==='edta'&&event.action==='place') ||
      (task.type==='store'&&event.id==='gel-sample'&&event.action==='store') ||
      (task.type==='tip'&&event.action==='tip')) executeStep(true);
    if(task.type==='pipette-tool'&&event.action==='pick'&&(window.labPipetteModels[event.id.toUpperCase()]||event.id==='graduada')&&checkGuideChoice(s)) executeStep(true);
  }

  function setFreePanel(visible) {
    $('.workspace').classList.toggle('free-panel',visible);
    $('#free-equipment').setAttribute('aria-expanded',String(visible));
  }

  function setMode(next) {
    if(mode==='guided3d' && next!=='guided3d') transfers=0;
    mode = next;
    const free = mode === 'free';
    const immersive = mode === 'guided3d';
    const walking = (free || immersive) && Boolean(scene?.free);
    if(!walking) $('#scope-live').hidden=true;
    $('.workspace').classList.toggle('first-person',walking);
    $('#free-overlay').hidden = !walking;
    $('#free-equipment').hidden = immersive;
    $('#guided-mode').setAttribute('aria-pressed',String(immersive));
    $('#guided-mode').textContent = immersive ? 'Vista general' : 'Guia en 3D';
    $('.viewport').classList.toggle('guided-first-person',immersive);
    setFreePanel(false);
    scene?.free.setActive(walking,free);
    freeUI?.setActive(free&&walking);
    $('#mode').setAttribute('aria-pressed',String(free));
    $('#mode').textContent = free ? 'Torna a la guia' : 'Exploració lliure';
    $('#scene-hint').textContent = walking ? (free ? 'WASD per caminar · Fletxes o botó dret per mirar · Clic per agafar o usar' : 'WASD · Botó dret per mirar · Clic per agafar o usar') : 'Arrossega per girar · Roda o pessic per apropar';
    if (walking) {
      setMarker(immersive ? step()?.tool : null);
      $('#view-label').textContent = immersive ? 'Guia en 3D' : 'Primera persona';
      $('#scene').focus({preventScroll:true});
    } else if (free) {
      setMarker(null);
      setView('overview');
    } else {
      setMarker(step()?.tool);
      setView(current.zone);
    }
    switchTab(free ? 'equipment' : 'guide');
  }

  function onFreeTool(id) {
    if (mode === 'guided3d') {onGuidedTool(id);return;}
    if (doors.includes(id)) {
      toggleDoor(id);
      showFreeNotice(equipment[id][0]+' · '+(opening[id]?'Obert':'Tancat'));
      return;
    }
    if(document.pointerLockElement === $('#scene')) document.exitPointerLock();
    setFreePanel(true);
    selectTool(id);
    $('#view-label').textContent = 'Primera persona';
  }

  $('#mode').addEventListener('click',()=>setMode(mode === 'free' ? 'guided' : 'free'));
  $('#guided-mode').addEventListener('click',()=>{
    if(!scene?.free) {toast('La vista 3D no està disponible.');return;}
    setMode(mode === 'guided3d' ? 'guided' : 'guided3d');
  });
  $('#free-lock').addEventListener('click',()=>scene?.free.lock());
  $('#scope-hide').addEventListener('click',()=>{$('#scope-live').hidden=true;});
  $('#free-home').addEventListener('click',()=>scene?.free.home());
  $('#free-sound')?.addEventListener('click',async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    const enabled=await scene.audio.toggle();
    button.setAttribute('aria-pressed',String(enabled));
    button.textContent=enabled?'Silencia':'So';
    button.disabled=false;
  });
  $('#free-release').addEventListener('click',()=>scene?.free.release());
  $('#free-minus').addEventListener('click',event=>scene?.free.adjustVolume(-1,event.shiftKey));
  $('#free-plus').addEventListener('click',event=>scene?.free.adjustVolume(1,event.shiftKey));
  $('#free-eject').addEventListener('click',()=>scene?.free.ejectTip());
  $('#free-mix').addEventListener('click',()=>scene?.free.mix());
  $('#free-equipment').addEventListener('click',e=>setFreePanel(e.currentTarget.getAttribute('aria-expanded')!=='true'));
  $$('[data-walk]').forEach(button=>{
    button.addEventListener('pointerdown',e=>{
      button.setPointerCapture(e.pointerId);
      scene?.free.pad(button.dataset.walk,true);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(type,()=>scene?.free.pad(button.dataset.walk,false));
    }
  });
  // Calidad de imagen: normal → alta → 4K (se guarda y se recarga la vista; el progreso ya está guardado).
  {
    const levels=['normal','alta','4k'],labels={normal:'SD',alta:'HD','4k':'4K'};
    const titles={normal:'Qualitat d’imatge: normal',alta:'Qualitat d’imatge: alta','4k':'Qualitat d’imatge: 4K'};
    let now='alta';try{now=new URLSearchParams(location.search).get('calidad')||localStorage.getItem('lab3d-calidad')||'alta';}catch{}if(!levels.includes(now))now='alta';
    const button=$('#quality'),tr=window.labT||String;
    button.textContent=labels[now];button.title=button.ariaLabel=tr(titles[now]);
    button.addEventListener('click',()=>{
      const next=levels[(levels.indexOf(now)+1)%levels.length];
      try{localStorage.setItem('lab3d-calidad',next);localStorage.removeItem('lab3d-ajustos');}catch{}
      const url=new URL(location.href);url.searchParams.delete('calidad');location.replace(url);
    });
    $('#shot4k').addEventListener('click',()=>{
      try {
        const link=document.createElement('a');
        link.href=scene.capture4k('image/png');link.download='laboratorio-3d-4k.png';
        document.body.appendChild(link);link.click();link.remove();
        toast('Imatge 4K descarregada.');
      } catch {toast('No s’ha pogut generar la imatge 4K.');}
    });
  }
  $('#fullscreen').addEventListener('click',async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $('#viewport').requestFullscreen();
    } catch {toast('Aquest navegador no permet obrir la pantalla completa aquí.');}
  });

  renderZones();
  if (!current) {
    panel.innerHTML = '<p class="feedback bad">No s’han carregat les pràctiques.</p>';
    return;
  }
  try {
    scene = window.createLaboratory($('#scene'),{
      onSelect:selectTool,
      onFreeHUD:updateFreeHUD, onFreeLog:recordFree, onFreeNotice:showFreeNotice, onFreeTool,
      onFreeAsk:(title,done)=>freeUI?.ask(title,done), onFreeGoggles:on=>freeUI?.goggles(on),
      isOpen:id=>Boolean(opening[id]),
      beforeBenchAction:onGuidedBenchCheck, onFreeManipulation:onGuidedManipulation,
      stationDevice:id=>device[id],
      onStationRun:runStation,
      onStationDone:reportStation,
      onStationDisplay:(id,value)=>scene?.updateDisplay(id,value),
      onStationDoor:(id,open)=>toggleDoor(id,open),
      onRotorDoor:open=>toggleDoor('centrifuge',open),
      onRotorResult:result=>{
        if(mode==='free' && result.action==='run') recordFree({equipment:equipment.centrifuge[0],action:'Cicle complet',result:`${result.rpm} rpm · ${result.minutes} min virtuals`});
        const task=guidedTask();
        if(task?.type==='rotor-'+result.action) executeStep(true,result);
      },
      onFreeShortcut:code=>{if(mode==='guided3d' && code==='KeyT') openTheory();if(mode==='guided3d' && code==='KeyN' && handoff && step()) handleAction('next');},
      freeToolName:id=>equipment[id][0],
      freeToolAction:id=>mode==='guided3d' && step()?.tool===id && guidedTask()?.type==='tool'?'Fes el pas amb '+equipment[id][0].toLowerCase():doors.includes(id)?(opening[id]?'Tanca':'Obre'):'Obre els controls',
      onFreeLock:locked=>{
        $('#free-crosshair').hidden=!locked;
        $('#free-lock').textContent=locked?'Esc per alliberar':'Captura el ratolí';
      }
    });
    if(window.createFreeUI) freeUI=window.createFreeUI({viewport:$('#viewport'),scene,device,
      exit:()=>setMode('guided'),notebook:openNotebook,shot:()=>$('#shot4k').click(),
      panel:()=>setFreePanel($('#free-equipment').getAttribute('aria-expanded')!=='true')});
    const audioButton=$('#free-sound');
    if(audioButton) audioButton.hidden=!scene.audio.available;
    markerUpdate();
  } catch (error) {
    console.error(error);
    $('#scene-error').hidden = false;
  }
  // Gancho de pruebas: solo lectura de estado y selección de práctica/modo (no completa pasos).
  window.__labTest = {practices, step:()=>step(), task:()=>guidedTask(), records:()=>records(), current:()=>current.id,
    choose:id=>choosePractice(id), mode:m=>setMode(m), getMode:()=>mode, scene:()=>scene, state:()=>state, device};
  setMarker(step()?.tool);
  $('#source').textContent = current.id > 17 ? 'Fitxa del repte' : 'Consulta el dossier';
  renderPractices();
  renderPanel();
})();
