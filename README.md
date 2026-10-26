# La Barcelona que bull: històries de lluita contra la calor

Codi i dades obertes del reportatge **[laciutatquebull.com](https://www.laciutatquebull.com/)**.

> La crisi climàtica no afecta tothom per igual. A Barcelona, la calor no es
> reparteix per igual: barri a barri, qui té menys ombra i menys renda pateix
> estius més durs.

---

## Sobre el projecte

*La Barcelona que bull* és una investigació periodística sobre la discriminació
urbanística que pateix la població més vulnerable a la calor extrema provocada
pel canvi climàtic. Combina reportatge de camp, entrevistes en profunditat i
anàlisi i visualització de dades.

El reportatge se centra en dos barris — **el Raval** i **el Besòs i el
Maresme** — i els llegeix a través de set capes de dades públiques: l'índex de
vulnerabilitat al canvi climàtic, la densitat de població, la renda, el país de
naixement, l'arbrat, la xarxa de refugis climàtics i les sèries de temperatura
de l'Observatori Fabra, que arrenquen el 1780.

Ha estat possible gràcies als **Premis Montserrat Roig 2025**, en la categoria
de periodisme de recerca en l'àmbit dels drets socials i l'acció social,
convocats per l'Ajuntament de Barcelona.

## Per què publiquem això

Les conclusions del reportatge surten de dades públiques que qualsevol pot
tornar a consultar. Obrim el repositori perquè es pugui **verificar d'on surt
cada xifra**, **reutilitzar els conjunts de dades ja processats** i **repetir el
processament** si cal.

L'objectiu és la transparència de les dades, no mantenir una eina de
desenvolupament. El codi del lloc web s'allibera tal com està, documentat amb
els seus propis comentaris.

---

## Les dades

**→ [`datasets/DICCIONARI-DE-DADES.md`](datasets/DICCIONARI-DE-DADES.md)** descriu
cada conjunt: camps, unitats, procedència, com s'uneixen entre si i quins
advertiments cal tenir en compte abans de reutilitzar-los.

| Capa | Font | Any | Abast |
|---|---|---|---|
| Vulnerabilitat (IVAC) | Àrea Metropolitana de Barcelona | 2022 | 6.203 polígons |
| Densitat de població | Diputació de Barcelona | 2020 | 1.068 seccions censals |
| Renda | INE, Atles de distribució de renda de les llars | 2023 | 1.068 seccions censals |
| País de naixement | Ajuntament de Barcelona (padró) | 2026 | 34 seccions (Raval + Besòs) |
| Arbrat | Ajuntament de Barcelona | 2026 | 7.396 arbres (Raval + Besòs) |
| Refugis climàtics | Ajuntament de Barcelona | 2026 | 509 punts |
| Temperatura | MeteoCat via Open Data BCN | 1780–2026 | 3 estacions |

Tres advertiments que afecten qualsevol reutilització i que el diccionari
desenvolupa:

- La **renda** està expressada **en milers d'euros**: `16.45` vol dir 16.450 €
  l'any.
- L'`IVAC1` arriba com a **cadena de text**, no com a número.
- Les capes de densitat, renda i IVAC fan servir la geometria censal
  **anterior al padró de 2026**; la de país de naixement, la **de 2026**. No es
  poden barrejar.

### On són els fitxers

```
datasets/
├── DICCIONARI-DE-DADES.md
├── production/      còpia dels fitxers que el lloc publicat carrega
├── intermediate/    entrades dels quaderns no descarregables directament
└── padro/           país de naixement i nacionalitat, ciutat completa
```

`datasets/` és una **còpia de consulta**. Els originals que el lloc serveix
viuen a `static/` i els que alimenten els quaderns, a `notebooks/data/`. Les
còpies són idèntiques byte a byte.

`padro/` conté la versió **completa** del país de naixement: les 1.068 seccions
censals de Barcelona, quan l'article només en publica 34. S'hi inclouen també
les dades de **nacionalitat**, que no són el mateix que el lloc de naixement i
que l'article no fa servir — es publiquen per transparència i per permetre la
comparació. Totes dues, en GeoJSON amb geometria i en JSON i CSV sense. El
diccionari ho explica en detall.

El procés que les va generar es documenta a `notebooks/scrape_bcn/`.

Les fonts crues (més de 100 MB: l'arbrat complet de la ciutat, el visor IVAC
sencer) **no s'inclouen**. Són descàrregues directes dels portals, sense cap
transformació, i el diccionari en documenta l'origen i l'enllaç exacte.

---

## Flux de treball de dades

Tot el processament viu a `notebooks/`, en quaderns de Jupyter que es llegeixen
en ordre. Cada quadern desa les seves sortides, de manera que es poden revisar
sense tornar-los a executar.

| Quadern | Què fa |
|---|---|
| `build_points_layers.ipynb` | Converteix l'arbrat cru (64 MB en tres CSV) i els refugis climàtics en capes de punts compactes. L'arbrat es codifica en format columnar amb diccionaris. |
| `buildTempData.ipynb` | Construeix les sèries de temperatura a partir de les lectures de MeteoCat i les fusiona amb l'històric de l'Observatori Fabra. |
| `mapTrimmer.ipynb` | Retalla per **files**: IVAC només Barcelona, país i arbrat només Raval i Besòs. |
| `sections_trimmer.ipynb` | Retalla per **columnes**: elimina la geometria duplicada del padró i els camps i decimals sobrers de l'IVAC. |

A banda dels quaderns, el directori **`notebooks/scrape_bcn/`** documenta i
reprodueix la captura de les dades de país de naixement. El detall país a país
per secció censal no es publica al portal de dades obertes —només hi ha sis
categories àmplies— i només existeix dins del mapa interactiu del padró, que es
dibuixa en directe al navegador. Aquell directori inclou els scripts, la
metodologia i les comprovacions de validació, i les dades d'origen són
**CC-BY**.

El retall no és cosmètic: redueix el pes que descarrega el navegador un **56 %**
a les capes del mapa (10,1 → 4,4 MB) i un **83 %** al gràfic (0,91 → 0,16 MB),
sense alterar cap valor.

### Mestre i artefacte

Les sèries de temperatura segueixen una divisió deliberada:

- **`temp_data.json`** és el **mestre**. Conté les onze sèries, es manté a mà on
  cal i **no es carrega al navegador**.
- **`temp_chart.json`** és l'**artefacte**: només les cinc sèries que el gràfic
  dibuixa. És el que descarrega qui llegeix l'article.

Qualsevol correcció es fa al mestre i es regenera l'artefacte, mai a l'inrevés.

---

## Executar el lloc en local

Cal **Node 20** o superior.

```bash
npm install
```

```bash
npm run dev
```

El lloc s'obre a `http://localhost:5176`. És una aplicació SvelteKit renderitzada
completament al navegador; no hi ha servidor ni base de dades.

Per generar la versió estàtica de producció:

```bash
npm run build
```

La sortida queda a `build/`, com una carpeta de fitxers estàtics que qualsevol
servidor web pot servir.

El mapa base prové de CARTO i es demana en temps d'execució: cal connexió a
internet i cal **mantenir-ne l'atribució visible**.

---

## Reutilització

El **codi** d'aquest repositori es publica sota llicència **MIT** (vegeu
[`LICENSE`](LICENSE)).

Les **dades d'origen són obertes i pertanyen als organismes que les publiquen**
— Ajuntament de Barcelona, Àrea Metropolitana de Barcelona, Diputació de
Barcelona, INE i MeteoCat — i les seves condicions de reutilització són les que
fixa cada portal; les dades del padró són **CC-BY**. Els fitxers d'aquest
repositori en són versions processades: en citar-los, convé citar també la font
original.

Les **fotografies, els vídeos i els enregistraments** del reportatge **no estan
coberts** per la llicència MIT ni per cap llicència oberta, i no es poden
reutilitzar sense permís.

---

## Agraïments

Volem agrair la col·laboració de les veïnes i veïns del Raval i del Besòs i el
Maresme, l'assessorament de Col·lectiu Punt 6, l'acompanyament i els
coneixements de SOS Besòs i de l'Àgora Juan Andrés Benítez, i de totes les
persones que han volgut compartir les seves experiències.

També un agraïment a l'Arxiu Municipal de Barcelona per facilitar l'accés al
fons fotogràfic, i a l'Institut Metròpoli pels aclariments sobre la metodologia
de l'IVAC.

---

## Crèdits

Alicia Fàbregas · Serena Iordache · Diego Arredondo · Grecia Romanoa

Amb el suport dels Premis Montserrat Roig 2025 (Ajuntament de Barcelona).
Publicat el setembre de 2026.
