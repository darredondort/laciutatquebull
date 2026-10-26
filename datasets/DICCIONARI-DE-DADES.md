# Diccionari de dades

Documentació dels conjunts de dades que sustenten *La Barcelona que bull: històries
de lluita contra la calor*.

Aquest directori és una **còpia de consulta**. Els fitxers que l'aplicació serveix
realment viuen a `static/`, i els que alimenten els quaderns viuen a
`notebooks/data/`; les còpies d'aquí són idèntiques byte a byte i existeixen
perquè les dades es puguin examinar sense haver de llegir el codi del lloc web.

| Directori | Què conté |
|---|---|
| `production/` | Els fitxers que el lloc publicat carrega (còpia de `static/`) |
| `intermediate/` | Entrades dels quaderns que no es poden tornar a descarregar directament |
| `padro/` | Les sortides completes del padró per a **tota la ciutat**, de les quals l'article només publica un subconjunt |

---

## Convencions comunes

**Sistema de coordenades.** Totes les geometries són **WGS 84** (EPSG:4326),
longitud/latitud en graus decimals. Les geometries del padró censal
s'emmagatzemen com a cadenes **WKT** dins d'un camp de text, no com a GeoJSON.

**Clau de join: `codi_curt`.** Les dades de densitat i renda s'uneixen a les
geometries censals amb un codi de 5 dígits format pel **codi de districte (2) +
codi de secció censal (3)** — per exemple `01` + `001` = `01001`.

> ⚠️ La unió es fa **sempre pel codi de districte**, mai per `codi_barri`. Els dos
> coincideixen al Raval (barri 01 = districte 01) però no al Besòs i el Maresme
> (barri 70, districte 10). El CSV de renda desa `codi_curt` com a número sense
> zero inicial (`1001`), de manera que cal omplir-lo amb zeros fins a 5 dígits
> abans de comparar.

**Vintage del padró.** El padró de 2026 va renumerar part de les seccions
censals. Les capes de densitat, renda i IVAC fan servir la geometria censal
**anterior a 2026**, que és la que correspon a les seves dades d'origen; la capa
de país de naixement fa servir la geometria **de 2026**, que és la del seu propi
padró. No s'han de barrejar.

**Noms de camps.** Es conserven exactament com arriben de la font (incloent-hi
majúscules, accents i espais, com ara `HABITANTS / KM2`). Canviar-los trencaria
els quaderns i el codi del lloc. Les descripcions d'aquest document són en
català; els noms, no.

---

# `production/` — dades que el lloc carrega

## `bcn_ivac_bcn-trimmed.json`

**Índex de Vulnerabilitat al Canvi Climàtic (IVAC)** — la capa base de tot
l'article, representada com a prismes 3D sobre el mapa.

- **Format:** GeoJSON · `FeatureCollection` · 6.203 polígons · 2,9 MB
- **Font:** Àrea Metropolitana de Barcelona (2022) — [visor IDE AMB][ivac] ·
  [fitxa del servei][ivac-fitxa]
- **Produït per:** `notebooks/mapTrimmer.ipynb` → `notebooks/sections_trimmer.ipynb`

| Camp | Descripció |
|---|---|
| `IVAC1` | Puntuació de vulnerabilitat. Rang real **18,9 – 100,0**. Com més alt, més vulnerable. |

**Advertiments**

- `IVAC1` arriba com a **cadena de text**, no com a número (els 6.203 registres).
  El mapa el converteix amb `to-number`; qualsevol reutilització ha de fer el
  mateix abans de comparar o ordenar.
- El fitxer original conté desenes de camps addicionals i coordenades amb 10
  decimals (≈0,01 mm). La versió publicada conserva **només `IVAC1`** i arrodoneix
  a 5 decimals (≈1 m), suficient per al zoom màxim del mapa. L'original cru no es
  publica en aquest repositori: es pot descarregar de la font.
- El conjunt **no porta codis de secció ni de barri**. L'assignació a barri es fa
  geomètricament, comprovant si el centroide del polígon cau dins del contorn del
  barri (vegeu `src/lib/ivacMap.js`).

## `bcn_seccions_censals-trimmed.json`

Geometria de les **seccions censals** de Barcelona. És la base geomètrica
compartida sobre la qual es dibuixen densitat i renda.

- **Format:** JSON · llista plana · 1.068 registres · 1,5 MB
- **Font:** Ajuntament de Barcelona
- **Produït per:** `notebooks/sections_trimmer.ipynb`

| Camp | Descripció |
|---|---|
| `codi_districte` | Codi de districte, 2 dígits (`01`–`10`) |
| `nom_districte` | Nom del districte |
| `codi_barri` | Codi de barri (`01`–`73`) |
| `nom_barri` | Nom del barri |
| `codi_aeb` | Àrea estadística bàsica |
| `codi_seccio_censal` | Codi de secció dins del districte, 3 dígits |
| `geometria_wgs84` | Polígon en format **WKT**, WGS 84 |

**Advertiment.** El fitxer original duplicava cada polígon en dues projeccions
(WGS 84 i ETRS89). La versió publicada conserva **només la WGS 84**.

## `bcn_diba_densitat_seccio_censal.json`

**Densitat de població** per secció censal.

- **Format:** JSON · llista plana · 1.068 registres · 115 KB
- **Font:** Diputació de Barcelona (2020) — [visor SITMUN][dens]

| Camp | Descripció |
|---|---|
| `DISTRICTE` | Codi de districte, 2 dígits |
| `SECCIÓ` | Codi de secció, 3 dígits |
| `CODICURT` | Clau de join de 5 dígits (districte + secció) |
| `HABITANTS / KM2` | Densitat. Rang **82 – 158.202** hab./km² |

## `bcn_ine_renda_seccio_censal.csv`

**Renda mediana per unitat de consum**, per secció censal.

- **Format:** CSV · 2 columnes · 1.068 files · 12 KB
- **Font:** INE, Atles de distribució de renda de les llars (2023) — [taula 30896][renda]

| Camp | Descripció |
|---|---|
| `codi_curt` | Clau de join. **Número sense zero inicial** (`1001`, no `01001`) |
| `renda` | Renda mediana **en milers d'euros l'any**. Rang `10.85`–`44.45` |

> ⚠️ **Unitats.** El valor està en **milers d'euros**: `16.45` vol dir
> **16.450 €/any**. El codi del lloc multiplica per 1.000 en llegir-lo
> (`src/lib/rendaLayer.js`). Qualsevol reutilització ha de fer la mateixa
> conversió; si no, els valors surten tres ordres de magnitud per sota.

L'indicador és la **mediana de la renda per unitat de consum**, que ajusta la
renda de la llar per la seva composició segons l'escala OCDE modificada. No és
renda per càpita ni renda per llar, i no és directament comparable amb cap de
les dues.

## `bcn_barris_raval_besos.geojson`

Contorns dels **dos barris** que l'article examina de prop.

- **Format:** GeoJSON · `FeatureCollection` · 2 polígons · 21 KB
- **Font:** Ajuntament de Barcelona (cartografia municipal)
- **Barris:** `el Raval` · `el Besòs i el Maresme`

Conserva l'esquema cartogràfic municipal complet (`ID_ANNEX`, `TEMA_DESCR`,
`DISTRICTE`, `BARRI`, `NDESCR_CA`…). Al lloc web només es fan servir la
geometria i el nom del barri; la resta de camps es mantenen per no alterar la
font.

**Advertiment sobre l'extensió del Besòs.** El polígon del Besòs i el Maresme
inclou les seccions que arriben fins a la platja. Les dades crues les assignen a
un altre barri, però la pràctica cartogràfica habitual i l'ús comú les
consideren part del Besòs, i així és com les tracta aquest article. Per això
l'emmascarament del mapa es fa per **contenció dins del contorn**, no pel camp
`nom_barri` (vegeu `src/lib/paisLayer.js`).

## `bcn_refugis_min.geojson`

**Xarxa de refugis climàtics** de Barcelona.

- **Format:** GeoJSON · `FeatureCollection` · 509 punts · 127 KB
- **Font:** Ajuntament de Barcelona (2026) — [dades obertes][refugis]
- **Produït per:** `notebooks/build_points_layers.ipynb`

| Camp | Descripció |
|---|---|
| `id` | Identificador al registre municipal d'equipaments |
| `name` | Nom de l'equipament |
| `institution` | Institució titular. Sovint `null` |
| `created` | Data d'alta, ISO 8601. Rang **1984 – 2026** |
| `neighborhood` | Barri |

La data d'alta és la de l'equipament al registre municipal (una biblioteca, un
centre cívic), **no** la data en què es va designar refugi climàtic. Per això hi
ha registres dels anys vuitanta.

## `bcn_trees_raval_besos.json`

**Arbrat** del Raval i el Besòs i el Maresme, en format columnar comprimit.

- **Format:** JSON columnar (`trees-columnar-v1`) · 7.396 arbres · 311 KB
- **Font:** Ajuntament de Barcelona (2026) — arbrat [viari][av], [de zona][az] i
  [de parcs][ap]
- **Produït per:** `notebooks/build_points_layers.ipynb` → `notebooks/mapTrimmer.ipynb`

**Estructura.** No és una llista de registres sinó **columnes paral·leles**. Cada
columna categòrica està codificada per diccionari: els valors diferents es desen
un sol cop a `dicts[columna]` i la columna guarda **índexs enters** cap a
aquesta llista. L'índex **`-1` significa valor absent**. Per reconstruir l'arbre
*i*, cal llegir la posició *i* de cada columna.

| Clau | Descripció |
|---|---|
| `format` | `trees-columnar-v1` |
| `count` | 7.396 |
| `coord_decimals` | 6 (≈0,1 m) |
| `lon`, `lat` | Coordenades, llistes de nombres |
| `dicts` | Diccionaris de valors per a cada columna categòrica |

| Columna categòrica | Valors | Repartiment |
|---|---|---|
| `categoria_arbrat` | 4 | `SEGONA` 3.102 · `TERCERA` 2.244 · `PRIMERA` 1.253 · `EXEMPLAR` 795 |
| `barri` | 2 | `besos` 5.396 · `raval` 2.000 |
| `font` | 3 | `viari` 5.797 · `zona` 1.097 · `parcs` 502 |
| `nom_catala` | 379 | Espècie en català |
| `tipus_aigua` | 3 | `POTABLE` · `FREÀTICA / POTABLE` · `REGENERADA` |
| `tipus_reg` | 9 | `GOTEIG`, `ASPERSIÓ`, `DIFUSIÓ`… |
| `data_plantacio` | 2.938 | Data de plantació |

**`categoria_arbrat` és una escala de mida**, mesurada pel perímetre del tronc:
de **1a magnitud** (≤40 cm) fins a **exemplar** (>110 cm). Els arbres més grans
fan més capçada i més ombra. És una escala ordenada, no categories soltes.

> ⚠️ **Qualitat de `data_plantacio`.** El camp conté valors clarament erronis a
> l'origen, amb anys de dos dígits interpretats com a segle I (`0013-04-22`,
> `0016-07-13`). No s'han corregit, per no divergir de la font. Qui el faci
> servir ha de filtrar els anys impossibles.

## `temp_chart.json`

Sèries de temperatura que el gràfic de l'article dibuixa. És l'**artefacte** que
el navegador descarrega.

- **Format:** JSON · 163 KB
- **Font:** Servei Meteorològic de Catalunya (MeteoCat) via Open Data BCN
- **Produït per:** `notebooks/buildTempData.ipynb`

| Sèrie | Punts | Descripció |
|---|---|---|
| `D5_TM_HIST` | 247 | Mitjana mensual històrica, Observatori Fabra |
| `D5_TX` | 2.404 | Màxima diària, Fabra |
| `D5_TN` | 577 | Mínima diària, Fabra |
| `X4_TN` | 577 | Mínima diària, el Raval |
| `X8_TN` | 577 | Mínima diària, Zona Universitària |

Cada sèrie és una llista d'objectes `{ "d": "AAAA-MM-DD", "v": <°C> }`.

**Estacions:** `D5` Observatori Fabra · `X4` el Raval · `X8` Zona Universitària.
**Variables:** `TM` mitjana diària · `TX` màxima diària · `TN` mínima diària (nit).

## `temp_data.json`

El **mestre** del qual deriva `temp_chart.json`. Conté totes les sèries, també
les que el gràfic no dibuixa. **No es carrega al navegador**; es desa al
repositori perquè és la font editable.

- **Format:** JSON · 936 KB · 11 sèries
- **Sèries addicionals respecte de l'artefacte:** `D5_TM`, `X4_TM`, `X4_TX`,
  `X8_TM`, `X8_TX`, i `X4_NITS` (698 punts, recompte de nits tropicals al Raval)

Tots dos fitxers porten un bloc **`_meta`** amb la data de generació, el quadern
que els va produir, la font, les estacions, les variables, les unitats, la
cobertura temporal i el tall editorial. És la descripció autoritativa i va amb
les dades.

**Cobertura:** `D5_TM_HIST` 1780-01-15 → 2026-07-15 (mensual) · sèries diàries
2020-01-01 → 2026-07-31.

> ⚠️ **Tall editorial a 2026-07-31.** Les sèries s'aturen a final de juliol de
> 2026 perquè és on arriba el relat de l'article, no perquè la font s'acabi aquí.
> La sèrie `D5_TM_HIST` es manté **a mà**: no la regenera cap quadern.

---

# `intermediate/` — entrades dels quaderns

## `2026_MeteoCat_Detall_Estacions.csv` · `2026_MeteoCat_Detall_Estacions_02.csv`

Lectures crues de les estacions meteorològiques, en format llarg. Són l'entrada
de `notebooks/buildTempData.ipynb`.

- **Format:** CSV · 9.371 i 9.731 files · 311 KB i 322 KB
- **Font:** MeteoCat via [Open Data BCN][meteo]

| Camp | Descripció |
|---|---|
| `DATA_LECTURA` | Data de la lectura |
| `DATA_EXTREM` | Hora de l'extrem (quan la variable és màxima o mínima) |
| `CODI_ESTACIO` | Codi d'estació (`D5`, `X4`, `X8`…) |
| `ACRÒNIM` | Variable (`TM`, `TX`, `TN`…) |
| `VALOR` | Valor en °C |

El fitxer `_02` és una descàrrega posterior i **més completa** per a 2026; és la
que fa servir el quadern per reconstruir l'any.

---

# `padro/` — país de naixement i nacionalitat, ciutat completa

El lloc web només carrega les **34 seccions** del Raval i el Besòs. Aquests
fitxers contenen les **1.068 seccions** de Barcelona, que és la forma en què
aquestes dades tenen valor per a qualsevol altre ús.

- **Font:** Ajuntament de Barcelona, Oficina Municipal de Dades — padró a 1 de
  gener de 2026, [Estadístiques del padró][padro]
- **Produït per:** `notebooks/scrape_bcn/` — vegeu
  `notebooks/scrape_bcn/README.md` (què fa el procés i què produeix) i
  `notebooks/scrape_bcn/METHODOLOGY.md` (com es va extreure, unir i verificar)

> **Llicència de la font.** El web d'origen indica, a *Sobre aquest web →
> Llicències*: «Les dades de l'aplicació estan sota llicència Creative Commons
> CC-BY.» Cal atribuir-les a l'Oficina Municipal de Dades de l'Ajuntament de
> Barcelona.

**Per què va caldre un procés de captura.** El detall país a país per secció
censal **no es publica al portal de dades obertes**: allà el lloc de naixement
només arriba a sis categories àmplies. Aquest detall només existeix dins del
mapa interactiu del padró, que és una aplicació R Shiny: el mapa es dibuixa en
directe al navegador i no hi ha fitxer ni API per descarregar-lo. El procés
documentat a `notebooks/scrape_bcn/` reprodueix el recorregut de clics d'una
persona i llegeix el mapa un cop dibuixat.

## `bcn_seccions_top_pais_naixement_2026.geojson` · `.json` · `.csv`

Principal **país de naixement estranger** de cada secció censal.

- **Format:** GeoJSON amb geometria (1.068 polígons, 3,3 MB) · JSON i CSV sense
  geometria (784 KB i 89 KB)

| Camp | Descripció |
|---|---|
| `seccio_censal` | Identificador de secció de l'OMD (p. ex. `1001`) |
| `cusec` | Codi INE = `08019` + secció omplerta a 5 dígits |
| `codi_districte`, `nom_districte` | Districte |
| `codi_barri`, `nom_barri` | Barri |
| `poblacio_total` | Població total de la secció (dades obertes) |
| `top_pais_naix` | **Principal país de naixement després d'Espanya** |
| `top_pais_persones` | Persones nascudes en aquell país |
| `top_pais_pct_seccio` | `top_pais_persones / poblacio_total × 100` |
| `top_pais_color` | Color amb què el mapa d'origen pinta la secció |
| `naix6_counts`, `naix6_pct` | Desglossament complet en les **sis categories oficials**: Barcelona ciutat · Resta de Catalunya · Resta d'Espanya · Resta de la Unió Europea · Resta del món · No consta |
| `naix6_top_excl_bcn` | Categoria principal després de «Barcelona ciutat» |

El rànquing és **«després d'Espanya»**: és el principal origen *estranger*, no
el país majoritari en termes absoluts.

## `bcn_seccions_top_pais_nacionalitat_2026.geojson` · `.json` · `.csv`

Principal **nacionalitat estrangera** de cada secció, amb camps de comparació
amb el lloc de naixement.

- **Format:** GeoJSON amb geometria (1.068 polígons, 3,0 MB) · JSON i CSV sense
  geometria (456 KB i 88 KB)

Els camps de context (`seccio_censal`, `cusec`, districte, barri,
`poblacio_total`) són els mateixos que al fitxer de lloc de naixement.

| Camp | Descripció |
|---|---|
| `top_pais_nacionalitat` | Principal nacionalitat estrangera |
| `top_pais_nac_persones` | Persones amb aquella nacionalitat |
| `top_pais_nac_pct_seccio` | Percentatge sobre el total de la secció |
| `top_pais_nac_color` | Color del mapa d'origen |
| `top_pais_naix`, `top_pais_naix_persones` | Els valors equivalents per lloc de naixement, per comparar |
| `naix_eq_nacionalitat` | Si el país guanyador coincideix en les dues mesures |

> ⚠️ **Nacionalitat i lloc de naixement no són el mateix i no es poden
> intercanviar.** Qui neix al Marroc i obté la nacionalitat espanyola consta com
> a marroquí per naixement i espanyol per nacionalitat. Les dues mesures
> **difereixen en 786 de les 1.068 seccions (74 %)**: per naixement encapçala
> l'Argentina (421 seccions), per nacionalitat encapçala Itàlia (635). Allà on
> coincideixen, les xifres de naixement són ~25 % superiors, que és l'efecte
> esperat de la nacionalització.
>
> **L'article fa servir sempre el lloc de naixement.** El fitxer de nacionalitat
> es publica per transparència i per permetre la comparació, no perquè sigui
> intercanviable.

> ⚠️ **Problema de qualitat a la font.** El mapa d'origen etiqueta la finestra
> emergent com a «Nacionalitat» **als dos mapes**, també al de lloc de
> naixement. L'etiqueta és errònia en un dels dos casos. Per això el procés de
> captura va recollir els dos mapes i els va comparar, en comptes de confiar en
> el text de l'etiqueta.

**Advertiment geomètric.** 1.066 de les 1.068 geometries són topològicament
vàlides; 2 tenen autointerseccions menors que `buffer(0)` resol. La geometria és
la que dibuixa el mapa d'origen; per a contorns plenament autoritatius, cal
creuar per `cusec` amb el seccionat censal de l'INE.

---

## Fonts crues no incloses

Aquests conjunts són l'origen de les dades processades, però **no es publiquen
aquí**: sumen més de 100 MB i allotjar-los faria el repositori poc manejable.

Tots són **descàrregues directes dels portals corresponents**, sense cap
transformació per part nostra: tornar-los a publicar no afegiria res que no
s'obtingui de la font. Es documenten aquí, amb l'enllaç exacte, perquè la cadena
de procedència es pugui seguir sencera des del fitxer final fins a l'origen.

| Conjunt | Mida | Origen |
|---|---|---|
| Arbrat viari | 41 MB | [Open Data BCN][av] |
| Arbrat de zona | 13 MB | [Open Data BCN][az] |
| Arbrat de parcs | 9,7 MB | [Open Data BCN][ap] |
| IVAC (visor complet) | 16 MB | [IDE AMB][ivac] |
| IVAC (Barcelona) | 7,5 MB | [IDE AMB][ivac] |
| Seccions censals | 2,6 MB | Ajuntament de Barcelona |
| Xarxa de refugis climàtics | 1,2 MB | [Open Data BCN][refugis] |
| Padró, lloc de naixement | — | [Dades del padró][padro] |

---

## Procedència, en resum

| Capa | Font | Any |
|---|---|---|
| IVAC | Àrea Metropolitana de Barcelona | 2022 |
| Densitat | Diputació de Barcelona | 2020 |
| Renda | INE, Atles de distribució de renda de les llars | 2023 |
| País de naixement | Ajuntament de Barcelona (padró) | 2026 |
| Refugis climàtics | Ajuntament de Barcelona | 2026 |
| Arbrat | Ajuntament de Barcelona | 2026 |
| Temperatura | MeteoCat via Open Data BCN | 1780–2026 |
| Mapa base | CARTO Positron | — |

Les dades d'origen són obertes i pertanyen als organismes que les publiquen; les
seves condicions de reutilització són les que fixa cada portal. El mapa base de
CARTO requereix mantenir-ne l'atribució visible.

[ivac]: https://ide.amb.cat/Visor/?title=%C3%8Dndex+de+vulnerabilitat+al+canvi+clim%C3%A0tic+%28IVAC%29&resource=ags%3Ahttps%3A%2F%2Fide.amb.cat%2Fservei%2Fcatalunya%2Findex_vulnerabilitat_canvi_climatic%2Frest&locale=ca
[ivac-fitxa]: https://www.amb.cat/web/area-metropolitana/dades-espacials/serveis-web/detall/-/serveidigital/index-de-vulnerabilitat-al-canvi-climatic--ivac-/13903812/11692
[dens]: https://sitmun.diba.cat/sitmun2/visor.jsp?app=1&ter=49
[renda]: https://www.ine.es/jaxiT3/Tabla.htm?t=30896&L=0
[refugis]: https://opendata-ajuntament.barcelona.cat/data/ca/dataset/xarxa-refugis-climatics
[av]: https://opendata-ajuntament.barcelona.cat/data/ca/dataset/arbrat-viari
[az]: https://opendata-ajuntament.barcelona.cat/data/ca/dataset/arbrat-zona
[ap]: https://opendata-ajuntament.barcelona.cat/data/ca/dataset/arbrat-parcs
[padro]: https://dades.ajuntament.barcelona.cat/estadistiques-padro/
[meteo]: https://opendata-ajuntament.barcelona.cat/data/es/dataset/mesures-estacions-meteorologiques
