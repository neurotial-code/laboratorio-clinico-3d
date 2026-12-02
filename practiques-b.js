(() => {
  const S=(tool,verb,hint,result,options,correct=0,effect)=>({tool,verb,hint,result,options,correct,effect});
  const ready=S('tray','Prepara la poiata','Posa’t l’EPI virtual, neteja la superfície i prepara una zona per al material.','Poiata preparada.');
  const finish=S('waste','Classifica els residus i endreça','Separa els consumibles segons el seu ús i torna el material reutilitzable.','Pràctica recollida i zona neta.');
  const we=(label,mass,wrong)=>S('balance','Pesa '+label,'Tara el recipient. Afegeix la mostra virtual, espera la lectura estable i tria el valor en grams.','Lectura estable: '+mass+'.',[wrong,mass],1,'weigh');
  const pip=(label,volume,wrong)=>S('pipette','Dispensa '+label,'Munta la punta i selecciona el volum en microlitres. Aspira i dispensa al recipient virtual.',volume+' dispensats.',[volume,wrong],0,'pipette');
  const data = [
    [
      S('sink','Renta’t les mans i posa’t la bata','Prepara’t per revisar el material del laboratori.','Equip de protecció preparat.'),
      S('storage','Classifica els recipients de recollida','Com classifiques els tubs d’un sol ús?','Primera secció del diccionari preparada.',['Material inventariable','Fungible d’un sol ús'],1,'capture'),
      S('tray','Identifica el material de vidre','Quin recipient permet aforar a un volum fix amb precisió?','Matràs aforat identificat.',['Vas de precipitats','Matràs aforat'],1,'capture'),
      S('pipette','Identifica el material de plàstic','Quina peça de la micropipeta és un consumible?','Punta identificada.',['Cos de la micropipeta','Punta'],1,'capture'),
      S('storage','Identifica el metall i la fusta','Localitza pinces, espàtula, suport i gradetes. Anota’n l’ús i la ubicació.','Fitxes disponibles per a les captures.',null,0,'capture'),
      S('centrifuge','Classifica els equips del laboratori','Què tenen en comú la centrífuga, l’estufa i la nevera?','Equips inventariables.',['Són d’un sol ús','Són inventariables'],1,'capture'),
      S('tray','Revisa el diccionari de cinc famílies','Agrupa nom, fotografia, tipus, material, ús i ubicació. Afegeix autoria i fonts al quadern.','Catàleg revisat.'), finish
    ],
    [
      S('storage','Recull dues peces de vidre','Tria dues peces marcades amb retolador permanent.','Dues peces a la safata.'),
      S('sink','Neteja les marques i renta el vidre','Tria la seqüència i deixa les peces a l’escorredor.','Peces netes i eixutes disponibles.',['Només aigua','Etanol, sabó, esbandida i esbandida final amb aigua destil·lada'],1,'wash'),ready,
      S('tray','Embossa i etiqueta la càrrega','Identifica bosses, data i responsable. Deixa els taps dels flascons segons indica el dossier.','Càrrega etiquetada.',['Taps completament tancats','Taps parcialment tancats'],1),
      S('autoclave','Revisa el dipòsit i l’autotest','Comprova la connexió i el nivell d’aigua destil·lada.','Autotest i dipòsit verificats.'),
      S('autoclave','Carrega i selecciona el programa','Tanca la porta, tria la temperatura habitual del dossier i configura PACKAGE.','Programa virtual seleccionat a 121 °C.',['121 °C','134 °C'],0),
      S('autoclave','Inicia el cicle i espera el senyal','Prem START/STOP amb la porta tancada.','Cicle i refredament simulats.',null,0,'sterilize'),
      S('autoclave','Descarrega la safata','Comprova que el cicle hagi acabat i que la càrrega sigui freda.','Safata retirada i material guardat.',['Guants tèrmics o nansa','Mans nues'],0)
    ],
    [
      S('balance','Anivella i posa en marxa','Comprova plat net, bombolla centrada i portes tancades.','Balança preparada.'),
      S('balance','Pesa dues vegades el recipient buit','Centra el vidre de rellotge sec.','B = 18,420 g.',null,0,'weigh'),
      S('balance','Pesa el recipient amb l’objecte','La lectura A és 23,720 g. Calcula A − B.','Massa de l’objecte: 5,300 g.',['23,720 g','5,300 g','42,140 g'],1,'weigh'),
      S('balance','Tara el vidre buit','Confirma la nova lectura abans d’afegir sal.','Balança a 0,000 g.',null,0,'weigh'),
      ...[['0,002 g de sal','0,002 g','0,020 g'],['0,05 g de sal','0,050 g','0,500 g'],['10 g de sal','10,000 g','1,000 g'],['40 g de sal','40,000 g','0,040 g'],['100 mg de sal','0,100 g','1,000 g'],['53 mg de sal','0,053 g','0,530 g'],['347 mg de sal','0,347 g','3,470 g']].map(args=>we(...args)),
      S('balance','Neteja el plat','Retira el recipient i recull la sal amb el pinzell.','Balança neta.')
    ],
    [
      ready,S('balance','Calcula les sis masses de NaCl','Converteix els volums a litres i aplica m = M × V × 58,44 g/mol.','Masses teòriques: 525,96 g · 14,61 g · 1,052 g · 0,1315 g · 0,8766 mg · 5,260 mg.'),
      ...[['100 ml de NaCl 2,5 M','14,61 g','1,461 g'],['50 ml de NaCl 45 mM','0,1315 g','1,315 g'],['10 ml de NaCl 1500 µM','0,0008766 g','0,008766 g']].flatMap(([v,m,w])=>[
        we('la massa per a '+v,m,w),S('tray','Dissol i afora '+v,'Dissol primer el solut, transfereix-lo al matràs i enrasar amb el menisc a la línia.','Dissolució preparada a l’aforament.',null,0,'pour')]),
      we('el NaCl per a 200 ml al 0,9 % m/V','1,80 g','0,18 g'),
      S('pipette','Prepara 100 ml de dilució 1:10','Selecciona el volum de la dissolució mare.','10 ml de dissolució mare · Concentració final 0,09 % m/V.',['10 ml','90 ml'],0,'pour'),
      S('tray','Prepara la mescla de sacarosa i NaCl','Calcula les masses per obtenir 200 ml amb sacarosa 1 M i NaCl 0,5 M.','68,46 g de sacarosa i 5,844 g de NaCl.',['68,46 g i 5,844 g','34,23 g i 58,44 g'],0,'pour'),
      S('pipette','Prepara 10 ml d’etanol al 35 % v/v','Parteix d’etanol al 70 % v/v.','5 ml de dissolució mare i aigua fins a 10 ml.',['3,5 ml','5 ml','7 ml'],1,'pour'),finish
    ],
    [
      ready,S('pipette','Instal·la una punta compatible','Tria el topall per començar a aspirar.','Primer topall per aspirar i segon per completar la dispensació.',['Primer topall','Segon topall'],0),
      S('balance','Tara el vas receptor','Treballa amb un vas d’aigua i un vas tarat.','Recipient a 0,000 g.',null,0,'weigh'),
      ...[['0,005 ml amb la P10','5 µL','50 µL'],['0,05 ml amb la P100','50 µL','5 µL'],['0,125 ml amb la P200','125 µL','12,5 µL'],['0,5 ml amb la P1000','500 µL','50 µL']].map(args=>pip(...args)),
      S('tray','Retola cinc microtubs de colorants','Marca cada tub amb volum i inicials abans de dispensar.','Cinc tubs identificats.'),
      ...[['0,003 ml','3 µL','30 µL'],['0,04 ml','40 µL','4 µL'],['0,150 ml','150 µL','15 µL'],['0,4 ml','400 µL','40 µL'],['1,5 ml en dos passos de 750 µL','1.500 µL','150 µL']].map(args=>pip(...args)),
      ...[['A','8 tubs 1:10 amb 1 ml total','100 + 900 µL','900 + 100 µL'],['B','5 tubs 1:2 amb 500 µL totals','250 + 250 µL','100 + 400 µL'],['C','5 tubs 1:5 amb 600 µL totals','120 + 480 µL','100 + 500 µL'],['D','5 tubs 1:100 amb pas de 10 µL','10 + 990 µL','10 + 100 µL'],['E','5 tubs 1:10 amb pas d’1 µL','1 + 9 µL','1 + 10 µL'],['F','5 tubs 1:5 amb pas de 500 µL','500 + 2000 µL','500 + 2500 µL'],['G','5 tubs 1:10 amb pas de 2 ml','2 + 18 ml','2 + 20 ml']].flatMap(([id,desc,right,wrong],i)=>[
        S('tray','Calcula el banc '+id,desc+'. Tria els volums de pas i de diluent.','Pas i diluent: '+right+'.',[right,wrong]),
        ...(i<4?[S('pipette','Prepara el banc '+id,'Afegeix diluent, transfereix de tub a tub, homogeneïtza i canvia la punta.','Banc virtual complet.',null,0,'dilute')]:[])
      ]),finish
    ],
    [
      ready,S('hood','Identifica el filtre, el vidre i el ventilador','Quin element reté les partícules?','Filtre HEPA identificat.',['Llum de treball','Filtre HEPA'],1),
      S('hood','Executa el cicle UV previ','Tanca el vidre i deixa avançar el temporitzador virtual.','Cicle virtual de 15–20 min complet.',null,0,'uv'),
      S('hood','Estabilitza el flux','Tria l’ajust per treballar a la cabina.','Flux estable i llum de treball encesa.',['UV apagada, flux i llum encesos','UV encesa amb vidre obert'],0,'flow'),
      S('hood','Prepara la superfície i el material','Neteja l’espai i l’extrem de la micropipeta. Introdueix els tubs i puntes preparats.','Àrea preparada.'),
      S('waste','Canvia una punta que ha tocat el tap','Decideix què fer amb el consumible.','Punta descartada.',['Descartar i posar una punta nova','Eixugar-la i continuar'],0),
      ...Array.from({length:10},(_,i)=>S('pipette','Omple el microtub '+(i+1),'Dispensa aigua estèril virtual amb la P1000 i evita el contacte amb la vora.','1,00 ml al microtub.',i===0?['100 µL','1.000 µL']:null,i===0?1:0,'pipette')),
      S('hood','Neteja, buida i apaga el flux','Retira el material i neteja la superfície i el vidre.','Cabina neta.'),
      S('hood','Completa el cicle UV final','Tanca la cabina per acabar el cicle virtual.','Cicle final complet i llum UV apagada.',null,0,'uv')
    ],
    [
      ready,S('microscope','Encén i ajusta el microscopi','Ajusta diòptries, distància interpupil·lar, llum i altura de la platina.','Microscopi preparat.',null,0,'light'),
      S('microscope','Munta i enfoca la lletra a','Tria l’objectiu d’inici.','Imatge invertida visible.',['4×','40×','100×'],0,'focus'),
      S('microscope','Desplaça el portaobjectes a la dreta','Observa el moviment aparent al visor.','La imatge va cap a l’esquerra.',['Esquerra','Dreta'],0,'focus'),
      S('microscope','Enfoca els fils creuats','Alterna el focus del fil clar i el del fil fosc.','Dos plans de focus diferenciats.',null,0,'focus'),
      S('microscope','Explora una preparació a 4× i 10×','Centra la mostra i ajusta la platina.','Augment total 40× i 100×.',null,0,'focus'),
      S('microscope','Ajusta l’objectiu 40×','Centra l’estructura i tria el comandament d’enfocament.','400× amb ocular 10×.',['Micromètric','Força el revòlver'],0,'focus'),
      S('microscope','Treballa en immersió a 100×','Afegeix una gota d’oli virtual i enfoca suaument.','1000× amb ocular 10×.',null,0,'focus'),
      S('microscope','Captura el camp i anota l’observació','Documenta forma, color i nucli quan sigui visible.','Observació disponible per desar.',null,0,'capture'),
      S('microscope','Canvia de preparació i recull','Neteja l’oli, baixa la platina, torna a 4×, apaga i posa la funda.','Microscopi recollit.')
    ],
    [
      ready,S('pipette','Comprova les puntes i els rangs','Prepara aigua destil·lada i un vas receptor.','Micropipetes preparades.'),
      S('balance','Tara el vas de recepció','Repeteix la tara entre mostres.','Lectura a 0,000 g.',null,0,'weigh'),
      ...[['P10',5,7,10],['P20',5,12,20],['P100',10,50,100],['P200',20,100,200],['P1000',100,500,1000]].flatMap(([model,...vs],k)=>vs.map(v=>{
        const values=[.6,-.6,.9,-.3,1.1,.4,-.9,.7,-.1,.2].map(x=>v*(1+(x+k*.12)*.004));
        const avg=values.reduce((sum,n)=>sum+n,0)/values.length;
        return S('balance','Verifica la '+model+' a '+v+' µL','Dispensa deu vegades amb la tara correcta i anota la massa individual.','Masses (mg): '+values.map(n=>n.toFixed(3)).join(' · ')+'. Mitjana: '+avg.toFixed(3)+' mg.',null,0,'weigh');
      })),
      S('balance','Interpreta les sèries de mesures','La mitjana és lluny del patró i les lectures estan agrupades.','Precisió alta i exactitud baixa.',['Precisió alta i exactitud baixa','Precisió baixa i exactitud alta'],0),finish
    ],
    [
      ready,S('fridge','Recull el tub de sang simulada','Identifica l’etiqueta d’EDTA abans de traslladar-lo.','Tub identificat a la gradeta.'),
      S('tray','Segella i retola els tubs','Recull el pot d’orina simulada i retola un tub de 15 ml per mostra.','Tubs de sang amb EDTA i d’orina retolats.'),
      S('pipette','Transvasa i homogeneïtza','Inverteix la sang simulada i dispensa el mateix volum a cada tub.','10 ml dispensats a cadascun.',['5 ml per tub','10 ml per tub'],1,'pour'),
      S('centrifuge','Equilibra el rotor','Tria la disposició adequada.','Tubs oposats amb la mateixa massa.',['Tubs contigus','Tubs oposats i amb la mateixa massa'],1),
      S('centrifuge','Tanca la tapa i executa el programa','Selecciona els paràmetres del dossier.','Gir acabat i fraccions separades.',['15 min · 2.500 rpm','5 min · 2.500 rpm'],0,'spin'),
      S('tray','Observa i documenta les fraccions','Compara els dos tubs abans i després del gir.','Tub i sediment disponibles per a la captura.',null,0,'capture'),
      S('pipette','Recupera el sobrenedant','Omple microtubs retolats sense aspirar el sediment.','Alíquotes d’1 ml.',['P1000 · sobrenedant','P1000 · sediment'],0,'pour'),finish
    ],
    [
      ready,S('balance','Pesa la sorra i el sulfat de coure(II)','Anota les masses inicials del cas virtual.','Masses simulades: 3,00 g de sorra i 3,00 g de sulfat.'),
      S('tray','Afegeix 50 ml d’aigua destil·lada','Remena amb la vareta per dissoldre la part soluble.','El sulfat es dissol i la sorra queda en suspensió.',null,0,'pour'),
      S('balance','Pesa el paper de filtre','Registra la tara abans de muntar la filtració.','Massa del filtre registrada.'),
      S('tray','Filtra i separa les fraccions','Munta l’embut sobre l’Erlenmeyer.','Sorra retinguda i filtrat blau recollit.',null,0,'filter'),
      S('tray','Asseca i cristal·litza','Posa la sorra al dessecador i el filtrat al cristal·litzador de la campana.','Temps virtual de 24 h complet.',null,0,'wait'),
      S('balance','Pesa les fraccions recuperades','Resta la tara del paper i calcula el rendiment de cada fracció.','2,93 g de sorra i 2,76 g de sulfat recuperats.',null,0,'weigh'),finish
    ],
    [
      S('sink','Fes la higiene inicial','Prepara guants i un pot estèril de boca ampla.','Material preparat.'),
      S('mannequin','Simula la presa de micció aïllada','Selecciona quina fracció recull el model.','Mostra fictícia recollida i recipient segellat.',['Raig inicial','Raig intermedi'],1),
      S('tray','Aplica i llegeix la tira','Compara la tira amb el patró després del temps indicat.','pH 6, densitat relativa 1,015, glucosa i nitrits negatius.',['1–2 min','Lectura immediata'],0,'read'),
      S('mannequin','Distingeix els casos pediàtric i sondat','Identifica els materials per a cada cas de l’exercici.','Bossa pediàtrica i sistema de sondatge de demostració identificats.'),
      S('storage','Prepara el recipient de 24 hores','Fes el lliurament virtual, identifica el recipient i comprova la recollida.','Recipient i instruccions registrats.'),
      S('tray','Revisa si la mostra és apta','Comprova el període de recollida, l’etiqueta i el segell.','Traçabilitat completada.'),finish
    ],
    [
      S('sink','Prepara guants, mascareta i hisops','Higiene de mans i material a la safata.','Material preparat.'),
      S('mannequin','Prepara el cas nasal','Explica la maniobra al pacient virtual i ajusta la il·luminació.','Cas nasal preparat.'),
      S('mannequin','Recull amb l’hisop virtual','Completa els dos punts representats al model.','Mostra nasal simulada.'),
      S('tray','Segella i etiqueta la mostra nasal','Associa tub, identificador fictici i tipus de mostra.','Tub nasal registrat.'),
      S('mannequin','Canvia de rol i prepara la presa faríngia','Fes la simulació amb l’hisop i el depressor virtual.','Cas faríngi llest.'),
      S('mannequin','Tria el punt del model','Evita el contacte amb les àrees que no corresponen a l’exsudat.','Mostra faríngia simulada.',['Llengua, úvula o galta','Zona d’exsudat del model'],1),
      S('tray','Segella i etiqueta la segona mostra','Comprova que el codi pertanyi al cas correcte.','Traçabilitat nasal i faríngia completada.'),finish
    ],
    [
      ready,S('mannequin','Prepara el model de pell','Simula la lesió seca amb el material de demostració.','Model preparat.'),
      S('mannequin','Recull escames del model','Tria la zona representada. Si hi ha poques escames, prova cinta i portaobjectes.','Escames de la perifèria recollides.',['Centre','Perifèria'],1),
      S('tray','Segella la placa de pell','Identifica la mostra i aplica el parafilm virtual.','Primera placa disponible per a la captura.',null,0,'capture'),
      S('mannequin','Recull cabells del model','Selecciona la zona representada i recull el material del cas.','Cinc cabells simulats disponibles.'),
      S('tray','Segella la placa de cabells','Identifica-la per separat amb codi i tipus de mostra.','Segona placa disponible per a la captura.',null,0,'capture'),
      S('mannequin','Recull la mostra ungueal','Selecciona l’estri segons la localització del cas en el model.','Mostra ungueal simulada.',['Tisores al lateral i bisturí virtual a la superfície','Mateix estri en tots els casos'],0),
      S('tray','Segella la placa d’ungles','Fotografia el tercer cas i anota l’estri emprat.','Tercera placa disponible per a la captura.',null,0,'capture'),finish
    ],
    [
      ready,S('ph','Activa CAL i calibra a dos punts','Segueix els patrons que indica el pH-metre.','Patrons pH 4,01 i 7,00 registrats.',['4,01 i 7,00','Aigua destil·lada i 7,00'],0),
      S('balance','Calcula i pesa el Tris','Prepara el concentrat TAE 10× segons els valors del dossier.','Tris 0,4 M · Àcid acètic 0,2 M · EDTA 10 mM.'),
      S('tray','Prepara el concentrat','Mescla els components amb aigua i agitació virtual.','Mescla preparada.'),
      S('ph','Ajusta el pH i afora','Registra quan la lectura s’estabilitzi.','100 ml de TAE 10× a pH 8,0.',['pH 8','pH 4'],0),
      S('tray','Dilueix el concentrat','Calcula el factor per obtenir el tampó de cursa.','TAE 1× disponible.',['Factor 2','Factor 10'],1,'dilute'),
      S('gel','Prepara el motlle i la pinta','Segella els laterals, comprova fuites i anivella.','Motlle de 8–10 pous preparat.'),
      S('balance','Pesa l’agarosa','Calcula la massa per a 50 ml de gel a l’1 %.','0,50 g d’agarosa.',['0,05 g','0,50 g','5,00 g'],1,'weigh'),
      S('gel','Dissol l’agarosa i aboca el gel','Escalfa en intervals virtuals, refreda, aboca i elimina bombolles.','Gel amb pous lliures després de solidificar.'),
      S('fridge','Comprova la conservació opcional','Identifica el gel i col·loca’l al prestatge virtual amb el tampó.','Gel conservat submergit en TAE.'),
      S('gel','Submergeix el gel a la cubeta','Cobreix el gel amb una capa de TAE 1×.','Cubeta preparada.'),
      S('pipette','Prepara i carrega els patrons de colorant','Registra l’ordre, dilueix 5:5 amb TAE i dispensa sense perforar pous.','18 µL per pou amb P100 o P200.',null,0,'pipette'),
      S('gel','Connecta i executa la cursa','Verifica el sentit dels elèctrodes i selecciona el programa virtual.','Cursa completada i bandes visibles.',['150 V · 300 mA · 30 min','30 V · 300 mA · 5 min'],0,'runGel'),
      S('gel','Documenta les bandes i la distància','Compara patrons i problema sobre un fons clar.','Distàncies i evidència disponibles.',null,0,'capture'),finish
    ],
    [
      ready,S('balance','Calcula les masses de fosfat','Prepara una dissolució àcida i una de bàsica amb els mateixos volums.','150 ml de cada dissolució a 0,1 M.',['150 ml a 0,1 M','50 ml a 1 M'],0),
      S('tray','Dissol i mescla els fosfats','Afegeix la solució àcida a la bàsica mentre agites.','300 ml de tampó preparats.'),
      S('ph','Mesura el pH del tampó i de l’aigua','Utilitza el pH-metre calibrat.','Valors inicials disponibles.',null,0,'read'),
      S('tray','Munta dues buretes','Identifica la bureta d’HCl i la de NaOH virtual, totes dues a 1 M.','Buretes separades i preparades.'),
      S('ph','Valora 100 ml amb HCl','Afegeix 1 ml cada vegada i observa fins a ultrapassar dues unitats de pH.','Corba àcida disponible.',null,0,'curve'),
      S('ph','Valora 100 ml amb NaOH','Repeteix amb una alíquota nova i registra cada increment.','Corba bàsica disponible.',null,0,'curve'),
      S('ph','Dilueix i repeteix les valoracions','Redueix a la meitat la concentració del tampó i compara les dues corbes.','Corbes del tampó diluït disponibles.',null,0,'curve'),finish
    ],
    [
      ready,S('spec','Encén i estabilitza l’equip','Prepara quatre cubetes de mostra i una per al blanc.','Equip preparat.'),
      S('pipette','Prepara els quatre colorants','Dispensa ~0,1 mg/ml de cada dissolució i neteja cares òptiques.','Quatre colorants identificats.'),
      ...[660,595,620,545].map(n=>S('spec','Fes el blanc i mesura a '+n+' nm','Utilitza aigua destil·lada per ajustar el blanc abans de llegir les quatre mostres.','Absorbàncies i transmitàncies registrades.',null,0,'spectrum')),
      S('pipette','Prepara els patrons de blau de metilè','Comença amb la solució mare d’1 mg/ml i prepara les dilucions.','Patrons: 1,0 · 0,8 · 0,6 · 0,4 · 0,2 · 0,1 mg/ml.',null,0,'dilute'),
      S('spec','Mesura el blanc i els patrons a 660 nm','Registra absorbància davant concentració i ajusta A = m·C + b.','Dades i recta de calibratge disponibles.',null,0,'curve'),
      S('spec','Mesura i calcula la mostra problema','Aplica l’equació de la recta a la lectura de la mostra.','Lectura problema disponible per calcular C.',null,0,'read'),finish
    ],
    [
      S('sink','Prepara l’EPI, retoladors i cronòmetre','Treballa amb el model anatòmic i el material de demostració.','Zona preparada.'),
      S('mannequin','Palpa i marca les venes del model','Compara amb i sense torniquet, ressegueix les venes i identifica la cubital mitjana.','Mapa venós del braç virtual.',null,0,'capture'),
      S('mannequin','Retira el torniquet i canvia el rol','Marca al quadern quin canvi has observat a la palpació.','Dos rols de pràctica registrats.'),
      S('mannequin','Localitza els punts arterials','Fes la prova de recuperació de color sobre el model i enregistra el temps.','Model recuperat en 9 segons virtuals.',null,0,'capture'),
      S('tray','Identifica el material capil·lar','Associa la llanceta de demostració, la tira i el lector a una gota fictícia.','Muntatge capil·lar de demostració identificat.'),
      S('tray','Prepara el sistema obert','Tria els elements de la batea del pacient fictici.','Agulla i xeringa de demostració.',['Portatubs de buit','Agulla i xeringa'],1),
      S('mannequin','Simula la presa amb sistema obert','Completa l’asèpsia simulada, l’acció sobre el model i la col·locació de l’apòsit.','Mostra del sistema obert etiquetada.'),
      S('tray','Prepara el sistema tancat','Verifica la correspondència entre petició i tubs.','Portatubs i tubs de buit virtuals.',['Portatubs i tubs de buit','Xeringa sense tubs'],0),
      S('mannequin','Simula la presa amb sistema tancat','Executa l’acció sobre el model, revisa els tubs i registra l’hora.','Mostra del sistema tancat etiquetada.'),
      S('waste','Retira els punxants i revisa la traçabilitat','Compara ambdós sistemes i anota les incidències.','Tubs identificats i punxants virtuals al contenidor assignat.')
    ]
  ];
  const notes={
    2:'El resum del cicle de l’autoclau gran es remet a Moodle. La pràctica virtual fa servir els controls descrits al dossier.',
    4:'Es calculen les sis files. Es preparen les tres destacades al dossier. El càlcul de 9 M és teòric.',
    8:'El dossier demana triar tres micropipetes. El simulador permet comparar les cinc sèries.',
    9:'El procediment carrega sang amb EDTA i orina. El tercer rengló de la taula no identifica cap mostra addicional.',
    10:'La llista de materials indica sulfat de coure(II). El procediment conté una menció a coure(III).',
    16:'Les longituds d’ona segueixen el procediment experimental. Una taula del dossier enumera valors diferents.',
    17:'El dossier remet la presa capil·lar a una pràctica de grup sanguini que no desenvolupa el fitxer. Aquí hi ha una demostració amb material virtual.'
  };
  const all=[...window.practicesA,...window.practicesB];
  all.forEach((practice,i)=>{
    practice.steps=data[i];practice.note=notes[practice.id];
  });
})();