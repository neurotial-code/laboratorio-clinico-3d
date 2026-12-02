(() => {
  const chapters = window.labDossier.practices;
  const guide = [
    ['Materials i equips del laboratori','storage','Identificar l’equip i classificar els materials per tipus, ús i vida útil.'],
    ['Neteja, desinfecció i esterilització','wash','Preparar el vidre, rentar-lo i esterilitzar una càrrega virtual.'],
    ['Ús de la balança','bench','Comprovar el nivell i la tara, i anotar les pesades.'],
    ['Preparació i estandardització de dissolucions','bench','Calcular les masses i els volums, preparar dissolucions i comprovar el menisc.'],
    ['Micropipetes i dilucions seriades','bench','Seleccionar el rang i preparar alíquotes i bancs de dilució.'],
    ['Treball a la cabina de flux laminar','bench','Preparar la cabina i omplir deu microtubs amb aigua simulada.'],
    ['Microscopi òptic, enfocament i captura','optics','Enfocar la lletra a, els fils i les preparacions amb diferents objectius.'],
    ['Verificació gravimètrica d’equips','bench','Fer repeticions, anotar les masses i comparar la precisió i l’exactitud.'],
    ['Centrifugació','analysis','Separar sobrenedant i sediment en dos simulants clínics.'],
    ['Filtració i cristal·lització','bench','Separar sorra i sulfat i comparar masses recuperades.'],
    ['Recollida de mostres d’orina','samples','Comparar la recollida simulada i la tira multireactiva.'],
    ['Recollida d’exsudats','samples','Recollir i identificar mostres sobre un model virtual.'],
    ['Recollida de mostres cutànies','samples','Identificar tres mostres simulades de pell, cabell i ungles.'],
    ['Electroforesi en gel d’agarosa','analysis','Preparar el tampó i el gel i comparar la migració dels colorants.'],
    ['Dissolucions amortidores','analysis','Mesurar pH i comparar l’efecte d’afegir un titulant abans i després de diluir el tampó.'],
    ['Espectrofotometria UV-visible','optics','Mesurar l’absorbància de colorants i calcular una concentració problema.'],
    ['Extracció de mostres sanguínies','samples','Identificar les estructures i comparar les dues tècniques sobre un model anatòmic.']
  ];
  const clean = rows => [...new Set(rows)].filter(row => row.length > 12 && !/^(data realització|fotos?$|https?:|figura \d|tipus de pràctica)/i.test(row));
  const split = (rows, start, end) => {
    const from = rows.findIndex(row => start.test(row));
    if (from < 0) return [];
    const to = rows.findIndex((row,index) => index > from && end.test(row));
    return rows.slice(from+1,to < 0 ? undefined : to);
  };
  const all = guide.map(([title,zone,intro],index) => {
    const id = index + 1;
    const p = chapters[id];
    const rows = p.paragraphs;
    const materials = clean(split(rows,/^Materials(?: i reactius)?$/i,/^(Fonaments teòrics|Procediment experimental|Introducció|Fonament teòric)$/i)).slice(0,48);
    const questions = clean(split(rows,/^Full de resultats/i,/^(Formulari|Valoració de la pràctica)/i)).filter(row=>/\?|^(calcula|anota|explica|compara|indica|fes|descriu|comenta|representa|quines)/i.test(row)).slice(0,9);
    return {id,title,zone,intro,materials:materials.length?materials:['Material de la pràctica'],steps:[],questions:questions.length?questions:['Quin resultat has obtingut i com l’interpretes?'],cold:id===9?['Simulant de sang amb EDTA']:id===14?['Gel d’agarosa submergit en TAE']:undefined};
  });
  window.practicesA = all.slice(0,8);
  window.practicesB = all.slice(8);
})();