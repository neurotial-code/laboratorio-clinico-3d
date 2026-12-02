(() => {
  const challenge = (id,title,zone,intro,materials,steps,questions) => ({
    id,title,zone,intro,materials,
    steps:steps.map(([tool,verb,hint,result,options,correct=0,effect])=>({tool,verb,hint,result,options,correct,effect})),
    questions
  });
  window.practicesExtra = [
    challenge(18,'Precisió i tara', 'bench','Compara la massa bruta, la tara i la massa neta d’una mostra sòlida.', ['Balança analítica','Vidre de rellotge','Sorra','Espàtula'],[
      ['balance','Comprovar el zero','Abans d’afegir el recipient, comprova que el plat sigui buit i net.','Lectura en buit de 0,000 g.'],
      ['balance','Pesar el vidre buit','Col·loca el recipient al centre del plat.','Tara de referència: 18,420 g.',null,0,'weigh'],
      ['balance','Calcular la massa neta','La lectura amb la mostra és 24,675 g.','Massa neta: 6,255 g.',['6,255 g','24,675 g','43,095 g'],0,'weigh'],
      ['tray','Registrar la pesada','Retola el recipient amb la massa del material.','Mostra i massa registrades.'],
      ['sink','Netejar el material','Retira el sòlid i esbandeix el vidre.','Estació endreçada.']
    ],['Quan convé tarar i quan convé pesar per diferència?']),
    challenge(19,'Densitat de dues dissolucions','bench','Mesura volums iguals d’aigua i de dissolució de sacarosa i calcula’n la densitat.',['Balança de precisió','Proveta','Vas de precipitats','Aigua destil·lada','Dissolució de sacarosa'],[
      ['tray','Mesurar el volum','Llegeix el menisc a l’altura dels ulls.','Dos volums de 25,0 ml preparats.'],
      ['balance','Pesar l’aigua','Tara el recipient i afegeix el primer líquid.','Massa neta: 25,0 g.',null,0,'weigh'],
      ['balance','Pesar la dissolució','Utilitza el mateix volum i una tara nova.','Massa neta: 28,5 g.',null,0,'weigh'],
      ['balance','Comparar les densitats','Divideix cada massa pel volum corresponent.','Aigua: 1,00 g/ml. Sacarosa: 1,14 g/ml.',['0,88 i 1,00 g/ml','1,00 i 1,14 g/ml'],1]
    ],['Quina mostra té més massa amb el mateix volum? Explica-ho.']),
    challenge(20,'Elecció de micropipeta','bench','Resol quatre dispensacions triant un model dins del seu interval de treball.',['P10','P20','P200','P1000','Puntes compatibles','Aigua destil·lada','Gradeta'],[
      ['pipette','Dispensar 3 µL','Selecciona un model que inclogui 3 µL i una punta compatible.','3 µL dispensats.',['P10','P200'],0,'pipette'],
      ['pipette','Dispensar 18 µL','Comprova el límit superior.','18 µL dispensats.',['P10','P20'],1,'pipette'],
      ['pipette','Dispensar 175 µL','Selecciona l’interval adequat.','175 µL dispensats.',['P20','P200','P1000'],1,'pipette'],
      ['pipette','Dispensar 740 µL','Canvia la punta abans de transferir al tub nou.','740 µL dispensats.',['P1000','P200'],0,'pipette'],
      ['waste','Retirar les puntes','Classifica el consumible i recull la gradeta.','Material descartat.']
    ],['Per què pot empitjorar la dispensació si s’opera fora del rang?']),
    challenge(21,'Dissolució de concentració coneguda','bench','Prepara 100 ml de sacarosa al 5% m/V i calcula la massa que necessites.', ['Sacarosa','Aigua destil·lada','Balança','Matràs aforat','Vareta de vidre'],[
      ['balance','Calcular i pesar la sacarosa','El percentatge m/V expressa grams per cada 100 ml de dissolució.','5,00 g de sacarosa pesats.',['0,50 g','5,00 g','50,0 g'],1,'weigh'],
      ['tray','Dissoldre el solut','Comença amb menys aigua que el volum final.','Dissolució homogènia.'],
      ['tray','Aforar a 100 ml','Transfereix sense perdre solut i enrasar al matràs.','Volum final de 100 ml.',null,0,'pour'],
      ['tray','Identificar l’ampolla','Indica solut, concentració, data i codi.','Sacarosa al 5% m/V identificada.']
    ],['Quanta sacarosa caldria per obtenir 250 ml a la mateixa concentració?']),
    challenge(22,'Dilució desconeguda d’un colorant','bench','Fes una dilució en dos passos i determina el factor global.', ['Colorant alimentari','Aigua destil·lada','Micropipeta','Puntes','Microtubs de 1,5 ml'],[
      ['tray','Etiquetar els tres tubs','Organitza’ls com a mare, D1 i D2.','Tres tubs a la gradeta.'],
      ['pipette','Preparar D1','Combina 200 µL de mare amb 800 µL de diluent.','D1 representa 1:5 de la mare.',null,0,'dilute'],
      ['pipette','Preparar D2','Transfereix 100 µL de D1 a 900 µL de diluent nou.','D2 representa 1:10 de D1.',null,0,'dilute'],
      ['balance','Calcular el factor global','Multiplica els dos factors de dilució.','D2 representa 1:50 de la mare.',['1:15','1:50','1:500'],1]
    ],['Quina concentració tindrà D2 si la mare és de 10 mg/ml?']),
    challenge(23,'Identificació de colorants per espectre','optics','Classifica una mostra problema amb les lectures del seu espectre visible.', ['Espectrofotòmetre UV-Vis','Cubetes','Aigua destil·lada','Colorants virtuals'],[
      ['spec','Preparar el blanc','Quina cubeta fas servir per ajustar el punt de referència?','Blanc preparat.',['Solució problema','Aigua destil·lada'],1],
      ['spec','Llegir a quatre longituds d’ona','Simula el blanc per a cada longitud d’ona.','545 nm: 0,10 A · 595 nm: 0,23 A · 620 nm: 0,39 A · 660 nm: 0,48 A.',null,0,'spectrum'],
      ['spec','Trobar el màxim','Identifica la longitud d’ona amb l’absorbància més gran.','Màxim observat a 660 nm.',['545 nm','620 nm','660 nm'],2],
      ['spec','Comparar amb els patrons','Dels patrons disponibles, el blau de metilè presenta el màxim a 660 nm.','Mostra compatible amb blau de metilè.']
    ],['Per què és preferible registrar diversos punts abans de proposar la identitat?']),
    challenge(24,'Cubeta i control d’errors','optics','Detecta una empremta i un blanc desactualitzat a l’espectrofotòmetre.', ['Espectrofotòmetre UV-Vis','Cubetes','Paper sense pelussa','Aigua destil·lada'],[
      ['spec','Llegir una cubeta amb una empremta','Revisa l’estat de les dues cares que travessa el feix.','Lectura anòmala: 0,37 A.'],
      ['tray','Preparar la cubeta de nou','Què faries abans de repetir la mesura?','Cares òptiques netes.',['Agitar i fer més bombolles','Netejar amb paper sense pelussa'],1],
      ['spec','Canviar la longitud d’ona','Tria el control que cal tornar a aplicar.','Blanc nou registrat.',['Repetir el blanc','Mantenir el blanc anterior'],0],
      ['spec','Mesurar de nou','Compara dues lectures de la cubeta neta.','Lectures repetides: 0,211 i 0,213 A.']
    ],['Quina anomalia has detectat i com l’has corregit?']),
    challenge(25,'Calibratge i deriva del pH-metre','analysis','Identifica un problema de calibratge amb una mostra de control.', ['pH-metre','Patrons pH 7,00 i 4,01','Aigua destil·lada','Control pH 6,00'],[
      ['ph','Llegir el control inicial','Llegeix la mostra de control abans de l’ajust.','Control indicat com pH 5,72.'],
      ['sink','Esbandir l’elèctrode virtual','Retira el líquid de la comprovació abans de canviar de patró.','Elèctrode preparat.'],
      ['ph','Executar un calibratge de dos punts','Tria els patrons correctes.','Punts enregistrats.',['pH 7,00 i 4,01','Aigua i pH 7,00'],0],
      ['ph','Repetir el control','Mesura dues vegades el control.','Lectures de pH 6,01 i 6,00.',null,0,'read']
    ],['Distingeix entre verificar un control i calibrar l’equip.']),
    challenge(26,'Capacitat d’un tampó diluït','analysis','Compara com canvia el pH d’un tampó sense diluir i d’una mostra diluïda.', ['pH-metre','Tampó fosfat virtual','Aigua destil·lada','Titulant virtual','Matràs'],[
      ['tray','Separar les alíquotes','Prepara una alíquota original i una diluïda al doble de volum.','Dues alíquotes identificades.'],
      ['ph','Registrar el punt de partida','Mesura les dues alíquotes amb l’equip calibrat.','pH inicial pròxim a 7,21 en totes dues.',null,0,'read'],
      ['ph','Aplicar la mateixa addició virtual','Observa quina de les dues es desplaça més del pH inicial.','Original: pH 6,83. Diluït: pH 6,41.'],
      ['ph','Interpretar l’efecte de la dilució','Quina de les dues ha mostrat més capacitat amortidora?','La preparació original ha canviat menys.',['Diluïda','Original'],1]
    ],['Què ha passat amb el pH inicial i amb la capacitat amortidora?']),
    challenge(27,'Inspecció de mostres i traçabilitat','samples','Aplica els criteris de treball del simulador a tres recipients ficticis.', ['Tubs de mostra','Etiquetes','Retolador','Safata','Contenidor biològic'],[
      ['tray','Inspeccionar la mostra A','L’etiqueta és llegible, el recipient està segellat i concorda amb la fitxa.','Mostra A acceptada.',['Acceptar','Rebutjar'],0],
      ['tray','Inspeccionar la mostra B','El recipient no té cap codi que el vinculi a la petició.','Mostra B apartada.',['Acceptar','Rebutjar i registrar la incidència'],1],
      ['mannequin','Inspeccionar la mostra C','La fitxa diu SIM-014 i el tub diu SIM-041.','Concordança pendent de resoldre.',['Corregir el tub sense comprovar','Registrar la discrepància'],1],
      ['waste','Tancar la incidència','Deixa les mostres segregades i anota el motiu de cadascuna.','Traçabilitat registrada.']
    ],['Quines dades són necessàries per identificar inequívocament una mostra?']),
    challenge(28,'Equilibri del rotor de la centrífuga','analysis','Organitza càrregues parelles i comprova l’efecte de la massa en el rotor.', ['Centrífuga','Adaptadors','Tubs de 15 ml','Aigua destil·lada','Balança'],[
      ['balance','Comprovar les masses','El tub A fa 14,3 g i el contrapès fa 12,1 g.','Diferència inicial de 2,2 g.',null,0,'weigh'],
      ['pipette','Ajustar el contrapès d’aigua','Quanta massa falta al contrapès?','Contrapès ajustat a 14,3 g.',['1,1 g','2,2 g','12,1 g'],1,'pour'],
      ['centrifuge','Col·locar els tubs','Quina posició fa que la càrrega quedi equilibrada?','Els dos tubs queden diametralment oposats.',['Posicions oposades','Posicions contigües'],0],
      ['centrifuge','Provar el programa','Tanca la tapa i observa el gir de prova.','Cicle simulat complet.',null,0,'spin']
    ],['Explica què cal equilibrar encara que els tubs siguin iguals.']),
    challenge(29,'Filtració i recuperació del sòlid','bench','Compara massa teòrica i recuperada en un exercici amb sorra i aigua.', ['Sorra','Aigua destil·lada','Paper de filtre','Embut','Balança','Dessecador'],[
      ['balance','Pesar sorra i filtre','Registra cada lectura abans de començar.','Sorra: 4,00 g. Filtre: 0,55 g.',null,0,'weigh'],
      ['tray','Filtrar la suspensió','Munta paper, embut i recipient de recollida.','Sòlid al filtre i filtrat clar.',null,0,'filter'],
      ['tray','Assecar el residu','Avança el cicle virtual fins que el paper estigui sec.','Filtre més sorra seca: 4,33 g.'],
      ['balance','Calcular el rendiment','Resta la tara i divideix la massa recuperada per la inicial.','3,78 g de sorra i un rendiment del 94,5%.',['108,3%','94,5%','13,8%'],1]
    ],['On es pot perdre sorra en la preparació i la transferència?']),
    challenge(30,'Banda desconeguda en un gel','analysis','Compara els patrons i la barreja problema en un gel virtual de colorants.', ['Gel d’agarosa virtual','Cubeta','Micropipeta','Patrons de colorant'],[
      ['gel','Assignar pous','Mantingues un registre de patrons i mostra problema.','Pous 1–3 anotats.'],
      ['pipette','Carregar patrons i problema','Dispensa sense tocar el fons del pou.','Tres pous carregats.',null,0,'pipette'],
      ['gel','Executar la migració','Tanca la cubeta i avança el temps virtual.','Patró A: 8 mm. Patró B: 16 mm. Problema: 8 i 16 mm.',null,0,'runGel'],
      ['gel','Interpretar el patró de bandes','Quin patró explica millor les distàncies observades?','El problema conté dues bandes compatibles amb A i B.',['Només A','Només B','A i B'],2]
    ],['Quina evidència tens i què caldria per confirmar la interpretació?']),
    challenge(31,'Microscòpia i profunditat de camp','optics','Localitza una mostra, enfoca dos plans i compara camps de visió.', ['Microscopi òptic','Portaobjectes','Fils creuats','Preparació de cèl·lules simulades'],[
      ['microscope','Localitzar els fils','Comença amb l’objectiu de menor augment.','Mostra centrada a 4×.',['4×','40×','100×'],0,'focus'],
      ['microscope','Enfocar el fil de sota i el de sobre','Canvia la posició del comandament d’enfocament.','Dos plans separats visibles al visor.',null,0,'focus'],
      ['microscope','Comparar 4× i 40×','Què passa amb el tros de mostra visible quan augmenta l’objectiu?','El camp visible es fa més petit.',['Es fa més gran','Es fa més petit'],1,'focus'],
      ['microscope','Documentar l’observació','Captura un camp amb el pla enfocat.','Camp disponible al quadern.',null,0,'capture']
    ],['Com relaciones augment, il·luminació i profunditat de camp?']),
    challenge(32,'Control intern i repetibilitat','analysis','Compara dues sèries de mesures simulades i decideix quina cal investigar.', ['Balança de precisió','Pipeta P100','Aigua destil·lada','Material de control'],[
      ['balance','Registrar la sèrie A','Compara amb el valor de referència de 100,0 mg.','Sèrie A: 99,8 · 99,9 · 100,1 · 100,2 mg.'],
      ['balance','Registrar la sèrie B','Repeteix amb un segon equip virtual.','Sèrie B: 94,8 · 94,9 · 95,1 · 95,2 mg.'],
      ['balance','Distingir desviació i dispersió','Quina sèrie mostra un desplaçament estable respecte al valor de referència?','Sèrie B: desviació sistemàtica aproximada de −5,0 mg.',['Sèrie A','Sèrie B'],1],
      ['tray','Anotar la incidència','Registra l’equip, les dades i una comprovació abans de tornar-lo a fer servir.','Incidència i hipòtesi anotades.']
    ],['Calcula la mitjana de cada sèrie i proposa una comprovació.'])
  ];
  window.labTheory = {
    tray: ['Poiata, mescles i volums','Un matràs aforat té una marca que correspon al volum final. La proveta serveix per llegir volums amb menys precisió. Quan dissols un sòlid, dissol-lo primer i acaba d’enrasar al final. Llegeix el menisc a l’altura dels ulls.'],
    balance: ['Tara i massa neta','La massa bruta inclou recipient i mostra. La massa neta equival a massa bruta menys la tara. La tara posa a zero la lectura amb el recipient al plat. El recipient ha d’estar centrat i la lectura estabilitzada.'],
    pipette: ['Micropipetes i dilucions','Tria una micropipeta que inclogui el volum en el seu interval. 1 ml equival a 1.000 µL. El primer topall serveix per aspirar i el segon completa la dispensació. El factor de dilució és volum final dividit pel volum transferit.'],
    hood: ['Flux laminar i asèpsia','El filtre HEPA reté partícules i el ventilador dirigeix l’aire filtrat. Evita tapar les obertures i canvia un consumible si toca una superfície no preparada. El cicle UV virtual s’executa amb el vidre tancat.'],
    fridge: ['Conservació i identificació','La refrigeració retarda alguns canvis físics i químics. La temperatura i el període de conservació depenen de la mostra. Identifica el recipient i comprova la seva fitxa abans de desar-lo o treure’l.'],
    storage: ['Classificació del material','El material inventariable té una vida útil llarga. Els consumibles poden ser d’un sol ús o reutilitzables. El volum aforat correspon a una marca concreta, i el material graduat permet llegir diferents volums.'],
    sink: ['Neteja del material','La neteja retira restes i brutícia. La desinfecció redueix els microorganismes i l’esterilització elimina formes viables. L’esbandida final amb aigua destil·lada ajuda a evitar dipòsits de sals.'],
    waste: ['Separació de residus','Classifica el material pel seu ús i pel tipus de residu. Els punxants van en un contenidor rígid i separat. Conserva l’etiqueta durant el registre de les incidències.'],
    autoclave: ['Esterilització amb vapor','L’autoclau utilitza vapor a pressió. La càrrega, la circulació del vapor, el programa i el temps en condicionen l’efecte. A la simulació has de confirmar aigua, càrrega i tancament abans del cicle.'],
    microscope: ['Augment, enfocament i camp','L’augment total és el de l’objectiu multiplicat pel de l’ocular. Comença pel menor augment per localitzar la preparació. Amb més augment disminueixen el camp visible i la profunditat de focus. Ajusta suaument el micromètric.'],
    spec: ['Absorbància i transmitància','La transmitància és la fracció de llum que travessa la mostra. A = −log₁₀(T). Fes el blanc a cada longitud d’ona. A una longitud d’ona fixa, la recta patró relaciona absorbància i concentració.'],
    ph: ['pH, calibratge i tampons','El pH-metre estima el pH amb un elèctrode calibrat amb patrons. Un tampó resisteix els canvis de pH quan s’hi afegeix àcid o base. En diluir-lo, acostuma a disminuir la seva capacitat amortidora.'],
    gel: ['Migració en gel','Un camp elèctric fa migrar els colorants carregats. La direcció i la distància depenen de la càrrega i de la mobilitat. Compara bandes fetes en les mateixes condicions de gel, tampó i temps.'],
    centrifuge: ['Centrifugació i equilibri','El gir separa les fraccions segons les partícules i el medi. El sediment queda al fons del tub i el sobrenedant a sobre. Els tubs enfrontats han de tenir masses equivalents per reduir el desequilibri.'],
    mannequin: ['Mostres i traçabilitat','Tots els casos del laboratori es fan sobre un model virtual. Abans de recollir, associa la petició i el material al codi fictici. Després registra el tipus, el codi i qualsevol incidència.']
  };
})();