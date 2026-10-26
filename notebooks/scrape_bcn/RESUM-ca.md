# Resum

> **Llicència de la font.** El web que llegeix aquest procés indica, a
> *Sobre aquest web → Llicències*: «Les dades de l'aplicació estan sota llicència
> Creative Commons CC-BY.» Les dades es redistribueixen sobre aquesta base, amb
> atribució a l'Oficina Municipal de Dades de l'Ajuntament de Barcelona.

Aquest treball reconstrueix, per a cadascuna de les 1.068 seccions censals de Barcelona, quin és
el principal país estranger d'origen dels seus residents —tant per lloc de naixement com per
nacionalitat— a 1 de gener de 2026. Totes les dades provenen de fonts obertes del mateix
Ajuntament (Oficina Municipal de Dades, llicència Creative Commons), i el codi que les genera es
publica perquè qualsevol pugui revisar-lo i reproduir-lo.

La informació, però, no estava tota disponible de la mateixa manera. El portal de dades obertes
ofereix una taula oficial de població per lloc de naixement de cada secció, però amb categories
molt àmplies (nascuts a Barcelona, a la resta de Catalunya, a la resta d'Espanya, a la resta de la
UE, a la resta del món i «no consta»); no arriba al detall per país. Aquesta taula ens va donar
allò que sí que és sòlid i oficial: la població total de cada secció i aquesta classificació en sis
grups. El detall país a país només existeix dins del mapa interactiu del web de l'Ajuntament, i no
es troba escrit al codi de la pàgina: el mapa es dibuixa en directe al navegador. Per obtenir-lo,
un navegador automatitzat va fer el mateix recorregut de clics que faria una persona (Lloc de
naixement → Rànquing → Seccions → Països, any 2026) i va llegir el mapa ja dibuixat, recollint de
cada secció la seva forma, el país i el nombre de residents. Es va repetir el procés amb el mapa de
nacionalitat.

L'enllaç entre les dues fonts es va fer amb el número oficial de cada secció censal, que apareix
tant a la taula oberta com a l'etiqueta del mapa. La correspondència va ser exacta i unívoca: 1.068
seccions a una banda i 1.068 a l'altra, sense sobrants. Així, cada forma descarregada del mapa va
quedar lligada a la població total oficial de la seva secció, cosa que permet expressar cada xifra
com a percentatge.

La verificació es va fer amb una cura especial en un punt: lloc de naixement i nacionalitat no són
el mateix (qui neix al Marroc i s'hi nacionalitza espanyol compta com a marroquí per naixement però
espanyol per nacionalitat). Com que l'etiqueta del web posa «Nacionalitat» als dos mapes, no ens en
vam refiar i els vam comparar: el país principal difereix en el 74% de les seccions (per naixement
encapçala l'Argentina; per nacionalitat, Itàlia), i allà on coincideixen, les xifres de naixement
són superiors —just l'efecte que provoca la nacionalització. Aquesta comprovació i d'altres (cap
secció perduda ni duplicada, colors coherents amb les etiquetes, coherència amb les dades obertes i
reproducció visual del mapa) confirmen el resultat. Cal citar l'Oficina Municipal de Dades de
l'Ajuntament de Barcelona (CC-BY).
