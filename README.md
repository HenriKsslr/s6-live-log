# S6 Live-Log

Schreibt alle 5 Minuten die DB-Tafeln (OpenBoards-API) für die S6 Engen–Konstanz mit: Ankünfte und Abfahrten in Engen, Abfahrten in Singen und Radolfzell, Ankünfte in Konstanz-Wollmatingen. Zweck: das Verspätungsmodell der App [Welcher Zug zur Uni?](https://welcher-zug-zur-uni.vercel.app) mit genau den Daten neu trainieren, die es live sieht (DB-Prognosen statt Ist-Zeiten).

- Abruf über den Proxy der App, GitHub braucht deshalb keine DB-Schlüssel.
- Ablage: `data/JJJJ-MM-TT/HHMM.json.gz`, je Datei eine Liste von Schnappschüssen `{t, b: {"<eva>_<a|d>": {fehler, e: [...]}}}`.
- Felder je Zug: `id` journeyId, `l` Linie, `n` Zugnummer, `ty` Typ, `p` Plan, `t` Prognose/Ist, `tt` timeType, `ab` Ausfall, `z` Ziel-EVA, `o` Start-EVA, `v` Via-EVAs, `g` Grundcodes, `gl` Gleis.
- Nachts zwischen 2 und 4 Uhr wird nichts abgefragt.

Daten: Deutsche Bahn, DB API Marketplace (OpenBoards), CC BY 4.0.
