(() => {
  const number = (label, initial, min, max, step = 1) => ({label, initial, min, max, step});
  const select = (label, options, initial = options[0]) => ({label, initial, options});
  const equipment = {
    tray: ['Poiata i safata', 'bench', 'Prepara tubs, reactius, filtres i etiquetes a la superfície de treball.', '⌗', {
      volume: number('Volum (ml)', 10, 0, 1000, .1),
      vessel: select('Recipient', ['Tub d’assaig','Vas de precipitats','Matràs aforat','Erlenmeyer','Placa de Petri','Cristal·litzador','Proveta','Portaobjectes']),
      label: {label:'Etiqueta',initial:'Mostra A'}
    }, ['Retolar','Mesclar','Aforar','Filtrar']],
    balance: ['Balança', 'bench', 'Col·loca el recipient al plat i tara abans de llegir la massa neta.', '⚖', {
      sample: number('Massa afegida (g)', 5.3, 0, 500, .001),
      vessel: select('Recipient', ['Vidre de rellotge','Vas de precipitats','Sense recipient'])
    }, ['Tarar','Pesar','Netejar el plat']],
    pipette: ['Micropipetes', 'bench', 'Selecciona la micropipeta i el seu volum. Munta una punta, aspira i dispensa al recipient.', '↧', {
      model: select('Model', ['P10','P20','P100','P200','P1000','P5000'], 'P1000'),
      volume: number('Volum (µL)', 500, 0.1, 5000, .1),
      liquid: select('Líquid', ['Aigua destil·lada','Colorant','Tampó','Simulant clínic'])
    }, ['Muntar punta','Aspirar','Dispensar','Expulsar punta']],
    hood: ['Cabina de flux laminar', 'bench', 'Comprova el vidre, el flux i la il·luminació abans de preparar el material.', '≋', {}, ['Activar flux','Llums de treball','Cicle UV','Netejar']],
    fridge: ['Nevera', 'storage', 'Obre la porta per veure el contingut i treure o tornar els materials refrigerats.', '▤', {}, []],
    storage: ['Armari de material', 'storage', 'Obre l’armari i organitza el material fungible, els estris reutilitzables i els reactius.', '▥', {}, []],
    sink: ['Pica i neteja', 'wash', 'Controla l’aixeta i segueix la seqüència de neteja del material de vidre.', '≈', {}, ['Aixeta','Sabó','Esbandida amb aigua destil·lada','Assecar']],
    waste: ['Residus', 'wash', 'Classifica els consumibles segons el seu ús en la pràctica.', '♲', {
      type: select('Material', ['Punta de pipeta','Agulla de demostració','Solució de colorant','Paper net']),
      bin: select('Contenidor', ['Biològic','Punxants','Químic','Paper'])
    }, ['Descartar']],
    autoclave: ['Autoclau', 'wash', 'Comprova la càrrega i la porta abans d’iniciar el cicle virtual.', '♨', {
      temperature: select('Temperatura', ['121 °C','134 °C']),
      program: select('Programa', ['Amb embolcall','Sense embolcall'])
    }, ['Comprovar aigua','Carregar','Iniciar cicle']],
    microscope: ['Microscopi òptic', 'optics', 'Observa el camp de la preparació. Canvia l’objectiu, l’enfocament i la posició.', '◉', {
      sample: select('Preparació', ['Lletra a','Fils creuats','Cèl·lules simulades']),
      power: select('Objectiu', ['4×','10×','40×','100×']),
      focus: number('Enfocament', 52, 0, 100),
      shift: number('Posició horitzontal de platina', 0, -50, 50)
    }, ['Observar','Capturar camp']],
    spec: ['Espectrofotòmetre', 'optics', 'Selecciona la longitud d’ona, fes el blanc i llegeix la mostra.', '∿', {
      wavelength: select('Longitud d’ona', ['545','595','620','660'], '660'),
      dye: select('Colorant', ['Blau de metilè','Cristall violeta','Fucsina àcida','Verd malaquita']),
      concentration: number('Concentració (mg/ml)', .1, 0, 1, .01)
    }, ['Fer el blanc','Mesurar']],
    ph: ['pH-metre', 'analysis', 'Calibra en dos punts. Registra el pH i observa la resposta del tampó quan hi afegeixes una alíquota.', '⋮', {
      liquid: select('Solució', ['Tampó fosfat','Aigua destil·lada','Tampó diluït','TAE']),
      reagent: select('Titulant', ['HCl','NaOH']),
      volume: number('Alíquota (ml)', 1, .1, 10, .1)
    }, ['Calibrar pH 7,00','Calibrar pH 4,01','Mesurar','Afegir titulant','Reiniciar valoració']],
    gel: ['Electroforesi', 'analysis', 'Tria el pou i carrega colorants. Simula la migració i compara les bandes.', '▦', {
      well: number('Pou', 1, 1, 10),
      dye: select('Colorant', ['Blau de metilè','Safranina','Fucsina','Verd malaquita','Cristall violeta','Problema']),
      voltage: number('Tensió (V)', 150, 25, 200),
      current: number('Intensitat (mA)', 300, 10, 400),
      time: number('Temps (min)', 30, 1, 60)
    }, ['Carregar pou','Fer la cursa','Buidar cubeta']],
    centrifuge: ['Centrífuga', 'analysis', 'Equilibra el rotor amb dos tubs oposats. Tanca la tapa abans del gir.', '◎', {
      speed: number('Velocitat (rpm)', 2500, 200, 5000, 100),
      time: number('Temps (min)', 15, 1, 60),
      rotor: select('Disposició', ['Dos tubs oposats, mateixa massa','Dos tubs contigus','Només un tub'])
    }, ['Carregar tubs','Iniciar gir']],
    mannequin: ['Model anatòmic', 'samples', 'Treballa amb un maniquí i identifica les mostres amb un codi fictici.', '✚', {
      sample: select('Cas', ['Venes','Artèries','Sistema obert','Sistema tancat','Capil·lar','Micció aïllada','Nasal','Faringi','Pell','Cabell','Ungles']),
      code: {label:'Identificador fictici',initial:'SIM-001'}
    }, ['Identificar punt','Simular recollida','Etiquetar mostra']]
  };
  window.labEquipment = equipment;
  const format = (value, digits = 2) => new Intl.NumberFormat('ca-ES', {minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
  const spectrum = {
    'Blau de metilè': [.16,.42,.71,.88],
    'Cristall violeta': [.49,.83,.31,.12],
    'Fucsina àcida': [.79,.25,.13,.06],
    'Verd malaquita': [.12,.51,.86,.27]
  };
  const wavelengths = ['545','595','620','660'];
  window.labSpectrum = (dye, wavelength, concentration) => {
    const absorbance = spectrum[dye][wavelengths.indexOf(String(wavelength))] * concentration * 1.25;
    return {absorbance, transmittance:100 * Math.pow(10,-absorbance)};
  };
  const pipettes = {P10:[.5,10],P20:[2,20],P100:[10,100],P200:[20,200],P1000:[100,1000],P5000:[500,5000]};
  const containers = {'Punta de pipeta':'Biològic','Agulla de demostració':'Punxants','Solució de colorant':'Químic','Paper net':'Paper'};
  const vessels = {'Vidre de rellotge':18.420,'Vas de precipitats':45.108,'Sense recipient':0};
  const ranges = ['Tampó fosfat','Aigua destil·lada','Tampó diluït','TAE'];
  const computePh = (d) => {
    const i = ranges.indexOf(d.liquid);
    const changed = Math.max(-6, Math.min(6, d.titration || 0));
    const effect = (value) => [7.21,7,7.21,8][i] + Math.tanh(value * [.13,1.3,.27,.11][i]) * [3,6,3,3][i];
    return {value: effect(changed), base: effect(0)};
  };
  const fail = text => ({text,bad:true});
  const ok = (text,extra={}) => ({text,...extra});
  window.runLabEquipment = (id, action, d, open) => {
    if (id === 'tray') {
      if (action === 'Retolar' && !String(d.label).trim()) return fail('Escriu una etiqueta abans de retolar.');
      if (action === 'Retolar') return ok(d.vessel + ' · ' + d.label);
      if (action === 'Mesclar') return ok(format(d.volume,1) + ' ml mesclats al recipient.');
      if (action === 'Aforar') return ok('Menisc ajustat a ' + format(d.volume,1) + ' ml.');
      return ok('Filtrat separat del residu sòlid.',{effect:'filter'});
    }
    if (id === 'balance') {
      if (action === 'Tarar') {d.tare = vessels[d.vessel]; return ok('0,000 g');}
      if (action === 'Netejar el plat') {d.tare = 0; d.sample = 0; return ok('Plat net.');}
      return ok(format(Math.max(0, vessels[d.vessel] + d.sample - (d.tare || 0)),3) + ' g',{effect:'weigh'});
    }
    if (id === 'pipette') {
      if (action === 'Muntar punta') {
        if (d.tip) return fail('Expulsa la punta anterior abans d’instal·lar-ne una de nova.');
        d.tip = true;
        return ok('Punta nova instal·lada a la ' + d.model + '.');
      }
      if (!d.tip) return fail('Munta una punta compatible.');
      if (action === 'Expulsar punta') {d.tip = false; d.aspirated = 0; return ok('Punta descartada.');}
      if (action === 'Aspirar') {
        const [min,max] = pipettes[d.model];
        if (d.volume < min || d.volume > max) return fail('Rang de la ' + d.model + ' · ' + min + '–' + max + ' µL.');
        if (d.aspirated) return fail('Dispensa el líquid de la punta abans de tornar a aspirar.');
        d.aspirated = d.volume;
        return ok(format(d.aspirated,1) + ' µL aspirats de ' + d.liquid.toLowerCase() + '.',{effect:'pipette'});
      }
      if (!d.aspirated) return fail('Aspira el líquid abans de dispensar.');
      const volume = d.aspirated; d.aspirated = 0; d.dispensed = (d.dispensed || 0) + volume;
      return ok(format(volume,1) + ' µL dispensats · Total ' + format(d.dispensed,1) + ' µL.',{effect:'pour'});
    }
    if (id === 'hood') {
      if (action === 'Cicle UV') return open ? fail('Tanca el vidre per iniciar el cicle virtual.') : ok('Cicle UV virtual.',{effect:'uv'});
      if (action === 'Activar flux') {d.air = !d.air; return ok(d.air ? 'Flux d’aire actiu.' : 'Flux aturat.');}
      if (action === 'Llums de treball') {d.light = !d.light; return ok(d.light ? 'Llum de treball encesa.' : 'Llum apagada.');}
      return ok('Superfície neta.',{effect:'wash'});
    }
    if (id === 'sink') {
      if (action === 'Aixeta') {d.water = !d.water; return ok(d.water ? 'Aixeta oberta.' : 'Aixeta tancada.',{effect:d.water?'wash':''});}
      if (action === 'Sabó') {d.soap = true; return ok('Sabó aplicat.');}
      if (action === 'Esbandida amb aigua destil·lada') {
        if (!d.soap) return fail('Renta la peça amb sabó abans de l’esbandida final.');
        d.rinsed = true; return ok('Esbandida completada.',{effect:'wash'});
      }
      if (!d.rinsed) return fail('Esbandeix la peça abans de deixar-la assecar.');
      d.soap = false; d.rinsed = false; d.water = false;
      return ok('Peça a l’escorredor.');
    }
    if (id === 'waste') {
      if (containers[d.type] !== d.bin) return fail('Tria el contenidor del material seleccionat.');
      return ok('Material classificat al contenidor ' + d.bin.toLowerCase() + '.');
    }
    if (id === 'autoclave') {
      if (action === 'Comprovar aigua') {d.water = true; return ok('Dipòsit d’aigua destil·lada verificat.');}
      if (action === 'Carregar') {
        if (!open) return fail('Obre la porta per introduir la càrrega.');
        d.loaded = true; return ok('Càrrega al recipient. Tanca la porta.');
      }
      if (open || !d.loaded || !d.water) return fail('Comprova l’aigua, introdueix la càrrega i tanca la porta.');
      d.loaded = false;
      return ok(d.temperature + ' · ' + d.program + ' · Cicle virtual complet.',{effect:'sterilize'});
    }
    if (id === 'microscope') return ok(d.power + ' d’objectiu · ' + d.sample,{scope:true,capture:action==='Capturar camp'});
    if (id === 'spec') {
      if (action === 'Fer el blanc') {d.blank = d.wavelength; return ok('Blanc registrat a ' + d.wavelength + ' nm.');}
      if (d.blank !== d.wavelength) return fail('Fes el blanc a la longitud d’ona seleccionada.');
      const value = window.labSpectrum(d.dye,d.wavelength,d.concentration);
      return ok(format(value.absorbance,3) + ' A · ' + format(value.transmittance,1) + ' %T',{effect:'spectrum'});
    }
    if (id === 'ph') {
      if (action.startsWith('Calibrar')) {
        const point = action.endsWith('7,00') ? '7,00' : '4,01';
        if (!d.calibration) d.calibration = [];
        if (!d.calibration.includes(point)) d.calibration.push(point);
        return ok('Patró pH ' + point + ' registrat.');
      }
      if (action === 'Reiniciar valoració') {d.titration = 0; return ok('Alíquota nova.');}
      if ((d.calibration || []).length < 2) return fail('Calibra amb els patrons pH 7,00 i pH 4,01.');
      if (d.lastLiquid !== d.liquid) {d.titration = 0; d.lastLiquid = d.liquid;}
      if (action === 'Afegir titulant') d.titration += d.reagent === 'HCl' ? -d.volume : d.volume;
      return ok('pH ' + format(computePh(d).value) + ' · ' + format(Math.abs(d.titration || 0),1) + ' ml',{effect:'read'});
    }
    if (id === 'gel') {
      if (!d.wells) d.wells = {};
      if (action === 'Buidar cubeta') {d.wells = {}; return ok('Cubeta buida.');}
      if (action === 'Carregar pou') {d.wells[d.well] = d.dye; return ok('Pou ' + d.well + ' · ' + d.dye + '.');}
      if (!Object.keys(d.wells).length) return fail('Carrega com a mínim un pou.');
      if (open) return fail('Tanca la tapa abans de connectar la font virtual.');
      return ok(d.voltage + ' V · ' + d.current + ' mA · ' + d.time + ' min virtuals.',{effect:'runGel'});
    }
    if (id === 'centrifuge') {
      if (action === 'Carregar tubs') {
        if (!open) return fail('Obre la tapa abans de carregar el rotor.');
        d.loaded = true; return ok('Rotor carregat.');
      }
      if (open || !d.loaded) return fail('Carrega els tubs i tanca la tapa abans del gir.');
      if (d.rotor !== 'Dos tubs oposats, mateixa massa') return fail('El rotor està desequilibrat.');
      return ok(d.speed + ' rpm · ' + d.time + ' min virtuals · Fraccions separades.',{effect:'spin'});
    }
    if (id === 'mannequin') {
      if (action === 'Identificar punt') {d.site = d.sample; d.collected = false; return ok('Punt del model identificat · ' + d.sample + '.');}
      if (d.site !== d.sample) return fail('Identifica el punt del model per a aquest cas.');
      if (action === 'Simular recollida') {d.collected = true; return ok('Material de demostració recollit.',{effect:'pour'});}
      if (!d.collected || !String(d.code).trim()) return fail('Recull la mostra simulada i indica un codi fictici.');
      return ok('Mostra etiquetada · ' + d.code + ' · ' + d.sample + '.');
    }
    return ok('Equip seleccionat.');
  };
})();